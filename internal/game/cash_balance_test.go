//go:build balance

package game

import (
	"os"
	"slices"
	"strconv"
	"strings"
	"testing"
)

// Sample every seat's cash at the first action of each period. Compare
// actual offers separately, so a voluntary skip is never a cash shortage.
func TestCashBalance(t *testing.T) {
	games, _ := strconv.Atoi(os.Getenv("LIQUIDITY_GAMES"))
	if games <= 0 {
		games = 100
	}
	type window struct {
		cash                                             []int
		offers, missed, bought, upgraded, large, bigMiss int
		available, stuck, longest, forced, closed        int
		takes, takeCost                                  int
	}
	totalOffers, totalMissed := 0, 0
	for _, aggressive := range []bool{false, true} {
		for seats := 2; seats <= 4; seats++ {
			var periods [5]window
			out, short := 0, 0
			for trial := 1; trial <= games; trial++ {
				g := New([]string{"甲", "乙", "丙", "丁"}[:seats], 150, int64(trial*131))
				last, consecutive := 0, 0
				for step := 0; g.Phase != "done"; step++ {
					if step > 150*seats*12 {
						t.Fatal("stalled", trial, g.Round, g.Phase)
					}
					w := &periods[(g.Round-1)/30]
					if last != g.Round {
						last = g.Round
						best, cheapest := 0, 0
						for _, p := range g.Players {
							if !p.Out {
								w.cash = append(w.cash, p.Cash)
								best = max(best, p.Cash)
							}
						}
						for i, b := range g.Plots {
							if b.Owner == -1 && Sites[i].Land() && canonical(i) && (cheapest == 0 || g.ask(i) < cheapest) {
								cheapest = g.ask(i)
							}
						}
						if cheapest > 0 {
							w.available++
						} else {
							w.closed++
						}
						if best < cheapest {
							consecutive++
							w.stuck++
							w.longest = max(w.longest, consecutive)
						} else {
							consecutive = 0
						}
					}
					phase, who, start := g.Phase, g.Current, len(g.Log)
					a := g.BotAction()
					if phase == "buy" && a.Card != "steal" {
						w.offers++
						if g.site(g.Players[who].Pos).Kind == "large" {
							w.large++
						}
					}
					if aggressive && (phase == "buy" || phase == "upgrade") && a.Type == "skip" && g.Players[who].Cash >= g.Cost {
						a = Action{Type: "accept"}
					}
					if phase == "take" && a.Card == "take" {
						w.takes++
						w.takeCost += g.Cost
					}
					if phase == "buy" && a.Type == "accept" {
						w.bought++
					}
					if phase == "upgrade" && a.Type == "accept" || a.Card == "build" {
						w.upgraded++
					}
					if err := g.Apply(who, a); err != nil {
						t.Fatal(err, trial, g.Round, a)
					}
					for _, r := range g.Log[start:] {
						switch {
						case strings.HasPrefix(r.Text, "预算不足，未能购入"):
							w.offers++
							w.missed++
							if g.site(g.Players[who].Pos).Kind == "large" {
								w.large++
								w.bigMiss++
							}
						case strings.Contains(r.Text, "周转补贴"), strings.Contains(r.Text, "下期经营预算"):
							t.Fatalf("unexpected automatic stipend: %+v", r)
						case strings.HasPrefix(r.Text, "抵债按半价出售"):
							w.forced++
						}
					}
				}
				for _, p := range g.Players {
					if p.Out {
						out++
					}
				}
				if g.Round < 150 {
					short++
				}
			}
			t.Logf("agg=%t seats=%d games=%d early=%d out=%d", aggressive, seats, games, short, out)
			last := periods[len(periods)-1]
			totalOffers += last.offers
			totalMissed += last.missed
			for i, w := range periods {
				slices.Sort(w.cash)
				if len(w.cash) == 0 {
					t.Fatal("no samples")
				}
				t.Logf("%d-%d cashP10/P50=%.1f/%.1f miss=%.2f%% (%d/%d) large=%.2f%% bought=%.2f upgrades=%.2f stuck=%d/%d longest=%d noSupply=%d forced=%d takes=%d takeCost=%d",
					i*30+1, (i+1)*30, float64(w.cash[len(w.cash)/10])/10000, float64(w.cash[len(w.cash)/2])/10000,
					100*float64(w.missed)/float64(max(1, w.offers)), w.missed, w.offers, 100*float64(w.bigMiss)/float64(max(1, w.large)),
					float64(w.bought)/float64(seats*games), float64(w.upgraded)/float64(seats*games), w.stuck, w.available, w.longest, w.closed,
					w.forced, w.takes, w.takeCost)
			}
		}
	}
	t.Logf("121–150 期购地现金不足 %.2f%% (%d/%d)", float64(100*totalMissed)/float64(max(1, totalOffers)), totalMissed, totalOffers)
}
