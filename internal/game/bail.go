package game

import (
	"errors"
	"fmt"
)

const BailFee = 50_000

// Only legacy bookings can have outstanding nights.
type BailOffer struct {
	Kind    string `json:"kind"`
	Days    int    `json:"days"`
	Fee     int    `json:"fee"`
	Passes  int    `json:"passes"` // additional exemptions, one per night
	Rent    int    `json:"rent"`   // additional payment to the hotel owner
	Total   int    `json:"total"`
	AtStart bool   `json:"atStart,omitempty"`
}

func (g *Game) bailQuote() *BailOffer {
	p := &g.Players[g.Current]
	if p.Out || !p.has("bail") || g.Debt != nil {
		return nil
	}
	b := &BailOffer{Fee: BailFee, Total: BailFee}
	if p.Wait > 0 {
		b.Kind, b.Days, b.AtStart = p.Status, p.Wait, p.BailPending
		return b
	}
	s, v := p.Stay, g.Visit
	if s == nil || s.Left != s.Days || v == nil || v.Kind != "hotel" ||
		v.Who != g.Current || v.Anchor != s.Anchor || v.Serial != g.Serial ||
		v.Roll != s.Days || v.Rate != s.Rate || !g.hotelOpenFor(g.Current) ||
		v.Owner != g.Plots[s.Anchor].Owner {
		return nil
	}
	b.Kind, b.Days = "hotel", s.Days
	if s.Prepaid {
		if v.Passes < 0 || v.Passes > s.Days || v.Paid != v.hotelBill() {
			return nil
		}
		return b
	}
	if v.Waived && v.Paid != 0 || !v.Waived && v.Paid != v.Rate {
		return nil
	}
	for _, id := range p.Hand {
		if id == "pass" && b.Passes < s.Days-1 {
			b.Passes++
		}
	}
	b.Rent = (s.Days - 1 - b.Passes) * s.Rate
	b.Total += b.Rent
	return b
}

func (g *Game) offerBail(atStart bool) bool {
	b := g.bailQuote()
	if b == nil || b.AtStart != atStart {
		return false
	}
	if atStart {
		g.begin()
	}
	g.Bail, g.Phase, g.Cost = b, "bail", b.Total
	return true
}

func (g *Game) validBail() bool {
	q := g.bailQuote()
	return q != nil && g.Bail != nil && *q == *g.Bail && g.Cost == q.Total
}

func (g *Game) decideBail(a Action) error {
	if !g.validBail() || a.Type != "accept" && a.Type != "skip" || a.Card != "" || a.Arg != 0 || a.Qty != 0 || len(a.Picks) != 0 {
		return errors.New("请选择支付保释金或保留保释卡")
	}
	id, b := g.Current, g.Bail
	p := &g.Players[id]
	use := a.Type == "accept"
	if use && p.Cash < b.Total {
		return fmt.Errorf("还差 %d，保释卡已保留", b.Total-p.Cash)
	}

	r := TurnResult{Kind: "decline", Who: id, Other: -1, Round: g.Round, Serial: g.Serial, Pos: p.Pos}
	if use {
		r.Kind, r.Card = "bail", "bail"
		p.remove("bail")
		if s := p.Stay; s != nil {
			// The server, not the client, determines what is payable. Use
			// the same pass, rent and receipt logic as an ordinary stay.
			r.Other, r.Paid, r.Pos = g.Plots[s.Anchor].Owner, b.Rent, s.Anchor
			for night := *s; !s.Prepaid && night.Left > 1; {
				night.Left--
				g.billNight(id, r.Other, night)
			}
			p.Stay = nil
		}
		p.Wait, p.Status, p.WaitSource = 0, "", nil
		r.Text = fmt.Sprintf("使用保释卡，支付 5 万保释金，免停 %d 天", b.Days)
		if b.Kind == "hotel" {
			r.Text += "，房费已结清"
		}
		g.change(id, -b.Fee, "%s", r.Text).usedCard("bail", r.Other)
		g.cardEffect(id, "bail", "%s", r.Text)
	} else {
		r.Text = fmt.Sprintf("保留保释卡，照常停留 %d 天", b.Days)
		g.notice(id, 0, "%s", r.Text)
	}
	p.BailPending = false
	g.Bail, g.Cost = nil, 0
	t := g.tracking
	r.collect(g.Log[t.start:])
	g.appendResult(r)
	t.settled, t.start = true, len(g.Log)
	if b.AtStart {
		// A different seat caused the detention. Give this seat its normal
		// move on acceptance, or count today's rest exactly once on refusal.
		if use {
			g.begin()
			return nil
		}
		g.restDay()
	}
	if g.goalReached() {
		g.finish()
	} else {
		g.advance(id)
	}
	return nil
}
