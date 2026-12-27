package game

import "testing"

// Both players actually use a card, including a save while a choice is
// pending. Each road tile is independent of the title and of the last receipt.
func TestOneUseObstacleAcrossTwoPlayers(t *testing.T) {
	for _, mover := range []int{0, 1} {
		testOneUseObstacle(t, mover)
	}
}

func testOneUseObstacle(t *testing.T, mover int) {
	t.Helper()
	for _, pos := range []int{1, 8, 9, 10, 18, 119, Hospital + 3, Jail + 3} {
		for _, reverse := range []int{0, 1} {
			for _, tc := range []struct {
				card  string
				steps int
				proof bool
			}{
				{"meet", 2, false}, {"meet", 3, false}, {"pit", 2, false}, {"pit", 2, true},
			} {
				g := fresh()
				start := (pos - 2*(1-2*reverse) + Loop) % Loop
				for i := range g.Players {
					p := &g.Players[i]
					p.Pos, p.Detour, p.Hand = start, reverse, []string{"plan"}
					if pos >= Loop {
						p.Pos, p.ReturnLeft = pos-2, 4
					}
				}
				if tc.proof {
					g.Players[mover].Hand = append(g.Players[mover].Hand, "proof")
				}
				g.Players[0].Hand = append(g.Players[0].Hand, tc.card)
				check(t, g, Action{Type: "card", Card: tc.card, Arg: pos})
				if mover != g.Current {
					g.Current = mover
					g.begin()
				}
				g = continueGame(t, g)
				move := Action{Type: "card", Card: "plan", Arg: tc.steps}
				check(t, g, move)
				h := g.Last.Trap
				if h == nil || h.Card != tc.card || h.By != 0 || h.Protected != tc.proof || g.Last.To != pos || g.Last.Blocked != (tc.card == "meet") || !g.clearRoad(pos) {
					t.Fatal("first contact", tc, pos, reverse, g.Last, h, g.roadAt(pos))
				}
				if b := g.roadAt(pos); b != nil && (pos >= Loop || b.Placed || b.PitBy != nil || b.MeetingBy != nil) {
					t.Fatal("orphan", pos, b)
				}
				if (g.Players[mover].Wait > 0) != (tc.card == "pit" && !tc.proof) {
					t.Fatal("mine", pos, tc, g.Players[mover])
				}
				g = continueGame(t, g)
				if g.Current == mover {
					check(t, g, Action{Type: "skip"})
				}
				if g.Current != mover+1 || !g.clearRoad(pos) {
					t.Fatal("obstacle returned", pos, g.Current)
				}
				// Passing payroll can give a bail card before hitting a mine.
				// Declining its offer has its own receipt after the move.
				r := g.Activity[len(g.Activity)-1]
				if r.Kind == "decline" {
					r = g.Activity[len(g.Activity)-2]
				}
				if r.Trap == nil || *r.Trap != *h {
					t.Fatal("receipt lost", r)
				}
				check(t, g, move)
				if g.Last.Trap != nil || g.Last.Blocked || g.Players[mover+1].Wait != 0 || len(g.Last.Path) != tc.steps || !g.clearRoad(pos) {
					t.Fatal("second contact", tc, pos, reverse, g.Last, g.Players[mover+1])
				}
			}
		}
	}
}

func TestPassingMineDoesNotConsumeItAndPlacerCanTrigger(t *testing.T) {
	g := fresh()
	g.Players[0].Hand = []string{"pit", "plan"}
	check(t, g, Action{Type: "card", Card: "pit", Arg: 2})
	check(t, g, Action{Type: "card", Card: "plan", Arg: 3})
	if g.Last.Trap != nil || g.clearRoad(2) {
		t.Fatal("passing must not detonate a mine")
	}
	g.Current = 0
	g.begin()
	g.Players[0].Hand = []string{"plan"}
	g.Players[0].Detour = 1
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	if g.Last.Trap == nil || g.Players[0].Wait != 3 || !g.clearRoad(2) {
		t.Fatal(g.Last)
	}
}
