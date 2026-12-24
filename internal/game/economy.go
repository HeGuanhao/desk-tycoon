package game

import (
	"errors"
	"fmt"
)

func (g *Game) value(pos int) int {
	if g.Plots[pos].Owner < 0 {
		return 0
	}
	cost := Sites[pos].Price
	return cost + (g.Plots[pos].Level-1)*cost/2
}

// Quoted rent on vacant sites is the base rate before a building is selected.
func (g *Game) rent(pos int) int {
	b, s := g.Plots[pos], Sites[pos]
	if !s.Land() {
		return 0
	}
	mod := 100
	if s.Zone == g.Hot && s.Kind == "small" {
		mod += 30
	}
	building, level := 100, 100
	if b.Owner >= 0 {
		if g.Players[b.Owner].Wait > 0 {
			return 0
		}
		mod += g.streetBonus(pos)
		for _, kind := range Buildings {
			if kind.ID == b.Building {
				building = kind.Percent
			}
		}
		level = []int{0, 100, 180, 270, 400, 580}[b.Level]
	}
	return int((int64(s.Base*level*building)*int64(mod) + 500000) / 1000000)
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
	b.Owner, b.Level, b.Building, b.Meeting, b.Due = -1, 0, "", false, 0
	g.change(who, payout, "按七折出售%s", Sites[pos].Name)
}

// Forced payments settle with cash, whole lots, then the cheapest properties.
// Only the amount actually paid is credited to the counterparty.
func (g *Game) pay(who, to, amount int, reason string) {
	p := &g.Players[who]
	for j, price := range g.Prices {
		for p.Cash < amount && p.Shares[j] >= Lot {
			p.Shares[j] -= Lot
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
		p.Tickets, p.Hand = nil, nil
	}
	g.change(who, -amount, "%s", reason)
	if to >= 0 && amount > 0 {
		g.Players[to].RentEarned += amount
		g.change(to, amount, "收到 %s 的%s", p.Name, reason)
	}
	if p.Out {
		g.notice(who, 0, "资金耗尽，破产退出经营")
	}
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
	g.Traded = true
	p.Shares[stock] += qty
	verb := "买入"
	if qty < 0 {
		verb = "卖出"
		qty = -qty
	}
	g.change(g.Current, -cost, "%s%s %d 股，单价 %d", verb, Stocks[stock], qty, g.Prices[stock])
	return nil
}

func (g *Game) ticket(num int, free bool) error {
	if !g.Rules.Lottery {
		return errors.New("本场未启用彩票")
	}
	if num < 1 || num > Numbers {
		return errors.New("请选择 01 到 12 的号码")
	}
	p := &g.Players[g.Current]
	cost := 0
	if !free {
		if g.BoughtTicket {
			return errors.New("本期已购买过彩票")
		}
		if p.Cash < TicketPrice {
			return errors.New("可用资金不足")
		}
		cost = TicketPrice
		g.BoughtTicket = true
		g.Pot += cost
	}
	p.Tickets = append(p.Tickets, num)
	g.change(g.Current, -cost, "登记彩票 %02d 号", num)
	return nil
}

func (g *Game) draw() {
	num := g.rng.Intn(Numbers) + 1
	g.LastDraw = num
	var winners []int
	for i := range g.Players {
		for _, n := range g.Players[i].Tickets {
			if n == num && !g.Players[i].Out {
				winners = append(winners, i)
			}
		}
		g.Players[i].Tickets = nil
	}
	if len(winners) == 0 {
		g.notice(-1, 0, "彩票开出 %02d 号，无人中奖，奖池 %d", num, g.Pot)
		return
	}
	g.notice(-1, 0, "彩票开出 %02d 号，%d 注平分奖池 %d", num, len(winners), g.Pot)
	for _, i := range winners {
		g.change(i, g.Pot/len(winners), "彩票 %02d 中奖", num)
	}
	g.Pot = 2000 + g.Pot%len(winners)
}

func (g *Game) closePeriod() {
	for i, b := range g.Plots {
		if !canonical(i) {
			continue
		}
		if b.Due > 0 && b.Due <= g.Round {
			g.damage(i, true, "拆除令到期")
		}
		if b.Building == "park" && g.Plots[i].Level > 0 && b.Owner >= 0 && g.Players[b.Owner].Wait == 0 {
			g.change(b.Owner, 150*b.Level, "%s · 公园经营收入", Sites[i].Name)
		}
	}
	if g.Round < g.Rounds {
		for i, p := range g.Players {
			if !p.Out {
				g.change(i, Stipend, "发放下期经营预算")
			}
		}
	}
	if g.Rules.Stocks {
		for i, old := range g.Prices {
			rate := g.rng.Intn(23) - 12 + min(8, g.development[i]*2)
			if i == g.Hot {
				rate += 3
			}
			next := min(360, max(30, (old*(100+rate)+50)/100))
			g.Prices[i] = next
			g.History[i] = append(g.History[i], next)
		}
		g.development = [4]int{}
	}
	if g.Rules.Lottery && (g.Round%4 == 0 || g.Round == g.Rounds) {
		g.draw()
	}
}

func (g *Game) collectRent(pos int) {
	b := &g.Plots[pos]
	s := Sites[pos]
	p := &g.Players[g.Current]
	fee := g.rent(pos)
	if fee == 0 {
		g.notice(g.Current, 0, "%s 暂停营业，免租", s.Name)
	} else if p.remove("pass") {
		g.notice(g.Current, 0, "使用报销单，免去%s租金 %d", s.Name, fee)
	} else {
		g.pay(g.Current, b.Owner, fee, fmt.Sprintf("%s租金", s.Name))
	}
}
