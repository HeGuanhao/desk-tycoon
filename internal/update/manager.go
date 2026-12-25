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

// One manager per Windows host. The browser may request a check or confirm
// the exact advertised release, but cannot provide a binary or its location.
type Options struct {
	Current, Dir, Data string
	Proxy              *url.URL
	Auto               bool
	Install            func(path, tag string, hash [sha256.Size]byte) error
}
type State struct {
	Current    string `json:"current"`
	Latest     string `json:"latest,omitempty"`
	Phase      string `json:"phase"`
	Message    string `json:"message,omitempty"`
	Checked    int64  `json:"checked,omitempty"`
	Size       int64  `json:"size,omitempty"`
	Percent    int    `json:"percent"`
	Auto       bool   `json:"auto"`
	CanInstall bool   `json:"canInstall"`
	Token      string `json:"token"`
}
type Manager struct {
	mu        sync.Mutex
	ctx       context.Context
	opts      Options
	client    *http.Client
	state     State
	next      release
	lastCheck time.Time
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
	}
	return m
}

func (m *Manager) optOut() string  { return filepath.Join(m.opts.Data, "updates-disabled") }
func (m *Manager) Snapshot() State { m.mu.Lock(); defer m.mu.Unlock(); return m.state }
func (m *Manager) Start() {
	if m.Snapshot().Auto {
		_ = m.startCheck()
	}
}

func (m *Manager) busy() bool {
	switch m.state.Phase {
	case "checking", "downloading", "restarting":
		return true
	}
	return false
}

func (m *Manager) startCheck() error {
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
		} else {
			m.state.Phase = "current"
		}
	}()
	return nil
}

func (m *Manager) apply(tag string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.state.CanInstall || m.state.Phase != "available" || tag != m.next.tag || !newer(tag, m.opts.Current) {
		return errors.New("请先检查可用版本，再确认更新。")
	}
	r := m.next
	m.state.Phase = "downloading"
	m.state.Percent = 0
	m.state.Message = ""
	go func() {
		if err := m.install(r); err != nil {
			m.mu.Lock()
			defer m.mu.Unlock()
			m.next = release{}
			m.state.Phase = "error"
			m.state.Percent = 0
			m.state.Message = err.Error()
		}
	}()
	return nil
}

func (m *Manager) install(r release) error {
	path, err := fetch(m.ctx, m.client, r, m.opts.Dir, func(n int) {
		m.mu.Lock()
		m.state.Percent = n
		m.mu.Unlock()
	})
	if err != nil {
		return err
	}
	defer os.Remove(path)
	if m.ctx.Err() != nil {
		return errors.New("服务正在退出，已取消更新。")
	}
	m.mu.Lock()
	m.state.Phase = "restarting"
	m.mu.Unlock()
	return m.opts.Install(path, r.tag, r.hash)
}

func (m *Manager) auto(enabled bool) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.opts.Data == "" || m.busy() {
		return errors.New("当前无法更改启动设置。")
	}
	name := m.optOut()
	if enabled {
		if err := os.Remove(name); err != nil && !errors.Is(err, os.ErrNotExist) {
			return errFile
		}
	} else {
		f, err := os.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil && !errors.Is(err, os.ErrExist) {
			return errFile
		}
		if f != nil {
			f.Close()
		}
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
		case op.Action == "check" && op.Auto == nil && op.Tag == "":
			err = m.startCheck()
		case op.Action == "apply" && op.Auto == nil && op.Tag != "":
			err = m.apply(op.Tag)
		case op.Action == "auto" && op.Auto != nil && op.Tag == "":
			err = m.auto(*op.Auto)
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
