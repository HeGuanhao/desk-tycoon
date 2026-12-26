//go:build balance

package game

import (
	"strings"
	"testing"
)

// Seeded diagnostics. Count confirmed effects, including passive cards, rather
// than equating a shop purchase with use. No assumptions about which team wins.
func TestBotDecisions(t *testing.T) {
	const games = 120
	bought, used, held := map[string]int{}, map[string]int{}, map[string]int{}
	buys, sells := [4]int{}, [4]int{}
	var decisions, missed, offers, left, profits, losses, turnover, sameTurn, guards, cashPoor, seatsOut, upgrades, passes int
	capital, revenue, visits, peak := map[string]int64{}, map[string]int64{}, map[string]int{}, map[string]int{}
	var lastWorth, lastCash, poorest, richest, selloffs, endPlayers int64
	var subsidies int64
	var peakHouse, peakLodge, points, spent, labPoints, garageLoss, deliveries int
	var baskets [ShopLimit + 1]int
	large := map[string]int{}
	var tradeRevenue, stockProfit int64
	var forced, tripped, landed int
	for trial := 1; trial <= games; trial++ {
		g := New([]string{"甲", "乙", "丙", "丁"}, 120, int64(trial*131))
		var last, lastRound, receipt int
		for step := 0; g.Phase != "done"; step++ {
			if step > 6000 {
				t.Fatal("bot stalled", trial, step)
			}
			if lastRound != g.Round {
				lastRound = g.Round
				if g.Round < g.Rounds {
					for i := range g.Players {
						_, extra := g.operatingBudget(i)
						subsidies += int64(extra)
					}
				}
				for i, b := range g.Plots {
					if canonical(i) && b.Owner >= 0 {
						capital[b.Building] += int64(g.value(i))
						if b.Building == "house" {
							peakHouse = max(peakHouse, b.Rent)
						}
					}
				}
			}
			p := &g.Players[g.Current]
			a := g.BotAction()
			if g.Phase == "buy" {
				offers++
			}
			if g.Phase == "take" {
				passes++
			}
			if g.Phase == "roll" && g.Used && p.has("plan") && a.Card == "plan" {
				sameTurn++
			}
			if a.Type == "defend" {
				guards++
			}
			if g.Phase == "upgrade" && a.Type == "accept" {
				upgrades++
			}
			if a.Type == "trade" {
				j := a.Arg
				if a.Qty > 0 {
					buys[j]++
				} else {
					sells[j]++
					if g.Prices[j]*p.Shares[j] > p.Basis[j] {
						profits++
					} else if g.Prices[j]*p.Shares[j] < p.Basis[j] {
						losses++
					}
				}
				turnover += absRate(a.Qty) * g.Prices[j]
			}
			if g.Phase == "shop" && a.Type == "accept" {
				picks := a.Picks
				if picks == nil {
					picks = []int{a.Arg}
				}
				baskets[len(picks)]++
				for slot, j := range picks {
					k := g.Offered[j]
					bought[k]++
					spent += PointPrices[k] + slot
				}
			}
			if g.Phase == "buy" && a.Type == "accept" && Sites[p.Pos].Kind == "large" {
				large[Buildings[a.Arg].ID]++
			}
			if a.Type == "trade" {
				tradeRevenue -= int64(a.Qty * g.Prices[a.Arg])
			}
			begin := len(g.Log)
			if err := g.Apply(g.Current, a); err != nil {
				t.Fatal(trial, g.Round, g.Phase, a, err)
			}
			decisions++
			if n := len(g.Activity); n > 0 && g.Activity[n-1].ID > receipt {
				r := g.Activity[n-1]
				receipt = r.ID
				if r.Turn {
					landed++
				}
				if r.Kind == "take" {
					forced++
				}
				if r.Trap != nil {
					tripped++
				}
				kind := r.Kind
				if kind == "rent" {
					kind = "house"
				}
				if kind == "house" || kind == "hotel" || kind == "gas" {
					revenue[kind] += int64(r.Paid)
					visits[kind]++
					peak[kind] = max(peak[kind], r.Paid)
					if kind == "hotel" {
						peakLodge = max(peakLodge, r.Paid*r.StayDays)
					}
				}
				for _, day := range r.StaySteps {
					revenue["hotel"] += int64(day.Paid)
				}
			}
			for _, e := range g.Effects {
				if e.ID > last {
					used[e.Card]++
					for _, o := range e.Output {
						labPoints += o.Points
						deliveries += o.Cars + o.Bikes
						garageLoss += o.Full
					}
					last = e.ID
				}
			}
			for _, e := range g.Log[begin:] {
				if strings.HasPrefix(e.Text, "按七折出售") {
					selloffs++
				}
				if strings.HasPrefix(e.Text, "预算不足，未能购入") {
					missed++
				}
			}
		}
		lo, hi := g.Players[0].Worth, 0
		for _, p := range g.Players {
			lo, hi = min(lo, p.Worth), max(hi, p.Worth)
			points += p.Points
			for j, n := range p.Shares {
				stockProfit += int64(n * g.Prices[j])
			}
			lastCash += int64(p.Cash)
			lastWorth += int64(p.Worth)
			endPlayers++
			if p.Out {
				seatsOut++
			}
			if p.Cash < 150000 {
				cashPoor++
			}
			for _, id := range p.Hand {
				held[id]++
				left++
			}
		}
		poorest += int64(lo)
		richest += int64(hi)
	}
	t.Logf("Mean cash %d, mean net %d, mean first %d last %d, liquidated %d, max house quoted %d, max booked hotel %d", lastCash/endPlayers, lastWorth/endPlayers, richest/games, poorest/games, selloffs, peakHouse, peakLodge)
	t.Logf("Residential allowance %d, gross with rent/round per million %d", subsidies, (revenue["house"]+subsidies)*1000000/max(1, capital["house"]))
	for _, k := range []string{"house", "hotel", "gas"} {
		t.Logf("%s paid visits %d, paid %d, peak %d, per contact %d, per round per million invested %d", k, visits[k], revenue[k], peak[k], revenue[k]/int64(max(1, visits[k])), revenue[k]*1000000/max(1, capital[k]))
	}
	t.Logf("%d games, %d actions. Buy/sell orders %v / %v, profitable/losing sales %d/%d, turnover %d", games, decisions, buys, sells, profits, losses, turnover)
	t.Logf("budget misses: %d of %d, insolvent %d, <150k cash %d, upgrades %d, takeover opportunities %d, legacy appeals %d, planned after ability %d, left %d", missed, offers+missed, seatsOut, cashPoor, upgrades, passes, guards, sameTurn, left)
	t.Logf("Large choices %v, baskets %v, mean points held %.1f, spent %.1f, produced %d points, %d/%d vehicles overflowed, net stocks/player %d, forced buyouts %d, traps %d of %d", large, baskets, float64(points)/float64(endPlayers), float64(spent)/float64(endPlayers), labPoints, garageLoss, deliveries, (tradeRevenue+stockProfit)/endPlayers, forced, tripped, landed)
	if profits == 0 || losses == 0 || baskets[ShopLimit] == 0 {
		t.Errorf("expected two-sided trading and full baskets, got %d profitable/%d losing sales, baskets %v", profits, losses, baskets)
	}
	for i := range buys {
		if buys[i] == 0 || sells[i] == 0 {
			t.Errorf("stock %d never traded in both directions", i)
		}
	}
	for _, c := range allCards {
		if used[c] == 0 {
			t.Errorf("bots never used %s across %d seeded games", c, games)
		}
		t.Logf("%s (%s) bought %d, used %d, left %d", Tools[c].Name, c, bought[c], used[c], held[c])
	}
}
