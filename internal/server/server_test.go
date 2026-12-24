package server

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"testing/fstest"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

func TestHumanTurnHasNoDeadline(t *testing.T) {
	s := New(fstest.MapFS{}, nil)
	now := time.Unix(1777777777, 0)
	r, err := s.create(request{Limit: 4, Name: "小周", Rounds: 40}, now)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := r.enter("小林", now); err != nil {
		t.Fatal(err)
	}
	r.start(now)
	token := r.members[0].token
	before := r.g.Serial
	when := now.Add(72 * time.Hour)
	r.touch(1, when)
	r.update(when)
	r.update(when.Add(5 * time.Second))
	if r.g.Current != 0 || r.expired || r.automated(0) || r.members[0].Online || before != r.g.Serial {
		t.Fatal("unattended player advanced")
	}
	if r.view(1, when, false).Elapsed != int64(72*time.Hour/time.Millisecond) {
		t.Fatal("incorrect elapsed")
	}
	if r.lookup(token) != 0 {
		t.Fatal("lost seat")
	}
	r.touch(0, when)
	if err := r.apply(0, request{Version: r.version, Action: game.Action{Type: "card", Card: "plan", Arg: 1}}, when); err != nil {
		t.Fatal(err)
	}
	if r.g.Serial != 1 {
		t.Fatal("resumed game did not move")
	}
}

func post(t *testing.T, client *http.Client, base, path string, a request) (int, []byte) {
	t.Helper()
	b, _ := json.Marshal(a)
	res, err := client.Post(base+"/api/"+path, "application/json", bytes.NewReader(b))
	if err != nil {
		t.Error(err)
		return 0, nil
	}
	defer res.Body.Close()
	body, err := io.ReadAll(res.Body)
	if err != nil {
		t.Error(err)
	}
	return res.StatusCode, body
}
func parse(t *testing.T, b []byte) snapshot {
	var v snapshot
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err, string(b))
	}
	return v
}
func TestLANRoom(t *testing.T) {
	app := New(fstest.MapFS{}, nil)
	srv := httptest.NewServer(app)
	defer srv.Close()
	client := srv.Client()
	client.Timeout = 3 * time.Second
	rules := game.Rules{Hospital: true}
	status, b := post(t, client, srv.URL, "create", request{Name: "小陆", Limit: 4, Rounds: 20, Rules: &rules})
	if status != 200 {
		t.Fatal(status, string(b))
	}
	host := parse(t, b)
	hostReq := request{Code: host.Code, Token: host.Token, Version: host.Version}
	var wait sync.WaitGroup
	wait.Add(1)
	go func() {
		defer wait.Done()
		status, b := post(t, client, srv.URL, "watch", hostReq)
		if status != 200 || !strings.Contains(string(b), "小张") {
			t.Error("watch did not update", string(b))
		}
	}()
	status, b = post(t, client, srv.URL, "join", request{Code: host.Code, Name: "小张"})
	if status != 200 || bytes.Contains(b, []byte(host.Token)) {
		t.Fatal("join exposed credentials")
	}
	guest := parse(t, b)
	wait.Wait()
	if guest.Rules != rules {
		t.Fatal("settings not synced")
	}
	guestReq := request{Code: guest.Code, Token: guest.Token, Version: guest.Version, Action: game.Action{Type: "start"}}
	if status, _ = post(t, client, srv.URL, "action", guestReq); status == 200 {
		t.Fatal("guest started room")
	}
	hostReq.Version, hostReq.Type = guest.Version, "start"
	status, b = post(t, client, srv.URL, "action", hostReq)
	g := parse(t, b)
	if status != 200 || len(g.Members) != 4 || !g.Members[3].Bot || g.Game.Rules != rules {
		t.Fatal("bot fill")
	}
	if bytes.Contains(b, []byte(guest.Token)) || strings.Count(string(b), `"hand"`) != 1 {
		t.Fatal("seat privacy")
	}
	guestReq.Type, guestReq.Version = "roll", g.Version
	if status, _ = post(t, client, srv.URL, "action", guestReq); status == 200 {
		t.Fatal("wrong turn")
	}
	hostReq.Type, hostReq.Version = "roll", g.Version
	ch := make(chan int, 2)
	for i := 0; i < 2; i++ {
		go func() { status, _ := post(t, client, srv.URL, "action", hostReq); ch <- status }()
	}
	if x, y := <-ch, <-ch; x+y != 609 {
		t.Fatal("replay protection", x, y)
	}
	if status, _ = post(t, client, srv.URL, "watch", request{Code: host.Code, Token: "no"}); status != 401 {
		t.Fatal("invalid token accepted")
	}
	hostReq.Type = "leave"
	status, _ = post(t, client, srv.URL, "action", hostReq)
	if status != 200 {
		t.Fatal("leave")
	}
	guestReq.Version = 0
	status, b = post(t, client, srv.URL, "watch", guestReq)
	after := parse(t, b)
	if after.Host != 1 || !after.Members[0].Bot {
		t.Fatal("ownership transfer")
	}
}
func TestManualAutoAndPause(t *testing.T) {
	now := time.Now()
	s := New(fstest.MapFS{}, nil)
	r, err := s.create(request{Name: "林", Limit: 2, Rounds: 12, Quick: true}, now)
	if err != nil {
		t.Fatal(err)
	}
	f := func(typ string, arg int) {
		t.Helper()
		if err := r.apply(0, request{Action: game.Action{Type: typ, Arg: arg}, Version: r.version}, now); err != nil {
			t.Fatal(err)
		}
	}
	f("auto", 1)
	f("pause", 0)
	r.update(now.Add(5 * time.Second))
	if r.g.Serial > 0 {
		t.Fatal("moved while paused")
	}
	f("pause", 0)
	for i := 0; i < 200 && r.g.Phase != "done"; i++ {
		now = now.Add(2 * time.Second)
		r.touch(0, now)
		r.update(now)
	}
	if r.g.Phase != "done" {
		t.Fatal("auto play stalled")
	}
	f("restart", 0)
	if r.g.Round != 1 || r.members[0].Auto || r.g.Phase != "roll" {
		t.Fatal("rematch")
	}
}
