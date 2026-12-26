package server

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func TestDesktopPreferences(t *testing.T) {
	dir := t.TempDir()
	run := func(body, remote, origin string, want int) string {
		t.Helper()
		app := New(fstest.MapFS{}, nil)
		if _, err := app.Load(dir); err != nil {
			t.Fatal(err)
		}
		method := "GET"
		if body != "" {
			method = "POST"
		}
		req := httptest.NewRequest(method, "http://127.0.0.1:8765/api/preferences", strings.NewReader(body))
		req.RemoteAddr = remote + ":12345"
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		app.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("got %d want %d %s", w.Code, want, w.Body.String())
		}
		return w.Body.String()
	}
	const local = "127.0.0.1"
	const origin = "http://127.0.0.1:8765"
	file := filepath.Join(dir, preferencesFile)
	run(`{"name":"小蓝","role":"1","volume.voice":"81","night":"1"}`, local, origin, 200)
	run(`{"role":"3","shortcut":"F8"}`, local, origin, 200)
	run("", "192.168.1.4", "", 403)
	run(`{"role":"0"}`, local, "http://other.invalid", 403)
	run(`{"role":"0","lastSeat":"abc"}`, local, origin, 400)
	run(`{"volume.voice":"101"}`, local, origin, 400)
	run(`{"role":"4"}`, local, origin, 400)
	var snap struct {
		Directory string
		Values    map[string]string
	}
	if json.Unmarshal([]byte(run("", local, origin, 200)), &snap) != nil ||
		snap.Directory != dir || len(snap.Values) != 5 || snap.Values["name"] != "小蓝" ||
		snap.Values["role"] != "3" || snap.Values["volume.voice"] != "81" {
		t.Fatal("preference merge or reload failed", snap)
	}
	if e, err := os.ReadDir(dir); err != nil || len(e) != 1 || e[0].Name() != preferencesFile {
		t.Fatal("unexpected files", e, err)
	}
	if err := os.WriteFile(file, []byte("incomplete"), 0600); err != nil {
		t.Fatal(err)
	}
	run(`{"role":"2"}`, local, origin, 500)
	if data, _ := os.ReadFile(file); string(data) != "incomplete" {
		t.Fatal("overwrote a damaged file")
	}
}

func TestRequestPanicIsDiagnosedWithoutSensitiveData(t *testing.T) {
	app := New(fstest.MapFS{}, func() []string { panic("private-session-token") })
	dir := t.TempDir()
	if _, err := app.Load(dir); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("GET", "http://127.0.0.1/api/links", nil)
	req.RemoteAddr = "127.0.0.1:5544"
	w := httptest.NewRecorder()
	app.ServeHTTP(w, req)
	logged, err := os.ReadFile(filepath.Join(dir, "Logs", "diagnostics.log"))
	if err != nil || w.Code != 500 || !strings.Contains(w.Body.String(), "DT-G603") || !strings.Contains(string(logged), "DT-G603") ||
		strings.Contains(w.Body.String()+string(logged), "private-session-token") {
		t.Fatalf("response %d %s, log %q (%v)", w.Code, w.Body.String(), logged, err)
	}
}

func TestStopForAutomaticUpdateDoesNotInterruptAnyRoom(t *testing.T) {
	app := New(fstest.MapFS{}, nil)
	if !app.IdleForUpdate() {
		t.Fatal("not idle")
	}
	app.Interrupted = 1
	if app.StopIfIdle() {
		t.Fatal("restart while recovering from a crash")
	}
	app.Interrupted = 0
	app.reserved = map[string]bool{"999999": true}
	if app.StopIfIdle() {
		t.Fatal("restart with unreadable save")
	}
	app.reserved = nil
	app.rooms["123456"] = &room{}
	if app.StopIfIdle() || app.stopping.Load() {
		t.Fatal("stopped while a room was waiting")
	}
	delete(app.rooms, "123456")
	if !app.StopIfIdle() || !app.stopping.Load() || app.IdleForUpdate() {
		t.Fatal("idle hand-off failed")
	}
}
