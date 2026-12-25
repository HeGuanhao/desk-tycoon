package game

import (
	"errors"
	"fmt"
	"math/rand"
	"sort"
)

type Action struct {
	Picks []int  `json:"picks,omitempty"`
	Type  string `json:"type"`
	Card  string `json:"card,omitempty"`
	Arg   int    `json:"arg,omitempty"`
	Qty   int    `json:"qty,omitempty"`
}

type Player struct {
	Stay       *HotelStay `json:"stay,omitempty"`
	Points     int        `json:"points"`
	RideReady  int        `json:"rideReady"`
	Basis      [4]int     `json:"basis"`
	Name       string     `json:"name"`
	Pos        int        `json:"pos"`
	Cash       int        `json:"cash"`
	Hand       []string   `json:"-"`
	Cards      int        `json:"cards"`
	Shares     [4]int     `json:"shares"`
	Tickets    []int      `json:"tickets"`
	Status     string     `json:"status"`
	ReturnLeft int        `json:"returnLeft"`
	Detour     int        `json:"detour"`
	Wait       int        `json:"wait"`
	Out        bool       `json:"out"`
	Worth      int        `json:"worth"`
	Realty     int        `json:"realty"`
	Count      int        `json:"count"`
	RentEarned int        `json:"rentEarned"`
}

type Plot struct {
	ParkBonus int    `json:"parkBonus"`
	Owner     int    `json:"owner"` // -1 means unowned
	Level     int    `json:"level"`
	Building  string `json:"building"`
	Rent      int    `json:"rent"`
	Value     int    `json:"value"`
	Asking    int    `json:"asking"`
	Due       int    `json:"due"`
	Bonus     int    `json:"bonus"`
	Meeting   bool   `json:"meeting"`
	Hazard    string `json:"hazard"`
	Placed    bool   `json:"placed"`
}

type Record struct {
	Round int    `json:"round"`
	Who   int    `json:"who"`
	Text  string `json:"text"`
	Delta int    `json:"delta"`
}

type Move struct {
	Outcome string `json:"outcome,omitempty"`
	Blocked bool   `json:"blocked,omitempty"`
	Who     int    `json:"who"`
	From    int    `json:"from"`
	To      int    `json:"to"`
	Steps   int    `json:"steps"`
	Serial  int    `json:"serial"`
	Path    []int  `json:"path"`
	Dice    []int  `json:"dice"`
}

// DrawResult records only settled wins. It never exposes a future draw.
type DrawResult struct {
	Round   int    `json:"round"`
	Pool    int    `json:"pool"`
	Winners int    `json:"winners"`
	Hits    [4]int `json:"hits"`
}
type Game struct {
	FinanceVersion int              `json:"financeVersion"`
	Stakes         int              `json:"stakes"`
	Guarantee      int              `json:"guarantee"`
	Visit          *ServiceReceipt  `json:"visit,omitempty"`
	Choice         string           `json:"choice,omitempty"`
	DrawResult     *DrawResult      `json:"drawResult,omitempty"`
	First          int              `json:"first"`
	MarketVersion  int              `json:"marketVersion"`
	Shopped        bool             `json:"shopped"`
	LastEvent      string           `json:"lastEvent"`
	Rules          Rules            `json:"rules"`
	Expensive      string           `json:"expensive"`
	Until          int              `json:"until"`
	Advisory       string           `json:"advisory"`
	EventRound     int              `json:"eventRound"`
	Serial         int              `json:"serial"`
	Round          int              `json:"round"`
	Rounds         int              `json:"rounds"`
	Current        int              `json:"current"`
	Phase          string           `json:"phase"` // roll, buy, upgrade, supply, shop, lottery, spin, target, done
	Hot            int              `json:"hot"`
	Players        []Player         `json:"players"`
	Plots          [len(Sites)]Plot `json:"plots"`
	History        [4][]int         `json:"history"`
	Prices         [4]int           `json:"prices"`
	Pot            int              `json:"pot"`
	LastDraw       int              `json:"lastDraw"`
	Offered        []string         `json:"offered"`
	Cost           int              `json:"cost"`
	Used           bool             `json:"used"`
	Traded         bool             `json:"traded"`
	Built          bool             `json:"built"`
	Last           *Move            `json:"last"`
	Log            []Record         `json:"log"`
	Ranking        []int            `json:"ranking"`
	rng            *rand.Rand
	development    [4]int
}

func New(names []string, rounds int, seed int64) *Game {
	return NewWithRules(names, rounds, seed, DefaultRules())
}
func NewWithRules(names []string, rounds int, seed int64, rules Rules) *Game {
	g := &Game{MarketVersion: 1, Rules: rules, Rounds: rounds, Round: 1, FinanceVersion: 1, Pot: JackpotBase, Guarantee: JackpotBase, rng: rand.New(rand.NewSource(seed))}
	g.Hot = g.rng.Intn(4)
	for i, h := range History {
		g.History[i] = append([]int(nil), h...)
		g.Prices[i] = h[len(h)-1]
	}
	for i := range g.Plots {
		g.Plots[i].Owner = -1
	}
	for i, n := range names {
		g.Players = append(g.Players, Player{Name: n, Points: StartPoints, Cash: StartCash, Hand: []string{"plan", "bike", "car", g.randomCard()}})
		g.Ranking = append(g.Ranking, i)
	}
	g.refreshHazards()
	g.notice(-1, 0, "本期热点：%s，小地租金上浮 30%%", Districts[g.Hot])
	g.begin()
	g.revalue()
	return g
}

func (g *Game) notice(who, delta int, format string, args ...any) {
	g.Log = append(g.Log, Record{g.Round, who, fmt.Sprintf(format, args...), delta})
}

func (g *Game) begin() {
	g.Phase = "roll"
	g.Shopped = false
	g.Used, g.Traded, g.Built = false, false, false
	g.Offered = nil
	g.Cost = 0
	g.Choice = ""
}

// Apply is deliberately synchronous. Callers serialize it with room changes.
// Validation occurs before deductions so a rejected command is side-effect free.
func (g *Game) Apply(who int, a Action) error {
	if g.Phase == "done" || who != g.Current {
		return errors.New("现在不是你的操作时间")
	}
	var err error
	switch g.Phase {
	case "roll":
		switch a.Type {
		case "roll":
			g.dice(1, 1)
		case "card":
			err = g.useTool(a.Card, a.Arg)
		case "shop":
			err = g.purchase(a.Card, false)
		case "trade":
			err = g.trade(a.Arg, a.Qty)
		case "defend":
			err = g.defend(a.Arg)
		case "discard":
			if !g.Players[who].remove(a.Card) {
				return errors.New("背包里没有这件道具")
			}
			g.notice(who, 0, "丢弃了%s", Tools[a.Card].Name)
		case "sell":
			err = g.sell(a.Arg)
		case "build":
			err = g.build(a.Arg)
		default:
			err = errors.New("请先选择一个可用操作")
		}
	default:
		err = g.decide(a)
	}
	if err != nil {
		return err
	}
	g.revalue()
	return nil
}

func (g *Game) decide(a Action) error {
	p := &g.Players[g.Current]
	var s Site
	var b *Plot
	if p.Pos < Loop {
		s = g.site(p.Pos)
		b = &g.Plots[s.Anchor]
	}
	if a.Type == "skip" {
		if g.Phase == "spin" || g.Phase == "target" {
			return errors.New("请先完成本次事件")
		}
		g.notice(g.Current, 0, "跳过「%s」的操作", s.Name)
		g.endTurn()
		return nil
	}
	if a.Type != "accept" {
		return errors.New("请处理当前事项")
	}
	if g.Phase != "shop" && p.Cash < g.Cost {
		return errors.New("可用资金不足")
	}
	switch g.Phase {
	case "spin":
		if err := g.resolveVisit(); err != nil {
			return err
		}
	case "target":
		if err := g.resolveTarget(a.Arg); err != nil {
			return err
		}
	case "buy":
		if b.Owner != -1 || !s.Land() {
			return errors.New("该地块不可购买")
		}
		building, label := "house", "住宅"
		if s.Kind == "large" {
			if a.Arg < 0 || a.Arg >= len(Buildings) {
				return errors.New("请选择建筑类型")
			}
			building, label = Buildings[a.Arg].ID, Buildings[a.Arg].Name
		}
		b.Owner, b.Level, b.Building = g.Current, 1, building
		g.development[s.Zone]++
		g.change(g.Current, -g.Cost, "购入%s，建成%s", s.Name, label)
	case "upgrade":
		g.upgrade(s.Anchor, g.Cost)
	case "supply", "shop":
		if a.Arg < 0 || a.Arg >= len(g.Offered) {
			return errors.New("道具编号无效")
		}
		if len(p.Hand) >= HandLimit {
			return errors.New("背包已满")
		}
		card := g.Offered[a.Arg]
		if g.Phase == "shop" {
			if err := g.purchase(card, true); err != nil {
				return err
			}
		} else {
			p.Hand = append(p.Hand, card)
			g.notice(g.Current, 0, "免费领取%s", Tools[card].Name)
		}
	case "lottery":
		if err := g.buyTickets(a); err != nil {
			return err
		}
	default:
		return errors.New("当前事项已失效")
	}
	g.endTurn()
	return nil
}

func (g *Game) upgrade(pos, cost int) {
	b, s := &g.Plots[pos], Sites[pos]
	b.Level++
	g.development[s.Zone]++
	g.change(g.Current, -cost, "%s 升至 %d 级", s.Name, b.Level)
}

// One remote upgrade per turn at full cost. Visiting your own site is cheaper.
func (g *Game) build(pos int) error {
	if g.Built {
		return errors.New("本期已办理远程建设")
	}
	if !g.canUpgrade(pos) {
		return errors.New("请选择自己尚未满级的项目")
	}
	cost := Sites[pos].Price / 2
	if g.Players[g.Current].Cash < cost {
		return errors.New("可用资金不足")
	}
	g.Built = true
	g.upgrade(pos, cost)
	return nil
}
func (g *Game) canUpgrade(pos int) bool {
	return canonical(pos) && g.Plots[pos].Owner == g.Current && g.Plots[pos].Level < Sites[pos].Limit()
}

func (g *Game) activeCount() int {
	n := 0
	for _, p := range g.Players {
		if !p.Out {
			n++
		}
	}
	return n
}

func (g *Game) endTurn() {
	g.Choice = ""
	g.Offered = nil
	g.Cost = 0
	if g.activeCount() <= 1 {
		g.finish()
		return
	}
	for {
		g.Current = (g.Current + 1) % len(g.Players)
		if g.Current == g.First {
			g.closePeriod()
			if g.Round >= g.Rounds {
				g.finish()
				return
			}
			g.Round++
			if g.Rules.DrawFirst {
				// The period boundary is a seat, even if its owner went out
				// mid-period. Only active seats take part in the next draw.
				seats := make([]int, 0, len(g.Players))
				for i, p := range g.Players {
					if !p.Out {
						seats = append(seats, i)
					}
				}
				g.First = seats[g.rng.Intn(len(seats))]
				g.notice(-1, 0, "抽取本期先手 · %s 先行动", g.Players[g.First].Name)
			}
			g.Current = g.First
			if g.Round > g.Until {
				g.Expensive = ""
			}
			if (g.Round-1)%3 == 0 {
				g.Hot = (g.Hot + 1 + g.rng.Intn(3)) % 4
				g.refreshHazards()
				g.notice(-1, 0, "路况更新，%s成为热点，小地租金上浮 30%%", Districts[g.Hot])
			}
		}
		if g.Players[g.Current].Out {
			continue
		}
		if g.restDay() {
			if g.activeCount() <= 1 {
				g.finish()
				return
			}
			continue
		}
		break
	}
	g.begin()
}

func (g *Game) finish() {
	g.Phase = "done"
	g.revalue()
	g.notice(-1, 0, "核算结束，%s 以总资产 %d 排名第一", g.Players[g.Ranking[0]].Name, g.Players[g.Ranking[0]].Worth)
}

func (g *Game) revalue() {
	for i := range g.Players {
		p := &g.Players[i]
		p.Cards = len(p.Hand)
		p.Worth, p.Count, p.Realty = p.Cash, 0, 0
		for j, n := range p.Shares {
			p.Worth += n * g.Prices[j]
		}
	}
	for i := range g.Plots {
		if !canonical(i) {
			continue
		}
		b := &g.Plots[i]
		b.Asking = g.ask(i)
		b.Bonus = g.streetBonus(i)
		b.ParkBonus = g.parkBonus(i)
		b.Rent = g.rent(i)
		b.Value = g.value(i)
		if b.Owner < 0 {
			continue
		}
		p := &g.Players[b.Owner]
		p.Count++
		p.Realty += b.Value
		p.Worth += b.Value
	}
	// Three road slots share a single title. Aliases are read-only views.
	for i, s := range Sites {
		if s.Anchor != i {
			g.Plots[i] = g.Plots[s.Anchor]
		}
	}
	sort.Slice(g.Ranking, func(i, j int) bool {
		x, y := g.Ranking[i], g.Ranking[j]
		a, b := g.Players[x], g.Players[y]
		if a.Out != b.Out {
			return !a.Out
		}
		if a.Worth != b.Worth {
			return a.Worth > b.Worth
		}
		if a.Cash != b.Cash {
			return a.Cash > b.Cash
		}
		return x < y
	})
}
