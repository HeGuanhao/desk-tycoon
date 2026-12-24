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
	s := Sites[i]
	if s.Street != "" && s.Street == g.Expensive && g.Round <= g.Until {
		return s.Price * 13 / 10
	}
	return s.Price
}
func (g *Game) bulletin(format string, args ...any) {
	g.Advisory = fmt.Sprintf(format, args...)
	g.EventRound = g.Round
	g.notice(-1, 0, "%s", g.Advisory)
}
func (g *Game) premium() {
	var choices []string
	for _, s := range Streets {
		for i := s.Start; i < s.Start+s.Size; i++ {
			if g.Plots[i].Owner < 0 {
				choices = append(choices, s.Name)
				break
			}
		}
	}
	if len(choices) == 0 {
		g.change(g.Current, 500, "本期招商达标")
		return
	}
	g.Expensive = choices[g.rng.Intn(len(choices))]
	g.Until = min(g.Rounds, g.Round+2)
	g.bulletin("规划利好，%s购地价上调 30%%，持续到第 %d 期末", g.Expensive, g.Until)
}

func (g *Game) damage(pos int, all bool, reason string) {
	b := &g.Plots[pos]
	if all {
		b.Due = 0
	}
	if b.Owner < 0 || b.Level == 0 {
		return
	}
	if g.Players[b.Owner].remove("guard") {
		g.notice(b.Owner, 0, "%s使用加固券，抵消%s", Sites[pos].Name, reason)
		return
	}
	b.Level--
	if all {
		b.Level = 0
	}
	if b.Level == 0 {
		b.Due = 0
		g.notice(b.Owner, 0, "%s，%s变为空地，产权保留，可重新建设", reason, Sites[pos].Name)
	} else {
		g.notice(b.Owner, 0, "%s，%s降至 %d 级", reason, Sites[pos].Name, b.Level)
	}
}
func (g *Game) overhaul() {
	var options []Street
	for _, s := range Streets {
		for i := s.Start; i < s.Start+s.Size; i++ {
			if g.Plots[i].Level > 0 {
				options = append(options, s)
				break
			}
		}
	}
	if len(options) == 0 {
		g.premium()
		return
	}
	street := options[g.rng.Intn(len(options))]
	g.bulletin("街区改造，%s所有住宅降低一级，保留产权", street.Name)
	for i := street.Start; i < street.Start+street.Size; i++ {
		g.damage(i, false, "街区改造")
	}
}
func (g *Game) defend(pos int) error {
	if !canonical(pos) || g.Plots[pos].Owner != g.Current || g.Plots[pos].Due <= 0 {
		return errors.New("该地块没有待处理的拆除令")
	}
	if g.Used {
		return errors.New("申诉需要本期的工具次数")
	}
	cost := Sites[pos].Price / 2
	if g.Players[g.Current].Cash < cost {
		return errors.New("申诉资金不足")
	}
	g.Used = true
	g.Plots[pos].Due = 0
	g.change(g.Current, -cost, "申诉成功，撤销%s的拆除令", Sites[pos].Name)
	return nil
}

// The selection pool itself reflects the lobby switches. Disabled options
// cannot appear in events, purchases, random drops or computer strategies.
func (g *Game) event() {
	who := g.Current
	pool := []string{"tea", "repair", "bonus", "coffee", "plan", "build", "take", "meet", "printer", "detour", "bike", "car"}
	if g.Rules.Hospital {
		pool = append(pool, "ill", "pit")
	}
	if g.Rules.Jail {
		pool = append(pool, "jail")
	}
	if g.Rules.Stocks {
		pool = append(pool, "news")
	}
	if g.Rules.Lottery {
		pool = append(pool, "free")
	}
	if g.Rules.Damage {
		pool = append(pool, "lower", "wreck", "guard")
	}
	if g.Rules.StreetEvents {
		pool = append(pool, "price", "price", "price")
		if g.Rules.Damage {
			pool = append(pool, "overhaul", "overhaul", "overhaul")
		}
	}
	event := pool[g.rng.Intn(len(pool))]
	switch event {
	case "ill":
		g.detain("hospital", "连续加班，医生要求休息")
	case "jail":
		g.detain("jail", "挪用团建经费被查")
	case "tea":
		g.pay(who, -1, 500, "请全组喝奶茶")
	case "repair":
		g.pay(who, -1, 700, "测试环境误删，支付恢复费用")
	case "bonus":
		g.change(who, 1200, "年终奖提前到账")
	case "coffee":
		g.change(who, 800, "带薪参加咖啡品鉴")
	case "free":
		_ = g.ticket(1+g.rng.Intn(Numbers), true)
	case "printer":
		g.change(who, 600, "帮同事修好打印机")
	case "detour":
		g.detour()
	case "news":
		idx := g.rng.Intn(4)
		g.development[idx] += 4
		g.notice(who, 0, "园区签下大单，%s本期利好", Stocks[idx])
	case "price":
		g.premium()
	case "overhaul":
		g.overhaul()
	default:
		g.gift(event)
	}
}
