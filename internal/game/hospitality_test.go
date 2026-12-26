package game

import (
	"fmt"
	"reflect"
	"strings"
	"testing"
)

// Move the next opponent via ordinary game commands and decline a purchase.
// No artificial wait, manual counter decrement or direct endTurn call.
func passOnHouse(t *testing.T, g *Game) {
	t.Helper()
	p := &g.Players[g.Current]
	p.Pos, p.Hand = 0, []string{"plan"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	if g.Phase != "buy" {
		t.Fatal("unexpected test landing", g.Phase, g.Current)
	}
	check(t, g, Action{Type: "skip"})
}

func TestHotelSkipsExactlyTheSpunActions(t *testing.T) {
	for days := 1; days <= 3; days++ {
		g := visitService(t, "hotel", 1, days)
		check(t, g, Action{Type: "accept"})
		pos := g.Players[0].Pos
		if got := g.Activity[len(g.Activity)-1]; got.StayDays != days || got.Kind != "hotel" || got.Paid != hotelRates[1] {
			t.Fatalf("missing check-in: %+v", got)
		}
		for day := 1; day <= days; day++ {
			if g.Current != 1 || g.Players[0].Stay.Left != days-day+1 {
				t.Fatal("lost stay", g.Current, g.Players[0].Stay)
			}
			g = restoreEvent(t, g)
			passOnHouse(t, g)
			if g.Current != 2 {
				t.Fatal("skipped unrelated guest")
			}
			passOnHouse(t, g)
			r := g.Activity[len(g.Activity)-1]
			if len(r.StaySteps) != 1 || g.Current != 1 || g.Players[0].Pos != pos || g.Apply(0, Action{Type: "roll"}) == nil {
				t.Fatalf("missing skipped day %d: %+v", day, r)
			}
			s := r.StaySteps[0]
			want := hotelRates[1]
			if day == days {
				want = 0
			}
			if s.Who != 0 || s.Anchor != 9 || s.Day != day || s.Days != days || s.Paid != want || s.Round != day+1 || s.Early || s.Waived {
				t.Fatal("wrong day or charge", s)
			}
		}
		if g.Players[0].Stay != nil || g.Players[1].RentEarned != days*hotelRates[1] {
			t.Fatal("extra bill", g.Players[1])
		}
		passOnHouse(t, g)
		passOnHouse(t, g)
		if g.Current != 0 || g.Round != days+2 || g.Players[0].Pos != pos {
			t.Fatal("didn't resume on next turn", g.Round, g.Current)
		}
	}
}

func TestHotelGraceAndDemolition(t *testing.T) {
	g := visitService(t, "hotel", 1, 3)
	g.Players[0].Hand = []string{"pass", "pass"}
	check(t, g, Action{Type: "accept"})
	passOnHouse(t, g)
	passOnHouse(t, g)
	r := g.Activity[len(g.Activity)-1]
	if len(r.StaySteps) != 1 || !r.StaySteps[0].Waived || r.StaySteps[0].Paid != 0 || g.Players[0].Stay.Left != 2 {
		t.Fatal("waiver must not remove rest day", r.StaySteps)
	}
	g.Plots[9].Invested = Sites[9].Price
	g.Players[1].Hand = nil
	g.Players[2].Hand = []string{"lower"}
	passOnHouse(t, g)
	check(t, g, Action{Type: "card", Card: "lower", Arg: 9})
	r = g.Activity[len(g.Activity)-1]
	if len(r.StaySteps) != 1 || !r.StaySteps[0].Early || r.Other != 1 || g.Players[0].Stay != nil {
		t.Fatal("old guest not checked out", r)
	}
	owned(g, 9, 2, 3, "hotel")
	passOnHouse(t, g)
	if g.Current != 0 || g.Players[2].RentEarned != 0 {
		t.Fatal("new building inherited a guest")
	}
}

func TestZeroFloorsAlwaysReleaseOneTitle(t *testing.T) {
	for _, n := range []int{1, 8, 9, 10} {
		g := fresh()
		i := Sites[n].Anchor
		g.move(n, nil)
		check(t, g, Action{Type: "accept"})
		price := g.Plots[i].Invested
		g.Plots[i].Due = 1
		g.Plots[n].Hazard = "pit"
		g.Players[1].Hand = []string{"lower"}
		check(t, g, Action{Type: "card", Card: "lower", Arg: i})
		if g.Players[0].Cash != StartCash || g.Players[0].Count != 0 || g.Players[0].Realty != 0 || g.Plots[n].Hazard != "pit" {
			t.Fatal(n, price, g.Players[0])
		}
		for j, site := range Sites {
			if site.Anchor != i {
				continue
			}
			b := g.Plots[j]
			if b.Level != 0 || b.Owner != -1 || b.Entry != 0 || b.Invested != 0 || b.Due != 0 || b.Value != 0 || b.Building != "" || b.Asking != price {
				t.Fatalf("dangling title %d: %+v", j, b)
			}
		}
		g.Current = 0
		g.begin()
		g.Players[0].Hand = []string{"build"}
		for j, site := range Sites {
			if site.Anchor == i && g.Apply(0, Action{Type: "card", Card: "build", Arg: j}) == nil {
				t.Fatal("built on a ruin")
			}
		}
		if !g.Players[0].has("build") || g.UpgradeUsed || g.Players[0].Cash != StartCash {
			t.Fatal("invalid command had side effects")
		}
		g.Plots[n].Hazard = ""
		g.demolish(i)
		g.Current = 2
		g.begin()
		g.move(n, nil)
		if g.Phase != "buy" || g.Cost != price {
			t.Fatal("must sell anew", n, g.Phase, g.Cost)
		}
		check(t, g, Action{Type: "accept"})
		if g.Plots[n].Building == "" || g.Plots[n].Owner != 2 || g.Plots[n].Level != 1 ||
			g.Plots[n].Invested != price || g.Players[0].Cash != StartCash+Stipend {
			t.Fatal("incorrect new purchase", g.Plots[n], g.Players[0])
		}
	}
}

func TestDisasterOrShieldAtHotel(t *testing.T) {
	for _, event := range []string{"wind", "fire", "quake"} {
		g := fresh()
		g.Serial = 1
		g.Plots[9] = Plot{Owner: 1, Level: 1, Building: "hotel", Invested: 619000, Due: 1}
		g.Players[1].Hand = []string{"guard"}
		targets := g.eventTargets()
		g.resolveEvent(event, &targets)
		if g.Plots[9].Owner != 1 || g.Plots[9].Level != 1 || g.Players[1].Cash != StartCash {
			t.Fatal("shield lost title")
		}
		g.Serial++
		g.resolveEvent(event, &targets)
		if g.Plots[9].Owner != -1 || g.Players[1].Cash != StartCash+619000 ||
			!strings.Contains(g.Events[1].Result, "无主待售") {
			t.Fatal(event, g.Plots[9], g.Events)
		}
		g.closePeriod()
		if g.Players[1].Cash != StartCash+619000+Stipend {
			t.Fatal("duplicate refund")
		}
	}
}

func TestRestoreRuinsAndPendingRebuild(t *testing.T) {
	for _, paid := range []int{0, 592000} {
		g := fresh()
		owned(g, 9, 0, 1, "hotel")
		g.move(10, nil)
		if g.Phase != "upgrade" {
			t.Fatal(g.Phase)
		}
		for i := 8; i <= 10; i++ {
			g.Plots[i] = Plot{Owner: 0, Level: 0, Invested: paid, Building: "hotel", Value: Sites[9].Price / 2}
		}
		g.Players[0].Hand = []string{"build"}
		g = restoreEvent(t, g)
		g = restoreEvent(t, g)
		expect := paid
		if expect == 0 {
			expect = Sites[9].Price / 2
		}
		if g.Phase != "buy" || g.Cost != g.ask(9) || g.Plots[8].Owner != -1 || g.Players[0].Cash != StartCash+expect || g.Players[0].Count != 0 {
			t.Fatal("bad migration", g.Phase, g.Players[0])
		}
		if err := g.Apply(0, Action{Type: "card", Card: "build", Arg: 9}); err == nil {
			t.Fatal("still upgradable")
		}
		check(t, g, Action{Type: "accept", Arg: 2})
		if g.Plots[10].Building != "gas" || g.Plots[8].Level != 1 {
			t.Fatal("wrong replacement")
		}
	}
	g := fresh()
	owned(g, 9, 0, 1, "")
	g = restoreEvent(t, g)
	if g.Plots[9].Building != "hotel" || g.Plots[9].Rent != hotelRates[1] {
		t.Fatal("missing legacy service name")
	}
}

func TestConvertTargetAndRestore(t *testing.T) {
	for _, origin := range Buildings {
		for idx, target := range Buildings {
			if origin.ID == target.ID {
				continue
			}
			t.Run(fmt.Sprintf("%s-%s", origin.ID, target.ID), func(t *testing.T) {
				g := eventScenario("rebuild")
				owned(g, 9, 1, 2, origin.ID)
				if origin.ID != "hotel" {
					g.Players[2].Stay = nil
				}
				g.Plots[9].Invested = 567000
				targets := g.eventTargets()
				g.resolveEvent("rebuild", &targets)
				g = restoreEvent(t, g)
				before := g.Plots[9]
				if g.Choice != "convert" || g.Phase != "target" {
					t.Fatal(g.Choice)
				}
				for _, n := range []int{-1, 1, 8, 10, 29, 99999} {
					if g.Apply(0, Action{Type: "accept", Arg: n}) == nil {
						t.Fatal("invalid target", n)
					}
				}
				g.Plots[9].Due = 2
				if g.Apply(0, Action{Type: "accept", Arg: idx*Loop + 9}) == nil {
					t.Fatal("pending demolition")
				}
				g.Plots[9].Due = 0
				check(t, g, Action{Type: "accept", Arg: idx*Loop + 9})
				if g.Players[2].Stay != nil || g.Events[0].Pending || !strings.Contains(g.Events[0].Result, target.Name) {
					t.Fatal("guest/report", g.Events)
				}
				for i := 8; i <= 10; i++ {
					p := g.Plots[i]
					if p.Owner != before.Owner || p.Level != before.Level || p.Invested != before.Invested || p.Building != target.ID {
						t.Fatal("conversion changed title", p)
					}
				}
			})
		}
	}
	g := eventScenario("rebuild")
	g.Players[1].Hand = []string{"guard"}
	targets := g.eventTargets()
	g.resolveEvent("rebuild", &targets)
	before := g.Plots[9]
	check(t, g, g.BotAction())
	if !reflect.DeepEqual(before, g.Plots[9]) || g.Players[1].has("guard") || !strings.Contains(g.Events[0].Result, "防拆盾") {
		t.Fatal("bot/shield failed", g.Plots[9])
	}
}
