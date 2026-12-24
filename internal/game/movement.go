package game

import "fmt"

func (g *Game) dice(count, direction int) {
	dice := make([]int, count)
	total := 0
	for j := range dice {
		dice[j] = g.rng.Intn(6) + 1
		total += dice[j]
	}
	g.move(direction*total, dice)
}

// Branch steps are compulsory. Reverse cards affect only the loop.
func next(pos, dir int) int {
	switch {
	case pos == Hospital+4:
		return HospitalExit
	case pos == Jail+4:
		return JailExit
	case pos >= Loop:
		return pos + 1
	default:
		return (pos + dir + Loop) % Loop
	}
}

func (g *Game) move(steps int, dice []int) {
	p := &g.Players[g.Current]
	if p.Detour > 0 {
		steps = -steps
		p.Detour--
	}
	dir, n := 1, steps
	if n < 0 {
		dir = -1
		n = -n
	}
	g.Serial++
	m := &Move{Serial: g.Serial, Who: g.Current, From: p.Pos, Dice: dice}
	g.Last = m
	for i := 0; i < n; i++ {
		old := p.Pos
		p.Pos = next(old, dir)
		m.To = p.Pos
		m.Steps += dir
		m.Path = append(m.Path, p.Pos)
		if old >= Loop {
			p.ReturnLeft--
		}
		if p.Pos >= Loop {
			continue
		}
		anchor := Sites[p.Pos].Anchor
		// An entire three-stop service station charges once, on exit.
		// A player starting inside the site already settled on the last turn.
		if old < Loop && Sites[old].Anchor != anchor && (m.From >= Loop || Sites[m.From].Anchor != Sites[old].Anchor) {
			prev := Sites[old].Anchor
			gas := g.Plots[prev]
			if gas.Building == "gas" && gas.Level > 0 && gas.Owner != g.Current && g.Players[gas.Owner].Wait == 0 {
				g.pay(g.Current, gas.Owner, gas.Level*120, Sites[prev].Name+"油费")
				if p.Out {
					g.endTurn()
					return
				}
			}
		}
		if p.Pos == 0 && dir > 0 {
			g.change(g.Current, Salary, "经过财务中心，发放薪资")
			g.gift(g.randomCard())
		}
		b := &g.Plots[anchor]
		if b.Meeting && b.Owner != g.Current {
			b.Meeting = false
			g.notice(g.Current, 0, "被拉去开会，提前停在%s", Sites[anchor].Name)
			break
		}
	}
	verb, roll := "前进", "排期"
	if dir < 0 {
		verb = "反向"
	}
	if len(dice) > 0 {
		roll = fmt.Sprint(dice)
	}
	if p.Pos >= Loop {
		g.notice(g.Current, 0, "%s · 沿回程支路移动 %d 格，距主路 %d 格", roll, len(m.Path), p.ReturnLeft)
		g.endTurn()
		return
	}
	g.notice(g.Current, 0, "%s · %s %d 格，到达%s", roll, verb, len(m.Path), g.site(p.Pos).Name)
	g.land(dir)
}

func (g *Game) land(direction int) {
	p := &g.Players[g.Current]
	s := g.site(p.Pos)
	b := &g.Plots[s.Anchor]
	if b.Hazard != "" {
		k := b.Hazard
		b.Hazard, b.Placed = "", false
		switch k {
		case "detour":
			g.detour()
		case "cash":
			g.change(g.Current, 800, "路边红包，收到项目奖金")
		case "bag":
			g.gift(g.randomCard())
		case "ticket":
			_ = g.ticket(g.rng.Intn(Numbers)+1, true)
		case "pit":
			if g.detain("hospital", "施工路段摔伤") {
				g.endTurn()
				return
			}
		case "audit":
			if g.detain("jail", "稽查发现违规操作") {
				g.endTurn()
				return
			}
		}
	}
	switch s.Kind {
	case "pay":
		if direction > 0 {
			g.change(g.Current, 600, "准点打卡，全勤奖励")
		}
	case "event":
		g.event()
	case "detour":
		g.detour()
	case "lottery":
		g.Phase = "lottery"
		return
	case "supply", "shop":
		cost := 0
		if s.Kind == "shop" {
			cost = 300
		}
		if len(p.Hand) >= HandLimit {
			g.change(g.Current, 200, "工具栏已满，转为补贴")
		} else if cost > p.Cash {
			g.notice(g.Current, 0, "采购预算不足")
		} else {
			g.Phase, g.Cost = s.Kind, cost
			options := g.cards()
			if s.Kind == "supply" {
				g.rng.Shuffle(len(options), func(i, j int) { options[i], options[j] = options[j], options[i] })
				options = options[:3]
			}
			g.Offered = options
			return
		}
	case "small", "large":
		switch b.Owner {
		case -1:
			price := g.ask(s.Anchor)
			if p.Cash >= price {
				g.Phase, g.Cost = "buy", price
				return
			}
			g.notice(g.Current, 0, "预算不足，未能购入%s", s.Name)
		case g.Current:
			if b.Level < s.Limit() && p.Cash >= s.Price/4 {
				g.Phase, g.Cost = "upgrade", s.Price/4
				return
			}
			g.change(g.Current, 300, "巡视自有项目，收到补贴")
		default:
			g.collectRent(s.Anchor)
		}
	}
	g.endTurn()
}

func (g *Game) detain(status, reason string) bool {
	if status == "jail" && !g.Rules.Jail || status == "hospital" && !g.Rules.Hospital {
		return false
	}
	p := &g.Players[g.Current]
	if p.remove("proof") {
		g.notice(g.Current, 0, "%s，使用应急证明，免于停留", reason)
		return false
	}
	dest, label := Jail, "入狱"
	if status == "hospital" {
		dest, label = Hospital, "住院"
	}
	p.Status, p.Wait, p.Pos, p.ReturnLeft = status, 2, dest, 5
	g.notice(g.Current, 0, "%s，%s两期，可提前离开。出站需走 5 格回到主路", reason, label)
	return true
}

func (g *Game) refreshHazards() {
	var choices []int
	for i := range g.Plots {
		b := &g.Plots[i]
		if b.Placed {
			continue
		}
		b.Hazard = ""
		if (Sites[i].Kind != "small" && Sites[i].Kind != "road") || b.Meeting {
			continue
		}
		busy := false
		for _, p := range g.Players {
			if !p.Out && p.Pos == i {
				busy = true
			}
		}
		if !busy {
			choices = append(choices, i)
		}
	}
	g.rng.Shuffle(len(choices), func(i, j int) { choices[i], choices[j] = choices[j], choices[i] })
	drops := []string{"cash", "cash", "bag", "bag", "bag", "bag", "bag", "bag", "detour", "detour"}
	if g.Rules.Hospital {
		drops = append(drops, "pit", "pit")
	}
	if g.Rules.Jail {
		drops = append(drops, "audit", "audit")
	}
	if g.Rules.Lottery {
		drops = append(drops, "ticket")
	}
	for i, k := range drops {
		if i == len(choices) {
			break
		}
		g.Plots[choices[i]].Hazard = k
	}
}

func (g *Game) gift(card string) {
	p := &g.Players[g.Current]
	if len(p.Hand) >= HandLimit {
		g.change(g.Current, 200, "工具栏已满，转为补贴")
		return
	}
	p.Hand = append(p.Hand, card)
	g.notice(g.Current, 0, "获得%s", Tools[card].Name)
}
func (p *Player) has(card string) bool {
	for _, c := range p.Hand {
		if c == card {
			return true
		}
	}
	return false
}
func (p *Player) remove(card string) bool {
	for i, c := range p.Hand {
		if c == card {
			p.Hand = append(p.Hand[:i], p.Hand[i+1:]...)
			return true
		}
	}
	return false
}
func (g *Game) detour() {
	p := &g.Players[g.Current]
	if p.Detour > 0 {
		p.Detour = 0
		g.notice(g.Current, 0, "再次改道，恢复正向行进")
		return
	}
	p.Detour = 2
	g.notice(g.Current, 0, "临时改道，接下来两次移动反向行进")
}
func (g *Game) useTool(card string, arg int) error {
	p := &g.Players[g.Current]
	if g.Used {
		return fmt.Errorf("本期已使用主动工具")
	}
	if !p.has(card) {
		return fmt.Errorf("你没有这件工具")
	}
	if arg < 0 || arg >= Loop {
		return fmt.Errorf("目标无效")
	}
	if Tools[card].Target != "steps" && !canonical(arg) {
		return fmt.Errorf("请选择产权的主地块")
	}
	b, s := &g.Plots[arg], Sites[arg]
	switch card {
	case "plan":
		if arg < 1 || arg > 6 {
			return fmt.Errorf("请选择 1 到 6 步")
		}
	case "bike", "car", "reverse":
	case "meet":
		if b.Owner != g.Current || b.Meeting || b.Hazard != "" || b.Level == 0 {
			return fmt.Errorf("需要没有会议和路况的自有建筑")
		}
	case "build":
		if !g.canUpgrade(arg) {
			return fmt.Errorf("需要未满级的自有地块")
		}
	case "take":
		if b.Owner < 0 || b.Owner == g.Current || b.Level != 1 || b.Due > 0 || p.Cash < s.Price*3/2 {
			return fmt.Errorf("需要足够资金和一处没有拆除令的对手一级建筑")
		}
	case "pit":
		if !g.Rules.Hospital || s.Kind != "small" || b.Owner < 0 || b.Owner == g.Current || b.Meeting || b.Hazard != "" {
			return fmt.Errorf("请选择没有会议和路况的对手小地")
		}
	case "lower", "wreck":
		if !g.Rules.Damage || b.Owner < 0 || b.Owner == g.Current || b.Level < 1 || (card == "wreck" && b.Due > 0) {
			return fmt.Errorf("请选择对手的一处有效建筑")
		}
		if card == "wreck" && g.Round >= g.Rounds {
			return fmt.Errorf("最后一期来不及执行拆除")
		}
	default:
		return fmt.Errorf("该工具会自动使用")
	}
	p.remove(card)
	g.Used = true
	g.notice(g.Current, 0, "使用%s", Tools[card].Name)
	switch card {
	case "plan":
		g.move(arg, nil)
	case "car":
		g.dice(3, 1)
	case "bike":
		g.dice(2, 1)
	case "reverse":
		g.dice(1, -1)
	case "meet":
		b.Meeting = true
		g.notice(g.Current, 0, "在%s安排会议", s.Name)
	case "build":
		g.upgrade(arg, 0)
	case "take":
		cost := s.Price * 3 / 2
		g.change(g.Current, -cost, "并购%s", s.Name)
		g.change(b.Owner, cost, "转让%s", s.Name)
		b.Owner, b.Meeting = g.Current, false
	case "pit":
		b.Hazard, b.Placed = "pit", true
		g.notice(g.Current, 0, "%s进入施工状态", s.Name)
	case "lower":
		g.damage(arg, false, "降层单")
	case "wreck":
		b.Due = g.Round + 1
		g.bulletin("%s的%s将在第 %d 期末拆除，可在持有人回合申诉", g.Players[b.Owner].Name, s.Name, b.Due)
	}
	return nil
}
