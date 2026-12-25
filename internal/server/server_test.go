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
	if len(g.Bags) != len(g.Members) || g.BotSpeed != 100 || len(g.Bags[1]) == 0 || len(g.Bags[3]) == 0 || len(g.Bags[0]) != len(g.Hand) {
		t.Fatal("member inventory missing")
	}
	guestReq.Version, guestReq.Type, guestReq.Arg = g.Version, "botSpeed", 200
	if status, _ = post(t, client, srv.URL, "action", guestReq); status == 200 {
		t.Fatal("guest changed AI speed")
	}
	guestReq.Type, guestReq.Card, guestReq.Arg = "card", g.Bags[0][0], 1
	if status, _ = post(t, client, srv.URL, "action", guestReq); status == 200 {
		t.Fatal("guest used another player's card")
	}
	guestReq.Card, guestReq.Arg = "", 0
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

func TestBotPaceFollowsTheActualMove(t *testing.T) {
	s := New(fstest.MapFS{}, nil)
	now := time.Unix(1777777777, 0)
	r, err := s.create(request{Limit: 2, Name: "小周", Rounds: 20}, now)
	if err != nil {
		t.Fatal(err)
	}
	r.start(now)
	r.members[0].Auto = true
	r.g.Players[0].Hand = []string{"plan"}
	for i := range r.g.Plots {
		r.g.Plots[i].Hazard = ""
	}
	if err := r.applyGame(0, game.Action{Type: "card", Card: "plan", Arg: 6}, now); err != nil {
		t.Fatal(err)
	}
	r.schedule(now)
	p := r.g.Last.Pace
	if p == nil || p.ThrowMS != 0 || p.TravelMS < 1400 || r.due != now.Add(time.Duration(p.TravelMS+480)*time.Millisecond) {
		t.Fatalf("wrong pacing %+v %v", p, r.due)
	}
	version := r.version
	r.update(r.due.Add(-time.Millisecond))
	if r.version != version {
		t.Fatal("bot interrupted movement")
	}
	r.update(r.due)
	if r.version == version {
		t.Fatal("bot stalled")
	}
	r.members[r.g.Current].Auto = false
	r.members[r.g.Current].Bot = false
	r.schedule(now)
	if !r.due.IsZero() {
		t.Fatal("human has a timer")
	}
	m := game.Move{Dice: []int{6, 6, 6}, Path: []int{1, 2}}
	short := movePace(&m, true)
	m.Path = make([]int, 18)
	long := movePace(&m, true)
	if short.ThrowMS <= 1050 || short.TravelMS >= long.TravelMS || long.TravelMS > 2200 {
		t.Fatal("vehicle timing", short, long)
	}
}

func TestBotAndPresentationRates(t *testing.T) {
	now := time.Unix(1777777777, 0)
	s := New(fstest.MapFS{}, nil)
	r, err := s.create(request{Limit: 2, Rounds: 20, Name: "同事", Quick: true}, now)
	if err != nil {
		t.Fatal(err)
	}
	update := func(speed int) error {
		return r.apply(0, request{Version: r.version, Action: game.Action{Type: "botSpeed", Arg: speed}}, now)
	}
	for _, rate := range []int{0, 1, -5, 55, 300} {
		if update(rate) == nil {
			t.Fatal("bad speed", rate)
		}
	}
	for _, rate := range []int{75, 100, 150, 200} {
		if err := update(rate); err != nil || !r.due.IsZero() {
			t.Fatal("human timer", rate, err)
		}
		r.members[0].Auto = true
		r.schedule(now)
		if r.due.Sub(now) != botTime*100/time.Duration(rate) {
			t.Fatal("wrong automatic delay", rate)
		}
		r.members[0].Auto = false
	}
	r.members[0].Auto = true
	if err := r.applyGame(0, game.Action{Type: "roll"}, now); err != nil {
		t.Fatal(err)
	}
	m := r.g.Last.Pace
	expected := time.Duration(m.ThrowMS+m.TravelMS+480) * time.Millisecond / 2
	if game.Sites[r.g.Last.To].Kind == "event" {
		expected += game.EventMS * time.Millisecond
	}
	if m.BotSpeed != 200 || r.readyAt.Sub(now) != expected {
		t.Fatal("motion out of sync", m)
	}
}
