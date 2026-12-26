package game

import (
	"bytes"
	"encoding/json"
	"testing"
)

func rejectProperty(t *testing.T, g *Game, actions ...Action) {
	t.Helper()
	before, _ := json.Marshal(g.Checkpoint())
	for _, a := range actions {
		if err := g.Apply(g.Current, a); err == nil {
			t.Fatalf("%s accepted %+v", g.Phase, a)
		}
		after, _ := json.Marshal(g.Checkpoint())
		if !bytes.Equal(before, after) {
			t.Fatalf("rejected %+v changed the room", a)
		}
	}
}

func TestOnlyTheCurrentStopCanBeDeveloped(t *testing.T) {
	g := fresh()
	owned(g, 1, 0, 1, "house")
	owned(g, 2, 0, 2, "house")
	owned(g, 9, 1, 1, "hotel")
	p := &g.Players[0]
	p.Hand = []string{"build", "take"}
	p.Pos = 1
	remote := []Action{
		{Type: "build", Arg: 1}, {Type: "card", Card: "build", Arg: 9},
		{Type: "card", Card: "take", Arg: 9}, {Type: "accept", Arg: 1},
	}
	rejectProperty(t, g, remote...)
	g.move(1, nil)
	rejectProperty(t, g, remote...)
	rejectProperty(t, g, Action{Type: "card", Card: "take", Arg: 2}, Action{Type: "accept", Card: "build"})
	check(t, g, Action{Type: "accept"})
	if g.Plots[1].Level != 1 || g.Plots[2].Level != 3 || p.Cash != StartCash-Sites[2].Price/4 || len(p.Hand) != 2 {
		t.Fatal("wrong title or price")
	}
	g.Current = 0
	g.begin()
	rejectProperty(t, g, Action{Type: "build", Arg: 2}, Action{Type: "card", Card: "build", Arg: 3}, Action{Type: "accept"})
	g = fresh()
	g.move(2, nil)
	rejectProperty(t, g, remote...)
	check(t, g, Action{Type: "accept"})
	if g.Plots[1].Owner != -1 || g.Plots[2].Owner != 0 {
		t.Fatal("bought a property passed en route")
	}
}

func TestLandingOnEachPartOfAnEstate(t *testing.T) {
	for _, pos := range []int{8, 9, 10} {
		g := fresh()
		g.move(pos, nil)
		rejectProperty(t, g, Action{Type: "accept", Arg: len(Buildings)}, Action{Type: "accept", Arg: -1})
		check(t, g, Action{Type: "accept", Arg: 1})
		g.Current = 0
		g.begin()
		p := &g.Players[0]
		p.Pos, p.Cash, p.Hand = 7, g.improvementCost(9)+1, []string{"build"}
		g.move(pos-7, nil)
		rejectProperty(t, g, Action{Type: "card", Card: "build", Arg: 9})
		check(t, g, Action{Type: "accept"})
		if p.Cash != 1 || len(p.Hand) != 1 || g.Plots[9].Level != 2 || g.Plots[9].Building != Buildings[1].ID {
			t.Fatal("estate upgrade", pos)
		}
		g = fresh()
		owned(g, 9, 1, 1, "hotel")
		g.Players[0].Hand = []string{"take"}
		g.move(pos, nil)
		check(t, g, Action{Type: "card", Card: "take", Arg: pos})
		if g.Plots[9].Owner != 0 || g.Players[0].Stay != nil || g.Players[0].Cash != StartCash-Sites[9].Price*3/2 {
			t.Fatal("wrong takeover", pos)
		}
	}
}

func TestLandingCardsRespectActiveItemLimit(t *testing.T) {
	g := fresh()
	owned(g, 2, 0, 1, "house")
	g.Players[0].Hand = []string{"plan", "build"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 2})
	rejectProperty(t, g, Action{Type: "card", Card: "build", Arg: 2})
	check(t, g, Action{Type: "accept"})
	if g.Players[0].Cash != StartCash-Sites[2].Price/4 || !g.Players[0].has("build") {
		t.Fatal("second card used")
	}
	g = fresh()
	owned(g, 2, 1, 1, "house")
	g.Players[0].Hand = []string{"plan", "take"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 2})
	if g.Current != 1 || g.Players[0].Cash >= StartCash || !g.Players[0].has("take") {
		t.Fatal("second card preempted rent")
	}
}

func TestDecliningTakeoverDoesNotSkipVisit(t *testing.T) {
	for _, kind := range []string{"house", "hotel", "gas", "park"} {
		g := fresh()
		pos := 9
		if kind == "house" {
			pos = 2
		}
		owned(g, pos, 1, 1, kind)
		g.Players[0].Hand = []string{"take"}
		g.Plots[pos].Meeting = true
		g.move(12, nil)
		if kind == "park" {
			if g.Phase != "roll" || g.Current != 1 || !g.Last.Blocked || !g.Players[0].has("take") {
				t.Fatal("park must not trigger a takeover", g.Phase)
			}
			continue
		}
		if g.Phase != "take" || !g.Last.Blocked {
			t.Fatalf("%s %s", kind, g.Phase)
		}
		other := 1
		rejectProperty(t, g, Action{Type: "accept"}, Action{Type: "card", Card: "take", Arg: other})
		rent := g.rent(pos)
		check(t, g, Action{Type: "skip"})
		if !g.Players[0].has("take") || g.Plots[pos].Meeting || g.Plots[pos].Owner != 1 {
			t.Fatal("lost card or repeated visit")
		}
		if kind == "hotel" || kind == "gas" {
			if g.Phase != "spin" || g.Current != 0 || g.Cost != 0 {
				t.Fatal("skipped spin")
			}
		} else if g.Current != 1 || g.Players[0].Cash != StartCash-rent {
			t.Fatal("wrong rent", kind)
		}
	}
}

func TestRestoredDecisionBoundToMove(t *testing.T) {
	for _, phase := range []string{"buy", "upgrade", "take"} {
		g := fresh()
		if phase == "take" {
			owned(g, 9, 1, 1, "hotel")
			g.Players[0].Hand = []string{"take"}
		}
		if phase == "upgrade" {
			owned(g, 9, 0, 1, "park")
		}
		g.move(8, nil)
		if g.Phase != phase {
			t.Fatal(g.Phase)
		}
		data, err := json.Marshal(g.Checkpoint())
		if err != nil {
			t.Fatal(err)
		}
		data = bytes.Replace(data, []byte(`"state":{`), []byte(`"state":{"built":true,`), 1)
		for i, mutate := range []func(*Game){nil,
			func(g *Game) { g.Cost++ }, func(g *Game) { g.Last.Who = 1 }, func(g *Game) { g.Last.To = 9 },
			func(g *Game) { g.Last = nil }, func(g *Game) { g.Serial++ }, func(g *Game) { g.Players[0].Pos = 9 },
		} {
			var cp Checkpoint
			if err = json.Unmarshal(data, &cp); err != nil {
				t.Fatal(err)
			}
			if mutate != nil {
				mutate(cp.State)
			}
			restored, err := cp.Restore(42)
			if mutate != nil {
				if err == nil {
					t.Fatalf("%s restored stale decision %d", phase, i)
				}
				continue
			}
			if err != nil {
				t.Fatal(phase, err)
			}
			check(t, restored, Action{Type: "skip"})
		}
	}
}

func TestPropertyPaymentsOnlyTransferAssets(t *testing.T) {
	for _, pos := range []int{2, 8, 9, 10} {
		for _, premium := range []bool{false, true} {
			g := fresh()
			g.Players[0].Cash = 2000000
			g.revalue()
			anchor := Sites[pos].Anchor
			if premium {
				g.Expensive, g.Until = Sites[pos].Street, 4
			}
			before := g.Players[0]
			g.move(pos, nil)
			price := g.Cost
			if pos == 2 && premium && price != Sites[2].Price*13/10 {
				t.Fatal("bad premium")
			}
			check(t, g, Action{Type: "accept"})
			p := &g.Players[0]
			if p.Cash != before.Cash-price || p.Realty != price || p.Worth != before.Worth || p.Count != 1 {
				t.Fatal("purchase created or lost value", pos, premium, price, p)
			}
			g.Expensive = ""
			for level := 2; level <= Sites[pos].Limit(); level++ {
				g.Current = 0
				g.begin()
				p.Pos = 0
				g.move(pos, nil)
				before = *p
				fee := g.Cost
				check(t, g, Action{Type: "accept"})
				if fee != g.improvementCost(pos) || p.Worth != before.Worth || p.Cash != before.Cash-fee || p.Realty != before.Realty+fee {
					t.Fatal("upgrade changed total", pos, level)
				}
			}
			g.damage(anchor, true, "test")
			g.revalue()
			if p.Realty != 0 || p.Count != 0 || g.Plots[anchor].Owner != -1 {
				t.Fatal("cleared land")
			}
			g.Current = 0
			g.begin()
			p.Pos = 0
			g.move(pos, nil)
			before = *p
			check(t, g, Action{Type: "accept"})
			if p.Worth != before.Worth || p.Realty-before.Realty != g.ask(anchor) {
				t.Fatal("repurchase changed total")
			}
			g.Current = 0
			g.begin()
			check(t, g, Action{Type: "sell", Arg: anchor})
			if p.Realty != 0 || g.Plots[anchor].Entry != 0 {
				t.Fatal("sale retained title cost")
			}
		}
	}
	g := fresh()
	owned(g, 1, 1, 1, "house")
	g.Players[0].Hand = []string{"take"}
	g.move(1, nil)
	check(t, g, Action{Type: "card", Card: "take", Arg: 1})
	if g.Players[0].Worth != StartCash || g.Players[0].Realty != Sites[1].Price*3/2 {
		t.Fatal("takeover changed buyer wealth")
	}
}

func TestResumePreEntryValuation(t *testing.T) {
	g := fresh()
	owned(g, 1, 0, 3, "house")
	g.Plots[1].Value = Sites[1].Price * 2
	saved, err := g.Checkpoint().Restore(1)
	if err != nil || saved.Players[0].Realty != Sites[1].Price*2 {
		t.Fatal("legacy valuation", err)
	}
	saved.move(1, nil)
	check(t, saved, Action{Type: "accept"})
	if saved.Players[0].Worth != StartCash+Sites[1].Price*2 {
		t.Fatal("new upgrade after legacy restore")
	}
}
