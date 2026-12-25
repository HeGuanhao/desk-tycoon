package game

import "errors"

// Only the actual stop can open a land decision. The center and both road
// edges of a large estate refer to one title, even when a roadblock stopped us.
func (g *Game) propertyOffer() (phase string, cost int) {
	p := &g.Players[g.Current]
	if p.Pos < 0 || p.Pos >= Loop || !Sites[p.Pos].Land() || p.Out || p.Wait != 0 || p.Stay != nil {
		return "", 0
	}
	s := Sites[p.Pos]
	b := g.Plots[s.Anchor]
	switch b.Owner {
	case -1:
		if price := g.ask(s.Anchor); p.Cash >= price {
			return "buy", price
		}
	case g.Current:
		if price := improvementCost(s.Anchor); b.Level < s.Limit() && (p.Cash >= price || (!g.Used && p.has("build"))) {
			return "upgrade", price
		}
	default:
		if price := s.Price * 3 / 2; b.Level == 1 && b.Due == 0 && !g.Used && p.has("take") && p.Cash >= price {
			return "take", price
		}
	}
	return "", 0
}

// Reject stale decisions, even after restoring a room. A prior turn's
// position alone is never sufficient to buy, rebuild or upgrade.
func (g *Game) validPropertyOffer() bool {
	m := g.Last
	if m == nil || m.Serial != g.Serial || m.Who != g.Current || m.To != g.Players[g.Current].Pos {
		return false
	}
	phase, cost := g.propertyOffer()
	return phase != "" && phase == g.Phase && cost == g.Cost
}

func (g *Game) decideProperty(a Action) error {
	if !g.validPropertyOffer() {
		return errors.New("只能操作本次停留的地块")
	}
	p := &g.Players[g.Current]
	s := Sites[p.Pos]
	b := &g.Plots[s.Anchor]

	if a.Type == "skip" {
		if g.Phase == "take" {
			g.Cost = 0
			if g.visitOpponent(s) {
				return nil
			}
		} else {
			g.notice(g.Current, 0, "跳过「%s」的操作", s.Name)
		}
		g.endTurn()
		return nil
	}

	// The client may choose a building type, never a different property.
	cost := g.Cost
	switch a.Type {
	case "accept":
		if a.Card != "" || g.Phase == "take" || (a.Arg != 0 && (g.Phase != "buy" || s.Kind != "large")) {
			return errors.New("请选择本次地块提供的操作")
		}
		if p.Cash < cost {
			return errors.New("可用资金不足")
		}
	case "card":
		if g.Used || !p.has(a.Card) || (a.Arg != s.Anchor && a.Arg != p.Pos) ||
			!(g.Phase == "upgrade" && a.Card == "build" || g.Phase == "take" && a.Card == "take") {
			return errors.New("本次停留无法使用这张卡")
		}
		p.remove(a.Card)
		g.Used = true
		g.notice(g.Current, 0, "在%s使用%s", s.Name, Tools[a.Card].Name)
		if a.Card == "build" {
			cost = 0
		}
	default:
		return errors.New("请先处理本次停留的地块")
	}

	switch g.Phase {
	case "buy":
		building, label := "house", "住宅"
		if s.Kind == "large" {
			if a.Arg < 0 || a.Arg >= len(Buildings) {
				return errors.New("请选择建筑类型")
			}
			building, label = Buildings[a.Arg].ID, Buildings[a.Arg].Name
		}
		b.Owner, b.Level, b.Building, b.Entry = g.Current, 1, building, cost
		g.development[s.Zone]++
		g.change(g.Current, -cost, "购入%s，建成%s", s.Name, label)
	case "upgrade":
		g.addFloor(s.Anchor)
		g.change(g.Current, -cost, "%s 升至 %d 级", s.Name, b.Level)
	case "take":
		g.change(g.Current, -cost, "并购%s", s.Name)
		g.change(b.Owner, cost, "转让%s", s.Name)
		b.Owner, b.Meeting, b.Entry = g.Current, false, cost
	}
	g.endTurn()
	return nil
}

// The landing decision and a free, server-chosen construction event use
// identical book values. An event never opens a remote building action.
func (g *Game) addFloor(i int) {
	b := &g.Plots[i]
	if b.Level == 0 {
		b.Entry = g.value(i) + improvementCost(i)
	}
	b.Level++
	g.development[Sites[i].Zone]++
}

// Declining a takeover resumes the ordinary visit exactly once. Do not
// repeat movement, collect the road drop again or bypass hotel / fuel stops.
func (g *Game) visitOpponent(s Site) bool {
	if g.canSpin() {
		g.Phase = "spin"
		return true
	}
	b := g.Plots[s.Anchor]
	if b.Building == "park" && b.Level > 0 {
		g.notice(g.Current, 0, "%s公园免费通行，邻街住宅租金提高 %d%%", s.Name, b.Level*ParkRate)
	} else {
		g.collectRent(s.Anchor)
	}
	return false
}
