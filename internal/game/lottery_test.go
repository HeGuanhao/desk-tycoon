package game

import (
	"encoding/json"
	"math/rand"
	"reflect"
	"testing"
)

func ticketVisit(g *Game, id int) {
	g.Current = id
	g.Players[id].Pos = 18
	g.begin()
	g.land(1, true)
}
func TestStationOnlyExclusiveAtomicPicks(t *testing.T) {
	g := fresh()
	if g.Apply(0, Action{Type: "ticket", Arg: 1}) == nil {
		t.Fatal("remote order")
	}
	g.Phase = "lottery"
	if g.Apply(0, Action{Type: "accept", Picks: []int{55}}) == nil {
		t.Fatal("wrong location")
	}
	ticketVisit(g, 0)
	check(t, g, Action{Type: "accept", Picks: []int{99, 1, 51}})
	if g.Stakes != 60_000 || g.Pot != 160_000 || g.Players[0].Cash != StartCash-60_000 || g.Current != 1 {
		t.Fatal("three picks")
	}
	if g.Apply(0, Action{Type: "accept", Picks: []int{12}}) == nil {
		t.Fatal("second order")
	}
	ticketVisit(g, 1)
	before, _ := json.Marshal(g.Checkpoint())
	for _, picks := range [][]int{{}, {0}, {100}, {-1}, {1, 2}, {2, 99}, {7, 7}, {3, 4, 5, 6}} {
		if g.Apply(1, Action{Type: "accept", Picks: picks}) == nil {
			t.Fatal("invalid picks", picks)
		}
	}
	after, _ := json.Marshal(g.Checkpoint())
	if !reflect.DeepEqual(before, after) {
		t.Fatal("invalid order changed the game")
	}
	g.Players[1].Cash = 29_999
	if g.Apply(1, Action{Type: "accept", Picks: []int{11, 12}}) == nil || g.Players[1].Cash != 29_999 || len(g.Players[1].Tickets) > 0 {
		t.Fatal("insufficient cash")
	}
	check(t, g, Action{Type: "accept", Picks: []int{11}})
	ticketVisit(g, 0)
	check(t, g, Action{Type: "accept", Picks: []int{2, 4}})
	if g.Stakes != 100_000 || g.Players[0].Cash != StartCash-90_000 || len(g.Players[0].Tickets) != 5 || g.Pot != 200_000 {
		t.Fatal("visit price did not reset")
	}
	g.giftTicket()
	if g.Stakes != 100_000 || len(g.availableTickets()) != 92 {
		t.Fatal("gift must reserve a free number without contributing money")
	}
}

func TestLotteryRolloverAndWin(t *testing.T) {
	g := fresh()
	g.Rounds = 60
	ticketVisit(g, 0)
	check(t, g, Action{Type: "accept", Picks: []int{1, 2, 3}})
	g.Rules.Stocks = false
	for i := 1; i <= 30; i++ {
		g.Round = i
		for n := int64(5); ; n++ {
			g.rng = rand.New(rand.NewSource(n))
			if rand.New(rand.NewSource(n)).Intn(99)+1 > 3 {
				break
			}
		}
		g.closePeriod()
		if g.Guarantee != 100_000*(1+i/15) || g.Pot != g.Guarantee+60_000 || g.Stakes != 60_000 || !reflect.DeepEqual(g.Players[0].Tickets, []int{1, 2, 3}) {
			t.Fatal("wrong carry", i, g.Guarantee, g.Pot)
		}
		if i < 15 && g.DrawResult != nil || i >= 15 && (g.DrawResult.Round != i/15*15 || g.DrawResult.Winners != 0) {
			t.Fatal("wrong schedule", i, g.DrawResult)
		}
	}
	g.Round = 45
	g.rng = rand.New(rand.NewSource(17))
	num := rand.New(rand.NewSource(17)).Intn(Numbers) + 1
	if num <= 3 {
		t.Fatal("fixture")
	}
	ticketVisit(g, 1)
	check(t, g, Action{Type: "accept", Picks: []int{num}})
	before := g.Players[1].Cash
	g.closePeriod()
	want := DrawResult{Round: 45, Number: num, Guarantee: 300_000, Stakes: 70_000, Pool: 370_000, Winners: 1, Hits: [4]int{0, 1},
		Seats: []DrawSeat{{Tickets: []int{1, 2, 3}}, {Tickets: []int{num}}, {}},
	}
	if g.LastDraw != num || !reflect.DeepEqual(*g.DrawResult, want) || g.Players[1].Cash != before+370_000 || g.Guarantee != 100_000 || g.Pot != 100_000 || g.Stakes != 0 || len(g.availableTickets()) != 99 {
		t.Fatal("wrong settlement", num, g.LastDraw, *g.DrawResult, g.Players[1].Cash-before)
	}
}
func TestLastRoundNoExtraDraw(t *testing.T) {
	g := fresh()
	g.Round = 16
	ticketVisit(g, 0)
	if g.Phase == "lottery" || g.hasDraw() {
		t.Fatal("no scheduled draw")
	}
	g.Round = g.Rounds
	g.closePeriod()
	if g.DrawResult != nil {
		t.Fatal("forced early drawing")
	}
	g = fresh()
	g.Round, g.Rounds = 15, 15
	for i := 1; i <= Numbers; i++ {
		g.Players[1].Tickets = append(g.Players[1].Tickets, i)
	}
	g.Current = 2
	g.endTurn()
	if g.Phase != "done" || g.Ranking[0] != 1 || g.Players[1].Worth != StartCash+JackpotBase {
		t.Fatal("last drawing missed ranking")
	}
}
func TestFinancialSaveMigration(t *testing.T) {
	g := fresh()
	g.FinanceVersion = 0
	g.Pot = 2400
	g.Guarantee = 0
	g.Players[0].Cash = 11_000
	g.Players[0].Shares[0] = 10
	g.Players[0].Basis[0] = 950
	g.Players[0].Tickets = []int{3, 3}
	g.Players[1].Tickets = []int{4}
	for j := range g.Prices {
		g.Prices[j] /= 10
		for k := range g.History[j] {
			g.History[j][k] /= 10
		}
	}
	g.Players[1].Cash, g.Players[2].Cash = 12000, 12000
	restored, err := g.Checkpoint().Restore(3)
	if err != nil {
		t.Fatal(err)
	}
	p := restored.Players[0]
	if p.Cash != 1_100_000 || p.Worth != 1_200_000 || p.Basis[0] != 95000 || p.Shares[0] != 100 || p.Tickets[0] != 3 || p.Tickets[1] == 3 || g.Players[1].Tickets[0] != 4 || len(g.availableTickets()) != 96 || g.Stakes != 40_000 || g.Pot != 140_000 {
		t.Fatal("legacy migration", p, g.Pot)
	}
	if _, err := restored.Checkpoint().Restore(3); err != nil || restored.Players[0].Cash != 1_100_000 {
		t.Fatal("double migration", err)
	}
	for _, bad := range []func(*Game){
		func(g *Game) { g.Players[1].Tickets = []int{1, 1} },
		func(g *Game) { g.Players[0].Tickets = []int{2}; g.Players[2].Tickets = []int{2} },
		func(g *Game) { g.Players[1].Tickets = []int{100} },
		func(g *Game) { g.Pot++ },
	} {
		h := fresh()
		bad(h)
		if _, err := h.Checkpoint().Restore(1); err == nil {
			t.Fatal("invalid lottery state accepted")
		}
	}
}
func TestQuotesCappedEveryPeriodAndPortfolio(t *testing.T) {
	g := fresh()
	g.Players[0].Cash = 1_200_000 // 15% limit permits a total of 180,000
	g.revalue()
	for i := 0; i < 3; i++ {
		g.begin()
		check(t, g, Action{Type: "trade", Arg: 0, Qty: 50})
	}
	g.begin()
	if g.Apply(0, Action{Type: "trade", Arg: 1, Qty: 30}) == nil || g.Traded {
		t.Fatal("cross-stock limit bypass")
	}
	check(t, g, Action{Type: "trade", Arg: 1, Qty: 20})
	g.Players[0].Cash = 1
	g.begin()
	check(t, g, Action{Type: "trade", Arg: 1, Qty: -10})
	up, down := false, false
	for i := 0; i < 1000; i++ {
		old := g.Prices
		g.development = [4]int{-110, 110, -1000, 1000}
		g.reprice()
		for j, price := range g.Prices {
			change := price - old[j]
			if change == 0 || absRate(change)*100 > old[j]*3 || g.History[j][len(g.History[j])-1] != price {
				t.Fatal("invalid movement", i, j, old[j], price)
			}
			if change == old[j]*3/100 {
				up = true
			}
			if -change == old[j]*3/100 {
				down = true
			}
		}
	}
	if !up || !down {
		t.Fatal("limits never reached")
	}
}

func TestDrawSeatsSurviveRolloverAndRestore(t *testing.T) {
	g := fresh()
	g.Rounds = 80
	g.Round = 15
	g.rng = rand.New(rand.NewSource(17))
	n := rand.New(rand.NewSource(17)).Intn(Numbers) + 1
	g.Players[0].Tickets = []int{3, 1}
	g.Players[1].Tickets = []int{n}
	g.Players[1].Out = true
	g.awardTicket(2)
	gift := g.Players[2].Tickets[0]
	g.draw()
	first := g.Draws[0]
	if first.Winners != 0 || !first.Seats[1].Out || !first.validSeats(3) || first.Seats[2].Tickets[0] != gift {
		t.Fatalf("ineligible ticket or gift lost: %+v", first)
	}
	// A subsequent change to a live seat cannot alter an earlier receipt.
	g.Players[0].Tickets[0], g.Players[0].Tickets[1] = 1, 3
	if !reflect.DeepEqual(first.Seats[0].Tickets, []int{3, 1}) {
		t.Fatal("draw shares a ticket slice with a live player")
	}
	g.Round = 16
	g.clock.Due = 0
	g.Rules.CityNews = false
	data, err := json.Marshal(g.Checkpoint())
	if err != nil {
		t.Fatal(err)
	}
	var c Checkpoint
	if err := json.Unmarshal(data, &c); err != nil {
		t.Fatal(err)
	}
	saved, err := c.Restore(4)
	if err != nil || !reflect.DeepEqual(saved.Draws, g.Draws) || !reflect.DeepEqual(saved.DrawResult, &first) {
		t.Fatal("lost draw history", err)
	}
	saved.Draws[0].Seats, saved.DrawResult.Seats = nil, nil
	if _, err := saved.Checkpoint().Restore(5); err != nil {
		t.Fatal("old archives without seats must still load", err)
	}
}

func TestInvalidDrawSeats(t *testing.T) {
	for _, edit := range []func(*DrawResult){
		func(d *DrawResult) { d.Seats = d.Seats[:2] },
		func(d *DrawResult) { d.Seats[0].Tickets = []int{0} },
		func(d *DrawResult) { d.Seats[1].Tickets = []int{100} },
		func(d *DrawResult) { d.Seats[2].Tickets = []int{2} },
		func(d *DrawResult) { d.Seats[1].Out = true },
		func(d *DrawResult) { d.Hits = [4]int{1} },
		func(d *DrawResult) { d.Winners = 0 },
	} {
		g := fresh()
		g.Round = 16
		d := DrawResult{Round: 15, Number: 2, Pool: JackpotBase, Guarantee: JackpotBase, Winners: 1, Hits: [4]int{0, 1},
			Seats: []DrawSeat{{Tickets: []int{1}}, {Tickets: []int{2}}, {}},
		}
		edit(&d)
		g.Draws = []DrawResult{d}
		if _, err := g.Checkpoint().Restore(3); err == nil {
			t.Fatalf("invalid receipt accepted: %+v", d)
		}
	}
}
