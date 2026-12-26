//go:build balance

package game

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
)

// Diagnostic, not a target win rate. Fixed seeds let us compare the same
// strategies with and without shared news as new cards are introduced.
func TestLongBalance(t *testing.T) {
	const games = 100
	for _, period := range []int{80, 120, 150} {
		for _, news := range []bool{false, true} {
			var finalWorth []int
			var issued, good, out, missed, offers, allShares, rents, maxSave, nAwards, nDraws int
			for trial := 1; trial <= games; trial++ {
				rules := DefaultRules()
				rules.CityNews = news
				g := NewWithRules([]string{"甲", "乙", "丙", "丁"}, period, int64(trial*131), rules)
				for steps := 0; g.Phase != "done"; steps++ {
					if steps > period*48 {
						t.Fatal("stalled", trial, period, g.Phase)
					}
					begin := len(g.Log)
					a := g.BotAction()
					if g.Phase == "buy" && a.Card != "steal" {
						offers++
					}
					check(t, g, a)
					for _, e := range g.Log[begin:] {
						if strings.HasPrefix(e.Text, "预算不足，未能购入") {
							missed++
						}
						if e.Delta > 0 && strings.Contains(e.Text, "公园收到") {
							allShares += e.Delta
						}
					}
				}
				for _, p := range g.Players {
					if p.Out {
						out++
					}
					rents += p.RentEarned
				}
				finalWorth = append(finalWorth, g.Players[g.Ranking[0]].Worth)
				for _, s := range g.City {
					issued++
					if cityInfo(s.ID).Good {
						good++
					}
				}
				if trial%10 == 0 {
					b, err := json.Marshal(g.Checkpoint())
					if err != nil {
						t.Fatal(err)
					}
					maxSave = max(maxSave, len(b))
					if len(b) > 4<<20 {
						t.Fatal("room limit", len(b))
					}
				}
				crossCheckMonthlyBooks(t, g)
				nAwards += len(g.Months)
				nDraws += len(g.Draws)
			}
			slices.Sort(finalWorth)
			median := float64(finalWorth[games/2-1]+finalWorth[games/2]) / 2
			t.Logf("%d期 新闻%t 夺冠资产中位数%.1f万 买不起%.2f%%(%d/%d) 破产%d/400 公园分成占收租%.3f%% 利好%d/%d 月报%d 开奖%d 抽样存档最大%d KiB", period, news, median/10000, float64(missed)*100/float64(offers+missed), missed, offers+missed, out, float64(allShares)*100/float64(max(1, rents)), good, issued, nAwards, nDraws, maxSave>>10)
		}
	}
}

func crossCheckMonthlyBooks(t *testing.T, g *Game) {
	t.Helper()
	var profit, cash, rent [4]int
	for n, m := range g.Months {
		if m.From != 1+n*MonthLength || m.Round != (n+1)*MonthLength || m.Partial || len(m.Rows) != len(g.Players) {
			t.Fatal("incomplete month", n, m)
		}
		var seen [4]bool
		for _, r := range m.Rows {
			i := r.Who
			profit[i] += r.Profit
			cash[i] += r.Delta
			rent[i] += r.Rent
			if seen[i] || StartCash+cash[i] != r.Cash || StartCash+profit[i] != r.Worth || r.Small+r.Large > MonthLength || r.Rent < 0 {
				t.Fatal("unbalanced statement", n, r)
			}
			// The award is paid after freezing the figures on this report.
			profit[i] += r.Bonus
			cash[i] += r.Bonus
			seen[i] = true
		}
	}
	for i, a := range g.clock.Accounts {
		if i >= len(g.Players) {
			break
		}
		if a.Cash != StartCash+cash[i] || a.Worth != StartCash+profit[i] || a.Rent != rent[i] {
			t.Fatal("opening balance differs from last statement", i, a)
		}
		if len(g.Months) > 0 && g.Months[len(g.Months)-1].Round == g.Round {
			p := g.Players[i]
			if a.Cash != p.Cash || a.Worth != p.Worth || a.Rent != p.RentEarned {
				t.Fatal("final report differs from settlement", i, g.Round)
			}
		}
	}
}
