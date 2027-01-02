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
	if g.LandVersion >= 2 {
		percent := 60 + 10*(len(g.Players)-2)
		if s.Kind == "large" {
			percent += 10
		}
		return s.Price * percent / 100
	}
	if s.Kind == "large" && g.LandVersion >= 1 {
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
	b, s := g.Plots[pos], g.site(pos)
	mod := 100 + bonus
	if b.Owner >= 0 {
		mod += g.streetBonus(pos)
	}
	return (s.Base*rentRates[level]*mod + 5000) / 10000
}

func (g *Game) change(who, delta int, format string, args ...any) *Record {
	g.Players[who].Cash += delta
	return g.notice(who, delta, format, args...)
}

func (g *Game) sell(pos int) error {
	if !canonical(pos) || g.Plots[pos].Owner != g.Current {
		return errors.New("只能出售自己的项目")
	}
	g.liquidate(g.Current, pos, "")
	return nil
}

func (b *Plot) clearTitle() {
	b.Owner, b.Level, b.Building, b.Due, b.Entry, b.Invested = -1, 0, "", 0, 0, 0
}

func (g *Game) liquidate(who, pos int, reason string) {
	b := &g.Plots[pos]
	payout := g.value(pos) / 2
	if g.tracking != nil {
		g.tracking.demolished = append(g.tracking.demolished, pos)
	}
	b.clearTitle()
	g.checkoutGuests(pos)
	if reason == "" {
		g.plotChange(who, pos, payout, "主动按半价出售%s", Sites[pos].Name)
	} else {
		g.plotChange(who, pos, payout, "抵债按半价出售%s，支付%s", Sites[pos].Name, reason)
	}
}

func (g *Game) trade(stock, qty int) error {
	if !g.Rules.Stocks {
		return errors.New("本场未启用股票")
	}
	if stock < 0 || stock >= len(Stocks) || qty == 0 || qty%Lot != 0 || qty > MaxOrder || qty < -MaxOrder {
		return fmt.Errorf("每笔买卖 %d 至 %d 股，按 %d 股递增", Lot, MaxOrder, Lot)
	}
	if g.TradedStocks[stock] {
		return errors.New("这只股票本回合已交易，下回合可再次买卖")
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
	g.Traded, g.TradedStocks[stock] = true, true
	p.adjustShares(stock, qty, g.Prices[stock])
	verb := "买入"
	if qty < 0 {
		verb = "卖出"
		qty = -qty
	}
	g.change(g.Current, -cost, "%s%s %d 股，单价 %d", verb, Stocks[stock], qty, g.Prices[stock])
	return nil
}

// One shared award, including the final period when it is a multiple of ten.
// Production and the cash receipt appear together in the same bulletin.
func (g *Game) settleGrants() {
	if g.Round%MayorInterval != 0 {
		return
	}
	for i := range g.Players {
		if !g.Players[i].Out {
			g.Players[i].Points += MayorPoints
			g.change(i, MayorCash, "十期经营补贴，另获 %d 道具点", MayorPoints).Topic = "grant"
		}
	}
	g.cardEffect(-1, "mayor", "第 %d 期结束，每位在场玩家获得 %s 和 %d 道具点", g.Round, eventMoney(MayorCash), MayorPoints)
	award := &g.Effects[len(g.Effects)-1]
	award.MayorCash = MayorCash
	award.Output = g.produce()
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
	g.settleGrants()
	if g.Rules.Stocks {
		g.reprice()
	}
	if g.Rules.Lottery && g.Round%DrawInterval == 0 {
		g.draw()
	}
	// Post all ordinary payments and quotes before planning the bulletin.
	if g.Rules.CityNews && g.Round%CityInterval == 0 {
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
		g.notice(g.Current, 0, "使用免租卡，免去%s租金 %d", s.Name, fee).usedCard("pass", b.Owner).Plot = s.Anchor
	} else {
		// Freeze the bill before a forced sale can change adjacent parks.
		plan := g.parkDividends(pos, fee)
		paid = g.charge(g.Current, Debt{Kind: "rent", To: b.Owner, Amount: fee, Reason: fmt.Sprintf("%s租金", s.Name), Shares: plan})
		g.shareRent(pos, plan, paid, fee)
	}
	if t := g.tracking; t != nil {
		t.rentKind, t.paid = kind, paid
	}
}
