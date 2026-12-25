package server

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"testing"
	"testing/fstest"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

func TestGestureDoesNotInvalidatePendingAction(t *testing.T) {
	app := New(fstest.MapFS{}, nil)
	now := time.Unix(1777777777, 0)
	r, err := app.create(request{Name: "小林", Limit: 4, Rounds: 20}, now)
	if err != nil {
		t.Fatal(err)
	}
	if err := r.gesture(0, "wave", now); err == nil {
		t.Fatal("lobby accepted a reaction")
	}
	if _, err := r.enter("小陈", now); err != nil {
		t.Fatal(err)
	}
	r.start(now)
	rev, waiting, before := r.version, r.waiting, encode(r.g)
	if r.gesture(2, "wave", now) == nil || r.gesture(1, "roll", now) == nil {
		t.Fatal("invalid kind or bot")
	}
	if err := r.gesture(1, "wave", now); err != nil {
		t.Fatal(err)
	}
	_ = r.gesture(1, "cheer", now.Add(30*time.Millisecond))
	if r.pulse != 1 || r.gestures[1].Kind != "wave" {
		t.Fatal("rapid duplicates")
	}
	if r.version != rev || r.waiting != waiting || !bytes.Equal(before, encode(r.g)) || len(r.comments) != 0 {
		t.Fatal("reaction changed a game record")
	}
	if len(r.gesturesSince(0, 0, now).Gestures) != 1 || len(r.gesturesSince(1, 0, now).Gestures) != 0 || len(r.gesturesSince(0, 0, now.Add(2*time.Second)).Gestures) != 0 {
		t.Fatal("self echo or stale replay")
	}
	if err := r.apply(0, request{Version: rev, Action: game.Action{Type: "card", Card: "plan", Arg: 1}}, now); err != nil {
		t.Fatal(err)
	}
	_ = r.gesture(1, "bow", now.Add(time.Second))
	if r.pulse != 2 {
		t.Fatal("new reaction lost")
	}
	r.back()
	r.start(now.Add(time.Second))
	if len(r.gesturesSince(0, 0, now.Add(time.Second)).Gestures) > 0 {
		t.Fatal("reaction carried into new game")
	}
}

func TestRoomGestureStream(t *testing.T) {
	app := New(fstest.MapFS{}, nil)
	srv := httptest.NewServer(app)
	defer srv.Close()
	client := srv.Client()
	client.Timeout = 3 * time.Second
	now := time.Now()
	r, err := app.create(request{Name: "林", Limit: 2, Rounds: 40}, now)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := r.enter("陈", now); err != nil {
		t.Fatal(err)
	}
	r.start(now)
	vo := uint64(0)
	reader := request{Code: r.code, Token: r.members[0].token, Version: r.version, Pulse: &vo}
	writer := request{Code: r.code, Action: game.Action{Type: "wave", Arg: 0}}
	if code, _ := post(t, client, srv.URL, "gesture", writer); code != 401 {
		t.Fatal("invalid credentials accepted")
	}
	writer.Token = r.members[1].token
	writer.Type = "unlisted"
	if code, _ := post(t, client, srv.URL, "gesture", writer); code != 409 {
		t.Fatal("invalid reaction accepted")
	}
	result := make(chan []byte, 1)
	go func() {
		_, b := post(t, client, srv.URL, "watch", reader)
		result <- b
	}()
	writer.Type = "cheer"
	code, _ := post(t, client, srv.URL, "gesture", writer)
	b := <-result
	var data reactions
	if code != 204 || json.Unmarshal(b, &data) != nil || data.Pulse != 1 || len(data.Gestures) != 1 || data.Gestures[0].Who != 1 || data.Gestures[0].Kind != "cheer" || bytes.Contains(b, []byte(writer.Token)) || bytes.Contains(b, []byte("hand")) {
		t.Fatal("wrong seat, leaked data or missing signal", code, string(b))
	}
	// A game update has priority over an unread reaction.
	writer.Type = "comment"
	writer.Message = "测一下"
	if code, _ := post(t, client, srv.URL, "action", writer); code != 200 {
		t.Fatal("comment failed")
	}
	if _, b = post(t, client, srv.URL, "watch", reader); parse(t, b).Version <= reader.Version {
		t.Fatal("missed newer game state")
	}
}
