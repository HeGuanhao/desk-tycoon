package game

import "errors"

const (
	StartPoints   = 6
	StoreDiscount = 2
)

// Values are the full periods to skip after using either vehicle.
var RideRest = map[string]int{"bike": 2, "car": 3}
var PointPrices = map[string]int{
	"reverse": 3, "bike": 4, "proof": 4, "meet": 5, "pass": 5, "guard": 5,
	"plan": 6, "pit": 6, "car": 7, "lower": 7, "build": 8, "take": 9, "wreck": 12,
}

func itemPrice(card string, onSite bool) int {
	price := PointPrices[card]
	if onSite {
		price -= StoreDiscount
	}
	return price
}

func (g *Game) purchase(card string, onSite bool) error {
	p := &g.Players[g.Current]
	if !onSite && g.Shopped {
		return errors.New("本期已在随身商店购买过道具")
	}
	if len(p.Hand) >= HandLimit {
		return errors.New("背包已满，请先使用或丢弃道具")
	}
	available := false
	for _, id := range g.cards() {
		if card == id {
			available = true
			break
		}
	}
	price := itemPrice(card, onSite)
	if !available || price <= 0 {
		return errors.New("本局未出售该道具")
	}
	if p.Points < price {
		return errors.New("道具点不足")
	}
	p.Points -= price
	p.Hand = append(p.Hand, card)
	if !onSite {
		g.Shopped = true
	}
	g.notice(g.Current, 0, "用 %d 道具点购买%s，剩余 %d 点", price, Tools[card].Name, p.Points)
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

// A full period moves each quote once. Work in basis points, then cap
// in whole currency units so rounding can never exceed a limit.
func (g *Game) reprice() {
	for i, old := range g.Prices {
		base := History[i][len(History[i])-1]
		rate := g.rng.Intn(501) - 250 + max(-165, min(165, g.development[i]*35)) - (old-base)*550/base
		if i == g.Hot {
			rate += 25
		}
		if rate == 0 && g.rng.Intn(2) == 0 {
			rate = -1
		}
		cap := old * PriceLimit / 100
		change := min(cap, max(1, (old*absRate(rate)+5000)/10000))
		if rate < 0 {
			change = -change
		}
		g.Prices[i] = old + change
		g.History[i] = append(g.History[i], g.Prices[i])
	}
	g.development = [4]int{}
}
func absRate(rate int) int {
	if rate < 0 {
		return -rate
	}
	return rate
}
