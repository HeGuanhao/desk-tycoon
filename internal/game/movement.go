package game

import (
	"fmt"
	"strings"
)

func (g *Game) dice(count int) {
	dice := make([]int, count)
	total := 0
	for j := range dice {
		dice[j] = g.rng.Intn(6) + 1
		total += dice[j]
	}
	g.move(total, dice)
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
	steps *= p.direction()
	dir, n := 1, steps
	if n < 0 {
		dir = -1
		n = -n
	}
	g.Serial++
	m := &Move{Serial: g.Serial, Who: g.Current, From: p.Pos, Dice: dice}
	if t := g.tracking; t != nil {
		m.Card = t.card
		m.LogStart = t.start
	}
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
		hit := g.stopAtBlock(p.Pos)
		if p.Pos == 0 {
			m.Salary = g.paySalary(dir, i+1 == n || hit != nil)
		}
		if hit != nil {
			m.Blocked, m.Trap = true, hit
			r := g.notice(g.Current, 0, "遇到%s，停在%s，路障已撤除", g.trapLabel(hit), g.roadName(p.Pos))
			r.include(hit.By)
			r.Topic = "trap"
			break
		}
	}
	verb, roll := "前进", "指定步数"
	if dir < 0 {
		verb = "反向"
	}
	if len(dice) > 0 {
		roll = fmt.Sprint(dice)
	}
	if p.Pos >= Loop {
		g.notice(g.Current, 0, "%s · 沿回程支路移动 %d 格，距主路 %d 格", roll, len(m.Path), p.ReturnLeft)
	} else {
		site := g.site(p.Pos)
		g.notice(g.Current, 0, "%s · %s %d 格，到达%s", roll, verb, len(m.Path), site.Name)
		if site.Land() {
			g.Log[len(g.Log)-1].Plot = site.Anchor
		}
	}
	g.land(len(m.Path) == n)
}

// Only entering the square pays. A block at the center turns a crossing
// into a stop, so the two awards must never be booked separately.
func crossingSalary(dir int) int {
	if dir < 0 {
		return ReverseSalary
	}
	return Salary
}

func (g *Game) paySalary(dir int, stopped bool) int {
	amount, action := crossingSalary(dir), "正向经过"
	if dir < 0 {
		action = "反向经过"
	}
	if stopped {
		amount, action = StopSalary, "停在"
	}
	note := action + "财务中心，领取薪资"
	if dir > 0 {
		g.Players[g.Current].Points += 2
		note += "及 2 道具点"
	}
	g.collectIncome("salary", amount, note)
	if dir > 0 {
		g.gift("财务中心", g.randomCard())
	}
	return amount
}

// Keep the actual amount on the receipt. The client must not infer a
// grant from a net balance, which may also include rent or a purchase.
func (g *Game) collectIncome(source string, amount int, note string) *Record {
	g.change(g.Current, amount, "%s", note)
	receipt := &g.Log[len(g.Log)-1]
	receipt.Source = source
	return receipt
}

func (g *Game) land(exact bool) {
	start := len(g.Log)
	pos := g.Players[g.Current].Pos
	waiting := g.resolveLanding(exact)
	// Snapshot only this landing. Closing a period can generate unrelated
	// payroll, market and draw entries before a browser ever sees the move.
	if m := g.Last; m != nil && m.Who == g.Current && m.To == pos {
		if pos < Loop && g.site(pos).Kind == "event" && len(g.Events) > 0 && g.Events[len(g.Events)-1].Serial == m.Serial {
			m.Outcome = g.Advisory
		} else {
			var notes []string
			for _, entry := range g.Log[start:] {
				if entry.Who != g.Current {
					continue
				}
				msg := entry.Text
				if entry.Delta != 0 {
					msg += fmt.Sprintf(" %+d", entry.Delta)
				}
				notes = append(notes, msg)
			}
			if len(notes) > 2 {
				notes = notes[len(notes)-2:]
			}
			m.Outcome = strings.Join(notes, " · ")
		}
	}
	if !waiting {
		g.endTurn()
	}
}

// A purchase or choice keeps the player's turn open.
func (g *Game) resolveLanding(exact bool) (pending bool) {
	p := &g.Players[g.Current]
	if k, hit := g.takeHazard(p.Pos); k != "" {
		switch k {
		case "detour":
			g.detour()
		case "cash":
			g.collectIncome("packet", 80_000, "路边红包，收到项目奖金")
		case "bag":
			g.gift("路边礼盒", g.randomCard())
		case "ticket":
			g.giftTicket()
		case "pit":
			if m := g.Last; m != nil && m.Serial == g.Serial && m.Who == g.Current && m.To == p.Pos {
				m.Trap = hit
			}
			start := len(g.Log)
			stopped := g.detain("hospital", "踩中"+g.trapLabel(hit)+"，地雷已消耗")
			if len(g.Log) > start {
				r := &g.Log[len(g.Log)-1]
				r.include(hit.By)
				r.Topic = "trap"
			}
			if stopped {
				return false
			}
			hit.Protected = true
		case "audit":
			if g.detain("jail", "稽查发现违规操作") {
				return false
			}
		}
	}
	if p.Pos >= Loop {
		return false
	}
	s := g.site(p.Pos)
	b := &g.Plots[s.Anchor]
	switch s.Kind {
	case "event":
		g.event()
		return g.Phase == "target"
	case "hospital", "jail":
		reason := "正好停在"
		if !exact {
			reason = "路障截停在"
		}
		g.detain(s.Kind, reason+s.Name)
	case "detour":
		g.detour()
	case "lottery":
		if !g.hasDraw() {
			g.notice(g.Current, 0, "本局不再开奖，彩票站停止售票")
			return false
		}
		if len(g.availableTickets()) == 0 {
			g.notice(g.Current, 0, "本期 99 个号码已售罄")
			return false
		}
		g.Phase = "lottery"
		return true
	case "shop":
		g.arriveShop()
		return true
	case "supply":
		if len(p.Hand) >= HandLimit {
			p.Points += 2
			g.notice(g.Current, 0, "背包已满，改领 2 道具点")
		} else {
			g.Phase, g.Cost = s.Kind, 0
			options := g.cards()
			g.rng.Shuffle(len(options), func(i, j int) { options[i], options[j] = options[j], options[i] })
			g.Offered = options[:3]
			return true
		}
	case "small", "large":
		if phase, cost := g.propertyOffer(); phase != "" && (p.Cash >= cost || g.canBridge(phase, cost)) {
			g.Phase, g.Cost = phase, cost
			return true
		}
		switch b.Owner {
		case -1:
			price := g.ask(s.Anchor)
			g.notice(g.Current, 0, "预算不足，未能购入%s，价格 %d，现金还差 %d", s.Name, price, price-p.Cash)
		case g.Current:
			if b.Level == s.Limit() {
				g.collectIncome("inspection", InspectionBonus, "巡视满级"+s.Name+"，领取巡视补贴").Plot = s.Anchor
			} else if b.Level > 0 {
				g.notice(g.Current, 0, "%s升级还差 %d，未满级无巡视补贴", s.Name, g.improvementCost(s.Anchor)-p.Cash)
			}
		default:
			return g.visitOpponent(s)
		}
	}
	return false
}

func (g *Game) detain(status, reason string) bool {
	return g.detainAt(g.Current, status, reason)
}
func (g *Game) detainAt(who int, status, reason string) bool {
	if who < 0 || who >= len(g.Players) || g.Players[who].Out || (status != "jail" || !g.Rules.Jail) && (status != "hospital" || !g.Rules.Hospital) {
		return false
	}
	p := &g.Players[who]
	if p.remove("proof") {
		g.cardEffect(who, "proof", "%s，免于本次停留", reason)
		g.notice(who, 0, "%s，使用免处罚卡，免于停留", reason).usedCard("proof", g.Current)
		return false
	}
	dest, label := Jail, "入狱"
	if status == "hospital" {
		dest, label = Hospital, "住院"
	}
	if t := g.tracking; t != nil {
		t.detained = append(t.detained, who)
		t.detention = status
	}
	g.checkout(who, "行程变更")
	p.WaitSource = nil
	// Event victims make their own choice before their first missed turn.
	p.BailPending = who != g.Current && p.has("bail")
	p.Status, p.Wait, p.Pos, p.ReturnLeft = status, min(WaitLimit, p.Wait+3), dest, 5
	g.notice(who, 0, "%s，%s %d 天，停留最多 3 天。之后走 5 格返回主路", reason, label, p.Wait)
	return true
}

// Only call at the start of a full period. Gifts last five periods, independently
// of three-period traffic updates. The period number survives save and restore.
func (g *Game) refreshHazards() {
	gifts := (g.Round-1)%5 == 0
	traffic := (g.Round-1)%3 == 0
	if !gifts && !traffic {
		return
	}
	var occupied [Loop]bool
	for _, p := range g.Players {
		if p.Pos >= 0 && p.Pos < Loop {
			occupied[p.Pos] = true
		}
	}
	var choices []int
	for i := range g.Plots {
		b := &g.Plots[i]
		if b.Placed {
			continue
		}
		if b.Hazard == "bag" {
			if gifts {
				b.Hazard = ""
			}
			// Exclude every previous gift cell, even when both updates coincide.
			continue
		}
		if traffic {
			wasCash := b.Hazard == "cash"
			b.Hazard = ""
			if wasCash {
				continue // Move unclaimed packets off every previous packet square.
			}
		}
		if b.Hazard != "" || b.Meeting || occupied[i] {
			continue
		}
		if Sites[i].Kind == "small" || Sites[i].Kind == "road" {
			choices = append(choices, i)
		}
	}
	g.rng.Shuffle(len(choices), func(i, j int) { choices[i], choices[j] = choices[j], choices[i] })
	var drops []string
	if traffic {
		drops = append(drops, "cash", "cash")
	}
	if gifts {
		for n := 0; n < 6; n++ {
			drops = append(drops, "bag")
		}
	}
	if traffic {
		if g.hasDraw() {
			drops = append(drops, "ticket")
		}
	}
	for i, k := range drops {
		if i == len(choices) {
			break
		}
		g.Plots[choices[i]].Hazard = k
	}
}

func (g *Game) gift(source, card string) {
	g.awardCard(g.Current, card)
	r := &g.Log[len(g.Log)-1]
	r.Text = source + " · " + r.Text
}

func (g *Game) awardCard(who int, card string) string {
	p := &g.Players[who]
	if len(p.Hand) >= HandLimit {
		p.Points += 2
		g.notice(who, 0, "背包已满，改领 2 道具点")
		return "满包改领 2 道具点"
	}
	p.Hand = append(p.Hand, card)
	g.notice(who, 0, "获得%s", Tools[card].Name)
	return Tools[card].Name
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
	g.notice(g.Current, 0, "遇到反向路牌，%s行进，保持至下次反向", g.flipDirection(g.Current))
}

func (g *Game) flipDirection(who int) string {
	p := &g.Players[who]
	p.ReverseSource = nil
	if p.Detour > 0 {
		p.Detour = 0
		return "恢复正向"
	}
	p.Detour = 1
	return "改为反向"
}
func (g *Game) useTool(card string, arg int) error {
	p := &g.Players[g.Current]
	if !p.has(card) {
		return fmt.Errorf("你没有这件道具")
	}
	// Vehicles replace the walk roll. They consume one matching card,
	// then leave the roll phase. Other cards do not consume movement.
	if card == "bike" || card == "car" {
		if arg != 0 {
			return fmt.Errorf("使用车卡无需指定目标")
		}
		dice := 2
		if card == "car" {
			dice = 3
		}
		p.remove(card)
		g.notice(g.Current, 0, "使用%s卡，掷 %d 颗骰子", Tools[card].Name, dice).usedCard(card)
		g.cardEffect(g.Current, card, "使用 1 张%s卡，掷 %d 颗骰子", Tools[card].Name, dice)
		g.dice(dice)
		return nil
	}
	if card == "steal" {
		return g.useSteal(arg)
	}
	if card == "clean" {
		return g.useClean(arg)
	}
	if card == "pit" || card == "meet" {
		return g.placeObstacle(card, arg)
	}
	if arg < 0 || arg >= Loop {
		return fmt.Errorf("目标无效")
	}
	if Tools[card].Target != "steps" && Tools[card].Target != "player" && !canonical(arg) {
		return fmt.Errorf("请选择产权的主地块")
	}
	b := &g.Plots[arg]
	switch card {
	case "plan":
		if arg < 1 || arg > 6 {
			return fmt.Errorf("请选择 1 到 6 步")
		}
	case "reverse":
		if arg >= len(g.Players) || g.Players[arg].Out {
			return fmt.Errorf("请选择仍在经营的玩家")
		}
	case "take":
		return fmt.Errorf("这张卡只能在本次停留的地块使用")
	case "lower", "wreck":
		if !g.Rules.Damage || b.Owner < 0 || b.Owner == g.Current || b.Level < 1 || (card == "wreck" && b.Due > 0) {
			return fmt.Errorf("请选择对手的一处有效建筑")
		}
	default:
		return fmt.Errorf("该道具会自动使用")
	}
	p.remove(card)
	g.Used = true
	switch card {
	case "plan":
		g.notice(g.Current, 0, "使用指定步数卡，选择 %d 步", arg).usedCard(card)
		g.cardEffect(g.Current, card, "指定步数 · %d 步", arg)
		g.move(arg, nil)
	case "reverse":
		target := g.Players[arg].Name
		if arg == g.Current {
			target = "自己"
		}
		direction := g.flipDirection(arg)
		g.cardEffect(g.Current, card, "%s%s行进，保持至下次反向", target, direction)
		r := g.bulletin("%s 使用反向卡，%s%s行进，保持至下次反向", p.Name, target, direction)
		r.usedCard(card, arg).Text = fmt.Sprintf("使用反向卡，%s%s行进，保持至下次反向", target, direction)
	case "lower", "wreck":
		name, site := g.Players[b.Owner].Name, Sites[arg].Name
		g.notice(g.Current, 0, "对 %s 的%s使用%s", name, site, Tools[card].Name).usedCard(card, b.Owner).Plot = arg
		if g.Players[b.Owner].has("guard") {
			g.cardEffect(g.Current, card, "对%s的%s使用%s，触发防拆盾", name, site, Tools[card].Name)
		} else if b.Level == 1 || card == "wreck" {
			g.cardEffect(g.Current, card, "%s的%s已拆除，实付款退回，地块无主待售", name, site)
		} else {
			g.cardEffect(g.Current, card, "%s的%s从 %d 级降至 %d 级", name, site, b.Level, b.Level-1)
		}
		g.damage(arg, card == "wreck", Tools[card].Name)
	}
	return nil
}
