package server

import (
	"testing"
	"testing/fstest"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

func TestCharacterSelectionAndRecovery(t *testing.T) {
	app := New(fstest.MapFS{}, nil)
	if _, err := app.Load(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	for role := 0; role < 4; role++ {
		r, err := app.create(request{Name: "甲", Limit: 2, Rounds: 150, Quick: true, Role: &role, local: true}, now)
		if err != nil {
			t.Fatal(err)
		}
		if r.members[0].Role != role || r.members[1].Role == role || r.g.Current != 0 || r.host != 0 {
			t.Fatal("role changed turn order or was not exclusive", role)
		}
		if err := r.apply(0, request{Version: r.version, Action: game.Action{Type: "role"}, Role: &role}, now); err == nil {
			t.Fatal("changed character mid-game")
		}
		h, err := readRoom(r.file, r.code, now)
		if err != nil {
			t.Fatal(err)
		}
		id, err := h.recoverLocal(h.version, now)
		if err != nil || id != 0 || h.members[id].Role != role {
			t.Fatal("lost character on local recovery", role, err)
		}
	}
}
func TestLobbyCharacterConflictsAndTransfers(t *testing.T) {
	now := time.Now()
	purple, orange, invalid := 3, 2, 4
	app := New(fstest.MapFS{}, nil)
	r, err := app.create(request{Name: "甲", Limit: 4, Rounds: 20, Role: &purple}, now)
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []int{-1, purple, invalid} {
		if _, err = r.enterAs("乙", &bad, now); err == nil || len(r.members) != 1 {
			t.Fatal("accepted invalid or duplicate role")
		}
	}
	id, err := r.enter("乙", now)
	if err != nil || r.members[id].Role != 0 {
		t.Fatal("old client", err)
	}
	pick := func(choice int) error {
		return r.apply(id, request{Role: &choice, Version: r.version, Action: game.Action{Type: "role"}}, now)
	}
	if pick(purple) == nil || pick(orange) != nil || r.members[id].Role != orange {
		t.Fatal("member role change")
	}
	r.start(now)
	for seat, want := range []int{3, 2, 0, 1} {
		if r.members[seat].Role != want {
			t.Fatalf("seat %d assigned role %d", seat, r.members[seat].Role)
		}
	}
	r.leave(0, now)
	if !r.members[0].Bot || r.members[0].Role != purple || r.host != 1 {
		t.Fatal("bot takeover changed identity")
	}
	r.back()
	if r.members[0].Role != orange {
		t.Fatal("promoted seat lost identity")
	}
}
