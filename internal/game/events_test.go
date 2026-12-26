package game

import (
	"bytes"
	"encoding/json"
	"os"
	"slices"
	"strings"
	"testing"
)

// Arrange owners, services, a demolition order and rescue targets. Test
// each event directly, rather than depending on a lucky full-game draw.
func eventScenario(id string) *Game {
	g := New([]string{"甲", "乙", "丙", "丁"}, 45, 131)
	g.Rules.DrawFirst = false
	g.Serial = 1
	g.Last = &Move{Serial: 1, Who: 0, From: 0, To: 5, Steps: 5, Path: []int{1, 2, 3, 4, 5}}
	for i := range g.Plots {
		g.Plots[i].Hazard = ""
	}
	for i := range g.Players {
		g.Players[i].Hand = nil
	}
	p := &g.Players[0]
	p.Pos, p.Cash, p.RentEarned = 5, 200000, 10000
	p.Hand = []string{"plan"}
	if id == "express" {
		p.Hand = append(p.Hand, "bike")
	}
	if id == "backOnTrack" {
		p.Detour = 1
	}
	g.Players[1].Pos = 4
	g.Players[2].Pos = 9
	g.Players[3].Pos = 17
	owned(g, 1, 0, 1, "house")
	owned(g, 2, 0, 2, "house")
	owned(g, 3, 0, 1, "house")
	owned(g, 4, 1, 2, "house")
	owned(g, 9, 1, 2, "hotel")
	owned(g, 29, 0, 1, "hotel")
	owned(g, 34, 0, 1, "park")
	owned(g, 47, 0, 1, "gas")
	g.Plots[1].Hazard = "pit"
	g.Plots[1].Placed = true
	g.Plots[2].Due = 2
	g.Plots[4].Meeting = true
	g.Players[2].Stay = &HotelStay{Anchor: 9, Days: 3, Left: 2, Rate: g.rent(9)}
	if id == "sanctuary" {
		g.detainAt(3, "hospital", "测试")
	}
	if id == "lawyer" {
		g.detainAt(3, "jail", "测试")
	}
	return g
}

func TestIllustratedEvents(t *testing.T) {
	ids, art, titles := map[string]bool{}, map[string]bool{}, map[string]bool{}
	good := 0
	for _, item := range EventBook {
		t.Run(item.ID, func(t *testing.T) {
			if ids[item.ID] || titles[item.Title] || item.ID == "" || item.Chapter == "" || item.Title == "" || item.Story == "" || item.Effect == "" || item.Condition == "" {
				t.Fatal("missing or duplicate story", item)
			}
			ids[item.ID], titles[item.Title] = true, true
			if item.Good {
				good++
			}
			picture, err := os.ReadFile("../../web/events/" + item.ID + ".webp")
			if err != nil || len(picture) < 1000 || !bytes.Equal(picture[8:12], []byte("WEBP")) || art[string(picture)] {
				t.Fatal("missing or repeated illustration", err)
			}
			art[string(picture)] = true
			g := eventScenario(item.ID)
			targets := g.eventTargets()
			if !g.canDraw(item.ID, &targets) {
				t.Fatal("event is unreachable in scenario")
			}
			g.resolveEvent(item.ID, &targets)
			if len(g.Events) != 1 {
				t.Fatal("no dispatch")
			}
			e := g.Events[0]
			if e.Result == "" || strings.Contains(e.Result, "%!") || e.ID != item.ID || e.Serial != 1 || e.Who != 0 || e.Round != 1 || e.Pending != (g.Phase == "target") {
				t.Fatal("invalid report", e)
			}
			if e.Pending {
				g = restoreEvent(t, g)
				check(t, g, Action{Type: "accept", Arg: g.targetOptions()[0]})
				if len(g.Events) != 1 || g.Events[0].Pending || g.Events[0].Result == e.Result || g.Last.Outcome != g.Events[0].Result {
					t.Fatal("target did not resolve in place")
				}
			}
			for _, p := range g.Players {
				if len(p.Hand) > HandLimit || p.Cash < 0 || p.Points < 0 {
					t.Fatal("invalid award", p)
				}
			}
		})
	}
	if len(ids) < 108 || good*4 < len(ids)*3 || EventMS != 3000 {
		t.Fatal(len(ids), good, EventMS)
	}
}

func restoreEvent(t *testing.T, g *Game) *Game {
	t.Helper()
	raw, err := json.Marshal(g.Checkpoint())
	if err != nil {
		t.Fatal(err)
	}
	var save Checkpoint
	if err = json.Unmarshal(raw, &save); err != nil {
		t.Fatal(err)
	}
	restored, err := save.Restore(112)
	if err != nil {
		t.Fatal(err)
	}
	return restored
}

func TestDrawWindowsAndRules(t *testing.T) {
	for _, rules := range []Rules{{}, DefaultRules()} {
		g := NewWithRules([]string{"甲", "乙", "丙"}, 45, 732, rules)
		twists := 0
		for n := 1; n <= 512; n++ {
			// Preserve the draw/history but replace the board each time.
			before := g.LastEvent
			next := NewWithRules([]string{"甲", "乙", "丙"}, 45, 10, rules)
			next.Serial, next.LastEvent, next.rng, next.Events = n, before, g.rng, g.Events
			next.clock.Tile = g.clock.Tile
			next.Players[0].Pos = 5
			next.event()
			g = next
			if before == g.LastEvent || len(g.Events) != min(eventHistory, n) {
				t.Fatal(n, g.LastEvent)
			}
			if !rules.Stocks && slices.Contains([]string{"news", "downturn", "rebuild", "choosePark", "ill", "jail", "audit", "checkup", "pit", "proof", "free", "nearestHospital", "nearestJail", "moon", "carnival", "wreck", "guard", "lower", "bulldozer", "scout"}, g.LastEvent) {
				t.Fatal("disabled option drawn", g.LastEvent)
			}
			if !eventByID[g.LastEvent].Good {
				twists++
			}
			if n%5 == 0 && twists != n/5 {
				t.Fatal("wrong road-event mix", n, twists)
			}
			bad := 0
			for _, e := range g.Events[max(0, len(g.Events)-4):] {
				if !eventByID[e.ID].Good {
					bad++
				}
			}
			if bad > 1 {
				t.Fatal("less than 75% good in a four-draw window")
			}
		}
		if twists < 1 || twists > 128 {
			t.Fatal("unexpected odds", twists)
		}
	}
}

func TestEventOutcomes(t *testing.T) {
	g := fresh()
	owned(g, 1, 0, 2, "house")
	owned(g, 2, 0, 1, "house")
	owned(g, 3, 1, 1, "house")
	owned(g, 9, 1, 2, "hotel")
	g.Players[0].Hand = []string{"guard"}
	targets := g.eventTargets()
	g.resolveEvent("overhaul", &targets)
	if g.Plots[1].Level != 2 || g.Plots[2].Level != 0 || g.Plots[3].Level != 0 || g.Plots[2].Owner != -1 || g.Plots[3].Owner != -1 || g.Plots[9].Level != 2 || !strings.Contains(g.Events[0].Result, "青禾路") {
		t.Fatal(g.Events)
	}
	g = fresh()
	g.Players[0].Pos = 5
	g.Players[1].Pos = 10
	g.Players[2].Pos = 119
	targets = g.eventTargets()
	g.resolveEvent("nearestJail", &targets)
	if g.Players[1].Wait != 3 || g.Players[2].Wait != 0 || !strings.Contains(g.Events[0].Result, "乙") {
		t.Fatal(g.Events)
	}
	if distanceToStop(119, 2) != 3 || distanceToStop(HospitalExit, Hospital) != 5 || distanceToStop(JailExit-1, Jail+4) != 2 {
		t.Fatal("branch distance")
	}
	g = fresh()
	g.Players[0].Hand = []string{"plan", "plan", "plan", "plan", "plan"}
	targets = g.eventTargets()
	g.resolveEvent("commute", &targets)
	if !g.Players[0].has("bike") || g.Players[0].has("car") || g.Players[0].Points != StartPoints+2 {
		t.Fatal("partial award", g.Events)
	}
}

func TestReverseUntilNextToggle(t *testing.T) {
	g := fresh()
	p := &g.Players[0]
	p.Hand = []string{"reverse"}
	for _, invalid := range []int{-1, 3, Loop} {
		if err := g.Apply(0, Action{Type: "card", Card: "reverse", Arg: invalid}); err == nil || !p.has("reverse") || g.Used {
			t.Fatal("invalid target", invalid)
		}
	}
	check(t, g, Action{Type: "card", Card: "reverse", Arg: 0})
	if p.Detour != 1 || !g.Used || g.Phase != "roll" || g.Serial != 0 || p.has("reverse") {
		t.Fatal("card must leave a normal throw")
	}
	p.Pos = 16
	for n := 0; n < 4; n++ {
		g.Current = 0
		g.begin()
		g.move(1, nil)
		if p.Pos != 15-n || p.Detour != 1 {
			t.Fatal("direction expired", n, p.Pos)
		}
	}
	g.Current = 1
	g.begin()
	g.Players[1].Hand = []string{"reverse"}
	check(t, g, Action{Type: "card", Card: "reverse", Arg: 0})
	if p.Detour != 0 || g.Players[1].Detour != 0 {
		t.Fatal("opponent did not restore forward direction")
	}
	g.Current = 0
	g.begin()
	p.Pos = 31
	g.move(1, nil)
	if p.Detour != 1 {
		t.Fatal("fixed road sign")
	}
	g.Current = 0
	g.begin()
	p.Pos = 2
	g.Plots[1].Hazard = "detour"
	g.move(1, nil)
	if p.Detour != 0 {
		t.Fatal("road drop should undo previous reversal")
	}
	p.Detour = 2
	g = restoreEvent(t, g)
	if g.Players[0].Detour != 1 {
		t.Fatal("old save")
	}
}

func TestNewsPricesOnceAndResumesNormalRange(t *testing.T) {
	for _, id := range []string{"news", "downturn"} {
		g := fresh()
		g.Serial = 1
		g.Players[0].Pos = 5
		before := g.Prices
		targets := g.eventTargets()
		g.resolveEvent(id, &targets)
		i := slices.Index(g.ShockRound[:], g.Round)
		if i < 0 || g.canDraw("downturn", &targets) || g.canDraw("news", &targets) {
			t.Fatal("multiple shocks in one period")
		}
		delta := g.Prices[i] - before[i]
		if (delta > 0) != (id == "news") || absRate(delta)*100 < 6*before[i] || absRate(delta)*100 > 8*before[i] || !strings.Contains(g.Events[0].Result, Stocks[i]) {
			t.Fatal(id, g.Events)
		}
		g = restoreEvent(t, g)
		locked := g.Prices[i]
		g.reprice()
		if g.Prices[i] != locked || len(g.History[i]) != len(History[i])+1 {
			t.Fatal("double counted news")
		}
		g.Round++
		if slices.Contains(g.newsCandidates(), i) {
			t.Fatal("consecutive news")
		}
		for n := 0; n < 40; n++ {
			prev := g.Prices
			g.reprice()
			up, down := false, false
			for j, price := range g.Prices {
				d := price - prev[j]
				if d == 0 || absRate(d)*100 > prev[j]*PriceLimit {
					t.Fatal("normal limit", d)
				}
				up = up || d > 0
				down = down || d < 0
			}
			if !up || !down {
				t.Fatal("no downside or no upside")
			}
			g.Round++
		}
	}
}

func TestActiveEventOriginsSurviveAndExpire(t *testing.T) {
	g := eventScenario("detour")
	targets := g.eventTargets()
	g.resolveEvent("detour", &targets)
	g = restoreEvent(t, g)
	p := &g.Players[0]
	if p.ReverseSource == nil || p.ReverseSource.ID != "detour" || p.ReverseSource.Who != 0 || p.Detour != 1 {
		t.Fatal("missing source of reverse movement")
	}
	g.flipDirection(0)
	g.flipDirection(0)
	if p.ReverseSource != nil {
		t.Fatal("ordinary reversal reused an old event")
	}
	g = eventScenario("chooseHospital")
	targets = g.eventTargets()
	g.resolveEvent("chooseHospital", &targets)
	g = restoreEvent(t, g)
	check(t, g, Action{Type: "accept", Arg: 1})
	g = restoreEvent(t, g)
	p = &g.Players[1]
	if p.WaitSource == nil || p.WaitSource.ID != "chooseHospital" || p.WaitSource.Who != 0 || p.WaitSource.Round != 1 || p.Wait != 2 {
		t.Fatalf("wrong ongoing hospital event %+v, days %d", p.WaitSource, p.Wait)
	}
	p.Hand = []string{"proof"}
	if g.detainAt(1, "jail", "test") || p.WaitSource == nil {
		t.Fatal("blocked event cleared active source")
	}
	if !g.detainAt(1, "jail", "test") || p.WaitSource != nil {
		t.Fatal("fixed square inherited event source")
	}
	g.detainFromEvent(1, "hospital", "test", "flu")
	g.Current = 1
	for p.Wait > 0 {
		g.restDay()
	}
	if p.WaitSource != nil {
		t.Fatal("released player still carries a hospital event")
	}
}

func TestStockNewsCapturesTheAffectedStockAtEventTime(t *testing.T) {
	for _, id := range []string{"news", "downturn", "typo", "liftoff"} {
		g := fresh()
		g.Serial = 1
		for i := range g.Prices {
			g.Players[1].adjustShares(i, Lot, g.Prices[i])
		}
		var news *StockNews
		if id == "news" || id == "downturn" {
			tar := g.eventTargets()
			g.resolveEvent(id, &tar)
			g = restoreEvent(t, g)
			news = g.Events[0].Stock
		} else {
			g.reprice()
			news = g.applyCity(id, g.cityOrder()).Stock
		}
		ticker := slices.Index(g.ShockRound[:], g.Round)
		if ticker < 0 || news == nil || news.Ticker != ticker || news.Holders != [4]bool{false, true, false, false} {
			t.Fatal(id, ticker, news)
		}
		g.Players[1].adjustShares(ticker, -Lot, g.Prices[ticker])
		g.Players[0].adjustShares((ticker+1)%4, Lot, 100)
		if !news.Holders[1] || g.stockNews(ticker).Holders[0] || g.stockNews(ticker).Holders[1] {
			t.Fatal("wrong stock or live holdings")
		}
	}
}

func TestDamageGetsAVisibleWindowAfterTheStory(t *testing.T) {
	g := New([]string{"甲", "乙"}, 150, 66)
	g.Events = []EventReport{{ID: "overhaul", Serial: 21}}
	if g.EventDelay(20) != 0 || g.EventDelay(21) != EventMS {
		t.Fatal("stale report or standard hold")
	}
	for _, level := range []int{0, 2} {
		g.Activity = []TurnResult{{Serial: 21, Changes: []PlotChange{{Pos: 12, Before: level + 1, Level: level}}}}
		if g.EventDelay(21) != EventMS+DamageMS {
			t.Fatal("demolition or downgrade was hidden")
		}
	}
}
