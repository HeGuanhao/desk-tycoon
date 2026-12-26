package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

func backupCall(t *testing.T, app *Server, api string, body request, remote, host, origin, forwarded string) (int, []byte) {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "http://"+host+"/api/"+api, bytes.NewReader(raw))
	req.RemoteAddr = remote
	req.Header.Set("Origin", origin)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Forwarded-For", forwarded)
	result := httptest.NewRecorder()
	app.ServeHTTP(result, req)
	if result.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("cached backup response")
	}
	return result.Code, result.Body.Bytes()
}

func TestOnlyOfflineLocalCreatorCanReclaim(t *testing.T) {
	dir := t.TempDir()
	app := New(fstest.MapFS{}, nil)
	if _, err := app.Load(dir); err != nil {
		t.Fatal(err)
	}
	const addr, host, origin = "127.0.0.1:43455", "127.0.0.1:8765", "http://127.0.0.1:8765"
	call := func(api string, body request, expected int) []byte {
		t.Helper()
		status, b := backupCall(t, app, api, body, addr, host, origin, "")
		if status != expected {
			t.Fatalf("%s: HTTP %d", api, status)
		}
		return b
	}
	owner := parse(t, call("create", request{Name: "甲", Limit: 3, Rounds: 45}, 200))
	r := app.find(owner.Code)
	id, err := r.enter("乙", time.Now())
	if err != nil {
		t.Fatal(err)
	}
	guest := r.members[id].token
	now := time.Now()
	r.start(now)
	r.notify()
	if err := r.apply(0, request{Version: r.version, Action: game.Action{Type: "card", Card: "plan", Arg: 1}}, now); err != nil {
		t.Fatal(err)
	}
	if r.g.Phase != "buy" {
		t.Fatal("expected pending buy")
	}
	for _, api := range []string{"backups", "recover"} {
		for _, tc := range [][4]string{
			{"192.168.0.10:56789", host, origin, ""},
			{addr, "example.test", "http://example.test", ""},
			{addr, host, "http://example.test", ""},
			{addr, host, origin, "10.0.0.1"},
		} {
			status, _ := backupCall(t, app, api, request{Code: r.code, Version: r.version}, tc[0], tc[1], tc[2], tc[3])
			if status != 403 {
				t.Fatal("non-local request accepted", api, status)
			}
		}
	}
	call("recover", request{Code: r.code, Version: r.version}, 409)
	data := call("backups", request{}, 200)
	for _, value := range []string{owner.Token, seatKey(owner.Token), guest, seatKey(guest), "token", "hand", "cash", ".gwroom"} {
		if strings.Contains(string(data), value) {
			t.Fatal("sensitive data leaked")
		}
	}
	var rows []backup
	if err := json.Unmarshal(data, &rows); err != nil || len(rows) != 1 || rows[0].Code != r.code || !rows[0].Online || rows[0].Humans != 2 || !rows[0].Saved {
		t.Fatal("index mismatch", err)
	}
	r.touch(id, now.Add(59*time.Second))
	r.update(now.Add(65 * time.Second))
	if r.host != id || r.localSeat() != 0 {
		t.Fatal("elected host gained recovery rights")
	}
	call("recover", request{Code: r.code, Version: rows[0].Version}, 409)
	rev := r.version
	file := r.file
	r.file = filepath.Join(dir, "missing", r.code+fileExt)
	call("recover", request{Code: r.code, Version: rev}, 409)
	if r.lookup(owner.Token) != 0 || r.version != rev || r.members[0].Online {
		t.Fatal("failed write lost seat")
	}
	r.file = file
	a := request{Code: r.code, Version: rev}
	restored := parse(t, call("recover", a, 200))
	call("recover", a, 409)
	if restored.You != 0 || restored.Token == owner.Token || r.lookup(restored.Token) != 0 || r.lookup(owner.Token) != -1 || r.lookup(guest) != id || restored.Host != id || restored.Game.Phase != "buy" || restored.Game.Serial != 1 {
		t.Fatal("progress or peer was overwritten")
	}
	restarted := New(fstest.MapFS{}, nil)
	if n, err := restarted.Load(dir); err != nil || n != 1 {
		t.Fatal("reload", n, err)
	}
	loaded := restarted.find(r.code)
	if loaded.lookup(restored.Token) != 0 || loaded.lookup(guest) != id || loaded.localSeat() != 0 || loaded.g.Phase != "buy" {
		t.Fatal("rotated key was not saved")
	}
	loaded.leave(0, now)
	if len(restarted.backups()) != 0 {
		t.Fatal("explicit leave was undone")
	}
}

func TestLegacyBackupAndRemoteCreation(t *testing.T) {
	dir := t.TempDir()
	app := New(fstest.MapFS{}, nil)
	if _, err := app.Load(dir); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	r, err := app.create(request{Name: "甲", Limit: 2, Rounds: 20, Quick: true}, now)
	if err != nil {
		t.Fatal(err)
	}
	if len(app.backups()) != 0 {
		t.Fatal("remote game exposed")
	}
	byFile := func() *room {
		entry, err := readRoom(r.file, r.code, now)
		if err != nil {
			t.Fatal(err)
		}
		return entry
	}
	if byFile().localSeat() != -1 {
		t.Fatal("remote recovery appeared after reload")
	}
	readOld := func() *room {
		b, err := os.ReadFile(r.file)
		if err != nil {
			t.Fatal(err)
		}
		var legacy savedRoom
		if json.Unmarshal(b, &legacy) != nil {
			t.Fatal("bad checkpoint")
		}
		legacy.LocalOwner = nil
		for i := range legacy.Seats {
			legacy.Seats[i].Role = nil
		}
		b, err = json.Marshal(legacy)
		if err != nil || os.WriteFile(r.file, b, 0600) != nil {
			t.Fatal("legacy fixture", err)
		}
		return byFile()
	}
	legacy := readOld()
	if legacy.localSeat() != 0 || legacy.members[0].Role != 0 || legacy.members[1].Role != 1 {
		t.Fatal("missing pre-upgrade solo match")
	}
	if _, err := legacy.recoverLocal(legacy.version, now); err != nil {
		t.Fatal(err)
	}
	r.members[1] = newMember(r.members[1].Name, now)
	r.notify()
	if readOld().localSeat() != -1 {
		t.Fatal("ambiguous multi-user save")
	}
}

func TestEventReadingAtDoubleSpeed(t *testing.T) {
	now := time.Now()
	app := New(fstest.MapFS{}, nil)
	r, err := app.create(request{Name: "甲", Limit: 2, Rounds: 20, Quick: true}, now)
	if err != nil {
		t.Fatal(err)
	}
	r.botSpeed = 200
	r.g.Current = 1
	if err := r.applyGame(1, game.Action{Type: "card", Card: "plan", Arg: 5}, now); err != nil {
		t.Fatal(err)
	}
	if len(r.g.Events) != 1 || r.g.Events[0].Who != 1 {
		t.Fatal("missing bot story")
	}
	pace := r.g.Last.Pace
	expected := time.Duration(pace.ThrowMS+pace.TravelMS+480)*time.Millisecond/2 + 3*time.Second
	if r.readyAt.Sub(now) != expected {
		t.Fatal("reading time was scaled", r.readyAt.Sub(now))
	}
}
