package game

import (
	"math/rand"
	"strings"
	"testing"
)

func TestRentPausesUntilOwnerChoosesHalfPriceSale(t *testing.T) {
	g := fresh()
	owned(g, 1, 1, 4, "house")
	owned(g, 12, 0, 1, "house")
	owned(g, 9, 0, 3, "park")
	fee, value := g.rent(1), g.value(9)
	p := &g.Players[0]
	p.Cash, p.Shares[0], p.Basis[0], p.Hand = 0, Lot, Lot*g.Prices[0], []string{"build", "plan", "steal"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	if g.Phase != "debt" || p.Cash != 10000 || g.Debt.Amount != fee || g.Players[1].Cash != StartCash || g.Current != 0 || g.Plots[12].Owner != 0 {
		t.Fatal(g.Phase, g.Debt, g.Log)
	}
	rejectProperty(t, g, Action{Type: "skip"}, Action{Type: "roll"}, Action{Type: "sell", Arg: 1}, Action{Type: "sell", Arg: 10}, Action{Type: "card", Card: "build", Arg: 12}, Action{Type: "card", Card: "steal"})
	g = continueGame(t, g)
	check(t, g, Action{Type: "sell", Arg: 9})
	if g.Phase != "roll" || g.Current != 1 || g.Debt != nil || g.Players[0].Cash != 10000+value/2-fee || g.Players[1].RentEarned != fee ||
		g.Players[1].Cash != StartCash+fee || g.Plots[12].Owner != 0 || len(g.Activity) != 1 || g.Activity[0].Paid != fee || len(g.Activity[0].ParkShares) > 0 {
		t.Fatal("park sale changed the bill or forced another sale", g.Players, g.Activity)
	}
	for _, i := range []int{8, 9, 10} {
		if b := g.Plots[i]; b.Level != 0 || b.Invested != 0 || b.Entry != 0 || b.Building != "" || b.Owner != -1 || b.Value != 0 {
			t.Fatal(b)
		}
	}
	check(t, g, Action{Type: "roll"})
}

func TestSellUntilPaidOrBankrupt(t *testing.T) {
	for _, extra := range []bool{false, true} {
		g := visitService(t, "hotel", 3, 2)
		owned(g, 99, 0, 1, "house")
		if extra {
			owned(g, 47, 0, 3, "gas")
		}
		g.Players[0].Cash = 0
		g.Last.LogStart = len(g.Log)
		check(t, g, Action{Type: "accept"})
		if g.Phase != "debt" || g.Visit.Roll != 2 || g.Visit.Paid != 0 {
			t.Fatal(g.Phase, g.Visit)
		}
		g = continueGame(t, g)
		cash := g.value(99) / 2
		check(t, g, Action{Type: "sell", Arg: 99})
		if extra {
			if g.Phase != "debt" || g.Players[0].Cash != cash || g.Debt.Sold != 1 || g.Players[1].Cash != StartCash {
				t.Fatal(g.Phase, g.Players)
			}
			g = continueGame(t, g)
			cash += g.value(47) / 2
			check(t, g, g.BotAction())
		}
		want := min(cash, 2*hotelRates[3])
		if g.Current != 1 || g.Phase != "roll" || g.Debt != nil || g.Players[0].Out == extra || g.Players[0].Cash != cash-want || g.Players[1].Cash != StartCash+want ||
			g.Visit.Roll != 2 || g.Visit.Paid != want || g.Activity[0].Kind != "hotel" || g.Activity[0].Paid != want {
			t.Fatal(g.Players, g.Visit, g.Activity)
		}
	}
}

func TestLegacyHotelLaterNightDebtResumesOnce(t *testing.T) {
	g := visitService(t, "hotel", 2, 3)
	owned(g, 47, 0, 1, "lab")
	rate := hotelRates[2]
	g.Players[0].Cash = 3 * rate
	check(t, g, Action{Type: "accept"})
	g.Players[0].Stay.Prepaid = false
	g.Players[1].RentEarned = rate
	g.Players[1].Cash -= 2 * rate
	for _, i := range []int{1, 2} {
		g.Players[i].Hand = []string{"plan"}
		check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
		check(t, g, Action{Type: "skip"})
	}
	if g.Current != 0 || g.Phase != "debt" || g.Debt.Kind != "stay" || g.Debt.Night.Day != 1 || g.Players[1].RentEarned != rate {
		t.Fatal(g.Debt, g.Players)
	}
	g = continueGame(t, g)
	check(t, g, Action{Type: "sell", Arg: 47})
	r := g.Activity[len(g.Activity)-1]
	if g.Phase != "roll" || g.Current != 1 || g.Round != 2 || g.Players[1].RentEarned != 2*rate || g.Players[0].Stay.Left != 2 || len(r.StaySteps) != 1 || r.StaySteps[0].Paid != rate {
		t.Fatal(g.Players, r)
	}
}

func TestVoluntarySaleAndDebtRecovery(t *testing.T) {
	g := fresh()
	owned(g, 1, 0, 2, "house")
	value := g.value(1)
	check(t, g, Action{Type: "sell", Arg: 1})
	if g.Players[0].Cash != StartCash+value/2 || g.Plots[1].Owner != -1 || !strings.Contains(g.Log[len(g.Log)-1].Text, "主动") {
		t.Fatal(g.Log)
	}
	owned(g, 1, 1, 2, "house")
	owned(g, 2, 0, 2, "house")
	g.Players[0].Cash = 0
	g.rng = rand.New(rand.NewSource(0))
	check(t, g, Action{Type: "roll"})
	g = continueGame(t, g)
	g.Debt.To = 42
	if _, err := g.Checkpoint().Restore(100); err == nil {
		t.Fatal("accepted invalid payee")
	}
}
