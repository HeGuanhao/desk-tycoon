package game

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
)

func TestBailOnGateAndMine(t *testing.T) {
	for _, tc := range []struct {
		gate, dest int
		kind       string
	}{
		{6, Hospital, "hospital"}, {89, Jail, "jail"}, {1, Hospital, "hospital"},
	} {
		for _, blocked := range []bool{true, false} {
			for _, accept := range []bool{true, false} {
				g := fresh()
				p := &g.Players[0]
				p.Hand, p.Pos = []string{"plan", "bail", "bail"}, tc.gate-1
				steps, own := 1, 0
				if blocked {
					steps = 5
					g.Plots[tc.gate].Meeting, g.Plots[tc.gate].MeetingBy = true, &own
				}
				if tc.gate == 1 {
					if blocked {
						continue
					}
					b := &g.Plots[tc.gate]
					b.Hazard, b.Placed, b.PitBy = "pit", true, &own
				}
				check(t, g, Action{Type: "card", Card: "plan", Arg: steps})
				if g.Phase != "bail" || g.Bail.Kind != tc.kind || g.Bail.Days != 3 || g.Bail.Total != 50_000 || g.Bail.AtStart ||
					g.Current != 0 || p.Pos != tc.dest || p.ReturnLeft != 5 || p.Wait != 3 || p.Cash != StartCash || g.Plots[tc.gate].Meeting {
					t.Fatal("offer before transfer or extra charge", g.Bail, g.Current, p)
				}
				g = restoreEvent(t, g)
				for _, action := range []Action{{Type: "roll"}, {Type: "card", Card: "build"}, {Type: "card", Card: "bail"}, {Type: "accept", Arg: 123}} {
					rejectProperty(t, g, action)
				}
				p = &g.Players[0]
				if accept {
					check(t, g, Action{Type: "accept"})
					if p.Wait != 0 || p.Status != "" || p.WaitSource != nil || p.Cash != StartCash-50_000 || len(p.Hand) != 1 || !p.has("bail") ||
						g.Activity[len(g.Activity)-1].Kind != "bail" || g.Effects[len(g.Effects)-1].Card != "bail" {
						t.Fatal("failed bail", p)
					}
				} else {
					check(t, g, Action{Type: "skip"})
					if p.Wait != 3 || p.Cash != StartCash || len(p.Hand) != 2 {
						t.Fatal("decline spent card or cash", p)
					}
				}
				if p.Pos != tc.dest || p.ReturnLeft != 5 || g.Bail != nil || g.Current != 1 || g.Phase != "roll" {
					t.Fatal("wrong seat or teleport", p, g.Current, g.Phase)
				}
				g = restoreEvent(t, g)
				passOnHouse(t, g)
				passOnHouse(t, g)
				if accept && g.Current != 0 || !accept && (g.Current != 1 || g.Players[0].Wait != 2 || g.Bail != nil) {
					t.Fatal("wrong missed action count", g.Current, g.Bail, g.Players[0])
				}
			}
		}
	}
}

func TestBailPreservesExistingImmunityAndGuardsCash(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	p.Hand = []string{"bail", "proof"}
	g.move(6, nil)
	if p.Pos != 6 || p.has("proof") || !p.has("bail") || g.Bail != nil || p.Cash != StartCash {
		t.Fatal(p, g.Bail)
	}
	g = fresh()
	p = &g.Players[0]
	p.Hand, p.Cash = []string{"bail"}, BailFee-1
	g.move(6, nil)
	if g.Bail == nil || g.BotAction().Type != "skip" {
		t.Fatal("missing shortage choice")
	}
	rejectProperty(t, g, Action{Type: "accept"})
	if p.Cash != BailFee-1 || !p.has("bail") || p.Wait != 3 {
		t.Fatal(p)
	}
	check(t, g, Action{Type: "skip"})
}

func TestBailPaysAllSpunNightsAndUsesPassesOnce(t *testing.T) {
	for days := 1; days <= 3; days++ {
		for passes := 0; passes <= 4; passes++ {
			g := visitService(t, "hotel", 2, days)
			p := &g.Players[0]
			p.Hand = []string{"bail"}
			for i := 0; i < passes; i++ {
				p.Hand = append(p.Hand, "pass")
			}
			check(t, g, Action{Type: "accept"})
			rate := hotelRates[2]
			rent := max(days-passes, 0) * rate
			remaining := rent - g.Visit.Paid
			if g.Phase != "bail" || g.Bail.Rent != remaining || g.Bail.Passes != min(max(0, passes-1), days-1) ||
				g.Bail.Total != BailFee+remaining || g.Bail.Kind != "hotel" || g.Bail.Days != days || p.Cash != StartCash-g.Visit.Paid {
				t.Fatal("bad room quote", days, passes, g.Bail, g.Visit)
			}
			g = restoreEvent(t, g)
			check(t, g, Action{Type: "accept"})
			p = &g.Players[0]
			if p.Stay != nil || p.Cash != StartCash-BailFee-rent || len(p.Hand) != max(0, passes-days) || p.has("bail") ||
				g.Players[1].RentEarned != rent || g.Players[1].Cash != StartCash+rent {
				t.Fatal("bad night settlement", days, passes, p, g.Players[1])
			}
			passOnHouse(t, g)
			passOnHouse(t, g)
			if g.Current != 0 || g.Round != 2 || p.Cash != StartCash-BailFee-rent {
				t.Fatal("charged again or missed turn")
			}
		}
	}
}

func TestBailCannotAvoidMandatoryHotelDebt(t *testing.T) {
	g := visitService(t, "hotel", 3, 3)
	owned(g, 1, 0, 1, "house")
	g.Players[0].Hand = []string{"bail"}
	g.Players[0].Cash = hotelRates[3] - 1
	check(t, g, Action{Type: "accept"})
	if g.Phase != "debt" || g.Bail != nil {
		t.Fatal(g.Phase, g.Bail)
	}
	check(t, g, Action{Type: "sell", Arg: 1})
	if g.Phase != "bail" || g.Bail.Total != BailFee+2*hotelRates[3] || g.Players[1].RentEarned != hotelRates[3] {
		t.Fatal(g.Phase, g.Bail)
	}
	rejectProperty(t, g, Action{Type: "accept"})
	check(t, g, Action{Type: "skip"})
	if g.Players[0].Stay.Left != 3 || !g.Players[0].has("bail") || g.Players[1].RentEarned != hotelRates[3] {
		t.Fatal("wrong fallback")
	}
}

func TestVictimsChooseBailOnTheirOwnSeats(t *testing.T) {
	for _, accept := range []bool{true, false} {
		g := fresh()
		for i := 1; i <= 2; i++ {
			g.Players[i].Hand = []string{"bail"}
			if !g.detainAt(i, "jail", "集体稽查") {
				t.Fatal("detention failed")
			}
		}
		passOnHouse(t, g)
		if g.Current != 1 || g.Phase != "bail" || !g.Bail.AtStart || g.Apply(0, Action{Type: "accept"}) == nil {
			t.Fatal("invalid seat")
		}
		g = restoreEvent(t, g)
		if accept {
			check(t, g, Action{Type: "accept"})
			if g.Current != 1 || g.Phase != "roll" || g.Players[1].Pos != Jail || g.Players[1].Wait != 0 || g.Players[1].Cash != StartCash-BailFee {
				t.Fatal("no immediate turn")
			}
			passOnHouse(t, g)
		} else {
			check(t, g, Action{Type: "skip"})
			if g.Players[1].Wait != 2 || !g.Players[1].has("bail") {
				t.Fatal("missed action counted twice")
			}
		}
		if g.Current != 2 || g.Phase != "bail" || !g.Bail.AtStart {
			t.Fatal("second victim missed prompt", g.Current, g.Phase)
		}
		check(t, g, g.BotAction())
		if g.Current != 2 || g.Phase != "roll" {
			t.Fatal("bot failed to bail")
		}
	}
}

func TestBailSoldGrantedAndValidated(t *testing.T) {
	g := fresh()
	g.Rules = Rules{} // hotels are still open
	g.Players[0].Pos = 7
	g.arriveShop()
	slot := slices.Index(g.Offered, "bail")
	if slot < 0 {
		t.Fatal("card missing")
	}
	check(t, g, Action{Type: "shop", Card: "bail"})
	if !g.Players[0].has("bail") || g.Players[0].Points != StartPoints+ShopBonus-3 {
		t.Fatal(g.Players[0])
	}
	g = eventScenario("bail")
	targets := g.eventTargets()
	g.resolveEvent("bail", &targets)
	if !g.Players[g.Current].has("bail") || !strings.Contains(g.Events[0].Result, "保释卡") {
		t.Fatal("missing event reward", g.Events)
	}
	g = visitService(t, "hotel", 1, 2)
	g.Players[0].Hand = []string{"bail"}
	check(t, g, Action{Type: "accept"})
	g.Bail.Total = 1
	g.Cost = 1
	raw, _ := json.Marshal(g.Checkpoint())
	var c Checkpoint
	if err := json.Unmarshal(raw, &c); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Restore(1); err == nil {
		t.Fatal("tampered quote restored")
	}
}
