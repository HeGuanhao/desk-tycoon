package game

import (
	"encoding/json"
	"math/rand"
	"reflect"
	"strings"
	"testing"
)

func TestWealthGoalIsTheWholeBalanceSheet(t *testing.T) {
	for _, x := range []int{-1, StartCash, StartCash + 1, MaxWealthGoal + 10000, 1, 1_234_500} {
		if (Rules{WealthGoal: x}).ValidGoal() {
			t.Fatal("rejected target accepted", x)
		}
	}
	for _, x := range []int{0, StartCash + 10000, 8_000_000, MaxWealthGoal} {
		if !(Rules{WealthGoal: x}).ValidGoal() {
			t.Fatal("valid target rejected", x)
		}
	}
	g := fresh()
	g.Rules.WealthGoal = StartCash + Salary
	p := &g.Players[0]
	owned(g, 12, 0, 1, "house")
	p.Shares[0] = Lot
	p.Basis[0] = g.Prices[0]
	p.Cash -= g.Plots[12].Value + Lot*g.Prices[0]
	p.Pos = Loop - 1
	p.Hand = []string{"plan"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 2})
	if g.Phase != "done" || g.Ranking[0] != 0 || p.Cash >= g.Rules.WealthGoal || p.Worth != g.Rules.WealthGoal || g.Round != 1 || g.Cost != 0 || g.Choice != "" || !strings.Contains(g.Log[len(g.Log)-1].Text, "达成") {
		t.Fatal(g.Phase, g.Ranking, p.Worth, p.Cash, g.Log)
	}
	if err := g.Apply(0, Action{Type: "accept"}); err == nil {
		t.Fatal("accepted purchase after victory")
	}
}

func TestGoalOnRentIsAfterParkSplit(t *testing.T) {
	for _, goal := range []int{StartCash + 60_000, StartCash + 70_000} {
		g := fresh()
		owned(g, 1, 1, 1, "house")
		owned(g, 9, 2, 3, "park")
		g.Players[1].Cash = goal - g.Plots[1].Value - g.rent(1)
		g.Players[2].Cash = StartCash - g.Plots[9].Value
		g.Rules.WealthGoal = goal
		win := goal == StartCash+60_000
		if win {
			g.Players[1].Cash += g.Plots[1].ParkFee
		}
		g.Players[0].Hand = []string{"plan"}
		check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
		if (g.Phase == "done") != win || g.Ranking[0] != 1 || g.Players[1].Worth >= goal != win || len(g.Activity[len(g.Activity)-1].ParkShares) != 1 {
			t.Fatal(win, g.Phase, g.Players[1].Worth, g.Ranking, g.Log)
		}
	}
}

func TestWealthGoalDoesNotInterruptMandatoryBill(t *testing.T) {
	g := fresh()
	g.Rules.WealthGoal = StartCash + 10_000
	owned(g, 9, 1, 1, "hotel")
	g.Players[1].Cash = 10_000
	g.Players[0].Cash = g.Rules.WealthGoal
	g.Players[0].Pos = 7
	g.Players[0].Hand = []string{"plan"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 2})
	if g.Phase != "spin" {
		t.Fatal("skipped bill", g.Phase)
	}
	check(t, g, Action{Type: "accept"})
	if g.Phase == "done" || g.Players[0].Worth >= g.Rules.WealthGoal || g.Visit.Paid != hotelRates[1] {
		t.Fatal("bill missing", g.Phase, g.Log)
	}
}

func TestPassingStartWithTakeoverCardCannotSkipRentToWin(t *testing.T) {
	g := fresh()
	// Choose an ordinary roll across the start line ending on a house.
	g.rng = rand.New(rand.NewSource(99))
	pos := 1
	g.Players[0].Pos = Loop - 5 // the first die for seed 99 is six
	g.Players[0].Hand = []string{"take", "bike", "bike", "bike", "bike", "bike"}
	g.Players[1].Cash = StartCash - g.site(pos).Price
	owned(g, pos, 1, 1, "house")
	g.Rules.WealthGoal = StartCash + Salary
	check(t, g, Action{Type: "roll"})
	if g.Phase != "take" || g.Players[0].Worth != g.Rules.WealthGoal {
		t.Fatal("premature victory", g.Phase, g.Log)
	}
	check(t, g, Action{Type: "skip"})
	if g.Phase != "roll" || g.Current != 1 || g.Players[0].Worth >= g.Rules.WealthGoal {
		t.Fatal("rent not paid", g.Phase, g.Log)
	}
}

func TestWealthGoalAfterSharedPaymentsAndDraw(t *testing.T) {
	g := fresh()
	g.Round = 10
	g.Rules.WealthGoal = StartCash + MayorCash
	g.Current = 2
	g.endTurn()
	if g.Phase != "done" || g.Round != 10 || g.Ranking[0] != 0 || g.Players[2].Cash != g.Rules.WealthGoal {
		t.Fatal("shared close not atomic", g.Round, g.Phase, g.Ranking)
	}
	g = fresh()
	g.Rules.WealthGoal = StartCash + JackpotBase
	g.Round = 15
	for n := 1; n <= Numbers; n++ {
		g.Players[1].Tickets = append(g.Players[1].Tickets, n)
	}
	g.Current = 2
	g.endTurn()
	if g.Phase != "done" || g.Round != 15 || g.Ranking[0] != 1 || len(g.Draws) != 1 || g.Draws[0].Hits[1] != 1 {
		t.Fatal("winning ticket did not end game", g.Phase, g.Ranking, g.Draws)
	}
}

func TestLongSchedulesAndDrawHistory(t *testing.T) {
	for _, rounds := range []int{45, 80, 120, 150} {
		g := fresh()
		g.Rounds = rounds
		g.Rules.WealthGoal = MaxWealthGoal
		g.Rules.Stocks = false
		g.Rules.CityNews = false
		g.clock.Due = 0
		for g.Phase != "done" {
			previous := g.Round
			g.Current = len(g.Players) - 1
			g.endTurn()
			draws := previous / DrawInterval
			if len(g.Draws) != draws || g.Phase == "done" && previous != rounds || g.Players[0].Points != 6+(previous/MayorInterval)*MayorPoints {
				t.Fatal(previous, g.Draws, g.Players[0].Points)
			}
			if previous%DrawInterval == 0 {
				d := g.Draws[draws-1]
				if d.Pool != draws*JackpotBase || d.Guarantee != d.Pool || d.Stakes != 0 || d.Number < 1 || d.Number > 99 || d.Number != g.LastDraw || d.Round != previous || !reflect.DeepEqual(*g.DrawResult, d) {
					t.Fatal("stale payout", d)
				}
			}
			if previous == 30 || previous == rounds-1 {
				data, err := json.Marshal(g.Checkpoint())
				if err != nil {
					t.Fatal(err)
				}
				var c Checkpoint
				if err = json.Unmarshal(data, &c); err != nil {
					t.Fatal(err)
				}
				saved, err := c.Restore(17)
				if err != nil {
					t.Fatal("restore", previous, rounds, err)
				}
				if !reflect.DeepEqual(saved.Draws, g.Draws) || saved.Rules != g.Rules || saved.Round != g.Round {
					t.Fatal("draws or goal lost on restore")
				}
				g = saved
			}
		}
		if g.Round != rounds || strings.Contains(g.Log[len(g.Log)-1].Text, "达成") {
			t.Fatal("unreached goal lost period limit")
		}
	}
	g := fresh()
	g.Rules.Lottery = false
	g.Round = 15
	g.closePeriod()
	if len(g.Draws) > 0 || g.DrawResult != nil {
		t.Fatal("lottery disabled")
	}
}

func TestInvalidDrawRecordsAndGoalCannotLoad(t *testing.T) {
	for _, bad := range []func(*Game){
		func(g *Game) { g.Rules.WealthGoal = StartCash },
		func(g *Game) { g.Draws[0].Number = 100 },
		func(g *Game) { g.Draws[0].Pool++ },
		func(g *Game) { g.Draws[0].Round = 16 },
		func(g *Game) { g.Draws = append(g.Draws, g.Draws[0]) },
	} {
		g := fresh()
		g.Round = 15
		g.Rounds = 120
		g.closePeriod()
		bad(g)
		if _, err := g.Checkpoint().Restore(1); err == nil {
			t.Fatal("invalid checkpoint accepted")
		}
	}
}
