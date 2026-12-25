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
		g.change(g.Current, 50000, "本期招商达标")
		return
	}
	g.Expensive = choices[g.rng.Intn(len(choices))]
	g.Until = min(g.Rounds, g.Round+2)
	g.bulletin("规划利好，%s购地价上调 30%%，持续到第 %d 期末", g.Expensive, g.Until)
}

func (g *Game) damage(pos int, all bool, reason string) {
	b := &g.Plots[pos]
	if b.Owner < 0 || b.Level == 0 {
		return
	}
	if g.Players[b.Owner].remove("guard") {
		g.notice(b.Owner, 0, "%s使用防拆盾，抵消%s", Sites[pos].Name, reason)
		return
	}
	b.Level--
	if all {
		b.Level = 0
	}
	if b.Level == 0 {
		b.Due, b.Meeting = 0, false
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
		return errors.New("该地块没有待处理的拆楼卡")
	}
	if g.Used {
		return errors.New("申诉需要本期的道具次数")
	}
	cost := Sites[pos].Price / 2
	if g.Players[g.Current].Cash < cost {
		return errors.New("申诉资金不足")
	}
	g.Used = true
	g.Plots[pos].Due = 0
	g.change(g.Current, -cost, "申诉成功，撤销%s的拆楼卡", Sites[pos].Name)
	return nil
}

// Only draw effects that can actually resolve under the room's rules.
// A large lot is a single title regardless of how many road cells it spans.
func (g *Game) event() {
	pool := []string{"tea", "repair", "bonus", "coffee", "plan", "build", "take", "meet", "printer", "detour", "bike", "car",
		"found", "found", "refund", "dividend", "dividend", "dues", "tax", "points", "points", "giveaway", "insurance", "relief"}
	var plots, owners, people, upgrade []int
	var owned [4][]int
	for i, b := range g.Plots {
		if !canonical(i) || b.Owner < 0 || b.Level == 0 || g.Players[b.Owner].Out {
			continue
		}
		plots = append(plots, i)
		if b.Due != 0 {
			continue
		}
		if b.Level < Sites[i].Limit() {
			upgrade = append(upgrade, i)
		}
		if len(owned[b.Owner]) == 0 {
			owners = append(owners, b.Owner)
		}
		owned[b.Owner] = append(owned[b.Owner], i)
	}
	for i, p := range g.Players {
		if !p.Out {
			people = append(people, i)
		}
	}
	if len(owners) > 1 {
		pool = append(pool, "swap", "swap")
	}
	if len(upgrade) > 0 {
		pool = append(pool, "renovate")
	}
	streets := g.busyStreets()
	if g.Rules.Hospital {
		pool = append(pool, "ill", "pit", "checkup", "chooseHospital")
		if len(streets) > 0 && g.Rules.StreetEvents {
			pool = append(pool, "flu")
		}
	}
	if g.Rules.Jail && len(people) > 0 {
		pool = append(pool, "jail", "audit", "chooseJail")
		if len(streets) > 0 && g.Rules.StreetEvents {
			pool = append(pool, "raid")
		}
	}
	if g.Rules.Stocks {
		pool = append(pool, "news", "downturn")
	}
	if g.hasDraw() {
		pool = append(pool, "free")
	}
	if g.Rules.Damage {
		pool = append(pool, "lower", "wreck", "guard")
		if len(plots) > 0 {
			pool = append(pool, "fire", "wind", "wind")
		}
	}
	if g.Rules.StreetEvents {
		pool = append(pool, "price", "price")
		if g.Rules.Damage {
			if len(g.parkOptions(false)) > 0 {
				pool = append(pool, "green")
			}
			if len(g.parkOptions(true)) > 0 {
				pool = append(pool, "choosePark")
			}
		}
		if g.Rules.Damage && len(plots) > 0 {
			pool = append(pool, "overhaul", "overhaul")
		}
	}
	filtered := pool[:0]
	for _, k := range pool {
		if k != g.LastEvent {
			filtered = append(filtered, k)
		}
	}
	event := filtered[g.rng.Intn(len(filtered))]
	g.LastEvent = event
	who := g.Current
	pick := func(v []int) int { return v[g.rng.Intn(len(v))] }
	before := len(g.Log)
	switch event {
	case "swap":
		// Choose two owners without replacement before choosing one title each.
		a := g.rng.Intn(len(owners))
		b := (a + 1 + g.rng.Intn(len(owners)-1)) % len(owners)
		x, y := pick(owned[owners[a]]), pick(owned[owners[b]])
		first, second := &g.Plots[x], &g.Plots[y]
		first.Owner, second.Owner = second.Owner, first.Owner
		first.Meeting, second.Meeting = false, false
		g.bulletin("产权互换 · %s 的%s与 %s 的%s交换，建筑等级保留", g.Players[second.Owner].Name, Sites[x].Name, g.Players[first.Owner].Name, Sites[y].Name)
	case "fire", "wind":
		j := pick(plots)
		reason := "强风损坏屋顶"
		if event == "fire" {
			reason = "突发火灾，整栋拆除"
		}
		g.damage(j, event == "fire", reason)
	case "renovate":
		j := pick(upgrade)
		g.Plots[j].Level++
		g.development[Sites[j].Zone]++
		g.bulletin("城市更新 · %s 的%s免费升至 %d 级", g.Players[g.Plots[j].Owner].Name, Sites[j].Name, g.Plots[j].Level)
	case "green":
		g.convertPark(pick(g.parkOptions(false)))
	case "choosePark", "chooseJail", "chooseHospital":
		g.Choice = map[string]string{"choosePark": "park", "chooseJail": "jail", "chooseHospital": "hospital"}[event]
		g.Phase = "target"
		g.bulletin("%s 触发%s，请指定目标", g.Players[who].Name, map[string]string{"park": "公园改造", "jail": "专项稽查", "hospital": "临时体检"}[g.Choice])
	case "flu", "raid":
		status := "hospital"
		if event == "raid" {
			status = "jail"
		}
		g.streetDetain(Streets[pick(streets)], status)
	case "checkup":
		id := pick(people)
		g.detainAt(id, "hospital", "临时体检抽中 "+g.Players[id].Name)
	case "audit":
		id := pick(people)
		g.detainAt(id, "jail", "随机稽查抽中 "+g.Players[id].Name)
	case "ill":
		g.detain("hospital", "连续加班，医生要求休息")
	case "jail":
		g.detain("jail", "挪用团建经费被查")
	case "tea":
		g.pay(who, -1, 50000, "请全组喝奶茶")
	case "repair":
		g.pay(who, -1, 70000, "误删测试环境，支付恢复费")
	case "tax":
		g.pay(who, -1, 30000+min(8, g.Players[who].Count)*10000, "物业维修费，按名下地产计费")
	case "dues", "dividend", "giveaway":
		for i := range g.Players {
			p := &g.Players[i]
			if p.Out {
				continue
			}
			switch event {
			case "dues":
				g.change(i, -min(30000, p.Cash), "公摊维修费")
			case "dividend":
				g.change(i, 60000, "全员分红")
			case "giveaway":
				p.Points += 2
			}
		}
		g.bulletin("%s", map[string]string{"dues": "公摊维修费 · 全员各付 3 万，现金不足则只收余额", "dividend": "全员分红 · 每人获得 6 万 现金", "giveaway": "全员福利 · 每人获得 2 道具点"}[event])
	case "found":
		g.change(who, (3+g.rng.Intn(8))*10000, "在路边捡到现金")
	case "points":
		g.Players[who].Points += 4
		g.notice(who, 0, "集章成功，获得 4 道具点")
	case "relief":
		poorest := -1
		for i, p := range g.Players {
			if !p.Out && (poorest < 0 || p.Cash < g.Players[poorest].Cash) {
				poorest = i
			}
		}
		if poorest >= 0 {
			g.change(poorest, 90000, "现金最少，领取周转金")
		}
	case "refund":
		g.change(who, 40000+g.rng.Intn(4)*10000, "报销款到账")
	case "insurance":
		g.gift("pass")
	case "bonus":
		g.change(who, 120000, "年终奖提前到账")
	case "coffee":
		g.change(who, 80000, "带薪参加咖啡品鉴")
	case "free":
		g.giftTicket()
	case "printer":
		g.change(who, 60000, "帮同事修好打印机")
	case "detour":
		g.detour()
	case "news", "downturn":
		idx := g.rng.Intn(4)
		if event == "news" {
			g.development[idx] += 4
			g.bulletin("签下大单 · %s本期利好", Stocks[idx])
		} else {
			g.development[idx] -= 4
			g.bulletin("订单取消 · %s本期承压", Stocks[idx])
		}
	case "price":
		g.premium()
	case "overhaul":
		g.overhaul()
	default:
		g.gift(event)
	}
	// Surface the outcome to every client without adding another blocking phase.
	for _, l := range g.Log[before:] {
		if l.Who < 0 {
			return
		}
	}
	if len(g.Log) > before {
		l := g.Log[len(g.Log)-1]
		g.Advisory = fmt.Sprintf("%s · %s", g.Players[l.Who].Name, l.Text)
		if l.Delta != 0 {
			g.Advisory += fmt.Sprintf(" %+d", l.Delta)
		}
		g.EventRound = g.Round
	}
}
