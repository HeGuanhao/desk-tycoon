package game

import (
	"errors"
	"fmt"
	"math/rand"
	"slices"
	"strings"
)

const (
	StartPoints = 6
	ShopBonus   = 3
	ShopLimit   = 3
)

// A shop visit pays three points before the player chooses an item.
// The second and third slots cost one and two additional points.
var PointPrices = map[string]int{
	"reverse": 2, "bike": 2, "proof": 3, "meet": 4, "guard": 3, "build": 3,
	"clean": 3, "bail": 3, "bodyguard": 4, "pass": 4, "car": 4, "plan": 4, "pit": 5, "lower": 6, "steal": 6, "take": 8, "wreck": 9,
}

func (g *Game) arriveShop() {
	p := &g.Players[g.Current]
	p.Points += ShopBonus
	g.ShopAwarded = true
	g.ShopBought = nil
	g.notice(g.Current, 0, "到达道具商店，获得 %d 道具点，现有 %d 点", ShopBonus, p.Points)
	g.Phase, g.Cost, g.Offered = "shop", 0, g.cards()
}

// A click buys one item immediately. Bots and older clients may still
// finish with a batch. All paths share the same visit ledger, even if
// a player discards a purchase, reconnects, or hands the seat to a bot.
func (g *Game) checkoutShop(a Action) error {
	p := &g.Players[g.Current]
	if g.Phase != "shop" || p.Pos < 0 || p.Pos >= Loop || g.site(p.Pos).Kind != "shop" {
		return errors.New("只有停在道具商店才能购买")
	}
	picks := a.Picks
	if a.Type == "shop" {
		if picks != nil || a.Card == "" {
			return errors.New("请点击一件道具购买")
		}
		picks = []int{slices.Index(g.Offered, a.Card)}
	} else if picks == nil {
		picks = []int{a.Arg}
	}
	if len(picks) < 1 || len(g.ShopBought)+len(picks) > ShopLimit {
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
		if slices.Contains(g.ShopBought, card) || slices.Contains(basket, card) {
			return errors.New("每次到店同一种道具只能买一件")
		}
		basket = append(basket, card)
		labels = append(labels, Tools[card].Name)
		total += PointPrices[card] + len(g.ShopBought) + slot
	}
	if p.Points < total {
		return errors.New("道具点不足")
	}
	p.Points -= total
	p.Hand = append(p.Hand, basket...)
	g.ShopBought = append(g.ShopBought, basket...)
	g.notice(g.Current, 0, "用 %d 道具点购买%s，剩余 %d 点", total, strings.Join(labels, "、"), p.Points)
	return nil
}

func (g *Game) validShopVisit() bool {
	if len(g.ShopBought) == 0 {
		return true
	}
	if g.Phase != "shop" || !g.ShopAwarded || len(g.ShopBought) >= ShopLimit {
		return false
	}
	allowed := g.cards()
	for i, id := range g.ShopBought {
		if !slices.Contains(allowed, id) || !slices.Contains(g.Offered, id) || slices.Contains(g.ShopBought[:i], id) {
			return false
		}
	}
	return true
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

var openingPrices = [4]int{1000, 1200, 900, 1100}

// Build the chart backwards so the opening prices stay fair and known.
// Use a separate generator: drawing the chart must not consume gameplay rolls.
func openingHistory(seed int64) [4][]int {
	const samples = 12
	rng := rand.New(rand.NewSource(seed ^ 0x4d41524b4554))
	var history [4][]int
	for i, price := range openingPrices {
		history[i] = make([]int, samples)
		history[i][samples-1] = price
	}
	for j := samples - 2; j >= 0; j-- {
		up := 1 + rng.Intn((1<<len(Stocks))-2)
		for i, h := range history {
			price := h[j+1]
			delta := max(1, (price*(30+rng.Intn(241))+5000)/10000)
			if up&(1<<i) != 0 {
				delta = -delta
			}
			h[j] = price + delta
		}
	}
	return history
}

func (g *Game) changeQuote(i, delta int) {
	g.Prices[i] += delta
	g.History[i] = append(g.History[i], g.Prices[i])
}

// A queued story must reflect ownership when the price moved, not after
// somebody sold the stock later in the round. Quotes themselves stay public.
type StockNews struct {
	Ticker  int     `json:"ticker"`
	Holders [4]bool `json:"holders"`
}

func (g *Game) stockNews(ticker int) *StockNews {
	info := &StockNews{Ticker: ticker}
	for seat, p := range g.Players {
		info.Holders[seat] = p.Shares[ticker] > 0
	}
	return info
}

func (g *Game) marketNews(positive bool, report *EventReport) string {
	i := g.pickEventTarget(g.newsCandidates())
	report.Stock = g.stockNews(i)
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
