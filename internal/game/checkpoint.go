package game

import (
	"errors"
	"math/rand"
	"strings"
)

// Checkpoint is only written to the host's private save directory. Active
// members see inventories through room snapshots, separate from seat keys.
type Checkpoint struct {
	Calendar    Calendar   `json:"calendar"`
	State       *Game      `json:"state"`
	Hands       [][]string `json:"hands"`
	Development [4]int     `json:"development"`
}

// Checkpoint borrows the game until the caller releases the room lock.
func (g *Game) Checkpoint() Checkpoint {
	c := Checkpoint{State: g, Development: g.development, Calendar: g.clock}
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
	if g == nil || !g.validSavedGoal() || len(g.Players) < 2 || len(g.Players) > 4 || len(g.Players) != len(c.Hands) ||
		g.Current < 0 || g.Current >= len(g.Players) || g.First < 0 || g.First >= len(g.Players) ||
		(!g.Rules.DrawFirst && g.First != 0) || g.Round < 1 || g.Round > g.Rounds ||
		g.LandVersion < 0 || g.LandVersion > 2 || g.MarketVersion < 0 || g.MarketVersion > 1 || g.Cost < 0 || g.Players[g.Current].Out {
		return nil, invalid
	}
	validPlayer := func(i int) bool { return i >= 0 && i < len(g.Players) }
	validPos := func(i int) bool { return i >= 0 && i < Jail+5 }
	for i, h := range g.History {
		if g.ShockRound[i] < 0 || g.ShockRound[i] > g.Round || len(h) < 2 || g.Prices[i] < 1 || len(h) > len(History[i])+g.Rounds {
			return nil, invalid
		}
	}
	if len(g.Draws) > g.Rounds/DrawInterval || (g.DrawResult != nil && !g.DrawResult.validSeats(len(g.Players))) {
		return nil, invalid
	}
	lastDraw := 0
	for _, d := range g.Draws {
		if d.Round <= lastDraw || d.Round > g.Round || d.Round%DrawInterval != 0 ||
			d.Number < 1 || d.Number > Numbers || d.Guarantee < JackpotBase || d.Stakes < 0 || d.Pool != d.Guarantee+d.Stakes || !d.validSeats(len(g.Players)) {
			return nil, invalid
		}
		lastDraw = d.Round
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
		for _, src := range []*EventSource{p.WaitSource, p.ReverseSource} {
			if src != nil && (eventByID[src.ID].ID == "" || !validPlayer(src.Who) || src.Round < 1 || src.Round > g.Round) {
				return nil, invalid
			}
		}
		if p.WaitSource != nil && p.Wait == 0 || p.ReverseSource != nil && (p.Detour == 0 || p.ReverseSource.ID != "detour") {
			return nil, invalid
		}
		if g.MarketVersion == 0 {
			p.Points = StartPoints
			for j, n := range p.Shares {
				p.Basis[j] = n * g.Prices[j]
			}
		}
		if len(p.Garage) > garageLimit {
			return nil, invalid
		}
		for _, id := range p.Garage {
			if id != "car" && id != "bike" {
				return nil, invalid
			}
		}
		if p.Points < 0 {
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
			if p.Wait != 0 || p.Pos >= Loop || Sites[p.Pos].Kind != "large" || Sites[p.Pos].Anchor != s.Anchor || s.Left < 1 || s.Left > s.Days || s.Days > 3 || !validNightlyRate(s.Rate) {
				return nil, invalid
			}
		}
		for _, card := range c.Hands[i] {
			if _, ok := Tools[card]; !ok {
				return nil, invalid
			}
		}
		p.Hand = c.Hands[i]
		if p.BailPending && (p.Wait == 0 || !p.has("bail") || p.Out) {
			return nil, invalid
		}
		g.Ranking = append(g.Ranking, i)
	}
	validMine := func(b *Plot) bool {
		return b.PitBy == nil || (b.Hazard == "pit" && b.Placed && !b.Meeting && validPlayer(*b.PitBy))
	}
	for pos, b := range g.ReturnRoad {
		if pos <= Hospital || pos >= Jail+5 || pos == Jail || b == nil ||
			!validMine(b) || b.Owner != -1 || b.Meeting == (b.Hazard != "") ||
			b.Meeting && (b.MeetingBy == nil || !validPlayer(*b.MeetingBy) || b.Placed) ||
			!b.Meeting && (b.MeetingBy != nil || b.Hazard != "pit" || !b.Placed) {
			return nil, invalid
		}
	}
	var ruins []int
	for i, b := range g.Plots {
		s := g.site(i)
		// Keep the player's current direction, but retire the two roaming
		// reversal signs from old rooms. The three fixed signs stay visible.
		if b.Hazard == "detour" && !b.Placed {
			g.Plots[i].Hazard = ""
		}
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
		if !validMine(&b) || b.MeetingBy != nil && (!validPlayer(*b.MeetingBy) || !b.Meeting || b.Hazard != "") ||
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
		if i != s.Anchor {
			continue
		}
		if b.Owner < 0 {
			// Never leave a stale type or a demolition order on a fresh sale.
			g.Plots[i].clearTitle()
			continue
		}
		if b.Level == 0 {
			// Older checkpoints retained half-price land after a fire. Settle
			// a single refund per title after legacy currency conversion.
			ruins = append(ruins, i)
			if b.Invested == 0 {
				g.Plots[i].Invested = s.Price / 2
			}
			continue
		}
		if s.Kind == "small" {
			g.Plots[i].Building = "house"
		} else if b.Building != "hotel" && b.Building != "gas" && b.Building != "park" && b.Building != "lab" {
			// Some early rebuilds left the type blank. Recover the service
			// from the old tariff; the original default large lot is a hotel.
			g.Plots[i].Building = "hotel"
			if b.Rent == fuelRates[b.Level] || b.Rent == 46000+4000*b.Level || b.Rent == 3000+2000*b.Level {
				g.Plots[i].Building = "gas"
			}
		}
		if b.Invested == 0 {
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
	if !g.validShopVisit() {
		return nil, invalid
	}
	for _, card := range g.Offered {
		if _, ok := Tools[card]; !ok {
			return nil, invalid
		}
	}
	p := g.Players[g.Current]
	if g.Phase != "target" && g.Choice != "" || g.Phase != "debt" && g.Debt != nil ||
		g.Phase != "bail" && (g.Bail != nil || p.BailPending) ||
		g.Phase != "debt" && g.Phase != "bail" && p.Stay != nil {
		return nil, invalid
	}
	switch g.Phase {
	case "bail":
		if !g.validBail() {
			return nil, invalid
		}
	case "debt":
		if !g.validDebt() {
			return nil, invalid
		}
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
	skipObsolete := false
	for _, i := range ruins {
		reoffer := g.Phase == "upgrade" && p.Pos < Loop && Sites[p.Pos].Anchor == i && g.Plots[i].Owner == g.Current
		g.releaseTitle(i, "旧存档清理已拆建筑")
		if reoffer {
			g.Phase, g.Cost = "buy", g.ask(i)
			skipObsolete = g.Players[g.Current].Cash < g.Cost
		}
	}
	if g.Phase == "take" && p.Pos < Loop && g.Plots[Sites[p.Pos].Anchor].Building == "park" {
		// A pre-fix save could be waiting for a park takeover choice.
		skipObsolete = true
	}
	// A room saved at an older 150% takeover prompt can still resume.
	// Convert only that exact quote and validate the landing as usual.
	if g.Phase == "take" && p.Pos < Loop && !skipObsolete {
		i := Sites[p.Pos].Anchor
		base := g.site(i).Price
		if g.Cost == base*3/2+(g.Plots[i].Level-1)*g.improvementCost(i) {
			g.Cost = g.takeoverCost(i)
		}
	}
	if skipObsolete {
		if m := g.Last; m == nil || m.To != p.Pos || m.Who != g.Current || m.Serial != g.Serial {
			return nil, invalid
		}
	} else if g.Phase == "buy" || g.Phase == "upgrade" || g.Phase == "take" {
		if !g.validPropertyOffer() {
			return nil, invalid
		}
	}
	// Older rooms tracked a single order for the whole turn. Recover its ticker.
	if g.Traded && g.TradedStocks == [4]bool{} {
		for j := len(g.Log) - 1; j >= 0 && g.Log[j].Round == g.Round; j-- {
			entry := g.Log[j]
			if entry.Who != g.Current {
				continue
			}
			for i, name := range Stocks {
				if strings.HasPrefix(entry.Text, "买入"+name+" ") || strings.HasPrefix(entry.Text, "卖出"+name+" ") {
					g.TradedStocks[i] = true
				}
			}
		}
		if g.TradedStocks == [4]bool{} {
			g.TradedStocks = [4]bool{true, true, true, true}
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
	if !g.restoreCalendar(c.Calendar) {
		return nil, invalid
	}
	g.restoreActivity()
	g.development = c.Development
	if skipObsolete {
		g.notice(g.Current, 0, "原地块操作已失效，继续轮转")
		g.endTurn()
	} else if g.Phase == "release" {
		g.restDay()
		g.endTurn()
	}
	g.revalue()
	return g, nil
}
