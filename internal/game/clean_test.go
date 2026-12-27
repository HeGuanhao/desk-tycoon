package game

import (
	"slices"
	"strings"
	"testing"
)

func TestCleanFollowsDirectionAcrossStartWithoutLanding(t *testing.T) {
	for _, dir := range []int{1, -1} {
		g := fresh()
		p := &g.Players[0]
		p.Pos, p.Hand = Loop-2, []string{"clean", "clean", "plan"}
		if dir < 0 {
			p.Pos = 2
			p.Hand = append(p.Hand, "reverse")
		}
		at := func(step int) int { return (p.Pos + step*dir + Loop) % Loop }
		other, third := 1, 2
		g.Plots[at(0)].Hazard = "bag"
		g.Plots[at(-1)].Hazard = "cash"
		g.Plots[at(1)].Hazard, g.Plots[at(1)].Placed, g.Plots[at(1)].PitBy = "pit", true, &other
		g.Plots[at(2)].Meeting, g.Plots[at(2)].MeetingBy = true, &third
		g.Plots[at(3)].Hazard = "cash"
		g.Plots[at(4)].Hazard = "bag"
		g.Plots[at(5)].Hazard = "ticket"
		g.Plots[at(6)].Hazard = "audit"
		g.Plots[at(15)].Meeting, g.Plots[at(15)].MeetingBy = true, &other
		g.Plots[at(16)].Meeting, g.Plots[at(16)].MeetingBy = true, &third
		owned(g, 108, 1, 2, "hotel")
		if dir < 0 {
			check(t, g, Action{Type: "card", Card: "reverse"})
		}
		want := []CleanTarget{{at(1), 1, "pit"}, {at(2), 2, "meet"}, {at(3), 3, "cash"}, {at(4), 4, "bag"}, {at(15), 15, "meet"}}
		if !slices.Equal(g.CleanTargets, want) {
			t.Fatal(dir, g.CleanTargets)
		}
		g = continueGame(t, g)
		if !slices.Equal(g.CleanTargets, want) {
			t.Fatal("restore lost preview", dir, g.CleanTargets)
		}
		rejectProperty(t, g, Action{Type: "card", Card: "clean", Arg: 1})
		start := len(g.Log)
		use := Action{Type: "card", Card: "clean"}
		check(t, g, use)
		for _, target := range want {
			b := g.Plots[target.Pos]
			if b.Meeting || b.MeetingBy != nil || b.Hazard != "" || b.Placed || b.PitBy != nil {
				t.Fatal("stale item", target, b)
			}
		}
		if g.Plots[at(0)].Hazard != "bag" || g.Plots[at(-1)].Hazard != "cash" || !g.Plots[at(16)].Meeting ||
			g.Plots[at(5)].Hazard != "ticket" || g.Plots[at(6)].Hazard != "audit" || g.Plots[108].Level != 2 || g.Plots[108].Owner != 1 {
			t.Fatal("sweep changed other items or property")
		}
		q := &g.Players[0]
		if g.Phase != "roll" || g.Current != 0 || g.Serial != 0 || q.Pos != p.Pos || q.direction() != dir || q.Cash != StartCash ||
			q.Wait != 0 || q.Points != StartPoints || !slices.Equal(q.Hand, []string{"clean", "plan"}) || len(g.CleanTargets) != 0 {
			t.Fatal("sweep acted like a move or collected a reward", q)
		}
		row := g.Log[start]
		r := g.Activity[len(g.Activity)-1]
		if len(g.Log) != start+1 || row.Card != "clean" || row.Related != 6 || row.Who != 0 || row.Delta != 0 ||
			r.Card != "clean" || r.Pos != p.Pos || r.Text != row.Text || g.Effects[len(g.Effects)-1].Text != row.Text {
			t.Fatal("receipt mismatch", row, r)
		}
		for _, text := range []string{"路障 ×2", "地雷 ×1", "礼包 ×1", "红包 ×1", map[int]string{1: "正向", -1: "反向"}[dir]} {
			if !strings.Contains(row.Text, text) {
				t.Fatal("incomplete receipt", row)
			}
		}
		rejectProperty(t, g, use) // nothing left, including after restoring
		g = continueGame(t, g)
		rejectProperty(t, g, use)
		check(t, g, Action{Type: "card", Card: "plan", Arg: 3})
		if g.Last.Blocked || g.Last.Trap != nil || g.Last.Steps != 3*dir || g.Last.Salary != crossingSalary(dir) {
			t.Fatal("removed obstacles still active", g.Last)
		}
	}
}

func TestCleanReturnLanesAndPhysicalRoadCells(t *testing.T) {
	for _, lane := range []int{Hospital, Jail} {
		g := fresh()
		p := &g.Players[0]
		p.Pos, p.ReturnLeft, p.Detour, p.Hand = lane+2, 3, 1, []string{"clean"}
		exit := next(lane+4, 1)
		by := 0
		g.ReturnRoad = map[int]*Plot{
			lane + 1: {Owner: -1, Meeting: true, MeetingBy: &by},
			lane + 3: {Owner: -1, Meeting: true, MeetingBy: &by},
			lane + 4: {Owner: -1, Hazard: "pit", Placed: true, PitBy: &by},
		}
		g.Plots[exit].Hazard, g.Plots[exit-12].Hazard, g.Plots[exit-13].Hazard = "cash", "bag", "cash"
		g.Plots[exit+1].Hazard = "bag"
		g.revalue()
		want := []CleanTarget{{lane + 3, 1, "meet"}, {lane + 4, 2, "pit"}, {exit, 3, "cash"}, {exit - 12, 15, "bag"}}
		if !slices.Equal(g.CleanTargets, want) {
			t.Fatal(lane, g.CleanTargets)
		}
		check(t, g, Action{Type: "card", Card: "clean"})
		g = continueGame(t, g)
		if len(g.ReturnRoad) != 1 || !g.roadAt(lane+1).blocks() || !g.clearRoad(exit) || !g.clearRoad(exit-12) ||
			g.clearRoad(exit-13) || g.clearRoad(exit+1) || g.Players[0].ReturnLeft != 3 {
			t.Fatal("branch sweep overreach", lane)
		}
	}
}

func TestCleanShopEventAndBot(t *testing.T) {
	g := fresh()
	g.move(7, nil)
	pts := g.Players[0].Points
	check(t, g, Action{Type: "shop", Card: "clean"})
	if !g.Players[0].has("clean") || g.Players[0].Points != pts-3 || !strings.Contains(g.Log[len(g.Log)-1].Text, "清洁卡") {
		t.Fatal("missing three-point shop purchase")
	}
	rejectProperty(t, g, Action{Type: "shop", Card: "clean"}, Action{Type: "card", Card: "clean"})
	g = fresh()
	g.Rules = Rules{}
	targets := g.eventTargets()
	if !slices.Contains(g.cards(), "clean") || !g.canDraw("clean", &targets) {
		t.Fatal("disabled without hospital or damage")
	}
	g.resolveEvent("clean", &targets)
	if !g.Players[0].has("clean") || !strings.Contains(g.Events[0].Result, "清洁卡") || g.Log[len(g.Log)-1].Event != "clean" {
		t.Fatal("missing event reward or journal")
	}
	g.Plots[1].Hazard = "bag"
	if g.BotAction().Card == "clean" {
		t.Fatal("bot discarded a reward")
	}
	by := 1
	g.Plots[1].Hazard, g.Plots[1].Meeting, g.Plots[1].MeetingBy = "", true, &by
	if a := g.BotAction(); a.Card != "clean" {
		t.Fatal("bot ignored an immediate block", a)
	}
}

func TestCleanDeliveryWithFullBag(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	for len(p.Hand) < HandLimit {
		p.Hand = append(p.Hand, "plan")
	}
	before := slices.Clone(p.Hand)
	targets := g.eventTargets()
	g.resolveEvent("clean", &targets)
	if !slices.Equal(p.Hand, before) || p.Points != StartPoints+2 || p.Cash != StartCash ||
		!strings.Contains(g.Events[0].Result, "满包改领 2 道具点") {
		t.Fatal("full bag compensation not shown", g.Events[0], p.Hand, p.Points)
	}
}
