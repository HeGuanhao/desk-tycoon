package game

import (
	"fmt"
	"strings"
)

const EventMS = 3000

// Leave the board visible between a destructive event and the next bot.
const DamageMS = 1280

func (g *Game) EventDelay(serial int) int {
	if len(g.Events) == 0 || g.Events[len(g.Events)-1].Serial != serial {
		return 0
	}
	if n := len(g.Activity); n > 0 && g.Activity[n-1].Serial == serial {
		for _, change := range g.Activity[n-1].Changes {
			if change.Level < change.Before {
				return EventMS + DamageMS
			}
		}
	}
	return EventMS
}

const eventHistory = 16

// The same report travels to every seat. Keep it separate from the latest
// move and advisory, both of which can change before a long poll returns.
type Duel struct {
	Winner int `json:"winner"`
	Loser  int `json:"loser"`
}

// Store the outcome rather than guessing the speaker from a name in text.
func (r *EventReport) opponent(other int, protected bool) {
	if other < 0 || other == r.Who {
		return
	}
	r.Duel = &Duel{Winner: r.Who, Loser: other}
	if protected {
		r.Duel = &Duel{Winner: other, Loser: r.Who}
	}
}

// A turn in reverse can outlive the event feed. Keep the origin with the
// active effect so a later, unrelated stop is never attributed to it.
type EventSource struct {
	ID    string `json:"id"`
	Round int    `json:"round"`
	Who   int    `json:"who"`
}

func (g *Game) eventSource(id string) *EventSource {
	return &EventSource{ID: id, Round: g.Round, Who: g.Current}
}

func (g *Game) detainFromEvent(target int, status, reason, id string) bool {
	if !g.detainAt(target, status, reason) {
		return false
	}
	g.Players[target].WaitSource = g.eventSource(id)
	return true
}

type EventReport struct {
	Detained  []int      `json:"detained,omitempty"`
	Detention string     `json:"detention,omitempty"`
	Stock     *StockNews `json:"stock,omitempty"`
	Duel      *Duel      `json:"duel,omitempty"`
	ID        string     `json:"id"`
	Serial    int        `json:"serial"`
	Round     int        `json:"round"`
	Who       int        `json:"who"`
	Result    string     `json:"result"`
	Pending   bool       `json:"pending,omitempty"`
}

func (g *Game) resolveEvent(id string, t *eventTargets) {
	g.LastEvent = id
	report := EventReport{ID: id, Serial: g.Serial, Round: g.Round, Who: g.Current}
	start := len(g.Log)
	// Capture participants that need no separate payment or status receipt.
	links := Record{Who: g.Current}
	result := g.applyEvent(id, t, &report, &links)
	if result == "" {
		// Park conversions and street effects already publish their outcome.
		result = g.Advisory
	} else {
		g.bulletin("%s · %s", eventByID[id].Title, result)
	}
	entry := g.eventRecord(id, start)
	entry.Related |= links.Related
	if links.Plot != 0 {
		entry.Plot = links.Plot
	}
	if report.Stock != nil || id == "price" {
		// Market prices affect every player, including potential buyers.
		entry.include(t.people...)
	}
	if len(g.Events) >= eventHistory {
		g.Events = g.Events[len(g.Events)-eventHistory+1:]
	}
	if g.tracking != nil {
		report.Detained, report.Detention = g.tracking.detained, g.tracking.detention
	}
	report.Result, report.Pending = result, g.Phase == "target"
	if report.Pending {
		// Keep the prompt in the immutable ledger, distinct from the
		// actual outcome that will follow once the target is known.
		entry.Topic = "choice"
	}
	g.Events = append(g.Events, report)
}

// Keep the event title on every outcome, even when a helper supplied
// its own bulletin. Use seat IDs rather than looking for names in text.
func (g *Game) eventRecord(id string, start int) *Record {
	r := &g.Log[len(g.Log)-1]
	r.Event = id
	if title := eventByID[id].Title; !strings.HasPrefix(r.Text, title) {
		r.Text = title + " · " + r.Text
	}
	for _, note := range g.Log[start : len(g.Log)-1] {
		r.include(note.Who)
	}
	return r
}

func (g *Game) completeEvent(other int, protected bool) {
	if len(g.Events) == 0 {
		return
	} // Pre-event-book checkpoint.
	e := &g.Events[len(g.Events)-1]
	if !e.Pending || e.Serial != g.Serial {
		return
	}
	if g.tracking != nil {
		e.Detained, e.Detention = g.tracking.detained, g.tracking.detention
	}
	e.Result, e.Pending = g.Advisory, false
	e.opponent(other, protected)
	if g.Last != nil && g.Last.Serial == e.Serial {
		g.Last.Outcome = e.Result
	}
}

func eventMoney(n int) string {
	if n%10000 == 0 {
		return fmt.Sprintf("%d 万", n/10000)
	}
	if n%1000 == 0 {
		return fmt.Sprintf("%.1f 万", float64(n)/10_000)
	}
	return fmt.Sprintf("%d 元", n)
}

func (g *Game) applyEvent(id string, t *eventTargets, report *EventReport, links *Record) string {
	who := g.Current
	p := &g.Players[who]
	pick := g.pickEventTarget
	title := eventByID[id].Title
	switch id {
	case "pickpocket":
		offer := g.nearestCash()
		if offer.Amount == 0 {
			return "最近的对手没有现金"
		}
		result, protected := g.transferCash(offer, id)
		report.opponent(offer.Who, protected)
		return result
	case "swap":
		a := g.rng.Intn(len(t.owners))
		b := (a + 1 + g.rng.Intn(len(t.owners)-1)) % len(t.owners)
		x, y := pick(t.titles[t.owners[a]]), pick(t.titles[t.owners[b]])
		first, second := &g.Plots[x], &g.Plots[y]
		links.include(first.Owner, second.Owner)
		first.Owner, second.Owner = second.Owner, first.Owner
		g.checkoutGuests(x)
		g.checkoutGuests(y)
		for i, site := range Sites {
			if site.Anchor == x || site.Anchor == y {
				g.clearBlock(i)
			}
		}
		return fmt.Sprintf("%s 的%s与 %s 的%s互换，等级保留", g.Players[second.Owner].Name, Sites[x].Name, g.Players[first.Owner].Name, Sites[y].Name)
	case "fire", "wind", "quake":
		plots := t.plots
		if id == "quake" {
			plots = t.tallest
		}
		i := pick(plots)
		before := g.Plots[i]
		links.Plot = i
		g.damage(i, id == "fire", title)
		name := g.Players[before.Owner].Name + " 的" + Sites[i].Name
		switch level := g.Plots[i].Level; level {
		case before.Level:
			return name + " · 防拆盾生效，建筑完好"
		case 0:
			return fmt.Sprintf("%s · %d 级建筑拆除，退回 %s，地块无主待售", name, before.Level, eventMoney(before.Invested))
		default:
			return fmt.Sprintf("%s · 从 %d 级降至 %d 级", name, before.Level, level)
		}
	case "overhaul":
		g.overhaul()
		return ""
	case "price":
		g.Expensive = Streets[pick(t.unsold)].Name
		g.Until = min(g.Rounds, g.Round+2)
		return fmt.Sprintf("%s未售小地涨价 30%%，持续至第 %d 期末", g.Expensive, g.Until)
	case "green":
		i := pick(g.parkOptions(false))
		links.include(g.Plots[i].Owner)
		links.Plot = i
		g.convertPark(i)
		return ""
	case "raiseHome", "panda", "raiseLarge":
		plots := t.homes
		switch id {
		case "panda":
			lowest := Sites[plots[0]].Limit()
			for _, i := range plots {
				lowest = min(lowest, g.Plots[i].Level)
			}
			plots = nil
			for _, i := range t.homes {
				if g.Plots[i].Level == lowest {
					plots = append(plots, i)
				}
			}
		case "raiseLarge":
			plots = t.large
		}
		i := pick(plots)
		links.Plot = i
		g.addFloor(i)
		b := g.Plots[i]
		label := buildingLabel(b.Building)
		return fmt.Sprintf("%s 的%s%s免费升级 · %d 级 → %d 级", p.Name, Sites[i].Name, label, b.Level-1, b.Level)
	case "rebuild":
		g.Phase, g.Choice = "target", "convert"
		return p.Name + " 可指定对手的一宗大地，改建为另一种同级建筑"
	case "choosePark", "chooseJail", "chooseHospital":
		g.Phase = "target"
		g.Choice = map[string]string{"choosePark": "park", "chooseJail": "jail", "chooseHospital": "hospital"}[id]
		return p.Name + " 将" + map[string]string{"park": "指定对手的一座非公园大地建筑改为同级公园", "jail": "指定一名对手入狱 3 天", "hospital": "指定一名对手住院 3 天"}[g.Choice]
	case "flu", "raid":
		status := "hospital"
		if id == "raid" {
			status = "jail"
		}
		g.streetDetain(Streets[pick(t.streets)], status)
		return ""
	case "checkup", "audit", "ill", "jail", "nearestHospital", "nearestJail":
		status, label := "hospital", "住院"
		if id == "audit" || id == "jail" || id == "nearestJail" {
			status, label = "jail", "入狱"
		}
		target, prefix := who, ""
		switch id {
		case "checkup", "audit":
			target = pick(t.people)
		case "nearestHospital", "nearestJail":
			other, d := g.closest(t.opponents, true)
			target, prefix = other, fmt.Sprintf("最近对手（相距 %d 格）· ", d)
		}
		q := &g.Players[target]
		protected := !g.detainFromEvent(target, status, title, id)
		report.opponent(target, protected)
		if protected {
			return prefix + q.Name + " 使用免处罚卡，免于" + label
		}
		return fmt.Sprintf("%s%s %s %d 天，暂停收租", prefix, q.Name, label, q.Wait)
	case "tea", "repair", "tax", "fine":
		fee := 50000
		switch id {
		case "repair":
			fee = 70000
		case "tax":
			fee = 30000 + min(8, p.Count)*10000
		case "fine":
			fee = 20000 + min(8, g.eventSteps())*5000
		}
		paid := g.charge(who, Debt{Kind: "event", To: -1, Amount: fee, Reason: title})
		if g.Debt != nil {
			return p.Name + " 应付 " + eventMoney(fee) + "，等待选择房产抵债"
		}
		if p.Out {
			return fmt.Sprintf("%s 应付 %s，实付 %s，破产退出", p.Name, eventMoney(fee), eventMoney(paid))
		}
		return p.Name + " 支付 " + eventMoney(paid)
	case "relief":
		poorest := t.people[0]
		for _, i := range t.people {
			if g.Players[i].Cash < g.Players[poorest].Cash {
				poorest = i
			}
		}
		g.change(poorest, 180_000, title)
		return g.Players[poorest].Name + " 在钱包急救站领取 18 万事件奖金"
	case "detour":
		direction := g.flipDirection(who)
		if p.Detour != 0 {
			p.ReverseSource = g.eventSource(id)
		}
		return p.Name + " " + direction + "行进，保持至下次反向"
	case "news", "downturn":
		return g.marketNews(id == "news", report)
	case "express":
		for i, card := range p.Hand {
			if card == "bike" {
				p.Hand[i] = "car"
				break
			}
		}
		return p.Name + " 的 1 张自行车卡升级为汽车卡"
	case "backOnTrack":
		p.Points++
		return p.Name + " " + g.flipDirection(who) + "行进，获得 1 道具点"
	case "repeal":
		i := pick(t.due)
		links.Plot = i
		g.Plots[i].Due = 0
		return p.Name + " 的" + Sites[i].Name + " 撤销拆楼令，免费保住建筑"
	case "defuse":
		i := pick(t.mines)
		g.takeHazard(i)
		p.Points += 2
		return fmt.Sprintf("%s的地雷已清除 · %s 获得 2 道具点", g.roadName(i), p.Name)
	case "cleanup":
		i, _ := g.closest(t.blocks, false)
		g.clearBlock(i)
		g.change(who, 60_000, title)
		return fmt.Sprintf("%s路障已清除 · %s 获得 6 万", g.roadName(i), p.Name)
	case "sanctuary", "lawyer":
		ids, place, fee := t.patients, "住院", 60_000
		if id == "lawyer" {
			ids, place, fee = t.inmates, "服刑", 80_000
		}
		target := pick(ids)
		links.include(target)
		q := &g.Players[target]
		q.Wait--
		if q.Wait == 0 {
			q.Status, q.WaitSource, q.BailPending = "", nil, false
		}
		g.change(who, fee, title)
		return fmt.Sprintf("%s %s少 1 天，剩 %d 天 · %s 获得 %s", q.Name, place, q.Wait, p.Name, eventMoney(fee))
	case "bellhop":
		id := pick(t.guests)
		q := &g.Players[id]
		g.checkout(id, "礼宾员安排离店")
		p.Points += 2
		return q.Name + " 提前退房，解除停留限制 · " + p.Name + " 获得 2 道具点"
	case "dues", "dividend", "giveaway", "cake", "lantern", "train", "carnival", "balloons", "rain", "concert", "garden", "wish":
		return g.groupReward(id, t)
	default:
		return g.personalReward(id, t)
	}
}

func (g *Game) eventSteps() int {
	if g.Last != nil {
		return len(g.Last.Path)
	}
	return 0
}

func (g *Game) eventCard() string {
	cards := g.cards()
	return cards[g.rng.Intn(len(cards))]
}

func (g *Game) groupReward(id string, t *eventTargets) string {
	title := eventByID[id].Title
	if id == "carnival" || id == "wish" {
		other, _ := g.closest(t.opponents, true)
		give := g.awardTicket
		if id == "wish" {
			give = func(i int) string { return g.awardCard(i, "pass") }
		}
		return g.Players[g.Current].Name + " 获得" + give(g.Current) + " · " + g.Players[other].Name + " 获得" + give(other)
	}
	least := g.Players[t.people[0]].Points
	for _, i := range t.people {
		least = min(least, g.Players[i].Points)
	}
	var results []string
	for _, i := range t.people {
		p := &g.Players[i]
		cash, points := 0, 0
		switch id {
		case "dues":
			cash = -min(30000, p.Cash)
		case "dividend":
			cash = 100_000
		case "giveaway":
			points = 2
		case "cake":
			cash, points = 50_000, 1
		case "lantern":
			points = 1
			if i == g.Current {
				points = 4
			}
		case "train":
			results = append(results, p.Name+" "+g.awardCard(i, g.eventCard()))
			continue
		case "balloons":
			cash = 50_000 + min(p.Count, 6)*10_000
		case "rain":
			cash = (5 + g.rng.Intn(4)) * 10_000
		case "concert":
			cash = 50_000
			if i == g.Current {
				cash = 120_000
			}
		case "garden":
			points = 1
			if p.Points == least {
				points = 3
			}
		}
		p.Points += points
		note := title
		if points > 0 {
			note += fmt.Sprintf("，获得 %d 道具点", points)
		}
		g.change(i, cash, "%s", note)
		if points > 0 {
			results = append(results, fmt.Sprintf("%s %d 点", p.Name, points))
		} else {
			results = append(results, p.Name+" "+eventMoney(cash))
		}
	}
	switch id {
	case "dividend":
		return "在场玩家各领 10 万现金"
	case "giveaway":
		return "全员各领 2 道具点"
	case "cake":
		return "在场玩家各得 5 万和 1 道具点"
	case "lantern":
		return g.Players[g.Current].Name + " 得 4 道具点，其他人各得 1 点"
	case "concert":
		return g.Players[g.Current].Name + " 得 12 万，其他在场玩家各得 5 万"
	}
	return map[string]string{"dues": "维修分摊", "train": "全员收货", "balloons": "房东气球奖", "rain": "接到现金", "garden": "道具点"}[id] + " · " + strings.Join(results, "，")
}
