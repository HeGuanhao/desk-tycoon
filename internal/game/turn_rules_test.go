package game

import (
	"slices"
	"strings"
	"testing"
)

func TestCombinedIncomeReceipts(t *testing.T) {
	g := fresh()
	owned(g, 1, 0, 5, "house")
	g.Players[0].Pos = Loop - 1
	g.Players[0].Hand = []string{"plan"}
	g.Plots[1].Hazard = "cash"
	check(t, g, Action{Type: "card", Card: "plan", Arg: 2})

	want := map[string]int{"salary": Salary, "packet": 80_000, "inspection": InspectionBonus}
	if got := g.Players[0].Cash; got != StartCash+Salary+80_000+InspectionBonus {
		t.Fatalf("cash after simultaneous payments = %d", got)
	}
	for _, result := range g.Activity {
		for _, r := range result.Notes {
			if r.Source == "" {
				continue
			}
			if amount, ok := want[r.Source]; !ok || r.Delta != amount || r.Who != 0 || (r.Source == "inspection" && r.Plot != 1) {
				t.Fatalf("unexpected or duplicate receipt: %+v", r)
			}
			delete(want, r.Source)
		}
	}
	if len(want) > 0 {
		t.Fatalf("missing receipts: %v", want)
	}
}

func TestPlacementUsesPhysicalSquares(t *testing.T) {
	for _, card := range []string{"meet", "pit"} {
		for _, reverse := range []int{0, 1} {
			for _, start := range []int{0, 4, 6, 9, 102, 106, 119} {
				for d := -7; d <= 7; d++ {
					g := fresh()
					p := &g.Players[0]
					p.Pos, p.Detour, p.Hand = start, reverse, []string{card}
					dir := 1 - 2*reverse
					target := (start + d*dir + Loop) % Loop
					a := Action{Type: "card", Card: card, Arg: target}
					if d == 0 || d == 7 || d == -7 {
						rejectProperty(t, g, a)
						continue
					}
					check(t, g, a)
					b := g.Plots[target]
					if len(p.Hand) != 0 || !g.Used || g.Current != 0 || g.Phase != "roll" || len(g.Effects) != 1 || g.Effects[0].Card != card || g.Activity[0].Pos != target || (card == "meet") != b.Meeting || (card == "pit") != b.Placed {
						t.Fatal(card, start, d, b)
					}
					if (d > 0) != strings.Contains(g.Effects[0].Text, "前方") {
						t.Fatal(d, g.Effects)
					}
					for i, q := range g.Plots {
						if i != target && (q.Meeting || q.Placed) {
							t.Fatal("wrong road cell", target, i)
						}
					}
				}
			}
		}
	}
}
func TestBarrierOwnershipAndPlannedMove(t *testing.T) {
	g := fresh()
	owned(g, 9, 1, 1, "park")
	g.Players[0].Pos = 6
	g.Players[0].Hand = []string{"meet", "plan", "bike", "plan"}
	g.Plots[7].Hazard = "bag"
	rejectProperty(t, g, Action{Type: "card", Card: "meet", Arg: 7})
	g.Plots[7].Hazard = ""
	check(t, g, Action{Type: "card", Card: "meet", Arg: 10})
	g = continueGame(t, g)
	bike := continueGame(t, g)
	check(t, bike, Action{Type: "card", Card: "bike"})
	if len(bike.Last.Dice) != 2 || bike.Players[0].has("bike") {
		t.Fatal("roadblock placement disabled the bicycle")
	}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 5})
	if !g.Last.Blocked || g.Last.To != 10 || g.Plots[10].Meeting || g.Serial != 1 || g.Last.Trap == nil || g.Last.Trap.By != 0 {
		t.Fatal(g.Last)
	}
	if g.Current == 0 && g.Phase != "roll" {
		check(t, g, Action{Type: "skip"})
	}
	if g.Apply(0, Action{Type: "card", Card: "plan", Arg: 1}) == nil {
		t.Fatal("extra move")
	}
	g.Players[1].Pos = 6
	g.move(6, nil)
	if g.Last.Blocked || g.Last.To != 12 || g.Plots[10].Meeting || g.Plots[9].Level != 1 {
		t.Fatal("barrier must not stop the next player twice")
	}
}

func TestLaneObstaclesAndLegacyEstate(t *testing.T) {
	for _, card := range []string{"pit", "meet"} {
		g := fresh()
		p := &g.Players[0]
		p.Pos, p.ReturnLeft, p.Hand = Hospital+2, 3, []string{card}
		rejectProperty(t, g, Action{Type: "card", Card: card, Arg: Hospital}, Action{Type: "card", Card: card, Arg: HospitalExit + 4})
		check(t, g, Action{Type: "card", Card: card, Arg: Hospital + 3})
		g = continueGame(t, g)
		g.Current = 1
		g.begin()
		g.Players[1].Pos, g.Players[1].ReturnLeft = Hospital, 5
		if card == "pit" {
			g.move(3, nil)
			if g.Players[1].Wait != 3 || g.Players[1].Pos != Hospital {
				t.Fatal("mine did not trigger")
			}
		} else {
			g.move(6, nil)
			if g.Last.To != Hospital+3 || !g.Last.Blocked {
				t.Fatal(g.Last)
			}
		}
		if len(g.ReturnRoad) != 0 {
			t.Fatal(g.ReturnRoad)
		}
	}
	g := fresh()
	g.LandVersion = 0
	owned(g, 9, 1, 2, "hotel")
	for _, i := range []int{8, 9, 10} {
		g.Plots[i].Meeting = true
	}
	h := continueGame(t, g)
	if h.Plots[8].Meeting || h.Plots[10].Meeting || !h.Plots[9].blocks() {
		t.Fatal("old mirrored blocks")
	}
	h.Current = 1
	h.Players[1].Pos = 7
	h.move(4, nil)
	if !h.Last.Blocked || h.Last.To != 9 || h.Last.Trap == nil || h.Last.Trap.By != 1 || h.Plots[9].blocks() {
		t.Fatal("legacy block must also stop its landlord", h.Last)
	}
	if h.Plots[10].Value != 375000 || h.Plots[9].UpgradeCost != 75000 {
		t.Fatal("repriced an old room", h.Plots[9])
	}
}
func TestAlternatingActionsAcrossRounds(t *testing.T) {
	if DefaultRules().DrawFirst {
		t.Fatal("default order should be stable")
	}
	for _, draw := range []bool{false, true} {
		for n := 2; n <= 4; n++ {
			g := New([]string{"a", "b", "c", "d"}[:n], 60, int64(n))
			g.Rules.DrawFirst = draw
			prev := -1
			for round := 1; round <= 60; round++ {
				seen := map[int]bool{}
				for i := 0; i < n; i++ {
					if g.Round != round || seen[g.Current] || prev == g.Current || (!draw && g.Current != i) {
						t.Fatalf("round=%d n=%d previous=%d current=%d", round, n, prev, g.Current)
					}
					seen[g.Current], prev = true, g.Current
					g.endTurn()
				}
			}
			if g.Phase != "done" {
				t.Fatal("not done")
			}
		}
	}
}

func TestCommercialPricesAndLegacySaves(t *testing.T) {
	g := fresh()
	tiers := map[int]bool{}
	for center := range corners {
		lot := g.site(center)
		tiers[lot.Price] = true
		for i := center - 1; i <= center+1; i++ {
			if g.site(i).Price != lot.Price || g.site(i).Anchor != center || g.improvementCost(i) != lot.Price*80/100 {
				t.Fatalf("price differs on %s at %d", lot.Name, i)
			}
		}
	}
	for _, price := range []int{360000, 384000, 408000, 432000} {
		if !tiers[price] {
			t.Fatalf("missing tier %d", price)
		}
	}
	g.LandVersion = 1
	for center, lot := range corners {
		if g.site(center).Price != lot.previousPrice || g.improvementCost(center) != lot.previousPrice*2/5 {
			t.Fatalf("legacy v1 price changed for %d", center)
		}
	}
	g.LandVersion = 0
	for center := range corners {
		base := 280000 + (center/5%5)*20000
		if g.site(center).Price != base || g.improvementCost(center) != base/4 {
			t.Fatalf("legacy quote changed for %d", center)
		}
	}
}

func TestPaidUpgradeReceiptsAndPendingDecisions(t *testing.T) {
	g := fresh()
	owned(g, 108, 0, 1, "hotel")
	p := &g.Players[0]
	p.Hand = []string{"plan", "build", "build"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	if g.Phase != "buy" || !g.Used {
		t.Fatal("missing decision")
	}
	pre, price := p.Worth, g.Cost
	fee := g.improvementCost(108)
	check(t, g, Action{Type: "card", Card: "build", Arg: 107})
	if g.Phase != "buy" || g.Current != 0 || g.Cost != price || p.Pos != 1 || p.Cash != StartCash-fee || p.Worth != pre || len(p.Hand) != 1 || !g.UpgradeUsed {
		t.Fatal("card changed move or cost")
	}
	for _, i := range []int{107, 108, 109} {
		if g.Plots[i].Level != 2 || g.Plots[i].Rent != hotelRates[2] || g.Plots[i].UpgradeCost != fee {
			t.Fatal(i, g.Plots[i])
		}
	}
	g = continueGame(t, g)
	check(t, g, Action{Type: "card", Card: "build", Arg: 109})
	if g.Plots[108].Level != 3 || g.Phase != "buy" || len(g.Players[0].Hand) != 0 {
		t.Fatal("second upgrade lost the pending purchase")
	}
	g = continueGame(t, g)
	rejectProperty(t, g, Action{Type: "card", Card: "build", Arg: 108})
	check(t, g, Action{Type: "accept"})
	if len(g.Activity) != 3 || g.Activity[0].Cash[0] != -fee || g.Activity[1].Cash[0] != -fee || g.Activity[2].Cash[0] != -price || g.Activity[2].Paid != price || g.Players[0].Worth != pre {
		t.Fatalf("charge counted twice: %+v", g.Activity)
	}
}
func TestPaidUpgradeRefusalIsAtomicAndCanStillSkip(t *testing.T) {
	g := fresh()
	owned(g, 9, 0, 2, "park")
	owned(g, 2, 1, 1, "house")
	owned(g, 3, 0, 5, "house")
	p := &g.Players[0]
	p.Hand = []string{"build"}
	p.Cash = 1
	rejectProperty(t, g, Action{Type: "card", Card: "build", Arg: 9})
	p.Cash = g.improvementCost(9)
	for _, i := range []int{-1, 1, 2, 3, 5, Hospital, 200} {
		rejectProperty(t, g, Action{Type: "card", Card: "build", Arg: i})
	}
	g.move(1, nil)
	check(t, g, Action{Type: "card", Card: "build", Arg: 9})
	g = continueGame(t, g)
	rejectProperty(t, g, Action{Type: "accept"})
	if a := g.BotAction(); a.Type != "skip" {
		t.Fatalf("takeover tried an unaffordable purchase: %+v", a)
	}
	check(t, g, Action{Type: "skip"})
	if g.Players[0].Cash != 0 || g.Plots[1].Owner != -1 || g.Current != 1 {
		t.Fatal("buy not declined cleanly")
	}
}

func TestShopVisitPriceAndRewards(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	if p.Points != 6 || PointPrices["wreck"] != 9 || len(PointPrices) != len(allCards) {
		t.Fatal("price table")
	}
	p.Hand = []string{"pass", "pass", "proof", "plan", "car", "bike"}
	p.Pos = 6
	rejectProperty(t, g, Action{Type: "shop", Card: "wreck"})
	g.move(1, nil)
	if g.Phase != "shop" || p.Points != 9 || len(p.Hand) != 6 || len(g.Offered) != len(allCards) {
		t.Fatal("no visit bonus")
	}
	index := slices.Index(g.Offered, "wreck")
	rejectProperty(t, g, Action{Type: "accept", Arg: index})
	check(t, g, Action{Type: "discard", Card: "pass"})
	g = continueGame(t, continueGame(t, g))
	if g.Players[0].Points != 9 || g.Current != 0 || g.Phase != "shop" {
		t.Fatal("visit replay")
	}
	check(t, g, Action{Type: "accept", Arg: index})
	if g.Players[0].Points != 0 || !g.Players[0].has("wreck") || g.Players[0].Cash != StartCash || g.Current != 1 {
		t.Fatal("invalid debit")
	}
	g = fresh()
	g.Players[0].Pos = 6
	g.Players[0].Points = 0
	g.move(1, nil)
	rejectProperty(t, g, Action{Type: "accept", Arg: slices.Index(g.Offered, "pit")})
	check(t, g, Action{Type: "skip"})
	if g.Players[0].Points != 3 || g.Players[0].Cash != StartCash {
		t.Fatal("skipped purchase changed money or bonus")
	}
	g = fresh()
	g.Players[0].Pos = 6
	g.move(2, nil)
	if g.Players[0].Points != 6 {
		t.Fatal("passing should pay nothing")
	}
	g = fresh()
	g.Rules.CityNews = false // measure only the ten-period operating grant
	for round := 1; round <= 20; round++ {
		g.Round = round
		g.closePeriod()
		for _, p := range g.Players {
			if p.Points != 6+(round/10)*3 {
				t.Fatal("unexpected grant", round, p.Points)
			}
		}
	}
	if len(g.Effects) != 2 || g.Effects[1].Card != "mayor" || g.Effects[0].Round != 10 {
		t.Fatal(g.Effects)
	}
}

func TestInsufficientCashNamesQuotedGap(t *testing.T) {
	g := fresh()
	g.Players[0].Cash = g.site(1).Price*13/10 - 22000
	g.Players[0].Hand = []string{"plan"}
	g.Expensive, g.Until = Sites[1].Street, g.Round
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	if g.Plots[1].Owner != -1 || g.Current != 1 || !strings.Contains(g.Last.Outcome, "现金还差 22000") {
		t.Fatalf("wrong quote or skipped the next seat: %+v", g.Last)
	}
}

func TestInspectionOnlyAtOwnMaxLevel(t *testing.T) {
	for _, b := range []string{"house", "hotel", "lab", "gas", "park"} {
		pos := 9
		if b == "house" {
			pos = 1
		}
		for _, level := range []int{1, Sites[pos].Limit()} {
			g := fresh()
			owned(g, pos, 0, level, b)
			g.Players[0].Cash = 0
			g.move(pos, nil)
			want := 0
			if level == Sites[pos].Limit() {
				want = 30_000
			}
			if g.Players[0].Cash != want || g.Current == 0 {
				t.Fatal(b, level, g.Players[0].Cash, g.Log)
			}
		}
	}
}

func TestWreckRefundUsesActualPaidCosts(t *testing.T) {
	for _, i := range []int{1, 108} {
		g := fresh()
		p := &g.Players[0]
		g.Expensive, g.Until = Sites[i].Street, 4
		p.Pos = i - 1
		g.move(1, nil)
		price := g.Cost
		check(t, g, Action{Type: "accept"})
		g.Current = 0
		g.begin()
		p.Hand = []string{"build"}
		check(t, g, Action{Type: "card", Card: "build", Arg: i})
		g.addFloor(i) // a free event does not qualify as a cash investment
		g.revalue()
		fee := g.improvementCost(i)
		if p.Cash != StartCash-price-fee || g.Plots[i].Invested != price+fee {
			t.Fatal("wrong principal")
		}
		g.Current = 1
		g.begin()
		g.Players[1].Hand = []string{"wreck"}
		before := g.Players[0].Cash
		check(t, g, Action{Type: "card", Card: "wreck", Arg: i})
		if g.Players[0].Cash-before != price+fee || g.Current != 1 || g.Phase != "roll" {
			t.Fatal("refund should settle before the throw")
		}
		g = continueGame(t, g)
		if b := g.Plots[i]; b.Owner != -1 || b.Level != 0 || b.Value != 0 || b.Entry != 0 || b.Invested != 0 || g.Players[0].Cash-before != price+fee || g.Players[0].Count != 0 {
			t.Fatal("wrong refund", i, b)
		}
		if g.Effects[len(g.Effects)-1].Card != "refund" {
			t.Fatal("refund invisible")
		}
		before = g.Players[0].Cash
		g.Round++
		g.closePeriod()
		if g.Players[0].Cash != before {
			t.Fatal("refund paid twice")
		}
	}
}
