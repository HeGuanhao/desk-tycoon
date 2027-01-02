package game

import (
	"math/rand"
	"strings"
	"testing"
)

func TestTheftClosestAndLimitedToCash(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	p.Hand = []string{"steal", "steal", "bike"}
	g.Players[1].Pos, g.Players[2].Pos = Loop-1, 1
	owned(g, 9, 1, 3, "gas")
	owned(g, 1, 1, 3, "house")
	if g.Theft == nil || *g.Theft != (TheftOffer{Who: 1, Distance: 1, Amount: 70_000}) {
		t.Fatal(g.Theft)
	}
	use := Action{Type: "card", Card: "steal"}
	rejectProperty(t, g, Action{Type: "card", Card: "steal", Arg: 2})
	other := &g.Players[1]
	other.Cash, other.Shares[0], other.Basis[0] = 12345, Lot, g.Prices[0]
	check(t, g, use)
	if other.Out || other.Cash != 0 || other.Shares[0] != Lot || other.Count != 2 || p.Cash != StartCash+12345 || p.RentEarned != 0 ||
		g.Theft != nil || !g.Used || g.Phase != "roll" || g.Current != 0 || len(p.Hand) != 2 {
		t.Fatal("invalid transfer", g.Players)
	}
	r := g.Activity[0]
	if r.Kind != "card" || r.Other != 1 || r.Pos != Loop-1 || r.Cash != [4]int{12345, -12345, 0, 0} || g.Effects[0].Card != "steal" {
		t.Fatal(r, g.Effects)
	}
	rejectProperty(t, g, use)
	bike := continueGame(t, g)
	check(t, bike, Action{Type: "card", Card: "bike"})
	if len(bike.Last.Dice) != 2 || bike.Players[0].has("bike") {
		t.Fatal("theft disabled the bicycle")
	}
	g.begin()
	rejectProperty(t, g, use) // a nearer empty wallet cannot be skipped
	other.Out = true
	check(t, g, use)
	if g.Players[2].Cash != StartCash-50_000 {
		t.Fatal("empty portfolio")
	}
}

func TestTheftBranchDistanceAndCap(t *testing.T) {
	for _, d := range [][3]int{
		{0, Loop - 1, 1}, {4, 4, 0}, {Hospital, Hospital + 3, 3}, {Jail + 4, JailExit, 1},
		{Hospital, Jail + 4, 47}, {Hospital + 2, HospitalExit + 2, 5},
	} {
		if distanceToStop(d[0], d[1]) != d[2] || distanceToStop(d[1], d[0]) != d[2] {
			t.Fatal(d)
		}
	}
	g := fresh()
	g.Players[0].Pos = Hospital + 1
	g.Players[1].Pos = Hospital + 2
	g.Players[2].Pos = HospitalExit
	for i, s := range Sites {
		if s.Kind == "small" {
			owned(g, i, 1, 1, "house")
		}
	}
	if o := g.nearestCash(); o.Amount != 200000 || o.Who != 1 || o.Distance != 1 {
		t.Fatal(o)
	}
}

func TestStealBridgesOnlyAnAffordableShortfall(t *testing.T) {
	for _, phase := range []string{"buy", "upgrade"} {
		g := fresh()
		cost := g.ask(1)
		if phase == "upgrade" {
			owned(g, 1, 0, 1, "house")
			cost = g.improvementCost(1)
		}
		p := &g.Players[0]
		p.Hand = []string{"steal"}
		p.Cash = cost - 10_000
		g.rng = rand.New(rand.NewSource(0)) // first roll lands on 1
		check(t, g, Action{Type: "roll"})
		g = continueGame(t, g)
		if g.Phase != phase || g.Theft == nil || g.Theft.Amount != 50000 {
			t.Fatal(g.Phase, g.Theft)
		}
		rejectProperty(t, g, Action{Type: "accept"})
		check(t, g, Action{Type: "card", Card: "steal"})
		if g.Players[0].Cash != cost+40_000 || g.Phase != phase || g.Theft != nil {
			t.Fatal("lost offer", g.Players)
		}
		g = continueGame(t, g)
		check(t, g, Action{Type: "accept"})
		r := g.Activity[0]
		if g.Players[0].Cash != 40_000 || g.Plots[1].Owner != 0 || r.Paid != cost || r.Cash[0] != 50000-cost || r.Cash[1] != -50000 || r.Notes[len(r.Notes)-1].Plot != 1 {
			t.Fatal(r)
		}
	}
	g := fresh()
	g.Players[0].Cash = 0
	g.Players[0].Hand = []string{"steal"}
	g.move(1, nil)
	if g.Phase != "roll" || g.Current != 1 || !g.Players[0].has("steal") {
		t.Fatal("unfunded purchase")
	}
}

func TestStealInShopAndBothEventPaths(t *testing.T) {
	g := fresh()
	g.move(7, nil)
	check(t, g, Action{Type: "shop", Card: "steal"})
	if !g.Players[0].has("steal") || g.Players[0].Points != StartPoints+ShopBonus-6 {
		t.Fatal(g.Players[0])
	}
	g = eventScenario("steal")
	targets := g.eventTargets()
	g.resolveEvent("steal", &targets)
	if !g.Players[0].has("steal") {
		t.Fatal(g.Events)
	}
	old, other := g.Players[0].Cash, g.Players[1].Cash
	g.Serial++
	g.resolveEvent("pickpocket", &targets)
	if !g.Players[0].has("steal") || g.Used || g.Players[0].Cash-old != 70000 || other-g.Players[1].Cash != 70000 ||
		g.Events[1].Duel == nil || *g.Events[1].Duel != (Duel{Winner: 0, Loser: 1}) {
		t.Fatal(g.Players, g.Events)
	}
	g.Players[1].Cash = 0
	if g.canDraw("pickpocket", &targets) {
		t.Fatal("no cash to take")
	}
}

func TestMultipleStealsCanCoverAPurchaseAfterAnotherCard(t *testing.T) {
	for _, available := range []int{85_000, 90_000} {
		g := fresh()
		cost := g.ask(1)
		g.Players[0].Hand = []string{"pit", "plan", "steal", "steal"}
		g.Players[0].Cash = cost - 90_000
		g.Players[1].Cash = available
		check(t, g, Action{Type: "card", Card: "pit", Arg: 2})
		check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
		if available < 90_000 {
			if g.Current == 0 || len(g.Players[0].Hand) != 2 {
				t.Fatal("an empty wallet cannot cover the combined difference")
			}
			continue
		}
		for _, amount := range []int{50_000, 40_000} {
			g = continueGame(t, g)
			if g.Phase != "buy" || g.Theft == nil || g.Theft.Amount != amount {
				t.Fatal(g.Phase, g.Theft)
			}
			check(t, g, Action{Type: "card", Card: "steal"})
		}
		check(t, g, Action{Type: "accept"})
		r := g.Activity[len(g.Activity)-1]
		if g.Players[0].Cash != 0 || g.Players[1].Cash != 0 || r.Paid != cost || r.Cash[0] != 90_000-cost || g.Plots[1].Owner != 0 {
			t.Fatal("wrong combined cash impact", r)
		}
	}
}

func TestBodyguardSourcesAndAutomaticDefense(t *testing.T) {
	g := fresh()
	g.move(7, nil)
	check(t, g, Action{Type: "shop", Card: "bodyguard"})
	if g.Players[0].Points != StartPoints+ShopBonus-4 || !g.Players[0].has("bodyguard") || Tools["bodyguard"].Target != "passive" {
		t.Fatal("shop", g.Players[0])
	}

	g = eventScenario("bodyguard")
	targets := g.eventTargets()
	g.resolveEvent("bodyguard", &targets)
	if !g.Players[0].has("bodyguard") {
		t.Fatal(g.Events)
	}
	g.Players[1].Hand = []string{"bodyguard", "bodyguard"}
	before := g.Players[0].Cash
	g.Serial++
	g.resolveEvent("pickpocket", &targets)
	if g.Players[0].Cash != before || g.Players[1].Cash != StartCash || len(g.Players[1].Hand) != 1 || g.Events[1].Duel == nil || g.Events[1].Duel.Winner != 1 || !strings.Contains(g.Events[1].Result, "保镖卡") {
		t.Fatal("event defense", g.Events)
	}

	g = fresh()
	g.Players[0].Hand = []string{"steal", "steal", "steal"}
	g.Players[1].Hand = []string{"bodyguard", "bodyguard"}
	use := Action{Type: "card", Card: "steal"}
	g.Players[1].Cash = 0
	g.revalue()
	rejectProperty(t, g, use)
	g.Players[1].Cash = StartCash
	for n := 1; n >= 0; n-- {
		check(t, g, use)
		r := g.Activity[len(g.Activity)-1]
		if len(g.Players[1].Hand) != n || len(g.Players[0].Hand) != n+1 || g.Players[0].Cash != StartCash || g.Players[1].Cash != StartCash || r.Cash != [4]int{} || !strings.Contains(r.Text, "保镖卡") {
			t.Fatal("card defense", r, g.Players)
		}
		g = continueGame(t, g)
	}
	check(t, g, use)
	if g.Players[1].Cash != StartCash-50000 || g.Players[0].Cash != StartCash+50000 {
		t.Fatal("protection lingered")
	}
}

func TestBodyguardDuringPropertyDecision(t *testing.T) {
	for _, upgrade := range []bool{false, true} {
		for _, spare := range []bool{false, true} {
			g := fresh()
			cost := g.ask(1)
			if upgrade {
				owned(g, 1, 0, 1, "house")
				cost = g.improvementCost(1)
			}
			g.Players[0].Cash = cost - 10000
			g.Players[0].Hand = []string{"plan", "steal"}
			if spare {
				g.Players[0].Hand = append(g.Players[0].Hand, "steal")
			}
			g.Players[1].Hand = []string{"bodyguard"}
			check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
			check(t, g, Action{Type: "card", Card: "steal"})
			g = continueGame(t, g)
			if spare {
				if g.Theft == nil || g.Current != 0 {
					t.Fatal("lost remaining bridge")
				}
				check(t, g, Action{Type: "card", Card: "steal"})
				check(t, g, Action{Type: "accept"})
			} else if g.Players[0].Cash != cost-10000 || g.Players[1].Cash != StartCash || !strings.Contains(g.Activity[0].Text, "保镖卡") {
				t.Fatal(g.Activity)
			}
			if g.Current != 1 || g.Phase != "roll" {
				t.Fatal("stuck property decision", g.Phase)
			}
		}
	}
}
