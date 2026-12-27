package server

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

func TestCheckpointOnRestart(t *testing.T) {
	dir := t.TempDir()
	load := func(want int) *Server {
		t.Helper()
		app := New(fstest.MapFS{}, nil)
		if n, err := app.Load(dir); err != nil || n != want {
			t.Fatalf("restored %d rooms, want %d: %v", n, want, err)
		}
		return app
	}
	app := load(0)
	now := time.Now().Truncate(time.Millisecond)
	rules := game.Rules{Hospital: true, Damage: true}
	r, err := app.create(request{Name: "甲", Limit: 3, Rounds: 20, Rules: &rules}, now)
	if err != nil {
		t.Fatal(err)
	}
	_, err = r.enter("乙", now)
	if err != nil {
		t.Fatal(err)
	}
	a, b := r.members[0].token, r.members[1].token
	move := func(id int, action game.Action, message string) {
		t.Helper()
		if e := r.apply(id, request{Version: r.version, Action: action, Message: message}, now); e != nil {
			t.Fatal(e)
		}
		if r.saveFailed {
			t.Fatal("saving failed")
		}
	}
	move(0, game.Action{Type: "botSpeed", Arg: 150}, "")
	move(0, game.Action{Type: "start"}, "")
	move(1, game.Action{Type: "comment"}, "不保存在存档里")
	// Choose a safe lot regardless of the generated road hazards.
	arg := 1
	for arg < 5 && r.g.Plots[arg].Hazard != "" {
		arg++
	}
	if arg == 5 {
		arg = 1
		r.g.Plots[arg].Hazard = ""
	}
	move(0, game.Action{Type: "card", Card: "plan", Arg: arg}, "")
	if r.g.Phase != "buy" {
		t.Fatal("expected pending buy")
	}
	file, code, old := r.file, r.code, r.version
	content, err := os.ReadFile(file)
	if err != nil || bytes.Contains(content, []byte(a)) || bytes.Contains(content, []byte(b)) || bytes.Contains(content, []byte("不保存在存档里")) {
		t.Fatal("checkpoint missing or contains credentials or comments", err)
	}
	before := encode(r.view(0, now, false).Game)
	hand := encode(r.g.Players[0].Hand)
	if app.IdleForUpdate() || app.StopIfIdle() {
		t.Fatal("online players must prevent a restart even after a successful save")
	}
	restarted := load(1)
	if !restarted.IdleForUpdate() || !restarted.StopIfIdle() || restarted.SavedMatches() != 1 {
		t.Fatal("offline checkpoint blocked hand-off")
	}
	if after, err := os.ReadFile(file); err != nil || !bytes.Equal(content, after) {
		t.Fatal("idle restart rewrote the file", err)
	}
	restarted = load(1)
	r = restarted.find(code)
	r.saveFailed = true
	if restarted.StopIfIdle() {
		t.Fatal("unflushed writes must prevent a restart")
	}
	r.saveFailed = false
	if !restarted.IdleForUpdate() {
		t.Fatal("idle pre-check failed")
	}
	r.touch(0, now)
	if restarted.StopIfIdle() || restarted.stopping.Load() {
		t.Fatal("reconnected while the update was downloading")
	}
	r = load(1).find(code)
	if r == nil || r.speed() != 150 || r.rules != rules || r.version <= old || r.lookup(a) != 0 || r.lookup(b) != 1 || r.lookup(seatKey(a)) != -1 || r.members[0].Online || !r.members[2].Bot {
		t.Fatal("room metadata or login lost")
	}
	if !bytes.Equal(before, encode(r.g)) || !bytes.Equal(hand, encode(r.g.Players[0].Hand)) {
		t.Fatal("purchase or inventory changed")
	}
	now = now.Add(3 * time.Hour)
	r.touch(0, now)
	if r.view(0, now, false).Elapsed != 3*time.Hour.Milliseconds() {
		t.Fatal("wait time reset on restart")
	}
	move(0, game.Action{Type: "accept"}, "")
	if r.g.Current != 1 || r.g.Plots[arg].Owner != 0 {
		t.Fatal("could not complete restored decision")
	}
	now = now.Add(2 * time.Minute)
	move(0, game.Action{Type: "pause"}, "")
	now = now.Add(4 * time.Hour)
	r = load(1).find(code)
	if !r.paused {
		t.Fatal("paused match resumed on its own")
	}
	move(0, game.Action{Type: "pause"}, "")
	if r.view(1, now, false).Elapsed != (2 * time.Minute).Milliseconds() {
		t.Fatal("pause counted as player delay")
	}
	move(0, game.Action{Type: "leave"}, "")
	r = load(1).find(code)
	if r.host != 1 || r.lookup(a) != -1 || !r.members[0].Bot {
		t.Fatal("exit not saved")
	}
	move(1, game.Action{Type: "leave"}, "")
	load(0)
	if _, err := os.Stat(file); !os.IsNotExist(err) {
		t.Fatal("abandoned save not cleared")
	}
}
func TestDamagedSaveIsIsolated(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "123456"+fileExt), []byte("{"), 0600); err != nil {
		t.Fatal(err)
	}
	s := New(fstest.MapFS{}, nil)
	if n, err := s.Load(dir); n != 0 || err != nil || !s.reserved["123456"] {
		t.Fatal("bad save blocked startup or was not reserved")
	}
	if !s.StopIfIdle() {
		t.Fatal("a quarantined file cannot be an active player")
	}
	if data, err := os.ReadFile(filepath.Join(dir, "123456"+fileExt)); err != nil || string(data) != "{" {
		t.Fatal("damaged save changed", err)
	}
}
func TestQuickSaveCleanupAndRematch(t *testing.T) {
	dir := t.TempDir()
	s := New(fstest.MapFS{}, nil)
	if _, err := s.Load(dir); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	r, err := s.create(request{Name: "少云", Limit: 2, Rounds: 20, Quick: true}, now)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(r.file); err != nil {
		t.Fatal("quick game not saved", err)
	}
	r.g.Phase = "done"
	r.notify()
	if _, err = os.Stat(r.file); !os.IsNotExist(err) {
		t.Fatal("completed match file not removed")
	}
	if err := r.apply(0, request{Version: r.version, Action: game.Action{Type: "restart"}}, now); err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(r.file); err != nil {
		t.Fatal("rematch missing", err)
	}
}

func TestSaveAndStopRetriesFailedWriteAndRestoresDecision(t *testing.T) {
	dir := t.TempDir()
	s := New(fstest.MapFS{}, nil)
	if _, err := s.Load(dir); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	r, err := s.create(request{Quick: true, Name: "甲", Limit: 2, Rounds: 20}, now)
	if err != nil {
		t.Fatal(err)
	}
	// Keep the last successful save in place, and force a write error.
	file := r.file
	r.file = filepath.Join(file, "unwritable")
	r.g.Players[0].Hand = []string{"plan"}
	r.g.Plots[1].Hazard = ""
	if err = s.SaveAndStop(); err == nil || !r.saveFailed || s.stopping.Load() {
		t.Fatal("failed save closed service")
	}
	if _, err = os.Stat(file); err != nil {
		t.Fatal("lost last save", err)
	}
	ts := httptest.NewServer(s)
	defer ts.Close()
	token := r.members[0].token
	a := request{Code: r.code, Token: token, Version: r.version, Action: game.Action{Type: "card", Card: "plan", Arg: 1}}
	if status, b := post(t, ts.Client(), ts.URL, "action", a); status != 200 || r.g.Phase != "buy" {
		t.Fatal("cannot keep playing", status, string(b))
	}
	r.file = file
	if err = s.SaveAndStop(); err != nil || r.saveFailed {
		t.Fatal(err)
	}
	if err = s.SaveAndStop(); err != nil {
		t.Fatal("repeat exit", err)
	}
	a.Version = r.version
	a.Action = game.Action{Type: "accept"}
	for _, route := range []string{"action", "create", "join", "watch"} {
		if status, _ := post(t, ts.Client(), ts.URL, route, a); status != http.StatusServiceUnavailable {
			t.Fatal("request after shutdown", route, status)
		}
	}
	r.members[0].Auto = true
	r.due = now
	s.tick(now.Add(time.Second))
	if r.g.Phase != "buy" {
		t.Fatal("timer ran after save")
	}
	next := New(fstest.MapFS{}, nil)
	if n, e := next.Load(dir); n != 1 || e != nil {
		t.Fatal("restore", n, e)
	}
	restored := next.find(r.code)
	if restored == nil || restored.lookup(token) != 0 || restored.g.Phase != "buy" || restored.g.Last.To != 1 || restored.g.Serial != 1 {
		t.Fatal("did not recover the pending purchase")
	}
	if err = restored.g.Apply(0, a.Action); err != nil || restored.g.Plots[1].Owner != 0 {
		t.Fatal("cannot complete restored purchase", err)
	}
}
