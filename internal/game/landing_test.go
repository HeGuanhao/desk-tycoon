package game

import (
	"slices"
	"strings"
	"testing"
)

func TestGateActivatesOnLandingIncludingEarlyRoadblock(t *testing.T) {
	for _, gate := range []struct {
		at, dest int
		kind     string
	}{{89, Jail, "jail"}, {6, Hospital, "hospital"}} {
		for _, dir := range []int{1, -1} {
			for _, tc := range []struct {
				steps                   int
				block, shield, punished bool
			}{
				{3, false, false, false}, {3, false, true, false},
				{2, false, false, true}, {2, false, true, false},
				{3, true, false, true}, {3, true, true, false},
				{2, true, false, true}, {2, true, true, false},
			} {
				for _, planned := range []bool{false, true} {
					g := fresh()
					p := &g.Players[0]
					p.Pos = gate.at - 2*dir
					if dir < 0 {
						p.Detour = 1
					}
					if tc.shield {
						p.Hand = []string{"proof"}
					}
					if tc.block {
						by := 1
						g.Plots[gate.at].Meeting, g.Plots[gate.at].MeetingBy = true, &by
					}
					steps := tc.steps
					// A reverse trip past the hospital would otherwise land on
					// a random event which can itself send the mover to hospital.
					if gate.dest == Hospital && dir < 0 && !tc.block && steps > 2 {
						steps++
					}
					if planned {
						p.Hand = append(p.Hand, "plan")
						check(t, g, Action{Type: "card", Card: "plan", Arg: steps})
					} else {
						g.move(steps, []int{steps})
					}
					m := g.Last
					want := gate.at
					if !tc.block {
						want += (steps - 2) * dir
					}
					if m.To != want || m.Blocked != tc.block || g.Plots[gate.at].Meeting || !slices.Contains(m.Path, gate.at) {
						t.Fatalf("incorrect path: %+v", m)
					}
					if tc.punished {
						if p.Status != gate.kind || p.Pos != gate.dest || p.Wait != 3 || p.ReturnLeft != 5 {
							t.Fatalf("missing detention: %+v", p)
						}
					} else if p.Status != "" || p.Wait != 0 || p.Pos != want || p.ReturnLeft != 0 || p.has("proof") != (tc.shield && !tc.block && tc.steps != 2) {
						t.Fatalf("unexpected detention or proof consumed: gate=%s dir=%d tc=%+v player=%+v", gate.kind, dir, tc, p)
					}
					if tc.block && tc.steps > 2 && !strings.Contains(m.Outcome, "路障截停在") {
						t.Fatalf("missing outcome: %+v", m)
					}
				}
			}
		}
	}
}

func TestOwnBlockStopsVehicleAndActivatesGate(t *testing.T) {
	for _, dice := range [][]int{{3, 4}, {5, 2, 1}} {
		g := fresh()
		owner := 0
		g.Plots[89].Meeting, g.Plots[89].MeetingBy = true, &owner
		n := 0
		for _, v := range dice {
			n += v
		}
		// Avoid the random event beyond the gate.
		g.Players[0].Pos = 90 - n
		g.move(n, dice)
		if !g.Last.Blocked || g.Last.To != 89 || g.Players[0].Pos != Jail || g.Players[0].Wait != 3 || g.Plots[89].Meeting {
			t.Fatalf("own block must stop the vehicle and trigger the gate: %+v", g.Last)
		}
	}
}
