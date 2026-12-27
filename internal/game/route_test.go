package game

import (
	"slices"
	"strings"
	"testing"
)

func TestFinanceCenterPaysOncePerArrival(t *testing.T) {
	for _, tt := range []struct {
		name                          string
		from, dir, steps, block, want int
	}{
		{"leave-start", 0, 1, 2, -1, 0},
		{"leave-start-reversed", 0, -1, 2, -1, 0},
		{"forward", 117, 1, 4, -1, 80_000},
		{"reverse", 2, -1, 4, -1, 50_000},
		{"forward-stop", 117, 1, 3, -1, 150_000},
		{"reverse-stop", 2, -1, 2, -1, 150_000},
		{"forward-block", 117, 1, 6, 0, 150_000},
		{"reverse-block", 2, -1, 6, 0, 150_000},
		{"before-start", 2, -1, 6, 1, 0},
		{"after-start", 2, -1, 6, 118, 50_000},
	} {
		t.Run(tt.name, func(t *testing.T) {
			g := fresh()
			p := &g.Players[0]
			if p.Pos != 0 || p.Cash != StartCash || p.Points != StartPoints {
				t.Fatal("opening position paid a salary")
			}
			p.Pos, p.Hand = tt.from, []string{"plan"}
			if tt.dir < 0 {
				p.Hand = append(p.Hand, "reverse")
				check(t, g, Action{Type: "card", Card: "reverse"})
			}
			if tt.block >= 0 {
				p.Hand = append(p.Hand, "meet")
				check(t, g, Action{Type: "card", Card: "meet", Arg: tt.block})
			}
			check(t, g, Action{Type: "card", Card: "plan", Arg: tt.steps})
			if g.Last.Salary != tt.want || p.Cash != StartCash+tt.want || g.Last.Blocked != (tt.block >= 0) {
				t.Fatal("wrong finance payment", g.Last, p.Cash)
			}
			extra := 0
			if tt.dir > 0 && tt.want > 0 {
				extra = 1
			}
			if p.Points != StartPoints+2*extra || len(p.Hand) != extra {
				t.Fatal("wrong extras", p.Points, p.Hand)
			}
			sum, receipts := 0, 0
			for _, row := range g.Log {
				if row.Source == "attendance" {
					t.Fatal("separate attendance grant", row)
				}
				if row.Source == "salary" {
					sum += row.Delta
					receipts++
					if !strings.Contains(row.Text, "财务中心") || row.Who != 0 {
						t.Fatal(row)
					}
				}
			}
			if receipts > 1 || sum != tt.want {
				t.Fatal("wrong receipt count or total", receipts, sum)
			}
			if g = continueGame(t, g); g.Last.Salary != tt.want || g.Players[0].Cash != StartCash+tt.want {
				t.Fatal("resuming changed finance settlement")
			}
		})
	}
}

func TestReverseStopsAtFirstBlockIncludingOwnerAndSigns(t *testing.T) {
	for _, owner := range []int{0, 1} {
		for _, steps := range []int{2, 6} {
			g := fresh()
			p := &g.Players[0]
			p.Pos, p.Detour, p.Hand = 34, 1, []string{"plan"}
			g.Current = owner
			g.Players[owner].Pos = 34
			g.Players[owner].Hand = append(g.Players[owner].Hand, "meet", "meet")
			for _, pos := range []int{31, 32} {
				check(t, g, Action{Type: "card", Card: "meet", Arg: pos})
			}
			g.Current = 0
			g = continueGame(t, g)
			check(t, g, Action{Type: "card", Card: "plan", Arg: steps})
			m := g.Last
			if !m.Blocked || m.Trap == nil || m.Trap.By != owner || m.Trap.Card != "meet" ||
				!slices.Equal(m.Path, []int{33, 32}) || m.Steps != -2 || m.To != 32 || g.Players[0].Detour != 0 ||
				!g.clearRoad(32) || g.Plots[32].MeetingBy != nil || g.clearRoad(31) {
				t.Fatal("incorrect reverse stop or direction", owner, steps, m)
			}
			r := g.Activity[len(g.Activity)-1]
			if !r.Blocked || r.Steps != -2 || r.Trap.By != owner {
				t.Fatal("missing reverse stop in recap", r)
			}
		}
	}
}

func TestReverseOnBranchStopsBeforeLoop(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	p.Pos, p.ReturnLeft, p.Detour, p.Hand = Hospital+1, 4, 1, []string{"meet", "plan"}
	check(t, g, Action{Type: "card", Card: "meet", Arg: Hospital + 3})
	check(t, g, Action{Type: "card", Card: "plan", Arg: 6})
	if !g.Last.Blocked || p.Pos != Hospital+3 || p.ReturnLeft != 2 || !g.clearRoad(Hospital+3) || p.Detour != 1 {
		t.Fatal(g.Last, p)
	}
}

func TestChainItemsAndOnlyOneMove(t *testing.T) {
	g := fresh()
	owned(g, 61, 1, 3, "house")
	p := &g.Players[0]
	p.Hand = []string{"pit", "lower", "lower", "meet", "car", "bike"}
	check(t, g, Action{Type: "card", Card: "pit", Arg: 3})
	check(t, g, Action{Type: "card", Card: "lower", Arg: 61})
	g = continueGame(t, g)
	check(t, g, Action{Type: "card", Card: "lower", Arg: 61})
	check(t, g, Action{Type: "card", Card: "meet", Arg: 1})
	if g.Last != nil || g.Serial != 0 || g.Phase != "roll" || g.Current != 0 || g.Plots[61].Level != 1 ||
		g.Plots[3].Hazard != "pit" || len(g.Effects) != 4 || len(g.Activity) != 4 {
		t.Fatal("lost chained item effects")
	}
	rejectProperty(t, g, Action{Type: "card", Card: "lower", Arg: 61})
	check(t, g, Action{Type: "card", Card: "car"})
	if !g.Last.Blocked || g.Last.Steps != 1 || g.Serial != 1 || g.Phase != "buy" || !g.Players[0].has("bike") {
		t.Fatal("vehicle did not consume exactly one move")
	}
	rejectProperty(t, g, Action{Type: "card", Card: "bike"}, Action{Type: "roll"})
}
