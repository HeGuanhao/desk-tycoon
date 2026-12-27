package game

import (
	"errors"
	"fmt"
)

const takeoverPercent = 130

func takeoverLand(price int) int {
	return price * takeoverPercent / 100
}

// Only the land carries the takeover premium. Floors are transferred once
// at their construction price; a second takeover never compounds the premium.
func (g *Game) takeoverCost(i int) int {
	return takeoverLand(g.site(i).Price) + (g.Plots[i].Level-1)*g.improvementCost(i)
}

// Only the actual stop can open a land decision. The center and both road
// edges of a large estate refer to one title, even when a roadblock stopped us.
func (g *Game) propertyOffer() (phase string, cost int) {
	p := &g.Players[g.Current]
	if p.Pos < 0 || p.Pos >= Loop || !Sites[p.Pos].Land() || p.Out || p.Wait != 0 || p.Stay != nil {
		return "", 0
	}
	s := g.site(p.Pos)
	b := g.Plots[s.Anchor]
	switch b.Owner {
	case -1:
		return "buy", g.ask(s.Anchor)
	case g.Current:
		if b.Level > 0 && b.Level < s.Limit() {
			return "upgrade", g.improvementCost(s.Anchor)
		}
	default:
		if b.Building != "park" && b.Level > 0 && b.Due == 0 && !g.Used && p.has("take") {
			return "take", g.takeoverCost(s.Anchor)
		}
	}
	return "", 0
}

// Reject stale decisions, even after restoring a room. A prior turn's
// position alone is never sufficient to buy or upgrade.
func (g *Game) validPropertyOffer() bool {
	m := g.Last
	if m == nil || m.Serial != g.Serial || m.Who != g.Current || m.To != g.Players[g.Current].Pos {
		return false
	}
	phase, cost := g.propertyOffer()
	p := &g.Players[g.Current]
	// An intervening paid card can leave only "skip" affordable. Also
	// allow declining a pre-v1.3.1 offer made against the old free card.
	return phase != "" && phase == g.Phase && cost == g.Cost &&
		(p.Cash >= cost || g.canBridge(phase, cost) || g.UpgradeUsed || (g.LandVersion == 0 && phase == "upgrade" && p.has("build")))
}

func (g *Game) decideProperty(a Action) error {
	if !g.validPropertyOffer() {
		return errors.New("只能操作本次停留的地块")
	}
	p := &g.Players[g.Current]
	s := g.site(p.Pos)
	b := &g.Plots[s.Anchor]

	if a.Type == "card" && a.Card == "steal" {
		return g.useSteal(a.Arg)
	}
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
			g.Phase != "take" || a.Card != "take" {
			return errors.New("本次停留无法使用这张卡")
		}
		if p.Cash < cost {
			return errors.New("可用资金不足")
		}
		p.remove(a.Card)
		g.Used = true
		g.notice(g.Current, 0, "使用%s，收购 %s 的%s", Tools[a.Card].Name, g.Players[b.Owner].Name, s.Name).usedCard("take", b.Owner).Plot = s.Anchor
		g.cardEffect(g.Current, "take", "从%s收购%s，保留 %d 级，支付 %d", g.Players[b.Owner].Name, s.Name, b.Level, cost)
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
		b.Owner, b.Level, b.Building, b.Entry, b.Invested = g.Current, 1, building, cost, cost
		g.development[s.Zone]++
		g.plotChange(g.Current, s.Anchor, -cost, "购入%s，建成%s", s.Name, label)
	case "upgrade":
		g.paidFloor(s.Anchor)
	case "take":
		g.plotChange(g.Current, s.Anchor, -cost, "并购%s", s.Name)
		g.plotChange(b.Owner, s.Anchor, cost, "转让%s", s.Name)
		g.checkoutGuests(s.Anchor)
		b.Owner, b.Entry, b.Invested = g.Current, takeoverLand(s.Price), cost
	}
	if g.Phase == "buy" || g.Phase == "take" {
		g.recordPurchase(g.Current, s.Kind == "large")
	}
	g.endTurn()
	return nil
}

// The card grants the right to build remotely, never the cost of the work.
// Preserve the pending landing decision, movement, and ordinary card budget.
func (g *Game) upgradeWithCard(pos int) error {
	who := g.Current
	p := &g.Players[who]
	if g.UpgradeUsed || !p.has("build") {
		return errors.New("没有可用的指定升级卡，每回合限用一次")
	}
	if pos < 0 || pos >= Loop || !Sites[pos].Land() {
		return errors.New("请选择自己的地产")
	}
	i := Sites[pos].Anchor
	s, before := g.site(i), g.Plots[i]
	if before.Owner != who || before.Level <= 0 || before.Building == "" || before.Level >= s.Limit() {
		return errors.New("只能选择自有且未满级的地产")
	}
	if g.Phase == "upgrade" && p.Pos < Loop && Sites[p.Pos].Anchor == i {
		return errors.New("当前地块可在落点直接升级，无需耗卡")
	}
	fee := g.improvementCost(i)
	if p.Cash < fee {
		return errors.New("升级资金不足，卡片已保留")
	}
	if g.Phase != "roll" && g.Last != nil {
		g.Last.UpgradeLog = len(g.Log)
	}
	p.remove("build")
	g.UpgradeUsed = true
	receipt := g.paidFloor(i)
	receipt.usedCard("build").Text = "使用指定升级卡，" + receipt.Text
	r := TurnResult{Kind: "upgrade", Card: "build", Who: who, Other: -1, Pos: i, Round: g.Round,
		Serial: g.Serial, Before: before.Level, PriorRent: before.Rent, Paid: fee}
	r.estate(g, i)
	r.Text = fmt.Sprintf("%s %d → %d 级，支付 %d", s.Name, before.Level, r.Level, fee)
	r.collect(g.Log[g.tracking.start:])
	g.appendResult(r)
	g.recordChanges()
	g.cardEffect(who, "build", "%s", r.Text)
	return nil
}

func (g *Game) paidFloor(i int) *Record {
	cost := g.improvementCost(i)
	g.Plots[i].Invested += cost
	g.addFloor(i)
	return g.plotChange(g.Current, i, -cost, "%s 升至 %d 级", Sites[i].Name, g.Plots[i].Level)
}

// Event grants have the same book value as paid floors, but are not refundable.
func (g *Game) addFloor(i int) {
	b := &g.Plots[i]
	if b.Owner < 0 || b.Level <= 0 || b.Building == "" || b.Level >= Sites[i].Limit() {
		return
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
	if b.Building != "park" && b.Building != "lab" {
		g.collectRent(s.Anchor)
	}
	return false
}
