package game

import (
	"encoding/json"
	"reflect"
	"testing"
)

func dropLocations(g *Game, kind string) map[int]bool {
	bags := make(map[int]bool)
	for i, b := range g.Plots {
		if b.Hazard == kind {
			bags[i] = true
		}
	}
	return bags
}

func TestFivePeriodGiftsAndThreePeriodTraffic(t *testing.T) {
	for seed := int64(0); seed < 60; seed++ {
		g := New([]string{"甲", "乙", "丙", "丁"}, 20, seed)
		g.Rules.DrawFirst = false
		bags := dropLocations(g, "bag")
		if len(bags) != 6 {
			t.Fatal("wrong opening gift count")
		}
		// Reserve player positions, a barrier and a player-placed mine.
		for id, pos := range []int{1, 2, 3, Hospital} {
			g.Players[id].Pos = pos
		}
		g.Players[3].ReturnLeft = 5
		owner := 0
		g.Plots[4].Meeting, g.Plots[4].MeetingBy = true, &owner
		g.Plots[12].Placed, g.Plots[12].Hazard = true, "pit"
		for _, i := range []int{1, 2, 3, 4} {
			g.Plots[i].Hazard = ""
		}
		bags = dropLocations(g, "bag")
		packets := dropLocations(g, "cash")
		for round := 2; round <= 16; round++ {
			if round == 6 {
				data, err := json.Marshal(g.Checkpoint())
				var cp Checkpoint
				if err != nil || json.Unmarshal(data, &cp) != nil {
					t.Fatal("save failed")
				}
				g, err = cp.Restore(seed + 1)
				if err != nil {
					t.Fatal(err)
				}
			}
			for i := 0; i < len(g.Players); i++ {
				g.endTurn()
			}
			if g.Round != round {
				t.Fatalf("period %d, want %d", g.Round, round)
			}
			current := dropLocations(g, "bag")
			if (round-1)%5 == 0 {
				if len(current) != 6 {
					t.Fatal("six gifts must return on refresh")
				}
				for pos := range current {
					if bags[pos] || pos <= 4 || pos == 12 {
						t.Fatalf("period %d gift on old or reserved cell %d", round, pos)
					}
				}
			} else if !reflect.DeepEqual(current, bags) {
				t.Fatalf("gifts changed too early at %d", round)
			}
			if !g.Plots[4].Meeting || g.Plots[12].Hazard != "pit" || !g.Plots[12].Placed {
				t.Fatal("hazard refresh disturbed a player obstacle")
			}
			now := dropLocations(g, "cash")
			if (round-1)%3 == 0 {
				if len(now) != 2 {
					t.Fatal("missing packets")
				}
				for pos := range now {
					if packets[pos] || pos <= 4 || pos == 12 || bags[pos] {
						t.Fatalf("period %d packet on old or reserved cell %d", round, pos)
					}
				}
			} else if !reflect.DeepEqual(now, packets) {
				t.Fatalf("packets changed too early at %d", round)
			}
			packets = now
			bags = current
		}
	}
}

func TestGiftRefreshRespectsOccupiedCells(t *testing.T) {
	g := fresh()
	g.Round = 6
	for i := range g.Plots {
		g.Plots[i].Meeting = true
	}
	for i := 1; i <= 4; i++ {
		g.Plots[i].Meeting = false
	}
	g.Players[0].Pos = 1
	g.Plots[2].Hazard = "bag"
	g.Plots[3].Hazard = "cash"
	g.refreshHazards()
	if !reflect.DeepEqual(dropLocations(g, "bag"), map[int]bool{4: true}) || g.Plots[3].Hazard != "cash" {
		t.Fatal("gift refresh should leave insufficient slots unfilled")
	}
}
