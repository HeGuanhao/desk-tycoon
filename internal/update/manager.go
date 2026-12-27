package update

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

var ErrBusy = errors.New("有玩家在线、房间尚未保存或上次异常退出，已暂停自动安装。可在版本与更新中手动更新。")

// One manager per Windows host. The browser may request a check or confirm
// the exact advertised release, but cannot provide a binary or its location.
type Options struct {
	Current, Dir, Data string
	Proxy              *url.URL
	Auto               bool
	Idle               func() bool
	Install            func(path, tag string, hash [sha256.Size]byte, automatic bool) error
}
type State struct {
	Current     string `json:"current"`
	Latest      string `json:"latest,omitempty"`
	SHA256      string `json:"sha256,omitempty"`
	Phase       string `json:"phase"`
	Message     string `json:"message,omitempty"`
	Checked     int64  `json:"checked,omitempty"`
	Size        int64  `json:"size,omitempty"`
	Percent     int    `json:"percent"`
	Auto        bool   `json:"auto"`
	AutoInstall bool   `json:"autoInstall"`
	CanInstall  bool   `json:"canInstall"`
	Token       string `json:"token"`
}
type Manager struct {
	mu             sync.Mutex
	ctx            context.Context
	opts           Options
	client         *http.Client
	state          State
	next           release
	cancelDownload context.CancelFunc
	lastCheck      time.Time
}

func New(ctx context.Context, opts Options) *Manager {
	var nonce [24]byte
	if _, err := rand.Read(nonce[:]); err != nil {
		return nil
	}
	m := &Manager{opts: opts, ctx: ctx, client: newHTTP(opts.Proxy)}
	m.state = State{Current: opts.Current, Phase: "idle", Token: hex.EncodeToString(nonce[:]), CanInstall: opts.Install != nil && opts.Data != "" && Stable(opts.Current)}
	if opts.Data != "" {
		_, err := os.Stat(m.optOut())
		m.state.Auto = errors.Is(err, os.ErrNotExist) && opts.Auto
		info, err := os.Lstat(m.optIn())
		m.state.AutoInstall = err == nil && info.Mode().IsRegular() && m.state.Auto && m.state.CanInstall && opts.Idle != nil
	}
	return m
}

func (m *Manager) optIn() string   { return filepath.Join(m.opts.Data, "updates-auto-install") }
func (m *Manager) optOut() string  { return filepath.Join(m.opts.Data, "updates-disabled") }
func (m *Manager) Snapshot() State { m.mu.Lock(); defer m.mu.Unlock(); return m.state }
func (m *Manager) Start() {
	if m.Snapshot().Auto {
		_ = m.check(true)
	}
}

func (m *Manager) busy() bool {
	switch m.state.Phase {
	case "checking", "downloading", "restarting":
		return true
	}
	return false
}

func (m *Manager) startCheck() error { return m.check(false) }

func (m *Manager) check(startup bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.busy() {
		return nil
	}
	if time.Since(m.lastCheck) < 5*time.Second {
		return errors.New("刚刚检查过版本，请稍后再试。")
	}
	m.lastCheck = time.Now()
	m.state.Phase = "checking"
	m.state.Message = ""
	m.state.Percent = 0
	m.state.Size = 0
	m.state.Latest = ""
	m.state.SHA256 = ""
	m.next = release{}
	go func() {
		r, err := latest(m.ctx, m.client)
		m.mu.Lock()
		defer m.mu.Unlock()
		if err != nil {
			m.state.Phase = "error"
			m.state.Message = err.Error()
			return
		}
		m.state.Checked = time.Now().UnixMilli()
		m.state.Latest = r.tag
		if newer(r.tag, m.opts.Current) {
			m.next = r
			m.state.Phase = "available"
			m.state.Size = r.size
			m.state.SHA256 = r.signed.SHA256
			if startup && m.state.Auto && m.state.AutoInstall {
				if m.opts.Idle() {
					m.downloadLocked(r, true)
				} else {
					m.state.Message = ErrBusy.Error()
				}
			}
		} else {
			m.state.Phase = "current"
		}
	}()
	return nil
}

func (m *Manager) apply(tag, digest string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.state.CanInstall || m.state.Phase != "available" || tag != m.next.tag || !newer(tag, m.opts.Current) || digest == "" || digest != m.next.signed.SHA256 {
		return errors.New("请先检查可用版本，再确认更新。")
	}
	m.downloadLocked(m.next, false)
	return nil
}

func (m *Manager) downloadLocked(r release, automatic bool) {
	ctx, cancel := context.WithCancel(m.ctx)
	m.cancelDownload = cancel
	m.state.Phase = "downloading"
	m.state.Percent = 0
	m.state.Message = ""
	go func() {
		defer cancel()
		if err := m.install(ctx, r, automatic); err != nil {
			m.mu.Lock()
			defer m.mu.Unlock()
			m.cancelDownload = nil
			m.state.Percent = 0
			if ctx.Err() != nil && m.ctx.Err() == nil && m.state.Phase == "downloading" {
				m.state.Phase = "available"
				m.state.Message = "已取消下载，仍在使用当前版本。"
				return
			}
			if errors.Is(err, ErrBusy) {
				m.state.Phase = "available"
				m.state.Message = ErrBusy.Error()
				return
			}
			m.next = release{}
			m.state.SHA256 = ""
			m.state.Phase = "error"
			m.state.Message = err.Error()
		}
	}()
}

func (m *Manager) cancel(tag, digest string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.state.Phase != "downloading" || m.cancelDownload == nil || tag != m.next.tag || digest != m.next.signed.SHA256 {
		return errors.New("当前没有可取消的下载。")
	}
	m.cancelDownload()
	return nil
}

func (m *Manager) install(ctx context.Context, r release, automatic bool) error {
	path, err := fetch(ctx, m.client, r, m.opts.Dir, func(n int) {
		m.mu.Lock()
		m.state.Percent = n
		m.mu.Unlock()
	})
	if err != nil {
		return err
	}
	defer os.Remove(path)
	if ctx.Err() != nil {
		return errors.New("服务正在退出，已取消更新。")
	}
	// No executable handoff (including the first -version probe) without
	// the exact signed size, tag and digest the user approved.
	if err := r.signed.CheckFile(path); err != nil {
		return err
	}
	m.mu.Lock()
	// Atomic boundary: a cancellation that succeeds under this lock can
	// never race the probe, SaveAndStop or replacement.
	if err := ctx.Err(); err != nil {
		m.mu.Unlock()
		return err
	}
	if automatic && !m.opts.Idle() {
		m.mu.Unlock()
		return ErrBusy
	}
	m.cancelDownload = nil
	m.state.Phase = "restarting"
	m.mu.Unlock()
	return m.opts.Install(path, r.tag, r.hash, automatic)
}

// Enabling unattended updates requires a separate, local opt-in. Disabling
// startup checks revokes it, even when checks are later turned on again.
func writeSwitch(file string, enabled bool) error {
	if !enabled {
		if err := os.Remove(file); err != nil && !errors.Is(err, os.ErrNotExist) {
			return errFile
		}
		return nil
	}
	f, err := os.OpenFile(file, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		if info, e := os.Lstat(file); e == nil && info.Mode().IsRegular() {
			return nil
		}
		return errFile
	}
	if err := f.Close(); err != nil {
		return errFile
	}
	return nil
}

func (m *Manager) automatic(enabled bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.state.Auto || !m.state.CanInstall || m.opts.Idle == nil || m.busy() {
		return errors.New("请先启用启动时检查更新，等待当前任务结束。")
	}
	if err := writeSwitch(m.optIn(), enabled); err != nil {
		return err
	}
	m.state.AutoInstall = enabled
	return nil
}

func (m *Manager) auto(enabled bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.opts.Data == "" || m.busy() {
		return errors.New("当前无法更改启动设置。")
	}
	if !enabled {
		if err := writeSwitch(m.optIn(), false); err != nil {
			return err
		}
		m.state.AutoInstall = false
	}
	if err := writeSwitch(m.optOut(), !enabled); err != nil {
		return err
	}
	m.state.Auto = enabled
	return nil
}

// Trust only a direct loopback connection to a literal loopback host. Do not
// trust forwarded headers or arbitrary hostnames resolving to localhost.
func Local(req *http.Request) bool {
	ip, _, err := net.SplitHostPort(req.RemoteAddr)
	if err != nil || !net.ParseIP(ip).IsLoopback() {
		return false
	}
	host, _, err := net.SplitHostPort(req.Host)
	if err != nil {
		host = strings.Trim(req.Host, "[]")
	}
	if !strings.EqualFold(host, "localhost") && !net.ParseIP(host).IsLoopback() {
		return false
	}
	if req.Header.Get("Forwarded") != "" || req.Header.Get("X-Forwarded-For") != "" || req.Header.Get("X-Real-Ip") != "" {
		return false
	}
	if origin := req.Header.Get("Origin"); origin != "" && origin != "http://"+req.Host {
		return false
	}
	return true
}

func (m *Manager) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	fail := func(code int, reason string) {
		w.WriteHeader(code)
		json.NewEncoder(w).Encode(map[string]string{"error": reason})
	}
	if !Local(req) {
		fail(http.StatusForbidden, "请在运行程序的电脑上检查更新。")
		return
	}
	if req.Method == http.MethodPost {
		ct, _, _ := mime.ParseMediaType(req.Header.Get("Content-Type"))
		if ct != "application/json" || req.Header.Get("Origin") == "" || subtle.ConstantTimeCompare([]byte(m.Snapshot().Token), []byte(req.Header.Get("X-Desk-Update"))) != 1 {
			fail(http.StatusForbidden, "更新页面已过期，请刷新后再试。")
			return
		}
		var op struct {
			Action string `json:"action"`
			Tag    string `json:"tag"`
			SHA256 string `json:"sha256"`
			Auto   *bool  `json:"auto"`
		}
		dec := json.NewDecoder(http.MaxBytesReader(w, req.Body, 512))
		dec.DisallowUnknownFields()
		if dec.Decode(&op) != nil || dec.Decode(new(any)) != io.EOF {
			fail(http.StatusBadRequest, "无效的更新操作。")
			return
		}
		var err error
		switch {
		case op.Action == "check" && op.Auto == nil && op.Tag == "" && op.SHA256 == "":
			err = m.startCheck()
		case op.Action == "apply" && op.Auto == nil && op.Tag != "":
			err = m.apply(op.Tag, op.SHA256)
		case op.Action == "cancel" && op.Auto == nil && op.Tag != "" && op.SHA256 != "":
			err = m.cancel(op.Tag, op.SHA256)
		case op.Action == "auto" && op.Auto != nil && op.Tag == "" && op.SHA256 == "":
			err = m.auto(*op.Auto)
		case op.Action == "autoInstall" && op.Auto != nil && op.Tag == "" && op.SHA256 == "":
			err = m.automatic(*op.Auto)
		default:
			fail(http.StatusBadRequest, "无效的更新操作。")
			return
		}
		if err != nil {
			fail(http.StatusConflict, err.Error())
			return
		}
	} else if req.Method != http.MethodGet {
		fail(http.StatusMethodNotAllowed, "需要 GET 或 POST。")
		return
	}
	json.NewEncoder(w).Encode(m.Snapshot())
}
