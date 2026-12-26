package game

import (
	"errors"
	"fmt"
)

func (g *Game) value(pos int) int {
	b, price := g.Plots[pos], Sites[pos].Price
	if b.Owner < 0 {
		return 0
	}
	if b.Level == 0 {
		return price / 2
	}
	entry := b.Entry
	if entry == 0 {
		entry = price
	}
	// A paid improvement increases the book value by exactly its price.
	return entry + (b.Level-1)*improvementCost(pos)
}
func improvementCost(pos int) int { return Sites[pos].Price / 4 }

// Quoted rent on vacant sites is the base rate before a building is selected.
func (g *Game) rent(pos int) int {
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
	mod := 100 + g.parkBonus(pos)
	if s.Zone == g.Hot && s.Kind == "small" {
		mod += 30
	}
	level := 100
	if b.Owner >= 0 {
		mod += g.streetBonus(pos)
		level = rentRates[b.Level]
	}
	return int((int64(s.Base)*int64(level)*int64(mod) + 5_000) / 10_000)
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

func (g *Game) liquidate(who, pos int) {
	b := &g.Plots[pos]
	payout := g.value(pos) * 7 / 10
	b.Owner, b.Level, b.Building, b.Meeting, b.Due, b.Entry = -1, 0, "", false, 0, 0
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
		p.Hand, p.Stay = nil, nil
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

func (g *Game) closePeriod() {
	for i, b := range g.Plots {
		if !canonical(i) {
			continue
		}
		if b.Due > 0 && b.Due <= g.Round {
			// Only this deadline or a successful demolition clears the order.
			g.Plots[i].Due = 0
			g.damage(i, true, "拆楼卡到期")
		}
	}
	if g.Round < g.Rounds {
		for i, p := range g.Players {
			if !p.Out {
				g.Players[i].Points++
				if t := g.tracking; t != nil {
					t.budgets = append(t.budgets, len(g.Log))
				}
				g.change(i, Stipend, "发放下期经营预算及 1 道具点")
			}
		}
	}
	if g.Rules.Stocks {
		g.reprice()
	}
	if g.Rules.Lottery && g.Round%DrawInterval == 0 {
		g.draw()
	}
}

func (g *Game) collectRent(pos int) {
	b := &g.Plots[pos]
	s := Sites[pos]
	p := &g.Players[g.Current]
	fee := g.rent(pos)
	kind, paid := "rent", 0
	if fee == 0 {
		kind = "closed"
		g.notice(g.Current, 0, "%s 暂停营业，免租", s.Name)
	} else if p.remove("pass") {
		kind = "waived"
		g.notice(g.Current, 0, "使用免租卡，免去%s租金 %d", s.Name, fee)
	} else {
		paid = g.pay(g.Current, b.Owner, fee, fmt.Sprintf("%s租金", s.Name))
	}
	if t := g.tracking; t != nil {
		t.rentKind, t.paid = kind, paid
	}
}
