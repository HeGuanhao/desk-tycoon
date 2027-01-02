package game

import (
	"encoding/json"
	"reflect"
	"slices"
	"strings"
	"testing"
)

func TestMarketChartsVaryWithTheRoomAndResume(t *testing.T) {
	seen := make(map[string]bool)
	future := make(map[[4]int]bool)
	for seed := int64(1); seed <= 64; seed++ {
		g := New([]string{"甲", "乙"}, 150, seed)
		if g.Prices != openingPrices {
			t.Fatal("unexpected opening prices", g.Prices)
		}
		for i, h := range g.History {
			if len(h) != 12 || h[len(h)-1] != g.Prices[i] {
				t.Fatal("chart is disconnected from actual prices", h)
			}
			for j := 1; j < len(h); j++ {
				if h[j] == h[j-1] || absRate(h[j]-h[j-1])*100 > h[j-1]*PriceLimit {
					t.Fatal("invalid opening chart", h)
				}
			}
			b, _ := json.Marshal(h)
			if seen[string(b)] {
				t.Fatal("identical opening chart", seed, h)
			}
			seen[string(b)] = true
		}
		g.reprice()
		future[g.Prices] = true
		r := continueGame(t, g)
		if r.Prices != g.Prices || !reflect.DeepEqual(r.History, g.History) {
			t.Fatal("resume changed past quotes")
		}
	}
	if len(future) < 60 {
		t.Fatal("fixed first round", len(future))
	}
}

func TestVehicleCardsUsableEveryTurn(t *testing.T) {
	for _, first := range []string{"bike", "car"} {
		for _, second := range []string{"bike", "car"} {
			g := fresh()
			p := &g.Players[0]
			p.Hand = []string{first, second}
			for turn, card := range []string{first, second} {
				g.Current, g.Round, p.Pos = 0, turn+1, 10 // avoid event at 5 on this seed
				g.begin()
				check(t, g, Action{Type: "card", Card: card})
				if len(g.Last.Dice) != map[string]int{"bike": 2, "car": 3}[card] || len(p.Hand) != 1-turn {
					t.Fatalf("round %d, %s: %v / %v", g.Round, card, g.Last.Dice, p.Hand)
				}
			}
			g.Current = 0
			g.begin()
			rejectProperty(t, g, Action{Type: "card", Card: second})
		}
	}
}
func TestCarThenBikeAfterLegacySave(t *testing.T) {
	g := New([]string{"甲", "乙"}, 20, 1)
	g.Rules.DrawFirst = false
	check(t, g, Action{Type: "card", Card: "car"})
	if len(g.Last.Dice) != 3 {
		t.Fatal(g.Last)
	}
	if g.Phase == "buy" || g.Phase == "shop" || g.Phase == "lottery" || g.Phase == "supply" {
		check(t, g, Action{Type: "skip"})
	}
	if g.Current != 1 || g.Phase != "roll" {
		t.Fatal(g.Phase, g.Current)
	}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	check(t, g, Action{Type: "skip"})
	if g.Current != 0 || g.Round != 2 || g.Used {
		t.Fatal("second turn not ready", g.Current, g.Round, g.Phase)
	}
	raw, err := json.Marshal(g.Checkpoint())
	if err != nil {
		t.Fatal(err)
	}
	legacy := strings.Replace(string(raw), `"players":[{`, `"players":[{"rideReady":7,`, 1)
	if legacy == string(raw) {
		t.Fatal("missing player")
	}
	var save Checkpoint
	if err := json.Unmarshal([]byte(legacy), &save); err != nil {
		t.Fatal(err)
	}
	g, err = save.Restore(22)
	if err != nil {
		t.Fatal(err)
	}
	check(t, g, Action{Type: "card", Card: "bike"})
	if len(g.Last.Dice) != 2 || g.Last.Who != 0 {
		t.Fatal(g.Last)
	}
}

func TestVehicleIsAMoveEvenAfterUsingAnItemOrLoadingRoadNews(t *testing.T) {
	for _, card := range []string{"bike", "car"} {
		for _, prior := range []string{"", "meet", "reverse", "steal"} {
			t.Run(card+"/"+prior, func(t *testing.T) {
				g := fresh()
				g.Round = 15
				g.City = []CityStory{{ID: "walk", Round: 14, Result: "第 15 期全员停用自行车和汽车，可步行、出卡"}}
				p := &g.Players[0]
				p.Pos, p.Hand = 0, []string{card, card, "reverse"}
				if prior != "" {
					arg := 0
					if prior == "meet" {
						arg = 1
						g.Plots[1].Hazard = ""
					}
					p.Hand = append(p.Hand, prior, "reverse")
					check(t, g, Action{Type: "card", Card: prior, Arg: arg})
					check(t, g, Action{Type: "card", Card: "reverse", Arg: 1})
				}
				g = continueGame(t, g)
				rejectProperty(t, g, Action{Type: "card", Card: card, Arg: 1})
				check(t, g, Action{Type: "card", Card: card})
				if g.Serial != 1 || len(g.Last.Dice) != map[string]int{"bike": 2, "car": 3}[card] || !slices.Equal(g.Players[0].Hand, []string{card, "reverse"}) {
					t.Fatal("wrong dice, cards or move count", g.Last, g.Players[0].Hand)
				}
				if prior == "meet" && (!g.Last.Blocked || g.Last.To != 1) {
					t.Fatal("vehicle must still respect self-placed roadblocks")
				}
				if err := g.Apply(0, Action{Type: "card", Card: card}); err == nil {
					t.Fatal("second move in a turn")
				}
			})
		}
	}
}

func TestStoreCurrencyAndRestore(t *testing.T) {
	g := New([]string{"甲", "乙"}, 20, 12)
	p := &g.Players[0]
	p.Hand = nil
	p.Cash = 0
	rejectProperty(t, g, Action{Type: "shop", Card: "bike"})
	if p.Points != 6 || g.Used {
		t.Fatal(p)
	}
	p.Pos = 7
	g.land(true)
	if g.Phase != "shop" || g.Cost != 0 {
		t.Fatal("no store")
	}
	raw, _ := json.Marshal(g.Checkpoint())
	var cp Checkpoint
	if json.Unmarshal(raw, &cp) != nil {
		t.Fatal("invalid checkpoint")
	}
	restored, err := cp.Restore(1)
	if err != nil || !restored.ShopAwarded || restored.Players[0].Points != 9 {
		t.Fatal(err)
	}
	check(t, restored, Action{Type: "accept", Arg: slices.Index(restored.Offered, "wreck")})
	if restored.Players[0].Cash != 0 || restored.Players[0].Points != 0 || !restored.Players[0].has("wreck") {
		t.Fatal("incorrect store debit")
	}
	g.Rules.Damage = false
	if g.Apply(0, Action{Type: "accept", Arg: slices.Index(g.Offered, "wreck")}) == nil {
		t.Fatal("rule bypass")
	}
}
func TestNoFreeOrOverBudgetItems(t *testing.T) {
	g := NewWithRules([]string{"甲", "乙"}, 20, 1, Rules{})
	for _, k := range allCards {
		if PointPrices[k] <= 0 {
			t.Fatal(k)
		}
	}
	for _, k := range []string{"", "bad", "pit", "proof", "guard", "lower", "wreck", "car", "build"} {
		before, _ := json.Marshal(g.Checkpoint())
		if g.Apply(0, Action{Type: "shop", Card: k}) == nil {
			t.Fatal(k)
		}
		after, _ := json.Marshal(g.Checkpoint())
		if !reflect.DeepEqual(before, after) {
			t.Fatal("rejected order mutated game")
		}
	}
}
func TestEventsEligibleAndVaried(t *testing.T) {
	seen := map[string]bool{}
	for i := int64(1); i < 2400; i++ {
		g := New([]string{"甲", "乙", "丙"}, 20, i)
		g.Players[2].Out = true
		for j, id := range []int{1, 9} {
			g.Plots[id] = Plot{Owner: j, Level: 2, Building: []string{"house", "hotel"}[j]}
			g.Players[j].Hand = nil
		}
		g.revalue()
		g.event()
		g.revalue()
		seen[g.LastEvent] = true
		if g.Advisory == "" || g.Players[2].Wait > 0 || g.Players[2].Points != StartPoints || g.Players[2].Cash != StartCash {
			t.Fatal(g.LastEvent)
		}
		switch g.LastEvent {
		case "swap":
			if g.Plots[1].Owner != 1 || g.Plots[8].Owner != 0 || g.Plots[10].Owner != 0 {
				t.Fatal("swap")
			}
		case "wind":
			if g.Plots[1].Level+g.Plots[9].Level != 3 {
				t.Fatal("wind")
			}
		case "fire":
			if g.Plots[1].Level+g.Plots[9].Level != 2 {
				t.Fatal("fire")
			}
		case "audit":
			if g.Players[0].Wait+g.Players[1].Wait != 3 {
				t.Fatal("audit")
			}
		}
	}
	for _, id := range []string{"swap", "wind", "fire", "audit", "found", "dividend", "points", "dues", "renovate", "bail"} {
		if !seen[id] {
			t.Fatal("missing", id)
		}
	}
}
func TestCostBasis(t *testing.T) {
	p := Player{}
	p.adjustShares(0, 10, 80)
	p.adjustShares(0, 10, 100)
	p.adjustShares(0, -10, 120)
	if p.Basis[0] != 900 || p.Shares[0] != 10 {
		t.Fatal(p)
	}
	p.adjustShares(0, -10, 40)
	if p.Basis[0] != 0 {
		t.Fatal(p)
	}
}

func TestFirstSeatAndSave(t *testing.T) {
	for _, draw := range []bool{false, true} {
		for seats := 2; seats <= 4; seats++ {
			rules := DefaultRules()
			rules.DrawFirst = draw
			names := []string{"一", "二", "三", "四"}
			g := NewWithRules(names[:seats], 20, int64(seats), rules)
			seen := map[int]bool{}
			for round := 1; round <= 20; round++ {
				first := g.First
				expected := first
				for g.Players[expected].Out {
					expected = (expected + 1) % seats
				}
				if !draw && first != 0 || g.Round != round || expected != g.Current || (draw && g.Players[first].Out) {
					t.Fatalf("seats=%d draw=%v round=%d first=%d current=%d", seats, draw, round, first, g.Current)
				}
				seen[first] = true
				n := g.activeCount()
				done := map[int]bool{}
				for j := 0; j < n; j++ {
					if g.Round != round || done[g.Current] || g.Players[g.Current].Out {
						t.Fatal("empty or duplicate turn", round, g.Current)
					}
					done[g.Current] = true
					// A bankrupt first player remains the period boundary until closing.
					if j == 0 && round == 5 && seats > 2 {
						g.Players[first].Out = true
					}
					if j == 1 && round == 7 {
						data, err := json.Marshal(g.Checkpoint())
						if err != nil {
							t.Fatal(err)
						}
						var saved Checkpoint
						if err := json.Unmarshal(data, &saved); err != nil {
							t.Fatal(err)
						}
						restored, err := saved.Restore(77)
						if err != nil || restored.First != first || restored.Current != g.Current {
							t.Fatal("lost turn order", err)
						}
						g = restored
					}
					g.endTurn()
				}
			}
			if g.Phase != "done" || draw && seats > 2 && len(seen) < 2 {
				t.Fatal(draw, seats, seen)
			}
		}
	}
}

func TestDisabledEventFamilies(t *testing.T) {
	g := NewWithRules([]string{"甲", "乙"}, 20, 82, Rules{})
	for i := 0; i < 600; i++ {
		last := g.LastEvent
		g.Players[0].Cash = StartCash
		g.event()
		if last == g.LastEvent {
			t.Fatal("immediate duplicate", last)
		}
		switch g.LastEvent {
		case "ill", "pit", "jail", "audit", "free", "news", "downturn", "price", "overhaul", "fire", "wind", "wreck", "guard", "lower", "swap", "renovate":
			t.Fatal("ineligible event", g.LastEvent)
		}
	}
}

func TestLegacyMarketMigration(t *testing.T) {
	g := New([]string{"甲", "乙"}, 20, 10)
	g.MarketVersion = 0
	g.Players[0].Points = 0
	g.Players[0].Shares[1] = 20
	g.Phase = "shop"
	g.Players[0].Pos = 7
	g.Cost = 300
	g.Offered = []string{"car", "plan"}
	old := g.Checkpoint()
	restored, err := old.Restore(87)
	if err != nil {
		t.Fatal(err)
	}
	if restored.Players[0].Points != StartPoints+ShopBonus || restored.Players[0].Basis[1] != 20*g.Prices[1] || restored.Cost != 0 || restored.First != 0 {
		t.Fatal("incorrect migration")
	}
	check(t, restored, Action{Type: "accept"})
	if restored.Players[0].Points != StartPoints+ShopBonus-PointPrices["car"] || restored.Players[0].Cash != StartCash {
		t.Fatal("stale cash price")
	}
}

func TestMoveRetainsEventAndRoadblock(t *testing.T) {
	g := New([]string{"甲", "乙"}, 20, 90)
	var pos int
	for i, s := range Sites {
		if s.Kind == "event" {
			pos = i
			break
		}
	}
	if pos == 0 {
		t.Fatal("missing event tile")
	}
	g.Players[0].Pos = pos - 1
	g.move(1, nil)
	if g.Last.Outcome == "" {
		t.Fatal("no event on move")
	}
	outcome := g.Last.Outcome
	g.bulletin("另一条通知")
	if g.Last.Outcome != outcome {
		t.Fatal("period overwrote the event")
	}
	h := New([]string{"甲", "乙"}, 20, 90)
	h.Plots[2] = Plot{Owner: 1, Level: 1, Building: "house", Meeting: true}
	h.move(5, nil)
	if !h.Last.Blocked || len(h.Last.Path) != 2 || h.Last.To != 2 {
		t.Fatal(h.Last)
	}
}

func TestShieldBlocksOnlyOneAttack(t *testing.T) {
	g := New([]string{"甲", "乙"}, 20, 3)
	g.Plots[1] = Plot{Owner: 1, Building: "house", Level: 4, Due: 2}
	g.Players[1].Hand = []string{"guard"}
	g.damage(1, true, "突发火灾")
	if g.Plots[1].Due != 2 || g.Plots[1].Level != 4 || g.Players[1].has("guard") {
		t.Fatal("shield also cancelled a future demolition")
	}
	g.Round = 2
	g.closePeriod()
	if g.Plots[1].Due != 0 || g.Plots[1].Level != 0 || g.Plots[1].Owner != -1 {
		t.Fatal("demolition failed")
	}
}

func TestArrivalSummaryIsScopedToOneMove(t *testing.T) {
	for _, kind := range []string{"cash", "pit", "ticket", "bag", "detour"} {
		g := New([]string{"甲", "乙"}, 20, 219)
		g.Current = 1
		g.Players[1].Hand = nil
		g.Plots[1] = Plot{Owner: 0, Level: 1, Building: "house", Hazard: kind}
		g.move(1, nil)
		want := map[string]string{"cash": "+80000", "pit": "住院", "bag": "获得", "ticket": "彩票", "detour": "反向"}[kind]
		summary := g.Last.Outcome
		if !strings.Contains(summary, want) || strings.Contains(summary, "下期") || strings.Contains(summary, "收到 乙") {
			t.Fatal(kind, summary)
		}
		if kind != "pit" && !strings.Contains(summary, "租金 -") {
			t.Fatal("missing rent", summary)
		}
		if g.Round != 2 {
			t.Fatalf("unexpected round after %s: %d", kind, g.Round)
		}
	}
	g := New([]string{"甲", "乙"}, 20, 219)
	g.Plots[1] = Plot{Owner: -1, Hazard: "cash"}
	g.move(1, nil)
	if g.Phase != "buy" || g.Current != 0 || !strings.Contains(g.Last.Outcome, "+80000") {
		t.Fatal("did not keep purchase pending", g.Last, g.Phase)
	}
}

func TestShopInstantPurchaseSurvivesReconnect(t *testing.T) {
	g := fresh()
	g.move(7, nil)
	g.Players[0].Points = 24
	g.Players[0].Hand = []string{"bike"}
	buy := func(card string) Action { return Action{Type: "shop", Card: card} }
	check(t, g, buy("bike"))
	if p := g.Players[0]; p.Points != 22 || len(p.Hand) != 2 || g.Phase != "shop" || !slices.Equal(g.ShopBought, []string{"bike"}) {
		t.Fatal("not debited immediately", p)
	}
	rejectProperty(t, g, buy("bike"), buy(""), buy("unknown"), Action{Type: "shop", Card: "plan", Picks: []int{1}})
	check(t, g, Action{Type: "discard", Card: "bike"})
	g = continueGame(t, g)
	rejectProperty(t, g, buy("bike"), Action{Type: "accept", Arg: slices.Index(g.Offered, "bike")})
	check(t, g, buy("plan"))
	if g.Players[0].Points != 17 || g.Current != 0 || len(g.Activity) != 0 {
		t.Fatal("second purchase", g.Players[0], g.Activity)
	}
	g = continueGame(t, g)
	check(t, g, buy("pit"))
	p := g.Players[0]
	if p.Points != 10 || !slices.Equal(p.Hand, []string{"bike", "plan", "pit"}) || g.Current != 1 || len(g.ShopBought) != 0 || len(g.Activity) != 1 {
		t.Fatal("third purchase", p, g.Activity)
	}
	r := g.Activity[0]
	if r.Kind != "shop" || r.Spent != 14 || !slices.Equal(r.Purchases, p.Hand) {
		t.Fatal(r)
	}
	if g.Apply(0, buy("reverse")) == nil {
		t.Fatal("order after leaving")
	}
	g.move(7, nil)
	check(t, g, buy("bike"))
	check(t, g, Action{Type: "skip"})
	if g.Players[1].Points != 7 || !g.Players[1].has("bike") || g.Activity[1].Kind != "shop" || g.Activity[1].Spent != 2 {
		t.Fatal("lost order or stale mark on the next visit", g.Activity)
	}
}

func TestShopRestrictionsAndTakeover(t *testing.T) {
	g := fresh()
	g.move(7, nil)
	check(t, g, Action{Type: "shop", Card: "wreck"})
	rejectProperty(t, g, Action{Type: "shop", Card: "bike"})
	g.Players[0].Points = 30
	full := make([]string, HandLimit)
	for i := range full {
		full[i] = "bike"
	}
	g.Players[0].Hand = full
	rejectProperty(t, g, Action{Type: "shop", Card: "bike"})
	g.Players[0].Hand = nil
	g = continueGame(t, g)
	check(t, g, g.BotAction())
	r := g.Activity[0]
	if len(r.Purchases) != 3 || r.Purchases[0] != "wreck" || slices.Contains(r.Purchases[1:], "wreck") || r.Spent != 39-g.Players[0].Points {
		t.Fatal("autoplay lost prior visit", r)
	}
	g = fresh()
	g.move(7, nil)
	for _, ids := range [][]string{{"bike", "bike"}, {"bike", "plan", "car"}, {"missing"}} {
		g.ShopBought = ids
		if _, err := g.Checkpoint().Restore(1); err == nil {
			t.Fatal("invalid visit restored", ids)
		}
	}
}

func TestIndependentStockOrders(t *testing.T) {
	g := fresh()
	order := func(i, n int) Action { return Action{Type: "trade", Arg: i, Qty: n} }
	rejectProperty(t, g, order(0, 110))
	rejectProperty(t, g, order(0, 95))
	check(t, g, order(0, 100))
	g = continueGame(t, g)
	rejectProperty(t, g, order(0, -10))
	rejectProperty(t, g, order(0, 10))
	for i := 1; i < 4; i++ {
		check(t, g, order(i, 100))
	}
	if g.Players[0].Shares != [4]int{100, 100, 100, 100} || g.Players[0].Worth != 5000000 {
		t.Fatal(g.Players[0])
	}
	g.begin()
	check(t, g, order(0, -100))
	rejectProperty(t, g, order(0, 10))
	check(t, g, order(1, 20))
	g = continueGame(t, g)
	rejectProperty(t, g, order(1, -10))
	check(t, g, order(2, -80))
	if g.Players[0].Shares != [4]int{0, 120, 20, 100} {
		t.Fatal(g.Players[0])
	}
}

func TestLegacyTradeAndGoal(t *testing.T) {
	g := fresh()
	g.OpeningCash = 0
	g.Rules.WealthGoal = 4000000
	for i := range g.Players {
		g.Players[i].Cash = 3000000
	}
	g.revalue()
	check(t, g, Action{Type: "trade", Arg: 2, Qty: 30})
	g.TradedStocks = [4]bool{}
	g = continueGame(t, g)
	if g.TradedStocks != [4]bool{false, false, true, false} || g.Players[0].Worth != 3000000 {
		t.Fatal(g.TradedStocks, g.Players[0])
	}
	check(t, g, Action{Type: "trade", Arg: 0, Qty: 10})
}
