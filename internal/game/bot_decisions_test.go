package game

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestBotTradesOnBasisAndReservesCash(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	g.Round = 2 // not a buying period
	p.Shares[0] = Lot
	value := g.Prices[0] * Lot
	for _, c := range []struct {
		cost, cash int
		sell       bool
	}{
		{value, 800000, false},
		{value + value/8, 800000, true},
		{value - value/8, 800000, true},
		{value, 140000, true},
	} {
		p.Basis[0], p.Cash = c.cost, c.cash
		g.revalue()
		a, ok := g.botTrade(g.botReserve())
		if ok != c.sell || ok && (a.Type != "trade" || a.Arg != 0 || a.Qty != -Lot) {
			t.Fatalf("basis=%d cash=%d: %+v", c.cost, c.cash, a)
		}
	}
	g.Round = 3
	p.Cash, p.Shares[0], p.Basis[0] = 2000000, 0, 0
	g.revalue()
	for i, price := range g.Prices {
		g.History[i] = []int{price, price}
	}
	g.History[0][0] /= 2 // price spike
	a, ok := g.botTrade(g.botReserve())
	if !ok || a.Arg == 0 || a.Qty <= 0 || a.Qty*g.Prices[a.Arg] > g.buyingPower(0) {
		t.Fatalf("unexpected order: %+v", a)
	}
	check(t, g, a)
	if next, ok := g.botTrade(g.botReserve()); !ok || next.Arg == a.Arg {
		t.Fatal("expected another ticker", next)
	}
	g.begin()
	g.Round = g.Rounds
	g.Players[0].Shares = [4]int{}
	g.revalue()
	if _, ok := g.botTrade(0); ok {
		t.Fatal("opened a last-turn position")
	}
}

func TestBotBusinessChoicesAndBasket(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	for _, c := range []struct {
		points int
		car    bool
		want   string
	}{
		{1, false, "lab"}, {10, false, "gas"}, {10, true, "hotel"},
	} {
		p.Points, p.Hand = c.points, nil
		if c.car {
			p.Hand = []string{"car"}
		}
		if got := Buildings[g.botBuilding(9)].ID; got != c.want {
			t.Errorf("points %d car %v: got %s", c.points, c.car, got)
		}
	}
	for i := 1; i <= 4; i++ {
		owned(g, i, 0, 1, "house")
	}
	if got := Buildings[g.botBuilding(9)].ID; got != "park" {
		t.Errorf("four neighbors: %s", got)
	}
	p.Pos, p.Points, p.Hand = 7, 30, nil
	g.arriveShop()
	before := p.Points
	a := g.BotAction()
	if a.Type != "accept" || len(a.Picks) != ShopLimit {
		t.Fatalf("basket %+v", a)
	}
	for slot, j := range a.Picks {
		if slices.Contains(a.Picks[:slot], j) {
			t.Fatal("AI should diversify when it can")
		}
		before -= PointPrices[g.Offered[j]] + slot
	}
	check(t, g, a)
	if len(p.Hand) != ShopLimit || before != p.Points || p.Points < 0 {
		t.Fatalf("paid basket: %+v", p)
	}
}

func TestBotPlansOnlyReachableSquaresAfterPlayingCard(t *testing.T) {
	g := fresh()
	owned(g, 9, 1, 3, "hotel")
	p := &g.Players[0]
	p.Pos, p.Hand = 4, []string{"wreck", "plan"}
	g.Plots[7].Meeting = true
	blocker := 0
	g.Plots[7].MeetingBy = &blocker
	before, _ := json.Marshal(g.Checkpoint())
	first := g.BotAction()
	after, _ := json.Marshal(g.Checkpoint())
	if string(before) != string(after) || first.Card != "wreck" || first.Arg != 9 {
		t.Fatal("planning committed an action or chose wrong title", first)
	}
	check(t, g, first)
	second := g.BotAction()
	if second.Card != "plan" || second.Arg < 1 || second.Arg > 3 || !g.Used || g.Current != 0 {
		t.Fatalf("planned past roadblock, or passed up the chance to plan: %+v", second)
	}
	check(t, g, second)
	if p.Pos != 4+second.Arg || p.Wait != 0 {
		t.Fatal("the plan differed from the actual route", p.Pos, p.Wait)
	}
}

func TestBotAvoidsUnproductiveTakeovers(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	p.Cash = 2000000
	owned(g, 1, 1, 1, "house")
	g.Cost = g.takeoverCost(1)
	if g.botAcquire(1, 110000) {
		t.Fatal("overpaid for a lone, low-rent title")
	}
	owned(g, 2, 0, 2, "house")
	if !g.botAcquire(1, 110000) {
		t.Fatal("missed the street bonus")
	}
	owned(g, 9, 1, 3, "hotel")
	g.Cost = g.takeoverCost(9)
	if !g.botAcquire(9, 110000) {
		t.Fatal("ignored high rent hotel")
	}
	p.Cash = g.Cost + 10000
	if g.botAcquire(9, 110000) {
		t.Fatal("spent operating reserves")
	}
}

func TestBotKeepsCashForReachableLandWhenChaining(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	p.Pos, p.Detour, p.Hand = 19, 1, []string{"bike", "build", "build"}
	owned(g, 61, 0, 1, "house")
	price := g.ask(9)
	if g.botReserve() != price {
		t.Fatal("ignored large property within bicycle range")
	}
	p.Hand = []string{"build", "build"}
	if g.botReserve() >= price {
		t.Fatal("reserved cash for an unreachable plot")
	}
	p.Hand = append(p.Hand, "car")
	g.Plots[11].Meeting = true
	if g.botReserve() >= price {
		t.Fatal("looked past a roadblock")
	}
}

func TestBotReservesCashOnLandingWithoutRestrictingHumans(t *testing.T) {
	g := fresh()
	owned(g, 1, 0, 1, "house")
	g.move(1, nil)
	if g.Phase != "upgrade" {
		t.Fatalf("unexpected landing %s", g.Phase)
	}
	p := &g.Players[0]
	p.Cash = g.Cost + 160_000
	if a := g.BotAction(); a.Type != "accept" {
		t.Fatalf("enough cash to upgrade: %+v", a)
	}
	p.Cash = g.Cost + 30_000
	if a := g.BotAction(); a.Type != "skip" {
		t.Fatalf("spent reserves on another floor: %+v", a)
	}
	check(t, g, Action{Type: "accept"})
	if p.Cash != 30_000 || g.Plots[1].Level != 2 {
		t.Fatal("bot policy interfered with manual upgrade")
	}
}
