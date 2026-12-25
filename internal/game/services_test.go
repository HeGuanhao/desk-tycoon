package game

import (
	"encoding/json"
	"math/rand"
	"reflect"
	"testing"
)

func visitService(t *testing.T, kind string, level, want int) *Game {
	t.Helper()
	g := fresh()
	owned(g, 9, 1, level, kind)
	g.move(8+want%3, nil)
	if g.Phase != "spin" || g.Apply(0, Action{Type: "skip"}) == nil || g.Current != 0 {
		t.Fatal("service prompt", g.Phase)
	}
	size := 6
	if kind == "hotel" {
		size = 3
	}
	for seed := int64(1); ; seed++ {
		if 1+rand.New(rand.NewSource(seed)).Intn(size) == want {
			g.rng = rand.New(rand.NewSource(seed))
			break
		}
	}
	return g
}

func TestHotelBillsOnceEachDay(t *testing.T) {
	for level := 1; level <= 3; level++ {
		for days := 1; days <= 3; days++ {
			g := visitService(t, "hotel", level, days)
			check(t, g, Action{Type: "accept"})
			p := &g.Players[0]
			rate := hotelRates[level]
			if g.Visit.Roll != days || g.Visit.Paid != rate || p.Stay.Left != days || p.Cash != StartCash-rate || g.Current != 1 {
				t.Fatal("check in", g.Visit, p.Stay)
			}
			if g.Apply(0, Action{Type: "accept"}) == nil {
				t.Fatal("double spin")
			}
			g.Current = 0
			for j := 1; j <= days; j++ {
				if !g.restDay() || p.Cash != StartCash-min(j+1, days)*rate {
					t.Fatal(days, j, p.Cash)
				}
			}
			if g.restDay() || p.Stay != nil || g.Players[1].RentEarned != rate*days {
				t.Fatal("wrong duration or payment")
			}
		}
	}
}
func TestHotelWaiverExitAndDebt(t *testing.T) {
	g := visitService(t, "hotel", 1, 3)
	g.Players[0].Hand = []string{"pass"}
	check(t, g, Action{Type: "accept"})
	if !g.Visit.Waived || g.Visit.Paid != 0 || g.Players[0].Stay.Left != 3 {
		t.Fatal("waiver")
	}
	g.Current = 0
	g.restDay()
	if g.Players[1].RentEarned != hotelRates[1] {
		t.Fatal("waiver should cover one night")
	}
	g.convertPark(9)
	if g.restDay() || g.Players[0].Stay != nil {
		t.Fatal("charged for a closed hotel")
	}
	g = visitService(t, "hotel", 1, 3)
	check(t, g, Action{Type: "accept"})
	g.detainAt(0, "hospital", "体检")
	if g.Players[0].Stay != nil || g.Players[0].Wait != WaitLimit {
		t.Fatal("double detention")
	}
	g = visitService(t, "hotel", 2, 3)
	g.Players[0].Cash = hotelRates[2] + 210
	check(t, g, Action{Type: "accept"})
	g.Current = 0
	if !g.restDay() || !g.Players[0].Out || g.Players[0].Stay != nil || g.Players[1].RentEarned != hotelRates[2]+210 {
		t.Fatal("bad debt")
	}
}
func TestFuelUsesOneDieForFeeAndLock(t *testing.T) {
	for level := 1; level <= 3; level++ {
		for roll := 1; roll <= 6; roll++ {
			g := visitService(t, "gas", level, roll)
			p := &g.Players[0]
			p.Hand = []string{"pass", "bike", "car"}
			check(t, g, Action{Type: "accept"})
			if g.Visit.Roll != roll || p.RideReady != 2+roll || p.Stay != nil || p.Wait > 0 || !p.has("pass") || g.Visit.Paid != roll*fuelRates[level] || g.Visit.Paid >= hotelRates[level] {
				t.Fatal("gas", g.Visit, p)
			}
			g.Current = 0
			g.Round = p.RideReady - 1
			g.begin()
			if g.Apply(0, Action{Type: "card", Card: "bike"}) == nil || g.Apply(0, Action{Type: "card", Card: "car"}) == nil {
				t.Fatal("lock bypass")
			}
			g.Round++
			check(t, g, Action{Type: "card", Card: "bike"})
		}
	}
	g := visitService(t, "gas", 3, 1)
	g.Players[0].RideReady = 5
	check(t, g, Action{Type: "accept"})
	if g.Players[0].RideReady != 5 {
		t.Fatal("gas shortened an existing cooldown")
	}
}
func TestParkBenefitsBothStreetsRegardlessOfOwner(t *testing.T) {
	g := fresh()
	owned(g, 9, 1, 2, "park")
	owned(g, 1, 0, 1, "house")
	owned(g, 12, 2, 1, "house")
	owned(g, 19, 1, 1, "house")
	if g.rent(9) != 0 || g.rent(1) != Sites[1].Base*130/100 || g.rent(12) != Sites[12].Base*130/100 || g.rent(19) != Sites[19].Base || g.Plots[1].ParkBonus != 30 {
		t.Fatal("park reach")
	}
	owned(g, 2, 0, 1, "house")
	g.Hot = 0
	g.revalue()
	if g.rent(1) != Sites[1].Base*180/100 || g.Plots[1].Bonus != 20 {
		t.Fatal("stacking")
	}
	g.move(9, nil)
	if g.Current != 1 || g.Players[0].Cash != StartCash || g.Players[1].RentEarned != 0 {
		t.Fatal("park charged")
	}
	g.damage(9, true, "测试")
	if g.parkBonus(1) != 0 {
		t.Fatal("ruins still benefiting street")
	}
}

func TestFixedStopsAndGroupEffects(t *testing.T) {
	g := fresh()
	counts := map[string]int{}
	for i, s := range Sites {
		counts[s.Kind]++
		if s.Kind == "hospital" || s.Kind == "jail" {
			h := fresh()
			h.move(i, nil)
			if h.Players[0].Status != s.Kind || h.Players[0].Wait != 3 {
				t.Fatal(i, h.Players[0])
			}
			h.Rules = Rules{}
			if h.site(i).Kind != "road" {
				t.Fatal("disabled stop remained")
			}
		}
	}
	if counts["hospital"] != 1 || counts["jail"] != 1 {
		t.Fatal(counts)
	}
	for n := 0; n < 50; n++ {
		g.refreshHazards()
		for _, b := range g.Plots {
			if b.Hazard == "pit" || b.Hazard == "audit" {
				t.Fatal("extra stop")
			}
		}
	}
	g.Players[0].Pos, g.Players[1].Pos, g.Players[2].Pos = 1, 4, 12
	g.streetDetain(Streets[0], "jail")
	if g.Players[0].Wait != 3 || g.Players[1].Wait != 3 || g.Players[2].Wait != 0 {
		t.Fatal("street")
	}
	g.Players[0].Wait = 1
	g.detainAt(0, "hospital", "测试")
	if g.Players[0].Wait != 3 || g.Players[0].Pos != Hospital {
		t.Fatal("stack")
	}
	g.detainAt(2, "jail", "测试")
	g.endTurn()
	if g.Round != 4 || g.Current != 1 || g.Phase != "roll" || g.Players[0].Wait != 0 {
		t.Fatal("all resting", g.Round, g.Current)
	}
}

func TestDesignatedChoiceIsValidatedAndRestorable(t *testing.T) {
	for _, kind := range []string{"jail", "hospital", "park"} {
		g := fresh()
		owned(g, 9, 1, 3, "gas")
		g.Players[0].Pos = 5
		g.Choice, g.Phase = kind, "target"
		if g.Apply(0, Action{Type: "skip"}) == nil || g.Apply(0, Action{Type: "accept", Arg: 0}) == nil || g.Apply(1, Action{Type: "accept", Arg: 9}) == nil {
			t.Fatal("invalid choice")
		}
		raw, _ := json.Marshal(g.Checkpoint())
		var save Checkpoint
		if err := json.Unmarshal(raw, &save); err != nil {
			t.Fatal(err)
		}
		h, err := save.Restore(7)
		if err != nil || !reflect.DeepEqual(h.targetOptions(), g.targetOptions()) {
			t.Fatal(err)
		}
		target := 1
		if kind == "park" {
			target = 9
		}
		check(t, h, Action{Type: "accept", Arg: target})
		if h.Choice != "" || h.Current != 1 && kind == "park" || h.Current != 2 && kind != "park" {
			t.Fatal("wrong turn", kind, h.Current)
		}
		if kind == "park" {
			if b := h.Plots[8]; b.Level != 3 || b.Building != "park" || b.Owner != 1 || b.Rent != 0 {
				t.Fatal("conversion", b)
			}
		} else if h.Players[1].Wait != 2 || h.Players[1].Status != kind {
			t.Fatal("no missed turn")
		}
	}
}
