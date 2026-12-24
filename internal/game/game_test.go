package game

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func fresh() *Game {
	g := New([]string{"甲", "乙", "丙"}, 20, 88)
	for i := range g.Plots {
		g.Plots[i].Hazard = ""
	}
	for i := range g.Players {
		g.Players[i].Hand = nil
	}
	g.Hot = 3
	g.revalue()
	return g
}
func check(t *testing.T, g *Game, a Action) {
	t.Helper()
	if err := g.Apply(g.Current, a); err != nil {
		t.Fatalf("phase %s, %+v: %v", g.Phase, a, err)
	}
}
func owned(g *Game, pos, owner, level int, kind string) {
	b := &g.Plots[pos]
	b.Owner, b.Level, b.Building = owner, level, kind
	g.revalue()
}

func TestAllBotsTerminate(t *testing.T) {
	nGames, nTurns, nOut := 0, 0, 0
	for seats := 2; seats <= 4; seats++ {
		for seed := int64(0); seed < 80; seed++ {
			rounds := []int{12, 20, 32}[seed%3]
			g := New([]string{"甲", "乙", "丙", "丁"}[:seats], rounds, seed)
			nGames++
			for step := 0; g.Phase != "done"; step++ {
				if step > seats*rounds*9 {
					t.Fatalf("game stalled at seed %d", seed)
				}
				if g.Players[g.Current].Out {
					t.Fatal("eliminated player was scheduled")
				}
				if g.Phase == "roll" && !g.Used && !g.Built && !g.BoughtTicket && !g.Traded {
					nTurns++
				}
				check(t, g, g.BotAction())
				for id, p := range g.Players {
					if p.Cash < 0 || p.Worth < p.Cash || p.Pos < 0 || p.Pos >= Jail+5 || len(p.Hand) > HandLimit || p.Wait < 0 || p.Wait > 2 || (p.Status == "") != (p.Wait == 0) {
						t.Fatalf("invalid player %d at %d: %+v", id, seed, p)
					}
					if p.Out && p.Worth != 0 {
						t.Fatal("insolvent player retained assets")
					}
				}
				for i, b := range g.Plots {
					if (b.Owner < 0 && b.Level != 0) || b.Level > Sites[i].Limit() || b.Rent < 0 || b.Meeting && b.Hazard != "" || b.Owner >= seats {
						t.Fatalf("invalid plot %d: %+v", i, b)
					}
				}
			}
			if g.Round != rounds && g.activeCount() > 1 {
				t.Fatal("ended too soon")
			}
			for i, p := range g.Ranking {
				if g.Players[p].Out {
					nOut++
				}
				if i > 0 && g.Players[p].Worth > g.Players[g.Ranking[i-1]].Worth {
					t.Fatal("ranking is not sorted")
				}
			}
		}
	}
	t.Logf("%d games, %d turns, %d bankruptcies", nGames, nTurns, nOut)
}

func TestLargeAndSmall(t *testing.T) {
	for choice, building := range Buildings {
		g := fresh()
		g.move(9, nil)
		check(t, g, Action{Type: "accept", Arg: choice})
		if b := g.Plots[9]; b.Level != 1 || b.Building != building.ID || b.Owner != 0 || g.Players[0].Cash != StartCash-Sites[9].Price || g.Players[0].Worth != StartCash {
			t.Fatal(b)
		}
		g.Current = 0
		g.begin()
		check(t, g, Action{Type: "build", Arg: 9})
		if g.Plots[9].Level != 2 {
			t.Fatal("remote upgrade")
		}
		g.land(1)
		if g.Phase != "upgrade" || g.Cost != Sites[9].Price/4 {
			t.Fatal("visit discount")
		}
		check(t, g, Action{Type: "accept"})
		g.Current = 0
		g.begin()
		if g.Apply(0, Action{Type: "build", Arg: 9}) == nil {
			t.Fatal("upgrading past limit")
		}
	}
	g := fresh()
	g.move(1, nil)
	check(t, g, Action{Type: "accept"})
	for i := 2; i <= 5; i++ {
		g.Current = 0
		g.begin()
		check(t, g, Action{Type: "build", Arg: 1})
		if g.Plots[1].Level != i {
			t.Fatal(i)
		}
	}
	if g.Plots[1].Rent != Sites[1].Base*580/100 {
		t.Fatal("top rent")
	}
}

func TestDistinctIncomeAndDebt(t *testing.T) {
	g := fresh()
	owned(g, 9, 1, 2, "gas")
	g.move(12, nil)
	if g.Players[0].Cash != StartCash-240 || g.Players[1].Cash != StartCash+240 {
		t.Fatal("drive-through fee")
	}
	owned(g, 29, 2, 3, "park")
	g.closePeriod()
	if g.Players[2].Cash != StartCash+450+Stipend {
		t.Fatal("park income")
	}
	g = fresh()
	owned(g, 9, 1, 1, "hotel")
	if g.rent(9) != (Sites[9].Base*135+50)/100 {
		t.Fatal("hotel markup")
	}
	g.Players[0].Cash = 10
	g.Players[0].Shares[0] = 10
	owned(g, 2, 0, 1, "house")
	g.pay(0, 1, 1800, "欠款")
	if p := g.Players[0]; p.Cash != 260 || p.Shares[0] != 0 || g.Plots[2].Owner != -1 || p.Out {
		t.Fatal(p)
	}
	g.pay(0, 1, 1000, "欠款")
	if !g.Players[0].Out || g.Players[1].Cash != StartCash+2060 {
		t.Fatal("incorrect recovery")
	}
}

func TestDetentionAndRelease(t *testing.T) {
	for _, tc := range []struct {
		hazard    string
		pos, cost int
	}{{"pit", Hospital, 600}, {"audit", Jail, 800}} {
		g := fresh()
		g.Plots[1].Hazard = tc.hazard
		owned(g, 9, 0, 1, "hotel")
		g.move(1, nil)
		p := &g.Players[0]
		if p.Wait != 2 || p.Pos != tc.pos || g.Plots[1].Hazard != "" || g.rent(9) != 0 {
			t.Fatal("detention")
		}
		g.Current = 0
		g.begin()
		check(t, g, Action{Type: "skip"})
		if p.Wait != 1 {
			t.Fatal("time not deducted")
		}
		g.Current = 0
		g.begin()
		check(t, g, Action{Type: "accept"})
		if p.Wait != 0 || p.Cash != StartCash-tc.cost || g.Phase != "roll" || g.rent(9) == 0 {
			t.Fatal("release")
		}
		g = fresh()
		g.Players[0].Hand = []string{"proof"}
		g.Plots[1].Hazard = tc.hazard
		g.move(1, nil)
		if g.Players[0].Wait != 0 || g.Phase != "buy" || len(g.Players[0].Hand) != 0 {
			t.Fatal("proof")
		}
	}
}

func TestToolsMeetAndPass(t *testing.T) {
	g := fresh()
	owned(g, 2, 0, 1, "house")
	g.Players[0].Hand = []string{"meet", "bike"}
	check(t, g, Action{Type: "card", Card: "meet", Arg: 2})
	if g.Apply(0, Action{Type: "card", Card: "bike"}) == nil {
		t.Fatal("second active tool")
	}
	g.Current = 1
	g.begin()
	g.Players[1].Hand = []string{"pass", "plan"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 5})
	if g.Players[1].Pos != 2 || g.Plots[2].Meeting || g.Players[1].Cash != StartCash || len(g.Players[1].Hand) != 0 {
		t.Fatal("meeting or waiver")
	}
	g.Players[2].Hand = []string{"take"}
	check(t, g, Action{Type: "card", Card: "take", Arg: 2})
	if g.Plots[2].Owner != 2 || g.Players[0].Cash != StartCash+2250 || g.Players[2].Cash != StartCash-2250 {
		t.Fatal("takeover")
	}
}

func TestStocksAndJackpot(t *testing.T) {
	g := fresh()
	check(t, g, Action{Type: "trade", Qty: 20, Arg: 0})
	if g.Players[0].Cash != StartCash-2000 || g.Players[0].Worth != StartCash {
		t.Fatal("trade")
	}
	if g.Apply(0, Action{Type: "trade", Qty: -10, Arg: 0}) == nil {
		t.Fatal("second order")
	}
	check(t, g, Action{Type: "ticket", Arg: 5})
	if g.Pot != 2200 || g.Apply(0, Action{Type: "ticket", Arg: 3}) == nil {
		t.Fatal("ticket price/limit")
	}
	for i := 0; i < 2; i++ {
		g.Players[i].Tickets = nil
		for n := 1; n <= Numbers; n++ {
			g.Players[i].Tickets = append(g.Players[i].Tickets, n)
		}
	}
	g.draw()
	if g.LastDraw == 0 || g.Pot != 2000 || g.Players[1].Cash != StartCash+1100 || len(g.Players[0].Tickets) != 0 {
		t.Fatal("split draw")
	}
	g.begin()
	check(t, g, Action{Type: "trade", Qty: -20, Arg: 0})
	if g.Players[0].Cash != StartCash-200+1100 {
		t.Fatal("sale")
	}
}

func TestInvalidActionIsAtomic(t *testing.T) {
	g := fresh()
	g.Players[0].Hand = []string{"plan", "take", "pass", "pit"}
	before, _ := json.Marshal(g)
	hand := append([]string(nil), g.Players[0].Hand...)
	for _, a := range []Action{
		{Type: "sell", Arg: -1}, {Type: "build", Arg: 33}, {Type: "card", Card: "plan", Arg: 0},
		{Type: "card", Card: "take", Arg: 99}, {Type: "card", Card: "pass"}, {Type: "card", Card: "pit", Arg: 2},
		{Type: "trade", Arg: 1, Qty: 2147483647}, {Type: "trade", Arg: 0, Qty: -10}, {Type: "ticket", Arg: 13}, {Type: "accept"},
	} {
		if g.Apply(0, a) == nil {
			t.Fatalf("accepted %+v", a)
		}
	}
	if g.Apply(2, Action{Type: "roll"}) == nil {
		t.Fatal("out of turn")
	}
	after, _ := json.Marshal(g)
	if !reflect.DeepEqual(before, after) || !reflect.DeepEqual(hand, g.Players[0].Hand) {
		t.Fatal("mutated on failure")
	}
	if strings.Contains(string(after), `"plan"`) {
		t.Fatal("leaked hand")
	}
}

func TestReverseAndWrap(t *testing.T) {
	g := fresh()
	g.Players[0].Pos = 119
	g.move(1, nil)
	if g.Players[0].Cash != StartCash+2200 {
		t.Fatal("payday")
	}
	g.Players[1].Pos = 2
	g.move(-2, nil)
	if g.Players[1].Cash != StartCash {
		t.Fatal("reverse payroll")
	}
}

func TestDetourAndVehicles(t *testing.T) {
	for _, tc := range []struct {
		card string
		n    int
	}{{"bike", 2}, {"car", 3}} {
		g := fresh()
		p := &g.Players[0]
		p.Hand = []string{tc.card}
		g.Plots[1].Hazard = "detour"
		g.move(1, []int{1})
		if p.Detour != 2 {
			t.Fatal("missed detour")
		}
		check(t, g, Action{Type: "skip"})
		g.Current = 0
		g.begin()
		check(t, g, Action{Type: "card", Card: tc.card})
		if len(g.Last.Dice) != tc.n || p.Detour != 1 || len(p.Hand) != 0 {
			t.Fatal("vehicle count")
		}
		total := 0
		for _, v := range g.Last.Dice {
			if v < 1 || v > 6 {
				t.Fatal(v)
			}
			total += v
		}
		if g.Last.Steps != -total {
			t.Fatal("wrong direction or distance")
		}
		g.Current = 0
		g.begin()
		check(t, g, Action{Type: "roll"})
		if len(g.Last.Dice) != 1 || g.Last.Steps >= 0 || p.Detour != 0 {
			t.Fatal("vehicle or direction persisted incorrectly")
		}
		g.Current = 0
		g.begin()
		g.move(1, []int{1})
		if g.Last.Steps != 1 {
			t.Fatal("never recovered")
		}
	}
}
