//go:build balance

package game

import (
	"slices"
	"strings"
	"testing"
)

// Keep these diagnostics reproducible. Missing a quote for lack of cash is
// different from a player deliberately skipping an affordable purchase.
func TestCashBalance(t *testing.T) {
	for _, aggressive := range []bool{false, true} {
		name := "常规"
		if aggressive {
			name = "逢地必买"
		}
		t.Run(name, func(t *testing.T) { sampleLiquidity(t, aggressive) })
	}
}

func sampleLiquidity(t *testing.T, aggressive bool) {
	const games = 100
	type sample struct {
		cash                       []int
		buy, missed, low, forced   int
		large, missedLarge, repeat int
	}
	for seats := 2; seats <= 4; seats++ {
		var data [3]sample
		out := 0
		for seed := 1; seed <= games; seed++ {
			lastMiss := make([]bool, seats)
			g := New([]string{"甲", "乙", "丙", "丁"}[:seats], 60, int64(seed*131))
			for n := 0; g.Phase != "done"; n++ {
				if n > 12*60*seats {
					t.Fatalf("stalled %d %d", seats, seed)
				}
				d := &data[(g.Round-1)/20]
				who, serial, start := g.Current, g.Serial, len(g.Log)
				a := g.BotAction()
				cash := g.Players[who].Cash
				if g.Phase == "buy" {
					d.buy++
					lastMiss[who] = false
					if g.site(g.Players[who].Pos).Kind == "large" {
						d.large++
					}
				}
				if aggressive && (g.Phase == "buy" || g.Phase == "upgrade") && cash >= g.Cost && a.Type == "skip" {
					a = Action{Type: "accept"}
				}
				if err := g.Apply(who, a); err != nil {
					t.Fatalf("seed=%d, action=%+v, %v", seed, a, err)
				}
				if serial != g.Serial {
					d.cash = append(d.cash, cash)
					if cash < 150000 {
						d.low++
					}
				}
				for _, record := range g.Log[start:] {
					if strings.HasPrefix(record.Text, "预算不足，未能购入") {
						d.missed++
						if g.site(g.Players[who].Pos).Kind == "large" {
							d.missedLarge++
						}
						if lastMiss[who] {
							d.repeat++
						}
						lastMiss[who] = true
					}
					if strings.HasPrefix(record.Text, "按七折出售") {
						d.forced++
					}
				}
			}
			for _, p := range g.Players {
				if p.Out {
					out++
				}
			}
		}
		for period, d := range data {
			slices.Sort(d.cash)
			attempts := d.buy + d.missed
			if attempts == 0 || len(d.cash) == 0 {
				t.Fatal("no land offers or turns recorded")
			}
			t.Logf("席位 %d · 第 %d 段 · 小地不足 %.1f%% · 大地不足 %.1f%% · 连续不足占全部机会 %.1f%%", seats, period+1,
				float64(d.missed-d.missedLarge)*100/float64(max(1, attempts-d.large-d.missedLarge)),
				float64(d.missedLarge)*100/float64(max(1, d.large+d.missedLarge)), float64(d.repeat)*100/float64(attempts))
			t.Logf("%d人 %02d–%02d期 行动前现金中位数 %.1f 万，低于15万 %.1f%%，买不起 %.1f%% (%d/%d)，每百局清售 %d 次，最终出局 %d/%d 人", seats, period*20+1, (period+1)*20,
				float64(d.cash[len(d.cash)/2])/10000, float64(100*d.low)/float64(len(d.cash)),
				float64(100*d.missed)/float64(max(1, d.buy+d.missed)), d.missed, d.buy+d.missed, d.forced, out, games*seats)
		}
	}
}
