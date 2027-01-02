package game

import (
	"slices"
	"strings"
	"testing"
)

func TestTenRoundFacilityIncome(t *testing.T) {
	for level := 1; level <= 3; level++ {
		g := fresh()
		owned(g, 9, 0, level, "gas")
		owned(g, 47, 0, level, "lab")
		owned(g, 29, 1, 1, "lab")
		g.Round = 9
		g.closePeriod()
		if len(g.Players[0].Hand) > 0 || g.Players[0].Points != StartPoints {
			t.Fatal("paid too early")
		}
		g.Round = 10
		g.closePeriod()
		p := g.Players[0]
		want := [][]string{nil, {"bike"}, {"car"}, {"car", "bike"}}[level]
		if !slices.Equal(p.Hand, want) || p.Points != StartPoints+MayorPoints+level || g.Players[1].Points != StartPoints+MayorPoints+1 || g.Players[2].Points != StartPoints+MayorPoints {
			t.Fatal(level, p)
		}
		receipt := g.Effects[len(g.Effects)-1]
		if receipt.Card != "mayor" || len(receipt.Output) != 2 || receipt.Output[0].Points != level || receipt.Output[0].Cars+receipt.Output[0].Bikes != len(want) {
			t.Fatal(receipt)
		}
		g.Round = 11
		g = continueGame(t, g)
		if !slices.Equal(g.Players[0].Hand, want) || g.Players[0].Points != p.Points || g.Plots[47].Building != "lab" {
			t.Fatal("lost or repeated on resume")
		}
		g.Plots[9].Building = "park"
		g.damage(47, true, "拆楼卡")
		g.Round = 20
		g.closePeriod()
		if !slices.Equal(g.Players[0].Hand, want) || g.Players[0].Points != p.Points+MayorPoints {
			t.Fatal("production after conversion")
		}
	}
}
func TestGarageFullHandAndResume(t *testing.T) {
	g := fresh()
	owned(g, 9, 0, 3, "gas")
	owned(g, 29, 0, 1, "gas")
	p := &g.Players[0]
	p.Hand = []string{"pass", "pass", "pass", "pass", "pass", "pass"}
	g.Round = 10
	g.closePeriod()
	if len(p.Hand) != HandLimit || p.Points != StartPoints+MayorPoints || !slices.Equal(p.Garage, []string{"car", "bike"}) {
		t.Fatal("excess cards must not replace a hand or create points", p)
	}
	if r := g.Effects[len(g.Effects)-1].Output[0]; r.Stored != 2 || r.Full != 1 || r.Cars != 1 || r.Bikes != 1 {
		t.Fatalf("wrong vehicle receipt %+v", r)
	}
	g.Round = 11
	g = continueGame(t, g)
	check(t, g, Action{Type: "discard", Card: "pass"})
	if !g.Players[0].has("car") || len(g.Players[0].Garage) != 1 {
		t.Fatal("garage refill")
	}
	check(t, g, Action{Type: "discard", Card: "pass"})
	if !g.Players[0].has("bike") || len(g.Players[0].Garage) != 0 {
		t.Fatal("garage order")
	}
	check(t, g, Action{Type: "card", Card: "car"})
	cp := g.Checkpoint()
	cp.State.Players[0].Garage = []string{"wreck"}
	if _, err := cp.Restore(1); err == nil {
		t.Fatal("bad garage")
	}
}
func TestLabFreePassAndUpgrade(t *testing.T) {
	for _, i := range []int{8, 9, 10} {
		g := fresh()
		g.move(i, nil)
		check(t, g, Action{Type: "accept", Arg: 3})
		if g.Plots[9].Building != "lab" || g.Plots[i].Level != 1 {
			t.Fatal("lab build")
		}
		g.Players[1].Hand = []string{"pass"}
		g.move(i, nil)
		if g.Current != 2 || g.Players[1].Cash != StartCash || !g.Players[1].has("pass") {
			t.Fatal("lab charged guest")
		}
		g.Current = 0
		g.begin()
		g.Players[0].Pos = 0
		g.move(i, nil)
		check(t, g, Action{Type: "accept"})
		g = continueGame(t, g)
		for _, j := range []int{8, 9, 10} {
			if g.Plots[j].Level != 2 || g.Plots[j].Rent != 0 || g.Plots[j].Building != "lab" {
				t.Fatal(g.Plots[j])
			}
		}
	}
}

func TestFeesHaveSeparateBandsAndOldBookingsKeepRate(t *testing.T) {
	g := fresh()
	for _, i := range []int{29, 34} {
		owned(g, i, 2, 3, "park")
	}
	for i := 19; i <= 25; i++ {
		owned(g, i, 1, 5, "house")
	}
	g.Round = 13
	g.City = []CityStory{{Round: 12, Until: 15, ID: "lanterns", Street: Sites[19].Street}}
	last := 0
	for l := 1; l <= 5; l++ {
		owned(g, 19, 1, l, "house")
		r := g.rent(19)
		if r <= last || r <= g.houseRent(19, 0) || g.Plots[19].ParkFee == 0 {
			t.Fatal("park bonus", l, g.Plots[19])
		}
		last = r
	}
	if last <= 68000 || fuelRates[3]+6*FuelStep >= hotelRates[3] || hotelRates[3]*3 > 450000 {
		t.Fatal("travel fee bands")
	}
	for _, old := range []int{68000, 124000, 182000} {
		g := visitService(t, "hotel", 3, 3)
		check(t, g, Action{Type: "accept"})
		g.Players[0].Stay.Prepaid = false
		g.Players[0].Stay.Rate = old
		g = continueGame(t, g)
		cash := g.Players[0].Cash
		g.Current = 0
		if !g.restDay() || cash-g.Players[0].Cash != old {
			t.Fatal("changed booking", old)
		}
	}
}

func TestBasketIsAtomicAndUsesSlotPrices(t *testing.T) {
	g := fresh()
	g.move(7, nil)
	g.Players[0].Points = 30
	g = continueGame(t, g)
	i, j, k := slices.Index(g.Offered, "bike"), slices.Index(g.Offered, "plan"), slices.Index(g.Offered, "reverse")
	accept := func(ids ...int) Action { return Action{Type: "accept", Picks: ids} }
	rejectProperty(t, g, accept(i, -1), accept(i, j, len(g.Offered)), accept(i, i), accept(i, j, i), accept(i, i, i, i), Action{Type: "accept", Picks: []int{}})
	g.Players[0].Points = 10
	rejectProperty(t, g, accept(i, j, k))
	g.Players[0].Points = 11
	g.Players[0].Hand = []string{"pass", "pass", "pass", "pass"}
	rejectProperty(t, g, accept(i, j, k))
	g.Players[0].Hand = nil
	check(t, g, accept(i, j, k))
	p := g.Players[0]
	r := g.Activity[len(g.Activity)-1]
	if p.Cash != StartCash || p.Points != 0 || !slices.Equal(p.Hand, []string{"bike", "plan", "reverse"}) || g.Current != 1 || r.Spent != 11 || !slices.Equal(r.Purchases, p.Hand) || strings.Count(r.Text, "自行车") != 1 {
		t.Fatal(p, r)
	}
	g.Players[1].Pos = 0
	g.move(7, nil)
	check(t, g, accept(i))
	if g.Players[1].Points != StartPoints+ShopBonus-PointPrices["bike"] {
		t.Fatal("next visitor surcharge")
	}
	h := fresh()
	h.move(11, nil)
	rejectProperty(t, h, accept(0, 1))
}

func TestOperatingGrantEveryTenIncludingLast(t *testing.T) {
	g := fresh()
	g.Rounds = 150
	g.Rules = Rules{}
	g.Players[0].Cash, g.Players[1].Cash = 0, 0
	g.Players[2].Out = true
	if StartCash != 5_000_000 || g.Players[2].Cash != StartCash {
		t.Fatal("opening cash")
	}
	for n := 1; n <= g.Rounds; n++ {
		g.Round = n
		g.closePeriod()
		for _, p := range g.Players[:2] {
			if p.Cash != n/10*300_000 || p.Points != StartPoints+n/10*3 {
				t.Fatal(n, p)
			}
		}
		if g.Players[2].Cash != StartCash || g.Players[2].Points != StartPoints || len(g.Effects) != n/10 {
			t.Fatal("wrong recipients or receipt count", n)
		}
		if n%10 == 0 {
			e := g.Effects[n/10-1]
			if e.Round != n || e.MayorCash != 300_000 || e.Card != "mayor" {
				t.Fatal(e)
			}
		}
		if n%30 == 0 && g.Months[n/30-1].MayorCash != 300_000 {
			t.Fatal(g.Months)
		}
	}
	owned(g, 19, 0, 5, "house")
	g.Round = 35
	before := g.Players[0].Cash
	g.closePeriod()
	if g.Players[0].Cash != before {
		t.Fatal("property allowance outside a landing")
	}
}
