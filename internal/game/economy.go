package game

import (
	"errors"
	"fmt"
)

func (g *Game) value(pos int) int {
	b, price := g.Plots[pos], g.site(pos).Price
	if b.Owner < 0 {
		return 0
	}
	if b.Level == 0 {
		return 0
	}
	entry := b.Entry
	if entry == 0 {
		entry = price
	}
	// A paid improvement increases the book value by exactly its price.
	return entry + (b.Level-1)*g.improvementCost(pos)
}
func (g *Game) improvementCost(pos int) int {
	s := g.site(pos)
	if s.Kind == "large" && g.LandVersion == 1 {
		return s.Price * 2 / 5
	}
	return s.Price / 4
}

// Quoted rent on vacant sites is the base rate before a building is selected.
func (g *Game) rent(pos int) int {
	return g.rentWithParks(pos, g.parkBonus(pos))
}

func (g *Game) rentWithParks(pos, bonus int) int {
	b, s := g.Plots[pos], Sites[pos]
	if !s.Land() {
		return 0
	}
	if b.Owner >= 0 && g.Players[b.Owner].Wait > 0 {
		return 0
	}
	if s.Kind == "large" {
		switch b.Building {
		case "hotel":
			return hotelRates[b.Level]
		case "gas":
			return fuelRates[b.Level]
		default:
			return 0
		}
	}
	return g.houseRent(pos, bonus)
}

func (g *Game) houseRent(pos, bonus int) int {
	return g.houseAtLevel(pos, bonus, max(1, g.Plots[pos].Level))
}

func (g *Game) houseAtLevel(pos, bonus, level int) int {
	b, s := g.Plots[pos], Sites[pos]
	mod := 100 + bonus
	if b.Owner >= 0 {
		mod += g.streetBonus(pos)
	}
	return min(rentCaps[level], (s.Base*rentRates[level]*mod+5000)/10000)
}

func (g *Game) change(who, delta int, format string, args ...any) {
	g.Players[who].Cash += delta
	g.notice(who, delta, format, args...)
}

func (g *Game) sell(pos int) error {
	if !canonical(pos) || g.Plots[pos].Owner != g.Current {
		return errors.New("只能出售自己的项目")
	}
	g.liquidate(g.Current, pos)
	return nil
}

func (b *Plot) clearTitle() {
	b.Owner, b.Level, b.Building, b.Due, b.Entry, b.Invested = -1, 0, "", 0, 0, 0
}

func (g *Game) liquidate(who, pos int) {
	b := &g.Plots[pos]
	payout := g.value(pos) * 7 / 10
	b.clearTitle()
	g.checkoutGuests(pos)
	g.change(who, payout, "按七折出售%s", Sites[pos].Name)
}

// Forced payments settle with cash, whole lots, then the cheapest properties.
// Only the amount actually paid is credited to the counterparty.
func (g *Game) pay(who, to, amount int, reason string) int {
	p := &g.Players[who]
	for j, price := range g.Prices {
		for p.Cash < amount && p.Shares[j] >= Lot {
			p.adjustShares(j, -Lot, price)
			g.change(who, Lot*price, "自动卖出 %s %d 股", Stocks[j], Lot)
		}
	}
	for p.Cash < amount {
		best := -1
		for i, b := range g.Plots {
			if canonical(i) && b.Owner == who && (best < 0 || g.value(i) < g.value(best)) {
				best = i
			}
		}
		if best < 0 {
			break
		}
		g.liquidate(who, best)
	}
	if p.Cash < amount {
		amount = p.Cash
		p.Out = true
		p.Status, p.Wait = "", 0
		p.WaitSource, p.ReverseSource = nil, nil
		p.Hand, p.Stay, p.Garage = nil, nil, nil
	}
	g.change(who, -amount, "%s", reason)
	if to >= 0 && amount > 0 {
		g.Players[to].RentEarned += amount
		g.change(to, amount, "收到 %s 的%s", p.Name, reason)
	}
	if p.Out {
		g.notice(who, 0, "资金耗尽，破产退出经营")
	}
	return amount
}

func (g *Game) trade(stock, qty int) error {
	if !g.Rules.Stocks {
		return errors.New("本场未启用股票")
	}
	if g.Traded {
		return errors.New("每期只能交易一笔")
	}
	if stock < 0 || stock >= len(Stocks) || qty == 0 || qty%Lot != 0 || qty > 50 || qty < -50 {
		return errors.New("每笔买卖 10 至 50 股，按 10 股递增")
	}
	p := &g.Players[g.Current]
	if p.Shares[stock]+qty < 0 {
		return errors.New("持股不足")
	}
	cost := qty * g.Prices[stock]
	if cost > p.Cash {
		return errors.New("可用资金不足")
	}
	if qty > 0 && cost > g.buyingPower(g.Current) {
		return fmt.Errorf("股票总仓位上限为总资产的 %d%%，请减少买入股数", ShareLimit)
	}
	g.Traded = true
	p.adjustShares(stock, qty, g.Prices[stock])
	verb := "买入"
	if qty < 0 {
		verb = "卖出"
		qty = -qty
	}
	g.change(g.Current, -cost, "%s%s %d 股，单价 %d", verb, Stocks[stock], qty, g.Prices[stock])
	return nil
}

const (
	ReliefInterval = 5
	LiquidTarget   = 700_000
	ReliefCap      = 250_000
)

// Include shares so buying stock is never a way to qualify for extra cash.
func (g *Game) relief(who int) int {
	p := g.Players[who]
	liquid := p.Cash
	for j, n := range p.Shares {
		liquid += n * g.Prices[j]
	}
	return min(ReliefCap, max(0, LiquidTarget-liquid))
}

// The first 30 periods protect a new player's ability to buy. In longer
// games part of the budget comes from operating residential properties.
// Exact title counts, not inflated rents or the three stops of a big plot.
func (g *Game) operatingBudget(id int) (int, int) {
	if g.Round <= MonthLength {
		return Stipend, 0
	}
	homes := 0
	for i, b := range g.Plots {
		if b.Owner == id && b.Level > 0 && Sites[i].Kind == "small" {
			homes++
		}
	}
	return OperatingBase, min(homes, HousingLimit) * HousingAllowance
}

func (g *Game) closePeriod() {
	for i, b := range g.Plots {
		if !canonical(i) {
			continue
		}
		if b.Due > 0 && b.Due <= g.Round {
			// Only this deadline or a successful demolition clears the order.
			g.Plots[i].Due = 0
			g.demolish(i)
		}
	}
	if g.Round%MayorInterval == 0 {
		for i := range g.Players {
			g.Players[i].Points += MayorPoints
		}
		g.notice(-1, 0, "市长颁发大亨奖金，每人获得 %d 道具点", MayorPoints)
		g.cardEffect(-1, "mayor", "第 %d 期结束，市长为全体玩家各送上 %d 道具点！", g.Round, MayorPoints)
		g.Effects[len(g.Effects)-1].Output = g.produce()
	}
	if g.Round < g.Rounds {
		for i, p := range g.Players {
			if !p.Out {
				if t := g.tracking; t != nil {
					t.budgets = append(t.budgets, len(g.Log))
				}
				base, allowance := g.operatingBudget(i)
				if g.Round <= MonthLength {
					g.change(i, base, "发放下期经营预算")
				} else {
					g.change(i, base+allowance, "发放下期经营预算（基础 %d，住宅补贴 %d）", base, allowance)
				}
				if g.Round%ReliefInterval == 0 {
					if amount := g.relief(i); amount > 0 {
						g.change(i, amount, "领取园区周转补贴")
					}
				}
			}
		}
	}
	if g.Rules.Stocks {
		g.reprice()
	}
	if g.Rules.Lottery && g.Round%DrawInterval == 0 {
		g.draw()
	}
	// Post all ordinary payments and quotes before planning the bulletin.
	if g.Rules.CityNews && g.Round == g.clock.Due {
		g.publishCity()
	}
	if g.Round%MonthLength == 0 {
		g.closeMonth()
	}
}

func (g *Game) collectRent(pos int) {
	b := &g.Plots[pos]
	s := Sites[pos]
	p := &g.Players[g.Current]
	if b.Building == "park" || b.Building == "lab" {
		return
	}
	fee := g.rent(pos)
	kind, paid := "rent", 0
	if fee == 0 {
		kind = "closed"
		g.notice(g.Current, 0, "%s 暂停营业，免租", s.Name)
	} else if p.remove("pass") {
		kind = "waived"
		g.cardEffect(g.Current, "pass", "免去%s租金 %d", s.Name, fee)
		g.notice(g.Current, 0, "使用免租卡，免去%s租金 %d", s.Name, fee)
	} else {
		// Freeze the bill before a forced sale can change adjacent parks.
		plan := g.parkDividends(pos, fee)
		paid = g.pay(g.Current, b.Owner, fee, fmt.Sprintf("%s租金", s.Name))
		g.shareRent(pos, plan, paid, fee)
	}
	if t := g.tracking; t != nil {
		t.rentKind, t.paid = kind, paid
	}
}
