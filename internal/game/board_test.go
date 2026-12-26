package game

import "testing"

func TestCanonicalOwnership(t *testing.T) {
	g := fresh()
	if len(Sites) != 120 || len(Streets) != 14 || len(corners) != 8 {
		t.Fatal("unexpected plan")
	}
	for i, s := range Sites {
		if Sites[s.Anchor].Anchor != s.Anchor {
			t.Fatal("anchor", i)
		}
		if s.Kind == "large" && (s.Street != "" || s.Anchor < 1 || Sites[s.Anchor-1] != s || Sites[s.Anchor+1] != s) {
			t.Fatal("corner", i)
		}
	}
	g.move(8, nil)
	check(t, g, Action{Type: "accept", Arg: 2})
	for _, n := range []int{8, 9, 10} {
		if g.Plots[n].Owner != 0 || g.Plots[n].Value != g.site(9).Price {
			t.Fatal("split title", n)
		}
	}
	if p := g.Players[0]; p.Count != 1 || p.Worth != StartCash {
		t.Fatalf("triple valuation: %+v", p)
	}
	g.move(12, nil)
	if g.Players[0].RentEarned != 0 {
		t.Fatal("triple gas fee")
	}
	check(t, g, Action{Type: "skip"})
	g.move(10, nil)
	if g.Phase != "spin" {
		t.Fatal(g.Phase)
	}
	check(t, g, Action{Type: "accept"})
	if g.Players[0].RentEarned != fuelRates[1]+g.Visit.Roll*FuelStep {
		t.Fatal("double charge on stop")
	}
	g.Current = 0
	g.begin()
	check(t, g, Action{Type: "sell", Arg: 9})
	if g.Players[0].Count != 0 || g.Plots[10].Owner != -1 {
		t.Fatal("split sale")
	}
}

func TestStreetModifiers(t *testing.T) {
	g := fresh()
	for _, i := range []int{1, 2, 3, 12} {
		owned(g, i, 0, 1, "house")
	}
	owned(g, 9, 0, 1, "hotel")
	if g.Plots[1].Bonus != 40 || g.Plots[12].Bonus != 0 || g.Plots[9].Bonus != 0 || g.rent(1) != g.site(1).Base*140/100 {
		t.Fatal("incorrect street bonus")
	}
	g.Expensive, g.Until = Sites[4].Street, 2
	g.move(4, nil)
	if g.Cost != g.site(4).Price*13/10 || g.ask(9) != g.site(9).Price {
		t.Fatal("incorrect premium")
	}
	g = fresh()
	owned(g, 1, 1, 3, "house")
	owned(g, 2, 1, 1, "house")
	owned(g, 9, 1, 2, "hotel")
	g.overhaul()
	g.revalue()
	if g.Plots[1].Level != 2 || g.Plots[2].Owner != -1 || g.Plots[2].Level != 0 || g.Plots[2].Building != "" || g.Plots[9].Level != 2 {
		t.Fatal("overhaul did not isolate the street")
	}
	g.Current = 1
	g.begin()
	g.move(2, nil)
	if g.Phase != "buy" {
		t.Fatal("old owner must purchase again")
	}
	check(t, g, Action{Type: "accept"})
	if g.Plots[2].Level != 1 || g.Plots[2].Rent == 0 {
		t.Fatal("rebuild failed")
	}
}

func TestLegacyDestructionAndReplies(t *testing.T) {
	for _, response := range []string{"none", "guard", "defend"} {
		g := fresh()
		owned(g, 1, 1, 5, "house")
		// An outstanding order from a previous release still has a deadline.
		g.Plots[1].Due = 2
		g.Current = 1
		g.begin()
		switch response {
		case "guard":
			g.Players[1].Hand = []string{"guard"}
		case "defend":
			check(t, g, Action{Type: "defend", Arg: 1})
		}
		g.Round = 2
		g.closePeriod()
		g.revalue()
		want := 5
		if response == "none" {
			want = 0
		}
		if g.Plots[1].Level != want || g.Plots[1].Due != 0 {
			t.Fatal(response, g.Plots[1])
		}
	}
}

func TestExternalRoute(t *testing.T) {
	for _, status := range []string{"hospital", "jail"} {
		g := fresh()
		base, exit := Hospital, HospitalExit
		if status == "jail" {
			base, exit = Jail, JailExit
		}
		g.detain(status, "测试")
		for g.restDay() {
		}
		g.begin()
		g.move(3, nil)
		if p := g.Players[0]; p.Pos != base+3 || p.ReturnLeft != 2 || len(g.Last.Path) != 3 {
			t.Fatal(p)
		}
		g.Current = 0
		g.begin()
		g.move(2, nil)
		if p := g.Players[0]; p.Pos != exit || p.ReturnLeft != 0 || g.Last.Path[0] != base+4 {
			t.Fatal(p)
		}
	}
}

func TestAllRuleCombinations(t *testing.T) {
	for mask := 0; mask < 64; mask++ {
		rules := Rules{Hospital: mask&1 > 0, Jail: mask&2 > 0, Stocks: mask&4 > 0, Lottery: mask&8 > 0, Damage: mask&16 > 0, StreetEvents: mask&32 > 0}
		g := NewWithRules([]string{"A", "B", "C", "D"}, 40, int64(mask), rules)
		for steps := 0; g.Phase != "done"; steps++ {
			if steps > 1600 {
				t.Fatal("stalled", mask)
			}
			check(t, g, g.BotAction())
			for _, p := range g.Players {
				if (!rules.Hospital && p.Pos >= Hospital && p.Pos < Jail) || (!rules.Jail && p.Pos >= Jail) {
					t.Fatal("disabled branch", mask)
				}
				if !rules.Stocks && p.Shares != [4]int{} {
					t.Fatal("disabled stocks")
				}
				if !rules.Lottery && len(p.Tickets) > 0 {
					t.Fatal("disabled lottery")
				}
			}
		}
		if !rules.Stocks && len(g.History[0]) != len(History[0]) {
			t.Fatal("market changed when disabled")
		}
	}
}

func TestOnlyThreeFixedDirectionSigns(t *testing.T) {
	g := fresh()
	count := map[string]int{}
	for _, s := range Sites {
		count[s.Kind]++
	}
	if count["detour"] != 3 || count["shop"] != 7 || count["event"] != 10 || Sites[119].Kind != "shop" || Sites[104].Kind != "event" {
		t.Fatal(count)
	}
	// An old roaming sign may be on a residential road. Drop only the sign.
	g.Plots[1].Hazard = "detour"
	g.Players[0].Detour = 1
	g = continueGame(t, g)
	if g.Players[0].Detour != 1 || g.Plots[1].Hazard != "" {
		t.Fatal("legacy sign migration")
	}
	for g.Round = 1; g.Round <= 150; g.Round++ {
		g.refreshHazards()
		for i, b := range g.Plots {
			if b.Hazard == "detour" || (Sites[i].Kind == "detour" && b.Hazard != "") {
				t.Fatalf("period %d, cell %d: %s", g.Round, i, b.Hazard)
			}
		}
	}
}
