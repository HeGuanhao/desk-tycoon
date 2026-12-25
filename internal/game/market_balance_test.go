//go:build balance

package game

import "testing"

// Run identical full games against the previous and current rules. Exclude
// all twelve sample prices when measuring real moves and buy-and-hold risk.
func TestMarketBalance(t *testing.T) {
	const games = 400
	var up, down, flat, losses, gains, mixed, periods, swings, streak int
	var final float64
	for trial := 1; trial <= games; trial++ {
		g := New([]string{"甲", "乙", "丙", "丁"}, 45, int64(131*trial))
		start := g.Prices
		for actions := 0; g.Phase != "done"; actions++ {
			if actions > 4000 {
				t.Fatal("stalled", trial)
			}
			if err := g.Apply(g.Current, g.BotAction()); err != nil {
				t.Fatal(err)
			}
		}
		end := len(g.History[0])
		for j, h := range g.History {
			end = min(end, len(h))
			if g.Prices[j] < start[j] {
				losses++
			} else if g.Prices[j] > start[j] {
				gains++
			}
			final += float64(g.Prices[j]-start[j]) / float64(start[j])
			run := 0
			for n := len(History[j]); n < len(h); n++ {
				d := h[n] - h[n-1]
				switch {
				case d > 0:
					up++
					run++
					streak = max(streak, run)
				case d < 0:
					down++
					run = 0
				default:
					flat++
					run = 0
				}
				if absRate(d)*100 > h[n-1]*3 {
					swings++
				}
			}
		}
		for n := len(History[0]); n < end; n++ {
			gain, loss := false, false
			for _, h := range g.History {
				gain = gain || h[n] > h[n-1]
				loss = loss || h[n] < h[n-1]
			}
			periods++
			if gain && loss {
				mixed++
			}
		}
	}
	if mixed != periods || flat != 0 || swings == 0 || losses < games || gains < games {
		t.Fatalf("market out of range: mixed=%d/%d, flat=%d, news=%d, gain=%d, loss=%d", mixed, periods, flat, swings, gains, losses)
	}
	t.Logf("400 games: up=%d down=%d flat=%d mixed=%d/%d >3%%=%d longest up=%d hold gain=%d loss=%d mean=%+.3f%%", up, down, flat, mixed, periods, swings, streak, gains, losses, 100*final/(4*games))
}
