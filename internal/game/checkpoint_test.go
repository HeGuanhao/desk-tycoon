package game

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestRestoreEveryPhase(t *testing.T) {
	phases := map[string]bool{}
	// Exercise all human prompts and branch positions in real matches.
	for seed := int64(1); seed <= 8; seed++ {
		g := New([]string{"林", "许", "周", "陆"}, 40, seed)
		for n := 0; g.Phase != "done"; n++ {
			if n > 1500 {
				t.Fatal("match stalled")
			}
			if !phases[g.Phase] || g.Players[g.Current].Pos >= Loop || n%30 == 0 {
				raw, err := json.Marshal(g.Checkpoint())
				if err != nil {
					t.Fatal(err)
				}
				var c Checkpoint
				if err = json.Unmarshal(raw, &c); err != nil {
					t.Fatal(err)
				}
				clone, err := c.Restore(seed + int64(n))
				if err != nil {
					t.Fatalf("round %d phase %s: %v", g.Round, g.Phase, err)
				}
				after, _ := json.Marshal(clone.Checkpoint())
				if !bytes.Equal(raw, after) {
					t.Fatalf("state drift in %s", g.Phase)
				}
				phases[g.Phase] = true
			}
			if err := g.Apply(g.Current, g.BotAction()); err != nil {
				t.Fatal(err)
			}
		}
	}
	for _, p := range []string{"roll", "buy", "upgrade", "release", "shop", "lottery", "supply"} {
		if !phases[p] {
			t.Errorf("missing coverage: %s", p)
		}
	}
}
func TestCheckpointRejectsInvalidState(t *testing.T) {
	for i, damage := range []func(*Game){
		func(g *Game) { g.Players[0].Pos = -1 },
		func(g *Game) { g.Plots[3].Level = 100 },
		func(g *Game) { g.Current = 4 },
		func(g *Game) { g.Phase = "upgrade" },
		func(g *Game) { g.Players[1].Hand = []string{"missing"} },
	} {
		g := New([]string{"甲", "乙"}, 20, 91)
		damage(g)
		if _, err := g.Checkpoint().Restore(1); err == nil {
			t.Errorf("case %d restored an invalid state", i)
		}
	}
}
