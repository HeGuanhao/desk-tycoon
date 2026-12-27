package game

import (
	"errors"
	"fmt"
)

func (g *Game) streetBonus(i int) int {
	b := g.Plots[i]
	if Sites[i].Street == "" || b.Owner < 0 {
		return 0
	}
	sum := 0
	for j, p := range g.Plots {
		if j != i && Sites[j].Street == Sites[i].Street && p.Owner == b.Owner {
			sum += 20
		}
	}
	return sum
}
func (g *Game) ask(i int) int {
	s := g.site(i)
	if s.Street != "" && s.Street == g.Expensive && g.Round <= g.Until {
		return s.Price * 13 / 10
	}
	return s.Price
}
func (g *Game) bulletin(format string, args ...any) *Record {
	g.Advisory = fmt.Sprintf(format, args...)
	g.EventRound = g.Round
	// Attribute the bulletin to the acting seat for the player filter.
	return g.notice(g.Current, 0, "%s", g.Advisory)
}

// A shield is consumed once per attack, before any title or cash changes.
func (g *Game) demolish(pos int) {
	g.damage(pos, true, "拆楼令")
}

// All paths removing the final floor release the title. Paid investment
// belongs to the former owner, never to the next buyer of this site.
func (g *Game) releaseTitle(pos int, reason string) {
	b := &g.Plots[pos]
	who, paid := b.Owner, b.Invested
	if who < 0 {
		return
	}
	if t := g.tracking; t != nil {
		t.demolished = append(t.demolished, pos)
	}
	b.clearTitle()
	g.checkoutGuests(pos)
	g.plotChange(who, pos, paid, "%s，%s已拆除，退回购地和付费升级款 %d，地块无主待售", reason, Sites[pos].Name, paid)
	g.cardEffect(who, "refund", "%s已拆除，退回全部购地和升级款 %d，地块无主待售", Sites[pos].Name, paid)
}

func (g *Game) shield(pos int, reason string) bool {
	who := g.Plots[pos].Owner
	if !g.Players[who].remove("guard") {
		return false
	}
	g.plotChange(who, pos, 0, "%s使用防拆盾，抵消%s", Sites[pos].Name, reason).usedCard("guard", g.Current)
	g.cardEffect(who, "guard", "保护了%s，抵消%s", Sites[pos].Name, reason)
	return true
}

func (g *Game) damage(pos int, all bool, reason string) {
	pos = Sites[pos].Anchor
	b := &g.Plots[pos]
	if b.Owner < 0 || b.Level == 0 {
		return
	}
	if g.shield(pos, reason) {
		return
	}
	if all || b.Level == 1 {
		g.releaseTitle(pos, reason)
		return
	}
	b.Level--
	g.plotChange(b.Owner, pos, 0, "%s，%s降至 %d 级", reason, Sites[pos].Name, b.Level)
}
func (g *Game) overhaul() {
	streets := g.eventTargets().residential
	if len(streets) == 0 {
		return
	}
	street := Streets[g.pickEventTarget(streets)]
	var lowered, protected, empty int
	for i := street.Start; i < street.Start+street.Size; i++ {
		before := g.Plots[i].Level
		if before == 0 {
			continue
		}
		g.damage(i, false, "外星人来拆楼")
		if g.Plots[i].Level == before {
			protected++
		} else {
			lowered++
			if g.Plots[i].Level == 0 {
				empty++
			}
		}
	}
	result := fmt.Sprintf("%s · %d 栋住宅各降 1 级", street.Name, lowered)
	if lowered == 0 {
		result = street.Name + " · 全街住宅安然无恙"
	}
	if empty > 0 {
		result += fmt.Sprintf("，其中 %d 栋拆除，已退款并恢复无主待售", empty)
	}
	if protected > 0 {
		result += fmt.Sprintf(" · 防拆盾护住 %d 栋", protected)
	}
	g.bulletin("%s", result)
}

func (g *Game) defend(pos int) error {
	if !canonical(pos) || g.Plots[pos].Owner != g.Current || g.Plots[pos].Due <= 0 {
		return errors.New("该地块没有待处理的拆楼卡")
	}
	if g.Used {
		return errors.New("申诉需要本期的道具次数")
	}
	cost := g.site(pos).Price / 2
	if g.Players[g.Current].Cash < cost {
		return errors.New("申诉资金不足")
	}
	g.Used = true
	g.Plots[pos].Due = 0
	g.plotChange(g.Current, pos, -cost, "申诉成功，撤销%s的拆楼卡", Sites[pos].Name)
	return nil
}
