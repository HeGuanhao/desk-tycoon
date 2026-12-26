package server

import (
	"testing"
	"testing/fstest"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

func TestLongRoomAndVictoryOptions(t *testing.T) {
	now := time.Unix(1777777777, 0)
	s := New(fstest.MapFS{}, nil)
	rules := game.DefaultRules()
	rules.WealthGoal = 8_000_000
	req := request{Name: "测试", Limit: 3, Rounds: 120, Rules: &rules}
	r, err := s.create(req, now)
	if err != nil {
		t.Fatal(err)
	}
	req.Type = "settings"
	for _, n := range []int{12, 20, 30, 32, 40, 45, 60, 80, 120, 150} {
		req.Rounds = n
		req.Version = r.version
		if err := r.apply(0, req, now); err != nil {
			t.Fatal(n, err)
		}
		view := r.view(0, now, false)
		if view.Rounds != n || view.Rules != rules {
			t.Fatal("snapshot", n, view.Rules)
		}
	}
	req.Version = r.version
	rules.WealthGoal = game.StartCash
	if err := r.apply(0, req, now); err == nil {
		t.Fatal("accepted impossible amount")
	}
	req.Type = ""
	if _, err := s.create(req, now); err == nil {
		t.Fatal("invalid creation")
	}
	r.start(now)
	if r.g.Rounds != 150 || r.g.Rules.WealthGoal != 8_000_000 {
		t.Fatal("invalid edit took effect", r.g.Rules, r.g.Rounds)
	}
	req.Type = "settings"
	req.Version = r.version
	rules.WealthGoal = 0
	if err := r.apply(0, req, now); err == nil {
		t.Fatal("settings changed after start")
	}
}
