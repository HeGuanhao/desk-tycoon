//go:build balance

package game

import "testing"

// Compare seating effects at identical seeds. The distribution itself is
// diagnostic. It is not an assertion that four intelligent players will tie.
func TestSeatBalance(t *testing.T) {
	const trials = 200
	for _, draw := range []bool{false, true} {
		rules := DefaultRules()
		rules.DrawFirst = draw
		for _, rounds := range []int{20, 40, 60} {
			var wins, worth, distance, rides, hits [4]int
			events := map[string]bool{}
			for trial := 1; trial <= trials; trial++ {
				seed := int64(131 * trial)
				g := NewWithRules([]string{"甲", "乙", "丙", "丁"}, rounds, seed, rules)
				ready := [4]int{}
				for actions := 0; g.Phase != "done"; actions++ {
					if actions > rounds*4*12 {
						t.Fatalf("seed %d stalled in %s", seed, g.Phase)
					}
					who, serial := g.Current, g.Serial
					a := g.BotAction()
					if a.Type == "card" {
						if rest := RideRest[a.Card]; rest > 0 {
							if ready[who] > g.Round || g.Players[who].RideReady > g.Round {
								t.Fatalf("seed %d ride before %d", seed, ready[who])
							}
							ready[who] = g.Round + rest + 1
							rides[who]++
						}
						switch a.Card {
						case "lower", "wreck", "take":
							hits[g.Plots[a.Arg].Owner]++
						}
					}
					if err := g.Apply(who, a); err != nil {
						t.Fatalf("seed %d, action %+v: %v", seed, a, err)
					}
					if serial != g.Serial {
						distance[who] += len(g.Last.Path)
						if n := len(g.Events); n > 0 && g.Events[n-1].Serial == g.Serial {
							e := g.Events[n-1]
							events[e.ID] = true
							if e.ID == "express" && ready[who] > e.Round+1 {
								ready[who]--
							}
						}
					}
					p := g.Players[who]
					if p.Points < 0 || p.Cash < 0 || len(p.Hand) > HandLimit {
						t.Fatalf("seed %d invalid balance", seed)
					}
					for j, x := range p.Shares {
						if x < 0 || x%Lot != 0 || (p.Basis[j] == 0) != (x == 0) {
							t.Fatalf("seed %d invalid holding", seed)
						}
					}
				}
				wins[g.Ranking[0]]++
				for i, p := range g.Players {
					worth[i] += p.Worth
				}
			}
			for i := range distance {
				distance[i] /= trials
				worth[i] /= trials
			}
			t.Logf("抽先手=%t %d期 %d局 胜场=%v 平均资产=%v 平均步数=%v 载具次数=%v 被攻击次数=%v 事件种类=%d",
				draw, rounds, trials, wins, worth, distance, rides, hits, len(events))
		}
	}
}
