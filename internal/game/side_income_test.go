//go:build balance

package game

import (
	"strings"
	"testing"
)

// Compare cash transfers and actual mark-to-market gains, without treating
// principal as profit. These are observations, not a win-rate guarantee.
func TestSideIncome(t *testing.T) {
	const trials = 160
	for _, rounds := range []int{20, 30, 40, 45, 60} {
		var realty, earned, paid, awards, equity, topWorth, fromShares, fromTickets int64
		var turns, count, hotel, fuel, tickets, parks int
		for seed := 1; seed <= trials; seed++ {
			r := DefaultRules()
			r.DrawFirst = seed%2 == 0
			g := NewWithRules([]string{"一", "二", "三", "四"}, rounds, int64(131*seed), r)
			var stocks, lottery [4]int
			for n := 0; g.Phase != "done"; n++ {
				if n > rounds*4*12 {
					t.Fatal("stalled", seed)
				}
				cmd := g.BotAction()
				if g.Phase == "spin" {
					if g.Plots[Sites[g.Players[g.Current].Pos].Anchor].Building == "hotel" {
						hotel++
					} else {
						fuel++
					}
				}
				if err := g.Apply(g.Current, cmd); err != nil {
					t.Fatal(seed, cmd, err)
				}
				for j, q := range g.Prices {
					h := g.History[j]
					limit := PriceLimit
					if g.ShockRound[j] > 0 && g.ShockRound[j] == len(h)-len(History[j]) {
						limit = ShockLimit
					}
					if q != h[len(h)-1] || q == h[len(h)-2] || absRate(q-h[len(h)-2])*100 > h[len(h)-2]*limit {
						t.Fatal("bad quote")
					}
				}
				if g.Pot != g.Stakes+g.Guarantee {
					t.Fatal("pot")
				}
			}
			for _, entry := range g.Log {
				if entry.Who < 0 {
					continue
				}
				switch {
				case strings.HasPrefix(entry.Text, "彩票开出"):
					count++
					awards += int64(entry.Delta)
					lottery[entry.Who] += entry.Delta
				case strings.HasPrefix(entry.Text, "彩票站购入"):
					tickets++
					paid -= int64(entry.Delta)
					lottery[entry.Who] += entry.Delta
				case strings.HasPrefix(entry.Text, "买入"), strings.HasPrefix(entry.Text, "卖出"), strings.HasPrefix(entry.Text, "自动卖出"):
					stocks[entry.Who] += entry.Delta
				}
			}
			for i, b := range g.Plots {
				if canonical(i) && b.Level > 0 && b.Building == "park" {
					parks++
				}
			}
			turns += g.Serial
			leader := g.Ranking[0]
			topWorth += int64(g.Players[leader].Worth)
			for i, p := range g.Players {
				realty += int64(p.Realty)
				earned += int64(p.RentEarned)
				for j, n := range p.Shares {
					stocks[i] += n * g.Prices[j]
				}
				equity += int64(absRate(stocks[i]))
			}
			for i, p := range g.Players {
				if g.Players[leader].Worth-lottery[leader] < p.Worth-lottery[i] {
					fromTickets++
					break
				}
			}
			// Recompute stock-only impact without changing play decisions.
			for i, p := range g.Players {
				if g.Players[leader].Worth-stocks[leader] < p.Worth-stocks[i] {
					fromShares++
					break
				}
			}
		}
		t.Logf("期数=%d 局=%d 步次=%d 宾馆=%d 加油=%d 期末公园=%d 到站购票=%d 中奖=%d 平均冠军资产=%d 每局总房产=%d 租金等转账=%d 票款=%d 奖金=%d 股票绝对盈亏合计=%d 仅扣除彩票净收益时首名变化=%d 仅扣除股票盈亏时首名变化=%d", rounds, trials, turns, hotel, fuel, parks, tickets, count, topWorth/trials, realty/trials, earned/trials, paid/trials, awards/trials, equity/trials, fromTickets, fromShares)
	}
}
