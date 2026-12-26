package game

import (
	"errors"
	"math/rand"
)

// Checkpoint is only written to the host's private save directory. Active
// members see inventories through room snapshots, separate from seat keys.
type Checkpoint struct {
	State       *Game      `json:"state"`
	Hands       [][]string `json:"hands"`
	Development [4]int     `json:"development"`
}

// Checkpoint borrows the game until the caller releases the room lock.
func (g *Game) Checkpoint() Checkpoint {
	c := Checkpoint{State: g, Development: g.development}
	for _, p := range g.Players {
		c.Hands = append(c.Hands, p.Hand)
	}
	return c
}

// Restore keeps already rolled dice and pending decisions exactly as they were.
// Only future draws need a new random source.
func (c Checkpoint) Restore(seed int64) (*Game, error) {
	g := c.State
	invalid := errors.New("对局存档无效或与当前版本不匹配")
	if g == nil || len(g.Players) < 2 || len(g.Players) > 4 || len(g.Players) != len(c.Hands) ||
		g.Current < 0 || g.Current >= len(g.Players) || g.First < 0 || g.First >= len(g.Players) ||
		(!g.Rules.DrawFirst && g.First != 0) || g.Round < 1 || g.Round > g.Rounds ||
		g.LandVersion < 0 || g.LandVersion > 1 || g.MarketVersion < 0 || g.MarketVersion > 1 || g.Hot < 0 || g.Hot >= len(Districts) || g.Cost < 0 || g.Players[g.Current].Out {
		return nil, invalid
	}
	validPlayer := func(i int) bool { return i >= 0 && i < len(g.Players) }
	validPos := func(i int) bool { return i >= 0 && i < Jail+5 }
	for i, h := range g.History {
		if g.ShockRound[i] < 0 || g.ShockRound[i] > g.Round || len(h) < 2 || g.Prices[i] < 1 || len(h) > len(History[i])+g.Rounds {
			return nil, invalid
		}
	}
	if len(g.Events) > eventHistory {
		return nil, invalid
	}
	for i, e := range g.Events {
		_, exists := eventByID[e.ID]
		if !exists || !validPlayer(e.Who) || e.Round < 1 || e.Round > g.Round || e.Serial < 1 || e.Serial > g.Serial || e.Result == "" || (i > 0 && e.Serial <= g.Events[i-1].Serial) ||
			(e.Pending && (e.Serial != g.Serial || g.Phase != "target" || e.Who != g.Current)) {
			return nil, invalid
		}
	}
	g.Ranking = nil
	for i := range g.Players {
		p := &g.Players[i]
		// Old saves had a countdown of 1 or 2. Preserve the direction.
		if p.Detour < 0 || p.Detour > 2 {
			return nil, invalid
		}
		if p.Detour > 0 {
			p.Detour = 1
		}
		if g.MarketVersion == 0 {
			p.Points = StartPoints
			for j, n := range p.Shares {
				p.Basis[j] = n * g.Prices[j]
			}
		}
		if p.Points < 0 || p.RideReady < 0 || p.RideReady > g.Rounds+7 {
			return nil, invalid
		}
		for j, n := range p.Shares {
			if n < 0 || n%Lot != 0 || p.Basis[j] < 0 || (n == 0 && p.Basis[j] != 0) {
				return nil, invalid
			}
		}
		if !validPos(p.Pos) || len(c.Hands[i]) > HandLimit || p.Cash < 0 ||
			p.Wait < 0 || p.Wait > WaitLimit || (p.Wait == 0) != (p.Status == "") || (p.Status == "hospital" && p.Pos != Hospital) || (p.Status == "jail" && p.Pos != Jail) || (p.Wait > 0 && p.Status != "jail" && p.Status != "hospital") || p.ReturnLeft < 0 || p.ReturnLeft > 5 ||
			(p.Pos >= Loop) != (p.ReturnLeft > 0) || (p.Wait > 0 && p.Pos < Loop) {
			return nil, invalid
		}
		if s := p.Stay; s != nil {
			if p.Wait != 0 || p.Pos >= Loop || Sites[p.Pos].Kind != "large" || Sites[p.Pos].Anchor != s.Anchor || s.Left < 1 || s.Left > s.Days || s.Days > 3 || s.Rate <= 0 || s.Rate != hotelRates[1] && s.Rate != hotelRates[2] && s.Rate != hotelRates[3] {
				return nil, invalid
			}
		}
		for _, card := range c.Hands[i] {
			if _, ok := Tools[card]; !ok {
				return nil, invalid
			}
		}
		p.Hand = c.Hands[i]
		g.Ranking = append(g.Ranking, i)
	}
	for pos, b := range g.ReturnRoad {
		if pos <= Hospital || pos >= Jail+5 || pos == Jail || b == nil ||
			b.Owner != -1 || b.Meeting == (b.Hazard != "") ||
			b.Meeting && (b.MeetingBy == nil || !validPlayer(*b.MeetingBy) || b.Placed) ||
			!b.Meeting && (b.MeetingBy != nil || b.Hazard != "pit" || !b.Placed) {
			return nil, invalid
		}
	}
	for i, b := range g.Plots {
		s := g.site(i)
		// Legacy large titles mirrored a single landlord's block on all
		// three cells. Keep the first encountered edge in either direction
		// from becoming a second independent block after migration.
		if b.Meeting && b.MeetingBy == nil {
			g.Plots[i].Meeting = i == s.Anchor && b.Owner >= 0
			if g.Plots[i].Meeting {
				owner := b.Owner
				g.Plots[i].MeetingBy = &owner
			}
		}
		if b.MeetingBy != nil && (!validPlayer(*b.MeetingBy) || !b.Meeting || b.Hazard != "") ||
			b.Invested < 0 || b.Invested > 100_000_000 || (b.Owner < 0 && b.Invested != 0) {
			return nil, invalid
		}
		if b.Owner < -1 || b.Owner >= len(g.Players) || b.Level < 0 || b.Level > s.Limit() ||
			b.Entry < 0 || b.Entry > 2*s.Price || (b.Entry > 0 && (b.Level == 0 || b.Entry < s.Price/2)) ||
			(b.Owner >= 0 && (!s.Land() || g.Players[b.Owner].Out)) || (b.Level > 0 && b.Owner < 0) {
			return nil, invalid
		}
		// v1.0 stored an estimate but no acquisition price. Preserve that
		// estimate on resume, then use the new rate for later work.
		if i == s.Anchor && b.Owner >= 0 && b.Level > 0 && b.Entry == 0 {
			entry := s.Price
			if g.FinanceVersion == 1 && b.Value == s.Price*(b.Level+1)/2 {
				entry = b.Value - (b.Level-1)*g.improvementCost(i)
			}
			g.Plots[i].Entry = entry
		}
		if i == s.Anchor && b.Owner >= 0 && b.Invested == 0 {
			// Older saves did not distinguish paid work from gifted floors.
			g.Plots[i].Invested = g.value(i)
		}
	}
	if m := g.Last; m != nil {
		if !validPos(m.From) || !validPos(m.To) || !validPlayer(m.Who) || m.Serial != g.Serial {
			return nil, invalid
		}
		for _, n := range m.Path {
			if !validPos(n) {
				return nil, invalid
			}
		}
	}
	for _, l := range g.Log {
		if l.Who != -1 && !validPlayer(l.Who) {
			return nil, invalid
		}
	}
	for _, card := range g.Offered {
		if _, ok := Tools[card]; !ok {
			return nil, invalid
		}
	}
	p := g.Players[g.Current]
	if g.Phase != "target" && g.Choice != "" || p.Stay != nil {
		return nil, invalid
	}
	switch g.Phase {
	case "roll":
		if p.Wait != 0 {
			return nil, invalid
		}
	case "spin":
		if !g.canSpin() {
			return nil, invalid
		}
	case "target":
		if p.Pos >= Loop || Sites[p.Pos].Kind != "event" || len(g.targetOptions()) == 0 {
			return nil, invalid
		}
	case "release":
		if g.FinanceVersion != 0 || p.Wait == 0 {
			return nil, invalid
		}
	case "buy", "upgrade", "take":
		// Check the amount after the legacy currency conversion below.
	case "lottery", "shop", "supply":
		if p.Pos >= Loop || g.site(p.Pos).Kind != g.Phase {
			return nil, invalid
		}
	default:
		return nil, invalid
	}
	if !g.restoreEconomy() {
		return nil, invalid
	}
	if g.Phase == "buy" || g.Phase == "upgrade" || g.Phase == "take" {
		if !g.validPropertyOffer() {
			return nil, invalid
		}
	}
	g.MarketVersion = 1
	if g.Phase == "shop" {
		g.Cost = 0
		if !g.ShopAwarded {
			offered := g.Offered
			g.arriveShop()
			if len(offered) > 0 {
				g.Offered = offered
			}
		}
	}
	g.rng = rand.New(rand.NewSource(seed))
	g.restoreActivity()
	g.development = c.Development
	if g.Phase == "release" {
		g.restDay()
		g.endTurn()
	}
	g.revalue()
	return g, nil
}
