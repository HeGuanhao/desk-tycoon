package game

import (
	"errors"
	"fmt"
	"slices"
	"strings"
)

const (
	StartPoints = 6
	ShopBonus   = 3
	ShopLimit   = 3
)

// Values are the full periods to skip after using either vehicle.
var RideRest = map[string]int{"bike": 2, "car": 3}

// A shop visit pays three points before the player chooses an item.
// The second and third slots cost one and two additional points.
var PointPrices = map[string]int{
	"reverse": 2, "bike": 2, "proof": 3, "meet": 4, "guard": 3, "build": 3,
	"pass": 4, "car": 4, "plan": 4, "pit": 5, "lower": 6, "take": 8, "wreck": 9,
}

func (g *Game) arriveShop() {
	p := &g.Players[g.Current]
	p.Points += ShopBonus
	g.ShopAwarded = true
	g.notice(g.Current, 0, "到达道具商店，获得 %d 道具点，现有 %d 点", ShopBonus, p.Points)
	g.Phase, g.Cost, g.Offered = "shop", 0, g.cards()
}

// Validate the whole basket before mutating anything. Arg keeps single
// purchases compatible with existing clients and saved rooms.
func (g *Game) checkoutShop(a Action) error {
	p := &g.Players[g.Current]
	if g.Phase != "shop" || p.Pos < 0 || p.Pos >= Loop || g.site(p.Pos).Kind != "shop" {
		return errors.New("只有停在道具商店才能购买")
	}
	picks := a.Picks
	if picks == nil {
		picks = []int{a.Arg}
	}
	if len(picks) < 1 || len(picks) > ShopLimit {
		return errors.New("每次到店限购 1–3 件道具")
	}
	if len(p.Hand)+len(picks) > HandLimit {
		return errors.New("背包空间不足，请减少件数或先整理背包")
	}
	var basket, labels []string
	total := 0
	allowed := g.cards()
	for slot, i := range picks {
		if i < 0 || i >= len(g.Offered) {
			return errors.New("道具编号无效")
		}
		card := g.Offered[i]
		if !slices.Contains(allowed, card) || PointPrices[card] <= 0 {
			return errors.New("本局未出售该道具")
		}
		basket = append(basket, card)
		labels = append(labels, Tools[card].Name)
		total += PointPrices[card] + slot
	}
	if p.Points < total {
		return errors.New("道具点不足")
	}
	p.Points -= total
	p.Hand = append(p.Hand, basket...)
	g.notice(g.Current, 0, "用 %d 道具点购买%s，剩余 %d 点", total, strings.Join(labels, "、"), p.Points)
	if t := g.tracking; t != nil {
		t.card, t.purchases, t.spent = basket[0], basket, total
	}
	return nil
}

// Carry the unsold portion of the cost through partial and forced sales.
func (p *Player) adjustShares(stock, qty, price int) {
	n := p.Shares[stock]
	if qty > 0 {
		p.Basis[stock] += qty * price
	} else {
		p.Basis[stock] = int((int64(p.Basis[stock])*int64(n+qty) + int64(n/2)) / int64(n))
	}
	p.Shares[stock] += qty
}

const (
	ShareLimit = 15
	PriceLimit = 3
	ShockLimit = 8
)

// Limit the portfolio across all tickers, not each order in isolation.
// A decline in property values never forces an otherwise solvent seller out.
func (g *Game) buyingPower(who int) int {
	p := &g.Players[who]
	stocks := 0
	for j, n := range p.Shares {
		stocks += n * g.Prices[j]
	}
	total := stocks + p.Cash + p.Realty
	return min(p.Cash, max(0, int(int64(total)*ShareLimit/100)-stocks))
}

// News moves exactly one quote before trading can resume. There is only
// one such move per period and a ticker cannot be hit twice in a row.
func (g *Game) newsCandidates() []int {
	var available []int
	for i, round := range g.ShockRound {
		if round == g.Round {
			return nil
		}
		if round == 0 || round < g.Round-1 {
			available = append(available, i)
		}
	}
	return available
}

func (g *Game) changeQuote(i, delta int) {
	g.Prices[i] += delta
	g.History[i] = append(g.History[i], g.Prices[i])
}

func (g *Game) marketNews(positive bool) string {
	i := g.pickEventTarget(g.newsCandidates())
	old := g.Prices[i]
	change := min(old*ShockLimit/100, (old*(600+g.rng.Intn(201))+9999)/10000)
	if !positive {
		change = -change
	}
	g.changeQuote(i, change)
	g.ShockRound[i] = g.Round
	return fmt.Sprintf("%s %d → %d（%+.2f%%），本期已结价，下期恢复常规波动", Stocks[i], old, g.Prices[i], float64(change)*100/float64(old))
}

// The 14 non-uniform sign patterns have equal probability. Activity
// affects volatility only. A news move counts as this period's close.
func (g *Game) reprice() {
	const all = (1 << len(Stocks)) - 1
	up := 1 + g.rng.Intn(all-1)
	for i, round := range g.ShockRound {
		if round == g.Round {
			h := g.History[i]
			if (up&(1<<i) != 0) != (h[len(h)-1] > h[len(h)-2]) {
				up ^= all
			}
			break
		}
	}
	for i, old := range g.Prices {
		if g.ShockRound[i] == g.Round {
			continue
		}
		// Rates are in basis points. Cap after rounding to whole units.
		extra := min(110, absRate(g.development[i])*28)
		rate := 30 + g.rng.Intn(241+extra)
		change := min(old*PriceLimit/100, max(1, (old*rate+5000)/10000))
		if up&(1<<i) == 0 {
			change = -change
		}
		g.changeQuote(i, change)
	}
	g.development = [4]int{}
}

func absRate(rate int) int {
	if rate < 0 {
		return -rate
	}
	return rate
}
