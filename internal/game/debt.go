package game

import (
	"errors"
	"fmt"
)

// A compulsory bill is quoted once. Selling a park, restarting the room,
// or waiting for a seat cannot change rent or trigger a second spin.
type Debt struct {
	Kind   string      `json:"kind"`
	Reason string      `json:"reason"`
	To     int         `json:"to"`
	Amount int         `json:"amount"`
	Start  int         `json:"start"`
	Cash   int         `json:"cash"`
	Night  *StayStep   `json:"night,omitempty"`
	Sold   int         `json:"sold,omitempty"`
	Shares []ParkShare `json:"shares,omitempty"`
}

// Bots also go through the sale action, one title at a time.
func (g *Game) cheapestTitle(who int) int {
	best := -1
	for i, b := range g.Plots {
		if canonical(i) && b.Owner == who && b.Level > 0 && (best < 0 || g.value(i) < g.value(best)) {
			best = i
		}
	}
	return best
}

func (g *Game) charge(who int, d Debt) int {
	p := &g.Players[who]
	d.Cash, d.Start = p.Cash, len(g.Log)
	for j, price := range g.Prices {
		for p.Cash < d.Amount && p.Shares[j] >= Lot {
			p.adjustShares(j, -Lot, price)
			g.change(who, Lot*price, "自动卖出 %s %d 股，支付%s", Stocks[j], Lot, d.Reason)
		}
	}
	if p.Cash < d.Amount && g.cheapestTitle(who) >= 0 {
		g.Debt, g.Phase, g.Cost = &d, "debt", 0
		g.Offered, g.ShopBought = nil, nil
		g.notice(who, 0, "%s应付 %d，还差 %d，请选择房产半价变卖", d.Reason, d.Amount, d.Amount-p.Cash)
		return 0
	}
	return g.settleBill(who, d)
}

// Only a real shortfall after the last sale eliminates a player. Credit
// the recipient with what was actually paid, even in a bankruptcy.
func (g *Game) settleBill(who int, d Debt) int {
	p := &g.Players[who]
	paid := min(p.Cash, d.Amount)
	if paid < d.Amount {
		p.Out = true
		p.Status, p.Wait = "", 0
		p.WaitSource, p.ReverseSource = nil, nil
		p.Hand, p.Stay, p.Garage = nil, nil, nil
	}
	g.change(who, -paid, "%s", d.Reason)
	if d.To >= 0 && paid > 0 {
		g.Players[d.To].RentEarned += paid
		g.change(d.To, paid, "收到 %s 的%s", p.Name, d.Reason)
	}
	if d.Cash < d.Amount {
		raised := p.Cash + paid - d.Cash
		note := fmt.Sprintf("自动卖股筹得 %d", raised)
		if d.Sold > 0 {
			note = fmt.Sprintf("半价变卖 %d 宗，合计筹款 %d，剩余现金 %d", d.Sold, raised, p.Cash)
		}
		if p.Out {
			g.notice(who, 0, "%s应付 %d，实付 %d，资金耗尽，破产退出经营", d.Reason, d.Amount, paid)
			note = "实付 " + eventMoney(paid) + "，破产退出"
		}
		g.cardEffect(who, "debt", "%s应付 %d。%s", d.Reason, d.Amount, note)
	}
	return paid
}

func (g *Game) sellForDebt(a Action) error {
	id, d, pos := g.Current, g.Debt, a.Arg
	if d == nil || a.Type != "sell" || a.Card != "" || !canonical(pos) || g.Plots[pos].Owner != id || g.Plots[pos].Level < 1 {
		return errors.New("请选一宗自己的房产半价出售，付清后才能继续")
	}
	g.liquidate(id, pos, d.Reason)
	d.Sold++
	if g.Players[id].Cash < d.Amount && g.cheapestTitle(id) >= 0 {
		return nil
	}
	g.Debt = nil
	t := g.tracking
	paid := g.settleBill(id, *d)
	switch d.Kind {
	case "rent":
		t.rentKind, t.paid = "rent", paid
		g.shareRent(g.Players[id].Pos, d.Shares, paid, d.Amount)
	case "gas", "hotel":
		t.phase = "spin"
		g.Visit.Paid = paid
	case "event":
		e := &g.Events[len(g.Events)-1]
		e.Result = g.Players[id].Name + " 实付 " + eventMoney(paid)
		if paid < d.Amount {
			e.Result += "，破产退出"
		}
		g.Advisory = d.Reason + " · " + e.Result
	case "stay":
		// This was a later hotel night, not the preceding player's move.
		g.recordStay(*d.Night)
		t.stays[len(t.stays)-1].Paid = paid
		r := TurnResult{Kind: "debt", Round: g.Round, Serial: g.Serial, Who: id, Other: d.To, Pos: d.Night.Anchor, Paid: paid, Text: d.Reason}
		r.collect(g.Log[d.Start:])
		g.appendResult(r)
		t.settled, t.start = true, len(g.Log)
	}
	if d.Kind != "stay" && g.Last != nil {
		g.Last.Outcome = ""
	}
	g.endTurn()
	return nil
}

func (g *Game) validDebt() bool {
	d, p := g.Debt, g.Players[g.Current]
	if d == nil || d.Start < 0 || d.Start >= len(g.Log) || d.Cash < 0 || d.Cash > p.Cash || d.Sold < 0 || d.Sold > Loop ||
		d.Amount <= p.Cash || d.Reason == "" || p.Wait != 0 || p.Pos >= Loop || g.cheapestTitle(g.Current) < 0 ||
		d.To < -1 || d.To >= len(g.Players) || d.To == g.Current || (d.To >= 0 && g.Players[d.To].Out) {
		return false
	}
	for _, n := range p.Shares {
		if n > 0 {
			return false
		}
	}
	if d.Kind != "stay" && (g.Last == nil || g.Last.Who != g.Current || g.Last.To != p.Pos || g.Last.Serial != g.Serial) {
		return false
	}
	b := g.Plots[Sites[p.Pos].Anchor]
	if d.Kind != "event" && (d.To < 0 || b.Owner != d.To) {
		return false
	}
	switch d.Kind {
	case "rent":
		for _, s := range d.Shares {
			if !canonical(s.Anchor) || s.Owner < 0 || s.Owner >= len(g.Players) || s.Amount < 0 || s.Amount > ParkShareCap {
				return false
			}
		}
		// A park sold to cover this bill may no longer be on the board.
		bonus := g.parkBonus(p.Pos)
		if d.Sold > 0 {
			for i, sides := range parkNeighbors {
				street := Sites[p.Pos].Street
				if g.Plots[i].Owner < 0 && (sides[0] == street || sides[1] == street) {
					bonus += 3 * ParkRate
				}
			}
		}
		return p.Stay == nil && b.Building == "house" && d.Amount <= g.houseRent(p.Pos, bonus)
	case "event":
		n := len(g.Events)
		return p.Stay == nil && d.To == -1 && n > 0 && g.Events[n-1].Who == g.Current && g.Events[n-1].Serial == g.Serial && d.Amount <= 110_000
	case "gas", "hotel":
		v := g.Visit
		return v != nil && v.Serial == g.Serial && v.Who == g.Current && v.Owner == d.To && v.Anchor == Sites[p.Pos].Anchor &&
			v.Kind == d.Kind && b.Building == d.Kind && ((d.Kind == "hotel" && p.Stay != nil && p.Stay.Rate == v.Rate && v.Roll == p.Stay.Days && ((!p.Stay.Prepaid && d.Amount == v.Rate) || (p.Stay.Prepaid && v.Passes >= 0 && d.Amount == v.hotelBill()))) ||
			(d.Kind == "gas" && p.Stay == nil && v.Rate+v.Step*v.Roll == d.Amount))
	case "stay":
		s, n := p.Stay, d.Night
		return s != nil && !s.Prepaid && n != nil && b.Building == "hotel" && n.Who == g.Current && n.Round == g.Round && n.Anchor == s.Anchor &&
			n.Days == s.Days && n.Day == s.Days-s.Left && d.Amount == s.Rate
	}
	return false
}
