package server

import (
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"net/url"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/diagnostic"
	"github.com/HeGuanhao/desk-tycoon/internal/game"
	"github.com/HeGuanhao/desk-tycoon/internal/update"
)

// Server owns the room directory. Room locks are never held while writing to
// a slow client. Waiters listen to the room's change channel instead of polling.
type Server struct {
	// Desktop metadata is set once before the HTTP server starts.
	Version     string
	ProfileID   string
	Interrupted int64
	Updates     *update.Manager
	mu          sync.Mutex
	prefsMu     sync.Mutex
	stopping    atomic.Bool
	rooms       map[string]*room
	links       func() []string
	static      http.Handler
	dir         string
	reserved    map[string]bool
}

func New(web fs.FS, links func() []string) *Server {
	return &Server{rooms: make(map[string]*room), links: links, static: http.FileServer(http.FS(web))}
}

func (s *Server) Run(ctx context.Context) {
	timer := time.NewTicker(200 * time.Millisecond)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-timer.C:
			s.tick(now)
		}
	}
}

func (s *Server) tick(now time.Time) {
	s.mu.Lock()
	all := make([]*room, 0, len(s.rooms))
	for _, r := range s.rooms {
		all = append(all, r)
	}
	s.mu.Unlock()
	for _, r := range all {
		r.mu.Lock()
		if !s.stopping.Load() {
			r.update(now)
		}
		expired := r.expired
		r.mu.Unlock()
		if expired {
			s.mu.Lock()
			if s.rooms[r.code] == r {
				delete(s.rooms, r.code)
			}
			s.mu.Unlock()
		}
	}
}

func (s *Server) create(a request, now time.Time) (*room, error) {
	if a.Rules != nil && !a.Rules.ValidGoal() {
		return nil, errors.New("总资产目标应为 301 至 9999 万的整数，或选择期满排名")
	}
	if !settings(a.Limit, a.Rounds) {
		return nil, errors.New("人数应为 2 至 4，请选择有效的经营周期")
	}
	r := &room{limit: a.Limit, rounds: a.Rounds, updated: make(chan struct{}), rules: game.DefaultRules()}
	if a.Rules != nil {
		r.rules = *a.Rules
	}
	if _, err := r.enterAs(a.Name, a.Role, now); err != nil {
		return nil, err
	}
	r.members[0].localOwner = a.local
	if a.Quick {
		r.start(now)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stopping.Load() {
		return nil, errors.New("服务正在退出")
	}
	if len(s.rooms) >= maxRooms {
		return nil, errors.New("服务繁忙，请稍后重试")
	}
	for {
		r.code = newCode()
		if s.rooms[r.code] == nil && !s.reserved[r.code] {
			break
		}
	}
	if s.dir != "" {
		r.file = filepath.Join(s.dir, r.code+fileExt)
		r.persist()
	}
	s.rooms[r.code] = r
	return r, nil
}

func (s *Server) find(code string) *room {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.rooms[code]
}

func encode(v any) []byte {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	return b
}
func send(w http.ResponseWriter, req *http.Request, status int, b []byte) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Add("Vary", "Accept-Encoding")
	if len(b) > 2048 && strings.Contains(req.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		w.WriteHeader(status)
		gz, _ := gzip.NewWriterLevel(w, gzip.BestSpeed)
		_, _ = gz.Write(b)
		_ = gz.Close()
		return
	}
	w.WriteHeader(status)
	_, _ = w.Write(b)
}

func fail(w http.ResponseWriter, req *http.Request, status int, msg string) {
	send(w, req, status, encode(map[string]string{"error": msg}))
}

func (s *Server) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	defer func() {
		if v := recover(); v != nil {
			if v == http.ErrAbortHandler {
				panic(v)
			}
			diagnostic.Record(s.dir, s.Version, diagnostic.Request)
			fail(w, req, http.StatusInternalServerError, "[DT-G603] 服务处理请求时异常，请先刷新确认进度，再继续操作。")
		}
	}()
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
	route := req.URL.Path
	if s.Version != "" {
		h.Set("X-Desk-Tycoon-Version", s.Version)
	}
	if route == "/api/preferences" && req.Method == http.MethodGet {
		s.preferences(w, req)
		return
	}
	if route == "/api/updates" {
		if s.Updates == nil {
			fail(w, req, 404, "此服务未开启桌面更新。")
			return
		}
		s.Updates.ServeHTTP(w, req)
		return
	}
	if !strings.HasPrefix(route, "/api/") {
		if req.Method != http.MethodGet && req.Method != http.MethodHead {
			http.Error(w, "Method not allowed", 405)
			return
		}
		switch path.Ext(route) {
		case ".js":
			h.Set("Content-Type", "text/javascript; charset=utf-8")
		case ".css":
			h.Set("Content-Type", "text/css; charset=utf-8")
		case ".webp":
			h.Set("Content-Type", "image/webp")
		case ".mp3":
			if path.Dir(route) != "/audio" || path.Clean(route) != route {
				http.NotFound(w, req)
				return
			}
			h.Set("Content-Type", "audio/mpeg")
		case ".svg":
			h.Set("Content-Type", "image/svg+xml")
		case ".md":
			if route != "/manual.md" {
				http.NotFound(w, req)
				return
			}
			h.Set("Content-Type", "text/markdown; charset=utf-8")
		case ".html":
		default:
			if route != "/" {
				http.NotFound(w, req)
				return
			}
		}
		h.Set("Cache-Control", "no-cache")
		s.static.ServeHTTP(w, req)
		return
	}
	if (route == "/api/config" || route == "/api/links") && req.Method == http.MethodGet {
		links := []string{}
		// Clients that reached us via LAN already have a working origin.
		// Do not disclose the host's other interfaces to those clients.
		if host, _, _ := net.SplitHostPort(req.RemoteAddr); net.ParseIP(host).IsLoopback() && s.links != nil {
			if discovered := s.links(); discovered != nil {
				links = discovered
			}
		}
		if route == "/api/links" {
			send(w, req, 200, encode(links))
		} else {
			h.Set("X-Desk-Tycoon", "1")
			if s.ProfileID != "" && update.Local(req) {
				h.Set("X-Desk-Tycoon-Profile", s.ProfileID)
			}
			send(w, req, 200, encode(map[string]any{"catalog": game.Catalog(), "links": links, "gestures": true, "version": s.Version, "localRecovery": update.Local(req), "localUpdates": s.Updates != nil && update.Local(req)}))
		}
		return
	}
	if req.Method != http.MethodPost {
		fail(w, req, 405, "需要 POST 请求")
		return
	}
	if origin := req.Header.Get("Origin"); origin != "" {
		u, err := url.Parse(origin)
		if err != nil || !strings.EqualFold(u.Host, req.Host) || (u.Scheme != "http" && u.Scheme != "https") {
			fail(w, req, 403, "仅接受同源操作")
			return
		}
	}
	mt, _, _ := mime.ParseMediaType(req.Header.Get("Content-Type"))
	if mt != "application/json" {
		fail(w, req, 415, "请使用 JSON 格式")
		return
	}
	if route == "/api/preferences" {
		s.preferences(w, req)
		return
	}
	var a request
	dec := json.NewDecoder(http.MaxBytesReader(w, req.Body, 4096))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&a); err != nil || dec.Decode(new(any)) != io.EOF {
		fail(w, req, 400, "请求内容无效")
		return
	}
	if s.stopping.Load() {
		fail(w, req, http.StatusServiceUnavailable, "服务正在退出")
		return
	}
	now := time.Now()
	if route == "/api/backups" || route == "/api/recover" {
		if !update.Local(req) {
			fail(w, req, http.StatusForbidden, "仅可在开服电脑的本机页面查看备份")
			return
		}
		if route == "/api/backups" {
			send(w, req, 200, encode(s.backups()))
			return
		}
	}
	if route == "/api/create" {
		a.local = update.Local(req)
		r, err := s.create(a, now)
		if err != nil {
			fail(w, req, 400, err.Error())
			return
		}
		b := func() []byte {
			r.mu.Lock()
			defer r.mu.Unlock()
			return encode(r.view(0, now, true))
		}()
		send(w, req, 200, b)
		return
	}
	if route != "/api/join" && route != "/api/watch" && route != "/api/action" && route != "/api/gesture" && route != "/api/recover" {
		fail(w, req, 404, "未找到接口")
		return
	}
	r := s.find(a.Code)
	if r == nil {
		fail(w, req, 404, "未找到协作，请确认编号与服务器地址")
		return
	}
	held := false
	release := func() {
		if held {
			held = false
			r.mu.Unlock()
		}
	}
	// Release on panic too, otherwise this room and subsequent saves can hang.
	defer release()
	// Recheck after taking the lock. SaveAndStop may have completed
	// while this request was waiting for the room.
	lockRoom := func() bool {
		r.mu.Lock()
		held = true
		if !s.stopping.Load() {
			return true
		}
		release()
		fail(w, req, http.StatusServiceUnavailable, "服务正在退出")
		return false
	}
	if !lockRoom() {
		return
	}
	if route == "/api/recover" {
		id, err := r.recoverLocal(a.Version, now)
		if err != nil {
			release()
			fail(w, req, http.StatusConflict, err.Error())
			return
		}
		b := encode(r.view(id, now, true))
		release()
		send(w, req, http.StatusOK, b)
		return
	}
	if route == "/api/join" {
		id, err := r.enterAs(a.Name, a.Role, now)
		if err != nil {
			release()
			fail(w, req, 409, err.Error())
			return
		}
		b := encode(r.view(id, now, true))
		release()
		send(w, req, 200, b)
		return
	}
	id := r.lookup(a.Token)
	if id < 0 {
		release()
		fail(w, req, 401, errSession.Error())
		return
	}
	if route == "/api/gesture" {
		err := r.gesture(id, a.Type, now)
		release()
		if err != nil {
			fail(w, req, 409, err.Error())
		} else {
			w.WriteHeader(http.StatusNoContent)
		}
		return
	}
	r.touch(id, now)
	if route == "/api/watch" && r.version == a.Version && (a.Pulse == nil || *a.Pulse == r.pulse) {
		signal := r.updated
		release()
		timeout := time.NewTimer(watchPeriod)
		defer timeout.Stop()
		select {
		case <-req.Context().Done():
			return
		case <-timeout.C:
			w.WriteHeader(http.StatusNoContent)
			return
		case <-signal:
		}
		if !lockRoom() {
			return
		}
		id = r.lookup(a.Token)
		if id < 0 {
			release()
			fail(w, req, 401, errSession.Error())
			return
		}
		now = time.Now()
		r.touch(id, now)
	}
	if route == "/api/watch" && r.version == a.Version && a.Pulse != nil {
		// A wave must never invalidate a pending roll, rerender an order
		// form, or require a fresh copy of the board on every screen.
		b := encode(r.gesturesSince(id, *a.Pulse, now))
		release()
		send(w, req, 200, b)
		return
	}
	if route == "/api/action" {
		if err := r.apply(id, a, now); err != nil {
			release()
			fail(w, req, 409, err.Error())
			return
		}
		if a.Type == "leave" {
			release()
			send(w, req, 200, []byte(`{"left":true}`))
			return
		}
		// Returning to the lobby may compact the list of seats.
		id = r.lookup(a.Token)
	}
	b := encode(r.view(id, now, false))
	release()
	send(w, req, 200, b)
}
