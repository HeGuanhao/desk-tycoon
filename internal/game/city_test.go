package game

import (
	"encoding/json"
	"math/rand"
	"os"
	"reflect"
	"strings"
	"testing"
)

func TestSevenPeriodNewsAndIndependentBags(t *testing.T) {
	seen := map[string]int{}
	for _, on := range []bool{true, false} {
		for seed := int64(1); seed <= 40; seed++ {
			rules := Rules{CityNews: true, Stocks: on, StreetEvents: on, Lottery: true}
			g := NewWithRules([]string{"甲", "乙", "丙", "丁"}, 150, seed, rules)
			owned(g, 1, 1, 2, "house")
			prev, bad, good := 0, -10, 0
			for g.Phase != "done" {
				before, start := len(g.City), len(g.Log)
				g.Current = 3
				g.endTurn()
				if len(g.City) == before {
					continue
				}
				idx := len(g.City) - 1
				s := g.City[idx]
				if s.Round-prev != 7 || s.Round != (idx+1)*CityInterval || s.Result == "" || idx > 0 && s.ID == g.City[idx-1].ID {
					t.Fatal("wrong issue", g.City)
				}
				notices := 0
				for _, r := range g.Log[start:] {
					if r.Topic == "news" {
						notices++
						if r.Who != -1 || r.Round != s.Round || r.Text != "园区新闻 · "+cityInfo(s.ID).Title+" · "+s.Result {
							t.Fatal("news differs from its public receipt", s, r)
						}
					}
				}
				if notices != 1 {
					t.Fatal("expected one public notice", s, notices)
				}
				prev = s.Round
				seen[s.ID]++
				if !on && (s.ID == "liftoff" || s.ID == "typo" || s.ID == "lanterns") {
					t.Fatal("disabled news", s.ID)
				}
				if cityInfo(s.ID).Good {
					good++
				} else {
					if idx-bad < 4 {
						t.Fatal("two penalties too close", g.City)
					}
					bad = idx
				}
				if (idx+1)%5 == 0 && good != (idx+1)*4/5 {
					t.Fatal("not four good in five", good, idx)
				}
			}
			if len(g.City) != 21 || len(g.Months) != 5 || len(g.Draws) != 10 {
				t.Fatal(seed, g.City, len(g.Months), len(g.Draws))
			}
		}
	}
	for _, entry := range CityBook {
		if seen[entry.ID] == 0 {
			t.Fatal("never appeared", entry.ID, seen)
		}
	}
	g := NewWithRules([]string{"甲", "乙"}, 120, 4, Rules{})
	for g.Phase != "done" {
		g.Current = 1
		g.endTurn()
	}
	if len(g.City) != 0 || len(g.Months) != 4 || g.BulletinDelay(120) != 0 {
		t.Fatal("disabled news, monthly reports")
	}
}

func TestCityCardSetAndCaps(t *testing.T) {
	data, err := os.ReadFile("../../web/city.webp")
	if err != nil || len(data) < 100 || string(data[8:12]) != "WEBP" || len(CityBook) != 12 {
		t.Fatal("expected the 4 x 3 news illustration sheet")
	}
	for index, info := range CityBook {
		t.Run(info.ID, func(t *testing.T) {
			g := fresh()
			owned(g, 1, 0, 2, "house")
			g.Players[1].Cash -= 50_000
			g.Players[2].Cash -= 90_000
			g.Players[1].Hand = make([]string, HandLimit)
			g.Players[2].Points = 0
			g.revalue()
			ids := g.cityOrder()
			for i := 0; i < 4; i++ {
				g.History[i] = append(g.History[i], g.Prices[i]+(1-i)*10)
				g.Prices[i] += (1 - i) * 10
			}
			if !g.cityAvailable(info.ID, ids) {
				t.Fatal("fixture", info.ID)
			}
			if info.Art != index {
				t.Fatal("illustration order", info.Art, index)
			}
			old := append([]Player(nil), g.Players...)
			e := g.applyCity(info.ID, ids)
			if e.Result == "" || e.Round != g.Round || e.ID != info.ID || info.Title == "" || info.Lead == "" || info.Rule == "" {
				t.Fatal(e)
			}
			for i, p := range g.Players {
				if (info.ID != "equalizer" && old[i].Cash != p.Cash) || absRate(old[i].Cash-p.Cash) > 50_000 || p.Points < 0 || p.Cash < 0 || p.Wait != old[i].Wait || p.Out != old[i].Out || len(p.Hand) > HandLimit {
					t.Fatal("impact too large", p)
				}
			}
			switch info.ID {
			case "equalizer":
				want := (old[0].Worth - old[2].Worth) / 20 / 1000 * 1000
				if old[0].Cash-g.Players[0].Cash != want || g.Players[2].Cash-old[2].Cash != want || old[1].Cash != g.Players[1].Cash {
					t.Fatal("not bounded", g.Players)
				}
				g.Players[0].Cash = 9999
				if g.cityTax(ids) != 0 {
					t.Fatal("could force sale")
				}
			case "cycling":
				if g.Players[1].Points != old[1].Points+2 || !g.Players[2].has("bike") {
					t.Fatal("full bag")
				}
			case "walk":
				for i, p := range g.Players {
					if p.Points != old[i].Points-min(2, old[i].Points/5) || !reflect.DeepEqual(p.Hand, old[i].Hand) {
						t.Fatal("bridge changed vehicles or charged the wrong amount", p)
					}
				}
			case "typo", "liftoff":
				count := 0
				for i, h := range g.History {
					if g.ShockRound[i] != 0 {
						count++
						x, y := h[len(h)-2], h[len(h)-1]
						if (x < y) != info.Good || absRate(y-x)*100 > x*5 || absRate(y-x)*100 < x*4 || len(h) != len(History[i])+1 || y != g.Prices[i] {
							t.Fatal(x, y, info)
						}
					}
				}
				if count != 1 || len(g.newsCandidates()) != 0 {
					t.Fatal("stacked quote")
				}
			}
		})
	}
}

func TestLanternsPayOnceAndNeverChangeRents(t *testing.T) {
	g := fresh()
	owned(g, 1, 1, 5, "house")
	owned(g, 2, 1, 1, "house")
	owned(g, 9, 2, 3, "park")
	a, b, dividend := g.rent(1), g.rent(2), g.Plots[1].ParkFee
	g.Round = 12
	e := g.applyCity("lanterns", g.cityOrder())
	if e.Until != 0 || e.Street != Sites[1].Street || g.Players[1].Points != StartPoints+3 || g.Players[0].Points != StartPoints+1 || g.Players[2].Points != StartPoints+1 {
		t.Fatal(e, g.Players)
	}
	for _, until := range []int{0, 15} { // including a legacy, unexpired receipt
		e.Until = until
		g.City = []CityStory{e}
		for n := 13; n <= 26; n++ {
			g.Round = n
			g.revalue()
			var receipt TurnResult
			receipt.estate(g, 1)
			if receipt.Hot || receipt.CityRent != 0 || receipt.Rent != a || g.rent(1) != a || g.rent(2) != b || g.Plots[1].ParkFee != dividend {
				t.Fatal(n, receipt, g.Plots[1])
			}
		}
	}
}

func TestCityNewsAloneCannotWin(t *testing.T) {
	for i := int64(0); i < 150; i++ {
		g := fresh()
		g.Round = 12
		g.Rules.WealthGoal = StartCash + 100_000
		g.Players[0].Shares[0] = 10
		g.Players[0].Cash = g.Rules.WealthGoal - 10*g.Prices[0] - 1
		g.Players[0].Basis[0] = g.Prices[0]
		g.rng = rand.New(rand.NewSource(i))
		g.publishCity()
		if g.goalReached() || len(g.City) != 1 {
			t.Fatal(g.City)
		}
	}
}

func TestMonthlyReportFreezesBeforeSharedAward(t *testing.T) {
	g := New([]string{"甲", "乙", "丙"}, 120, 29)
	g.Players[0].Hand = []string{"plan"}
	for i := range g.Plots {
		g.Plots[i].Hazard = ""
	}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	check(t, g, Action{Type: "accept"})
	g.Current = 1
	g.Players[1].Pos = 7
	g.Players[1].Hand = []string{"plan"}
	g.begin()
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	check(t, g, Action{Type: "accept", Arg: 0})
	if g.clock.Accounts[0].Small != 1 || g.clock.Accounts[1].Large != 1 {
		t.Fatal("one large title", g.clock)
	}
	g.Round = 30
	g.Players[2].Cash += 7000
	g.revalue()
	before := append([]Player(nil), g.Players...)
	g.closeMonth()
	g.closeMonth()
	r := g.Months[0]
	if len(g.Months) != 1 || before[2].Cash != g.Players[2].Cash || r.From != 1 || r.Round != 30 || r.Rows[0].Who != 2 || r.Rows[0].Profit != 7000 || g.clock.From != 31 || g.clock.Accounts[0].Small != 0 {
		t.Fatal("incorrect monthly standings", r)
	}
	for _, v := range r.Rows[1:] {
		if v.Profit != 0 || v.Delta >= 0 || v.Large+v.Small != 1 || v.Bonus != 25000 || before[v.Who].Cash+v.Bonus != g.Players[v.Who].Cash || g.clock.Accounts[v.Who].Cash != g.Players[v.Who].Cash {
			t.Fatal("investment counted as income", v)
		}
	}
	g.Players[0].Cash += 15000
	g.Players[0].RentEarned += 15000
	g.Round = 60
	g.closeMonth()
	if g.Months[1].Rows[0].Profit != 15000 || g.Months[1].Rows[0].Rent != 15000 || g.Months[1].Rows[0].Small != 0 {
		t.Fatal(g.Months[1])
	}
}

func TestLegacyNewsResumesAtNextMultipleOfSeven(t *testing.T) {
	// A legacy archive may end one period before the next fixed issue.
	g := fresh()
	g.Rounds, g.Round, g.Current = 150, 14, 2
	g.City = []CityStory{{ID: "coffeeTruck", Round: 13, Result: "旧版新闻"}}
	raw, err := json.Marshal(g.Checkpoint())
	if err != nil {
		t.Fatal(err)
	}
	var c Checkpoint
	if err = json.Unmarshal([]byte(strings.Replace(string(raw), `"calendar":{`, `"calendar":{"due":28,`, 1)), &c); err != nil {
		t.Fatal(err)
	}
	g, err = c.Restore(17)
	if err != nil || len(g.City) != 1 {
		t.Fatal("legacy calendar", err)
	}
	g.endTurn()
	if g.Round != 15 || len(g.City) != 2 || g.City[1].Round != 14 || g.City[0].Result != "旧版新闻" {
		t.Fatal("missing fixed bulletin or duplicated archive", g.City)
	}
	g = restoreEvent(t, g)
	if len(g.City) != 2 {
		t.Fatal("lost calendar after migrating")
	}
}

func TestNewsSharesPeriodWithFixedAnnouncements(t *testing.T) {
	for _, end := range []int{20, 30, 40, 45, 60, 80, 120, 150} {
		g := New([]string{"甲", "乙"}, end, 1234)
		for g.Phase != "done" {
			g.Current = 1
			round := g.Round
			g.endTurn()
			if len(g.City) != round/7 {
				t.Fatal(end, round, g.City)
			}
			if round == 70 && g.BulletinDelay(round) != BulletinMS["city"]+BulletinMS["mayor"] {
				t.Fatal("news collided with a grant")
			}
			if round == 105 && g.BulletinDelay(round) != BulletinMS["city"]+BulletinMS["draw"] {
				t.Fatal("news collided with a draw")
			}
		}
	}
}

func TestNewsAndMonthlyReportSurviveRestart(t *testing.T) {
	g := New([]string{"甲", "乙"}, 150, 1138)
	for g.Round < 111 {
		g.Current = 1
		g.endTurn()
	}
	if len(g.City) != 15 || len(g.Months) != 3 {
		t.Fatal("fixture", g.clock)
	}
	g.clock.Tile = 3
	g.recordPurchase(0, true)
	data, err := json.Marshal(g.Checkpoint())
	if err != nil {
		t.Fatal(err)
	}
	var c Checkpoint
	if err = json.Unmarshal(data, &c); err != nil {
		t.Fatal(err)
	}
	clone, err := c.Restore(765)
	if err != nil || !reflect.DeepEqual(clone.Months, g.Months) || !reflect.DeepEqual(clone.City, g.City) || g.clock != clone.clock {
		t.Fatal("calendar lost", err)
	}
	c.State.City[0].Round = 5
	if _, err = c.Restore(99); err == nil {
		t.Fatal("bad date accepted")
	}
	g = New([]string{"甲", "乙"}, 120, 13)
	g.Round = 21
	g.Players[0].Cash += 30000
	c = g.Checkpoint()
	c.Calendar = Calendar{}
	clone, err = c.Restore(99)
	if err != nil || !clone.clock.Partial || clone.clock.From != 21 {
		t.Fatal("old room", err)
	}
	clone.Round = 30
	clone.closeMonth()
	if !clone.Months[0].Partial || clone.Months[0].Rows[0].Profit != 0 {
		t.Fatal("invented old profit")
	}
}

func TestMonthlyEncouragementOnceOnCloseAndReload(t *testing.T) {
	g := fresh()
	g.Rounds = 120
	for g.Round < 30 {
		g.Current = 2
		g.endTurn()
	}
	for i := range g.Players {
		g.Players[i].Cash = StartCash
	}
	g.Current = 2
	g.Players[0].Cash -= 150_000
	g.Players[1].Cash += 100_000
	g.endTurn()
	m := g.Months[0]
	r := m.Rows[2]
	if r.Who != 0 || r.Bonus != 50_000 || r.Worth != StartCash-150_000+MayorCash || r.Cash+r.Bonus != g.Players[0].Cash || r.Worth+r.Bonus != g.Players[0].Worth || m.Rows[0].Bonus != 0 {
		t.Fatal(m, g.Players)
	}
	before := g.Players[0].Cash
	g = continueGame(t, g)
	if g.Players[0].Cash != before || g.Months[0].Rows[2].Bonus != 50_000 {
		t.Fatal("replay changed award")
	}
	g.Round = 60
	g.closeMonth()
	for _, r := range g.Months[1].Rows {
		if r.Profit != 0 || r.Delta != 0 {
			t.Fatal("award counted as earnings", r)
		}
	}
	all := fresh()
	all.Round = 30
	all.closeMonth()
	for _, r := range all.Months[0].Rows {
		if r.Bonus != 0 {
			t.Fatal("all tied", r)
		}
	}
	out := fresh()
	out.Players[2].Out = true
	out.Players[2].Cash = 0
	out.Players[0].Cash += 100_000
	out.Round = 30
	out.closeMonth()
	if out.Players[2].Cash != 0 || out.Players[1].Cash != StartCash+50_000 {
		t.Fatal("eliminated paid")
	}
}
