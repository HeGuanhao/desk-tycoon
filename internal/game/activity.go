package game

import (
	"fmt"
	"slices"
	"strings"
)

// One entry per completed move, plus non-moving actions such as a roadblock.
// These are receipts, never executable commands. A restored, pending decision
// can still be settled from Last and its original serial.
const activityLimit = 48

type TurnResult struct {
	Detained  []int    `json:"detained,omitempty"`
	Detention string   `json:"detention,omitempty"`
	Waived    bool     `json:"waived,omitempty"`
	ID        int      `json:"id"`
	Round     int      `json:"round"`
	Serial    int      `json:"serial"`
	Turn      bool     `json:"turn,omitempty"`
	Who       int      `json:"who"`
	Pos       int      `json:"pos"`
	Kind      string   `json:"kind"`
	Other     int      `json:"other"`
	Text      string   `json:"text"`
	Card      string   `json:"card,omitempty"`
	Event     string   `json:"event,omitempty"`
	Picks     []int    `json:"picks,omitempty"`
	Paid      int      `json:"paid,omitempty"`
	Cash      [4]int   `json:"cash"`
	Dice      []int    `json:"dice,omitempty"`
	Steps     int      `json:"steps,omitempty"`
	Trap      *TrapHit `json:"trap,omitempty"`
	Blocked   bool     `json:"blocked,omitempty"`
	Building  string   `json:"building,omitempty"`
	Before    int      `json:"before,omitempty"`
	Level     int      `json:"level,omitempty"`
	PriorRent int      `json:"priorRent,omitempty"`
	Rent      int      `json:"rent,omitempty"`
	Street    int      `json:"street,omitempty"`
	Park      int      `json:"park,omitempty"`
	// These two fields only describe receipts saved before fixed rents.
	CityRent   int          `json:"cityRent,omitempty"`
	Hot        bool         `json:"hot,omitempty"`
	Linked     []int        `json:"linked,omitempty"`
	Notes      []Record     `json:"notes,omitempty"`
	After      []Record     `json:"after,omitempty"`
	StaySteps  []StayStep   `json:"staySteps,omitempty"`
	ParkShares []ParkShare  `json:"parkShares,omitempty"`
	Purchases  []string     `json:"purchases,omitempty"`
	Spent      int          `json:"spent,omitempty"`
	StayDays   int          `json:"stayDays,omitempty"`
	Changes    []PlotChange `json:"changes,omitempty"`
}

// Snapshot changes by anchor so one three-cell project produces one marker.
type PlotChange struct {
	Demolished bool   `json:"demolished,omitempty"`
	Pos        int    `json:"pos"`
	From       int    `json:"from"`
	Owner      int    `json:"owner"`
	Before     int    `json:"before"`
	Level      int    `json:"level"`
	Building   string `json:"building"`
}

type actionTrace struct {
	phase, op, card, rentKind string
	start, arg, paid          int
	before                    []Plot
	shares                    []ParkShare
	stays                     []StayStep
	demolished, detained      []int
	detention                 string
	settled                   bool
}

func (g *Game) traceAction(a Action) *actionTrace {
	t := &actionTrace{phase: g.Phase, op: a.Type, start: len(g.Log), arg: a.Arg}
	if a.Type == "card" {
		t.card = a.Card
	}
	if g.Phase == "supply" && a.Type == "accept" && a.Arg >= 0 && a.Arg < len(g.Offered) {
		t.card = g.Offered[a.Arg]
	}
	t.before = slices.Clone(g.Plots[:])
	return t
}

func (g *Game) appendResult(r TurnResult) {
	r.ID = 1
	if n := len(g.Activity); n > 0 {
		r.ID = g.Activity[n-1].ID + 1
		if n >= activityLimit {
			g.Activity = g.Activity[n-activityLimit+1:]
		}
	}
	g.Activity = append(g.Activity, r)
}

func (g *Game) recordChanges() {
	r := &g.Activity[len(g.Activity)-1]
	for i, before := range g.tracking.before {
		b := g.Plots[i]
		if !canonical(i) || (b.Owner == before.Owner && b.Building == before.Building && b.Level == before.Level) {
			continue
		}
		r.Changes = append(r.Changes, PlotChange{Demolished: slices.Contains(g.tracking.demolished, i), Pos: i, From: before.Owner, Owner: b.Owner, Before: before.Level, Level: b.Level, Building: b.Building})
	}
}

// Freeze the result *before* the next seat or period can change prices,
// credit grants, draw the lottery or start another player's hotel night.
func (g *Game) settleAction() {
	t := g.tracking
	m := g.Last
	if t == nil || t.settled || m == nil || m.Who != g.Current || m.Serial != g.Serial {
		return
	}
	t.settled = true
	r := TurnResult{Detained: t.detained, Detention: t.detention, Round: g.Round, Serial: m.Serial, Turn: true, Who: m.Who, Pos: m.To, Other: -1,
		Kind: "move", Card: t.card, Dice: m.Dice, Steps: m.Steps, Blocked: m.Blocked, Trap: m.Trap}
	start := t.start
	r.collect(g.Log[start:])
	t.start = len(g.Log)
	if m.To >= Loop {
		r.Text = m.Outcome
		if r.Text == "" {
			r.Text = fmt.Sprintf("回程支路，距主路 %d 格", g.Players[r.Who].ReturnLeft)
		}
		g.appendResult(r)
		return
	}
	s := g.site(m.To)
	b := g.Plots[s.Anchor]
	before := t.before[s.Anchor]
	if s.Land() {
		r.estate(g, s.Anchor)
	}
	switch {
	case t.rentKind != "":
		r.Kind, r.Other, r.Paid = t.rentKind, b.Owner, t.paid
		r.ParkShares = t.shares
		switch r.Kind {
		case "waived":
			r.Text = "使用免租卡，免去" + s.Name + "租金"
		case "closed":
			r.Text = s.Name + "暂停营业，免租"
		default:
			r.Text = fmt.Sprintf("在%s付给%s租金 %d", s.Name, g.Players[b.Owner].Name, r.Paid)
		}
	case t.phase == "spin" && g.Visit != nil && g.Visit.Serial == m.Serial:
		v := g.Visit
		r.Kind, r.Other, r.Paid = v.Kind, v.Owner, v.Paid
		if v.Kind == "gas" {
			r.Text = fmt.Sprintf("%s转到 %d 点，付加油费 %d，不限行", s.Name, v.Roll, v.Paid)
		} else {
			r.StayDays = v.Roll
			r.Text = fmt.Sprintf("%s强制入住 %d 天，实付房费 %d", s.Name, v.Roll, v.Paid)
			r.Waived = v.Waived
			if v.Waived {
				r.Text += "（免租卡）"
			}
		}
	case s.Kind == "event" && len(g.Events) > 0 && g.Events[len(g.Events)-1].Serial == m.Serial:
		e := g.Events[len(g.Events)-1]
		r.Kind, r.Event, r.Text = "event", e.ID, e.Result
	case t.phase == "shop" && len(g.ShopBought) > 0:
		r.Kind, r.Card, r.Purchases = "shop", g.ShopBought[0], slices.Clone(g.ShopBought)
		var labels []string
		for slot, id := range r.Purchases {
			labels = append(labels, Tools[id].Name)
			r.Spent += PointPrices[id] + slot
		}
		r.Text = fmt.Sprintf("到店购买%s，合计 %d 道具点", strings.Join(labels, "、"), r.Spent)
	case t.card == "steal":
		r.Kind, r.Other, r.Text = "card", t.arg, r.Notes[len(r.Notes)-1].Text
	case t.op == "skip":
		r.Kind, r.Text = "skip", "跳过"+s.Name+"的操作"
	case t.phase == "buy" || t.phase == "take" || t.phase == "upgrade":
		r.Kind, r.Paid, r.Before, r.PriorRent = t.phase, -r.Cash[r.Who], before.Level, before.Rent
		label := buildingLabel(b.Building)
		switch r.Kind {
		case "buy":
			r.Text = fmt.Sprintf("买下%s，建成%s · %d", s.Name, label, r.Paid)
		case "take":
			r.Other = before.Owner
			r.Text = fmt.Sprintf("从%s收购%s · %d", g.Players[r.Other].Name, s.Name, r.Paid)
		case "upgrade":
			r.Text = fmt.Sprintf("%s%s %d → %d 级", s.Name, label, r.Before, b.Level)
			r.Text += fmt.Sprintf(" · %d", r.Paid)
		}
	case t.phase == "lottery":
		r.Kind, r.Paid = "lottery", -r.Cash[r.Who]
		tickets := g.Players[r.Who].Tickets
		for n := 1; n <= TicketLimit && n <= len(tickets); n++ {
			if TicketTotal(n) == r.Paid {
				r.Picks = append([]int(nil), tickets[len(tickets)-n:]...)
				break
			}
		}
		r.Text = fmt.Sprintf("购入 %d 注彩票 · %d", len(r.Picks), r.Paid)
	case t.phase == "supply":
		r.Kind, r.Text = "supply", "领取"+Tools[r.Card].Name
	default:
		r.Text = m.Outcome
		if r.Text == "" {
			r.Text = "到达 " + s.Name
		}
	}
	// Preserve any gift, trap or other effect that preceded the decision.
	// Compute the actual price from the decision alone, then include the
	// entire trip in the cash flow and notes, also on a restored turn.
	if m.LogStart > 0 && m.LogStart < start {
		r.Cash = [4]int{}
		records := g.Log[m.LogStart:]
		if i := m.UpgradeLog; i >= m.LogStart && i < start {
			// Every remote upgrade has a separate receipt. Old saves only
			// identified the first one by index, before records had Card.
			records = slices.Clone(g.Log[m.LogStart:i])
			for _, entry := range g.Log[i+1 : start] {
				if entry.Card != "build" {
					records = append(records, entry)
				}
			}
			records = append(records, g.Log[start:]...)
		}
		r.collect(records)
	}
	if t.phase != "roll" && t.phase != "target" {
		m.Outcome = strings.TrimPrefix(strings.TrimSpace(m.Outcome+" · "+r.Text), "· ")
	}
	g.appendResult(r)
}

func (r *TurnResult) estate(g *Game, i int) {
	s, b := Sites[i], g.Plots[i]
	r.Building, r.Level, r.Rent = b.Building, b.Level, g.rent(i)
	if s.Street == "" || b.Owner < 0 {
		return
	}
	r.Street, r.Park = g.streetBonus(i), g.parkBonus(i)
	if r.Street > 0 {
		for j, site := range Sites {
			if site.Street == s.Street && g.Plots[j].Owner == b.Owner {
				r.Linked = append(r.Linked, j)
			}
		}
	}
	if r.Park > 0 {
		for j, plot := range g.Plots {
			if plot.Building != "park" || plot.Owner < 0 || plot.Level == 0 {
				continue
			}
			sides := parkNeighbors[j]
			if sides[0] == s.Street || sides[1] == s.Street {
				r.Linked = append(r.Linked, j)
			}
		}
	}
}

func (r *TurnResult) collect(records []Record) {
	for _, e := range records {
		if e.Who >= 0 && e.Who < len(r.Cash) {
			r.Cash[e.Who] += e.Delta
		}
	}
	r.Notes = append([]Record(nil), records...)
}

func (g *Game) finishAction() {
	t := g.tracking
	if t.settled {
		g.recordChanges()
		r := &g.Activity[len(g.Activity)-1]
		r.StaySteps = t.stays
		end := len(g.Log)
		if g.Debt != nil && g.Debt.Kind == "stay" && g.Debt.Start >= t.start {
			end = g.Debt.Start
		}
		for _, e := range g.Log[t.start:end] {
			// Keep secondary personal events (damage, hotel charges, winnings)
			// separate from the triggering move.
			if e.Who >= 0 {
				r.After = append(r.After, e)
			}
		}
		return
	}
	// A roll with an unanswered offer has no final result yet.
	if t.phase != "roll" || g.Phase != "roll" || t.start >= len(g.Log) {
		return
	}
	r := TurnResult{Who: g.Current, Round: g.Round, Serial: g.Serial, Kind: t.op, Other: -1, Pos: -1, Card: t.card}
	r.collect(g.Log[t.start:])
	r.StaySteps = t.stays
	r.Text = r.Notes[len(r.Notes)-1].Text
	if t.op == "card" {
		r.Text = "使用" + Tools[t.card].Name
		if t.card == "steal" {
			r.Other, r.Pos = t.arg, g.Players[t.arg].Pos
			if r.Cash[g.Current] == 0 {
				r.Text = r.Notes[len(r.Notes)-1].Text
			} else {
				r.Text = fmt.Sprintf("使用偷窃卡，从%s处偷得 %s", g.Players[t.arg].Name, eventMoney(r.Cash[g.Current]))
			}
		} else if t.card == "reverse" {
			r.Other = t.arg
			r.Pos = g.Players[t.arg].Pos
		} else if t.card == "clean" {
			r.Pos = g.Players[r.Who].Pos
			r.Text = r.Notes[0].Text
		} else if t.card == "pit" || t.card == "meet" {
			r.Pos = t.arg
			r.Text = r.Notes[len(r.Notes)-1].Text
		} else if canonical(t.arg) {
			r.Pos = t.arg
			r.Other = t.before[t.arg].Owner
			if t.card == "wreck" || t.card == "lower" {
				r.Text += " · " + Sites[t.arg].Name
				switch level := g.Plots[t.arg].Level; {
				case level == t.before[t.arg].Level:
					r.Text += "被防拆盾保护"
				case level == 0:
					r.Text += "已拆除，地块重新待售"
				default:
					r.Text += fmt.Sprintf("降至 %d 级", level)
				}
			}
		}
	} else if t.op == "defend" || t.op == "sell" {
		r.Pos = t.arg
	}
	g.appendResult(r)
	g.recordChanges()
}

// Activity is display-only. Missing or malformed history never invalidates a
// playable old save. Do not use client-provided identities for a receipt.
func (g *Game) restoreActivity() {
	prev := 0
	if len(g.Activity) > activityLimit {
		g.Activity = nil
		return
	}
	for _, r := range g.Activity {
		if r.ID <= prev || r.ID > 1000000 || r.Who < 0 || r.Who >= len(g.Players) || r.Other < -1 || r.Other >= len(g.Players) ||
			r.Pos < -1 || r.Pos >= Jail+5 || r.Serial < 0 || r.Serial > g.Serial || r.Round < 1 || r.Round > g.Round {
			g.Activity = nil
			return
		}
		prev = r.ID
	}
}
