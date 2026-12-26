package game

import (
	"fmt"
	"slices"
	"strings"
)

const (
	CityMinGap = 12
	CityMaxGap = 18
	CityQuiet  = 5
)

type CityHeadline struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Lead  string `json:"lead"`
	Rule  string `json:"rule"`
	Art   int    `json:"art"`
	Good  bool   `json:"good"`
}

var CityBook = []CityHeadline{
	{"coffeeTruck", "咖啡车今天倒着收钱", "咖啡师把收款码贴成了付款码。园区索性包下这轮下午茶。", "每位在场玩家领 1.2 万。", 0, true},
	{"market", "旧物集市开张", "抽屉里的小玩意成了展品，逛集市的人抢着买门票。", "每人领 6,000，背包每件道具再加 2,000，最高 1.8 万。道具留在原处。", 1, true},
	{"lanterns", "巷口灯会送灯笼", "兔子灯供不应求，主办方请全园帮忙，沿街住户还把自家门廊借作摊位。", "全员各领 6,000，灯会所在街道的住宅业主额外领一次 6,000，不叠加，不改变租金。", 2, true},
	{"liftoff", "样品搭上了火箭", "一家公司把样品送进太空，地球上的订单先到了。", "一只股票收涨 4%–5%，仅影响本期收盘。", 3, true},
	{"relay", "全员接力拔河", "绳子断成两截，两边都拿到了冠军。裁判决定照发双份奖牌。", "所有在场玩家各得 2 道具点。", 4, true},
	{"shelter", "末班车等你一分钟", "班车司机从后视镜里看见了还在赶路的伙伴，捎上了大家。", "每人领 8,000，总资产最低者多领 8,000。", 5, true},
	{"stamps", "屋顶飘下幸运邮票", "风把邮局的印章吹乱了。每个人都摸到一枚盖好章的信封。", "每人独立抽取 1–3 道具点。", 6, true},
	{"cycling", "自行车叮铃日", "车棚管理员给轮胎打足了气，车铃一响，整排单车排队出发。", "每人领一张自行车卡。背包满改领 2 点，仍须遵守载具冷却和停用限制。", 7, true},
	{"equalizer", "限富令试行一天", "园区请资产榜首赞助最后一名的创业午餐，账单上写着封顶价。", "总资产差至少 10 万时转给末位差额的 5%，上限 1 万，且不超过榜首现金的 10%，向下取整至千元。", 8, false},
	{"typo", "财报少打一个零", "财报打印机吞了一个零，澄清公告还在排队。", "一只股票收跌 4%–5%，仅影响本期收盘。", 9, false},
	{"walk", "小鸭列队过马路", "园区把路暂时借给了春游的小鸭子。车轮休息，脚步照常。", "下一期全员仅限步行或使用非载具道具，不消耗车卡，不延长原有更长的限制。", 10, false},
	{"printer", "复印机吞了报销单", "复印机又开始吃纸了。大家拿出一点道具点凑钱修机器。", "每人最多扣 1 道具点，余额为零不扣，现金不受影响。", 11, false},
}

type CityStory struct {
	Stock  *StockNews `json:"stock,omitempty"`
	Duel   *Duel      `json:"duel,omitempty"`
	ID     string     `json:"id"`
	Round  int        `json:"round"`
	Serial int        `json:"serial"`
	Result string     `json:"result"`
	Street string     `json:"street,omitempty"`
	Until  int        `json:"until,omitempty"`
}

func cityInfo(id string) *CityHeadline {
	for i := range CityBook {
		if CityBook[i].ID == id {
			return &CityBook[i]
		}
	}
	return nil
}

// Leave a full quiet period on each side of the fixed announcements.
// A run of seven candidate dates always contains a valid slot.
func citySlot(n int) bool {
	for _, period := range []int{MayorInterval, DrawInterval} {
		if x := n % period; x <= 1 || x == period-1 {
			return false
		}
	}
	return true
}

func (g *Game) scheduleCity(after int) {
	g.clock.Due = 0
	if !g.Rules.CityNews {
		return
	}
	var dates []int
	for n := after + CityMinGap; n <= after+CityMaxGap && n <= g.Rounds-CityQuiet; n++ {
		if citySlot(n) {
			dates = append(dates, n)
		}
	}
	if len(dates) > 0 {
		g.clock.Due = dates[g.rng.Intn(len(dates))]
	}
}

func (g *Game) validCityHistory() bool {
	previous := 0
	for _, s := range g.City {
		if !g.Rules.CityNews || s.Round < previous+CityMinGap || s.Round >= g.Round || s.Round > g.Rounds-CityQuiet || !citySlot(s.Round) || s.Serial > g.Serial || cityInfo(s.ID) == nil || s.Result == "" {
			return false
		}
		previous = s.Round
		if s.ID == "lanterns" {
			if s.Street == "" || (s.Until != 0 && s.Until != s.Round+3) || !slices.ContainsFunc(Streets, func(v Street) bool { return v.Name == s.Street }) {
				return false
			}
		} else if s.Street != "" || s.Until != 0 {
			return false
		}
	}
	return true
}

// Use the quote already set for this close. Replace it once with a capped
// move in the same direction, preserving both up and down tickers and the
// one-sample-per-period chart. Never stack with a road event's news.
func (g *Game) cityTickers(up bool) []int {
	if !g.Rules.Stocks {
		return nil
	}
	var result []int
	for _, i := range g.newsCandidates() {
		h := g.History[i]
		old := h[len(h)-2]
		if (g.Prices[i] > old) != up || old < 100 {
			continue
		}
		ok := true
		if up {
			for _, p := range g.Players {
				if !p.Out && !g.canCredit(p, (old+old*5/100-g.Prices[i])*p.Shares[i]) {
					ok = false
				}
			}
		}
		if ok {
			result = append(result, i)
		}
	}
	return result
}

func (g *Game) canCredit(p Player, amount int) bool {
	return g.Rules.WealthGoal == 0 || p.Worth+amount < g.Rules.WealthGoal
}

func (g *Game) cityStreets() []string {
	var options []string
	if g.Rules.StreetEvents {
		for i, b := range g.Plots {
			s := Sites[i]
			if b.Owner >= 0 && s.Kind == "small" && b.Level > 0 && g.Players[b.Owner].Wait == 0 && !slices.Contains(options, s.Street) {
				options = append(options, s.Street)
			}
		}
	}
	return options
}

func (g *Game) cityOrder() []int {
	var order []int
	for _, i := range g.Ranking {
		if !g.Players[i].Out {
			order = append(order, i)
		}
	}
	return order
}

// Transfers cannot force a sale. Two nearly tied players never have
// their order flipped by the equalizer.
func (g *Game) cityTax(ids []int) int {
	first, last := g.Players[ids[0]], g.Players[ids[len(ids)-1]]
	gap := first.Worth - last.Worth
	if gap < 100000 {
		return 0
	}
	return min(10000, gap/20, first.Cash/10, (first.Worth-g.Players[ids[1]].Worth)/2) / 1000 * 1000
}

func (g *Game) cityGift(id string, i, last int) int {
	switch id {
	case "coffeeTruck":
		return 12000
	case "shelter":
		if i == last {
			return 16000
		}
		return 8000
	case "market":
		return 6000 + 2000*min(HandLimit, len(g.Players[i].Hand))
	}
	return 0
}

func (g *Game) cityAvailable(id string, ids []int) bool {
	switch id {
	case "equalizer":
		return g.cityTax(ids) > 0
	case "lanterns":
		for _, i := range ids {
			if !g.canCredit(g.Players[i], 12000) {
				return false
			}
		}
		return len(g.cityStreets()) > 0
	case "typo", "liftoff":
		return len(g.cityTickers(id == "liftoff")) > 0
	case "coffeeTruck", "shelter", "market":
		for _, i := range ids {
			if !g.canCredit(g.Players[i], g.cityGift(id, i, ids[len(ids)-1])) {
				return false
			}
		}
	}
	return true
}

func (g *Game) publishCity() {
	g.clock.Due = 0
	if !g.Rules.CityNews || g.Round > g.Rounds-CityQuiet || g.activeCount() < 2 {
		return
	}
	g.revalue()
	ids := g.cityOrder()
	if !g.canCredit(g.Players[ids[0]], 0) {
		return
	}
	n := len(g.City)
	since := 5
	for i := 1; i <= min(n, 4); i++ {
		if !cityInfo(g.City[n-i].ID).Good {
			since = i
			break
		}
	}
	good := g.favourable(n, since)
	var choices []string
	for _, e := range CityBook {
		if e.Good != good || !g.cityAvailable(e.ID, ids) {
			continue
		}
		if slices.ContainsFunc(g.City[max(0, n-2):], func(c CityStory) bool { return c.ID == e.ID }) {
			continue
		}
		choices = append(choices, e.ID)
	}
	// Three unconditional benefits and two mild setbacks keep both decks
	// playable even if every optional rule is off or a target is close.
	e := g.applyCity(choices[g.rng.Intn(len(choices))], ids)
	g.City = append(g.City, e)
	g.notice(-1, 0, "园区新闻 · %s · %s", cityInfo(e.ID).Title, e.Result)
	g.scheduleCity(g.Round)
}

func (g *Game) applyCity(id string, ids []int) CityStory {
	e := CityStory{ID: id, Round: g.Round, Serial: g.Serial}
	title := cityInfo(id).Title
	first, last := ids[0], ids[len(ids)-1]
	var lines []string
	switch id {
	case "lanterns":
		streets := g.cityStreets()
		e.Street = streets[g.rng.Intn(len(streets))]
		for _, i := range ids {
			prize := 6000
			for j, b := range g.Plots {
				if b.Owner == i && b.Level > 0 && Sites[j].Street == e.Street {
					prize += 6000
					break
				}
			}
			g.change(i, prize, "园区新闻 · %s · %s", title, e.Street)
			lines = append(lines, fmt.Sprintf("%s +%d", g.Players[i].Name, prize))
		}
		e.Result = e.Street + " · " + strings.Join(lines, " · ")
	case "typo", "liftoff":
		up := id == "liftoff"
		i := g.pickEventTarget(g.cityTickers(up))
		e.Stock = g.stockNews(i)
		h := g.History[i]
		old := h[len(h)-2]
		move := min(old*5/100, (old*(400+g.rng.Intn(101))+9999)/10000)
		if !up {
			move = -move
		}
		g.Prices[i], h[len(h)-1], g.ShockRound[i] = old+move, old+move, g.Round
		e.Result = fmt.Sprintf("%s %d → %d（%+.2f%%），下期恢复常规波动", Stocks[i], old, old+move, float64(move)*100/float64(old))
	case "equalizer":
		e.Duel = &Duel{Winner: last, Loser: first}
		amount := g.cityTax(ids)
		g.change(first, -amount, "限富令 · 支付给%s", g.Players[last].Name)
		g.change(last, amount, "限富令 · 来自%s", g.Players[first].Name)
		e.Result = fmt.Sprintf("%s 向 %s 转账 %d，限本次", g.Players[first].Name, g.Players[last].Name, amount)
	default:
		for _, i := range ids {
			p := &g.Players[i]
			var outcome string
			switch id {
			case "coffeeTruck", "market", "shelter":
				amount := g.cityGift(id, i, last)
				g.change(i, amount, "园区新闻 · %s", title)
				outcome = fmt.Sprintf("+%d", amount)
			case "relay", "stamps":
				amount := 2
				if id == "stamps" {
					amount = 1 + g.rng.Intn(3)
				}
				p.Points += amount
				outcome = fmt.Sprintf("+%d 点", amount)
			case "cycling":
				if len(p.Hand) >= HandLimit {
					p.Points += 2
					outcome = "+2 点"
				} else {
					p.Hand = append(p.Hand, "bike")
					outcome = "+自行车卡"
				}
			case "walk":
				p.RideReady = max(g.Round+2, p.RideReady)
			case "printer":
				cost := min(1, p.Points)
				p.Points -= cost
				if cost > 0 {
					outcome = "−1 点"
				} else {
					outcome = "免扣"
				}
			}
			if outcome != "" {
				lines = append(lines, p.Name+" "+outcome)
			}
		}
		e.Result = strings.Join(lines, " · ")
		switch id {
		case "walk":
			e.Result = fmt.Sprintf("第 %d 期全员停用自行车和汽车，可步行、出卡", g.Round+1)
		case "relay":
			e.Result = "全员道具点 +2"
		case "coffeeTruck":
			e.Result = "全员现金 +12,000"
		}
	}
	return e
}
