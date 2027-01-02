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
	BailPending   bool         `json:"bailPending,omitempty"`
	WaitSource    *EventSource `json:"waitSource,omitempty"`
	ReverseSource *EventSource `json:"reverseSource,omitempty"`
	Stay          *HotelStay   `json:"stay,omitempty"`
	Points        int          `json:"points"`
	Garage        []string     `json:"garage,omitempty"`
	Basis         [4]int       `json:"basis"`
	Name          string       `json:"name"`
	Pos           int          `json:"pos"`
	Cash          int          `json:"cash"`
	Hand          []string     `json:"-"`
	Cards         int          `json:"cards"`
	Shares        [4]int       `json:"shares"`
	Tickets       []int        `json:"tickets"`
	Status        string       `json:"status"`
	ReturnLeft    int          `json:"returnLeft"`
	Detour        int          `json:"detour"` // 0 forward, 1 reversed until the next toggle
	Wait          int          `json:"wait"`
	Out           bool         `json:"out"`
	Worth         int          `json:"worth"`
	Realty        int          `json:"realty"`
	Count         int          `json:"count"`
	RentEarned    int          `json:"rentEarned"`
}

type Plot struct {
	ParkFee   int    `json:"parkFee,omitempty"`
	ParkBonus int    `json:"parkBonus"`
	Owner     int    `json:"owner"` // -1 means unowned
	Level     int    `json:"level"`
	Building  string `json:"building"`
	Rent      int    `json:"rent"`
	// Entry is the level-one value, including any acquisition premium.
	Entry       int    `json:"entry,omitempty"`
	Invested    int    `json:"invested,omitempty"` // Actual purchase + paid building costs, even after damage.
	BasePrice   int    `json:"basePrice,omitempty"`
	UpgradeCost int    `json:"upgradeCost,omitempty"`
	Value       int    `json:"value"`
	Asking      int    `json:"asking"`
	Due         int    `json:"due"`
	Bonus       int    `json:"bonus"`
	Meeting     bool   `json:"meeting"`
	MeetingBy   *int   `json:"meetingBy,omitempty"`
	Hazard      string `json:"hazard"`
	PitBy       *int   `json:"pitBy,omitempty"`
	Placed      bool   `json:"placed"`
}

type Record struct {
	// Optional display metadata travels with the full log, independently of
	// the short animation and event queues. Related is a bit per extra seat.
	Card    string `json:"card,omitempty"`
	Event   string `json:"event,omitempty"`
	Topic   string `json:"topic,omitempty"`
	Related uint8  `json:"related,omitempty"`
	Source  string `json:"source,omitempty"` // optional label for distinct cash pickups on one trip
	Plot    int    `json:"plot,omitempty"`   // canonical title, zero is the finance center
	Round   int    `json:"round"`
	Who     int    `json:"who"`
	Text    string `json:"text"`
	Delta   int    `json:"delta"`
}

// MovePace is the presentation time at 1×, independent of any client clock.
type MovePace struct {
	BotSpeed int `json:"botSpeed,omitempty"`
	ThrowMS  int `json:"throwMs"`
	TravelMS int `json:"travelMs"`
}

type Move struct {
	Salary     int       `json:"salary,omitempty"`
	LogStart   int       `json:"logStart,omitempty"`
	UpgradeLog int       `json:"upgradeLog,omitempty"`
	Card       string    `json:"card,omitempty"`
	Pace       *MovePace `json:"pace,omitempty"`
	Outcome    string    `json:"outcome,omitempty"`
	Trap       *TrapHit  `json:"trap,omitempty"`
	Blocked    bool      `json:"blocked,omitempty"`
	Who        int       `json:"who"`
	From       int       `json:"from"`
	To         int       `json:"to"`
	Steps      int       `json:"steps"`
	Serial     int       `json:"serial"`
	Path       []int     `json:"path"`
	Dice       []int     `json:"dice"`
}

// DrawSeat freezes eligibility and the ticket numbers before the pool resets.
type DrawSeat struct {
	Tickets []int `json:"tickets,omitempty"`
	Out     bool  `json:"out,omitempty"`
}

// DrawResult records only settled draws. Older receipts have no seat snapshots.
type DrawResult struct {
	Serial    int        `json:"serial"`
	Number    int        `json:"number"`
	Guarantee int        `json:"guarantee"`
	Stakes    int        `json:"stakes"`
	Round     int        `json:"round"`
	Pool      int        `json:"pool"`
	Winners   int        `json:"winners"`
	Hits      [4]int     `json:"hits"`
	Seats     []DrawSeat `json:"seats,omitempty"`
}
type Game struct {
	CleanTargets []CleanTarget   `json:"cleanTargets,omitempty"`
	Bail         *BailOffer      `json:"bail,omitempty"`
	Debt         *Debt           `json:"debt,omitempty"`
	Theft        *TheftOffer     `json:"theft,omitempty"`
	City         []CityStory     `json:"city,omitempty"`
	Months       []MonthlyReport `json:"months,omitempty"`
	clock        Calendar

	Activity       []TurnResult `json:"activity,omitempty"`
	tracking       *actionTrace
	FinanceVersion int             `json:"financeVersion"`
	Stakes         int             `json:"stakes"`
	Guarantee      int             `json:"guarantee"`
	Visit          *ServiceReceipt `json:"visit,omitempty"`
	Choice         string          `json:"choice,omitempty"`
	Draws          []DrawResult    `json:"draws,omitempty"`
	DrawResult     *DrawResult     `json:"drawResult,omitempty"`
	First          int             `json:"first"`
	MarketVersion  int             `json:"marketVersion"`
	LandVersion    int             `json:"landVersion"`
	UpgradeUsed    bool            `json:"upgradeUsed,omitempty"` // permits skipping a now-unaffordable pending offer
	ShopAwarded    bool            `json:"shopAwarded,omitempty"`
	ShopBought     []string        `json:"shopBought,omitempty"`
	Effects        []CardEffect    `json:"effects,omitempty"`
	LastEvent      string          `json:"lastEvent"`
	Events         []EventReport   `json:"events,omitempty"`
	Rules          Rules           `json:"rules"`
	Expensive      string          `json:"expensive"`
	Until          int             `json:"until"`
	Advisory       string          `json:"advisory"`
	EventRound     int             `json:"eventRound"`
	Serial         int             `json:"serial"`
	Round          int             `json:"round"`
	Rounds         int             `json:"rounds"`
	Current        int             `json:"current"`
	Phase          string          `json:"phase"` // roll, debt, bail, buy, upgrade, take, supply, shop, lottery, spin, target, done

	Players      []Player         `json:"players"`
	Plots        [len(Sites)]Plot `json:"plots"`
	ReturnRoad   map[int]*Plot    `json:"returnRoad,omitempty"`
	History      [4][]int         `json:"history"`
	ShockRound   [4]int           `json:"shockRound"`
	Prices       [4]int           `json:"prices"`
	Pot          int              `json:"pot"`
	LastDraw     int              `json:"lastDraw"`
	Offered      []string         `json:"offered"`
	Cost         int              `json:"cost"`
	Used         bool             `json:"used"` // turn history only, never a card limit
	OpeningCash  int              `json:"openingCash,omitempty"`
	Traded       bool             `json:"traded"` // any order this turn, also present in older saves
	TradedStocks [4]bool          `json:"tradedStocks"`
	Last         *Move            `json:"last"`
	Log          []Record         `json:"log"`
	Ranking      []int            `json:"ranking"`
	rng          *rand.Rand
	development  [4]int
}

func New(names []string, rounds int, seed int64) *Game {
	return NewWithRules(names, rounds, seed, DefaultRules())
}
func NewWithRules(names []string, rounds int, seed int64, rules Rules) *Game {
	g := &Game{OpeningCash: StartCash, LandVersion: 2, MarketVersion: 1, Rules: rules, Rounds: rounds, Round: 1, FinanceVersion: 1, Pot: JackpotBase, Guarantee: JackpotBase, rng: rand.New(rand.NewSource(seed))}
	g.History = openingHistory(seed)
	g.Prices = openingPrices
	for i := range g.Plots {
		g.Plots[i].Owner = -1
	}
	for i, n := range names {
		g.Players = append(g.Players, Player{Name: n, Points: StartPoints, Cash: StartCash, Hand: []string{"plan", "bike", "car", g.randomCard()}})
		g.Ranking = append(g.Ranking, i)
	}
	g.notice(-1, 0, "对局开始 · 每位玩家启动资金 %d，初始道具点 %d", StartCash, StartPoints)
	g.refreshHazards()
	g.begin()
	g.revalue()
	g.openMonth(1)
	return g
}

// Annotate the receipt before the next append to Log.
func (g *Game) notice(who, delta int, format string, args ...any) *Record {
	g.Log = append(g.Log, Record{Round: g.Round, Who: who, Text: fmt.Sprintf(format, args...), Delta: delta})
	return &g.Log[len(g.Log)-1]
}

func (r *Record) include(seats ...int) {
	for _, id := range seats {
		if id >= 0 && id < 4 && id != r.Who {
			r.Related |= 1 << id
		}
	}
}

func (r *Record) usedCard(id string, others ...int) *Record {
	r.Card = id
	r.include(others...)
	return r
}

// A log entry keeps its original title even after a sale or demolition.
func (g *Game) plotChange(who, pos, delta int, format string, args ...any) *Record {
	r := g.change(who, delta, format, args...)
	r.Plot = Sites[pos].Anchor
	return r
}

func (g *Game) begin() {
	g.Phase = "roll"
	g.UpgradeUsed, g.ShopAwarded = false, false
	g.ShopBought = nil
	g.Used, g.Traded = false, false
	g.TradedStocks = [4]bool{}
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
	g.tracking = g.traceAction(a)
	defer func() { g.tracking = nil }()
	var err error
	if g.Phase != "debt" && g.Phase != "bail" && a.Type == "card" && a.Card == "build" {
		if err := g.upgradeWithCard(a.Arg); err != nil {
			return err
		}
		g.collectGarage()
		g.revalue()
		return nil
	}
	if a.Type == "discard" && (g.Phase == "roll" || g.Phase == "shop") {
		if !g.Players[who].remove(a.Card) {
			return errors.New("背包里没有这件道具")
		}
		g.notice(who, 0, "丢弃了%s", Tools[a.Card].Name)
		g.collectGarage()
		g.finishAction()
		g.revalue()
		return nil
	}
	switch g.Phase {
	case "bail":
		err = g.decideBail(a)
	case "debt":
		err = g.sellForDebt(a)
	case "roll":
		switch a.Type {
		case "roll":
			g.dice(1)
		case "card":
			err = g.useTool(a.Card, a.Arg)
		case "shop":
			return errors.New("只有停在道具商店才能购买")
		case "trade":
			err = g.trade(a.Arg, a.Qty)
		case "defend":
			err = g.defend(a.Arg)
		case "sell":
			err = g.sell(a.Arg)
		case "build":
			return errors.New("只能在本次停留的自有地块办理升级")
		default:
			err = errors.New("请先选择一个可用操作")
		}
	case "buy", "upgrade", "take":
		err = g.decideProperty(a)
	default:
		err = g.decide(a)
	}
	if err != nil {
		return err
	}
	g.collectGarage()
	// A salary received en route is provisional while the landing still
	// requires a payment, takeover decision, spin, or event target.
	if g.Debt == nil && !g.tracking.settled && g.Phase != "take" && g.Phase != "spin" && g.Phase != "target" && g.goalReached() {
		// A salary or a refund can win before a pending purchase is answered.
		if g.Phase != "roll" {
			g.settleAction()
		}
		g.finishAction()
		g.finish()
		return nil
	}
	g.finishAction()
	g.revalue()
	return nil
}

func (g *Game) decide(a Action) error {
	p := &g.Players[g.Current]
	var s Site
	if p.Pos < Loop {
		s = g.site(p.Pos)
	}
	if g.Phase == "shop" && a.Type == "shop" {
		if err := g.checkoutShop(a); err != nil {
			return err
		}
		if len(g.ShopBought) == ShopLimit {
			g.endTurn()
		}
		return nil
	}
	if a.Type == "skip" {
		if g.Phase == "spin" || g.Phase == "target" {
			return errors.New("请先完成本次事件")
		}
		if g.Phase == "shop" && len(g.ShopBought) > 0 {
			g.notice(g.Current, 0, "完成选购，离开道具商店")
		} else {
			g.notice(g.Current, 0, "跳过「%s」的操作", s.Name)
		}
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
	case "shop":
		if err := g.checkoutShop(a); err != nil {
			return err
		}
	case "supply":
		if a.Arg < 0 || a.Arg >= len(g.Offered) || len(a.Picks) > 0 {
			return errors.New("请选择一件免费道具")
		}
		if len(p.Hand) >= HandLimit {
			return errors.New("背包已满")
		}
		card := g.Offered[a.Arg]
		p.Hand = append(p.Hand, card)
		g.notice(g.Current, 0, "免费领取%s", Tools[card].Name)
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
	if g.Debt != nil {
		return
	}
	g.settleAction()
	g.Choice = ""
	g.Offered = nil
	g.Cost = 0
	if g.activeCount() <= 1 || g.goalReached() {
		g.finish()
		return
	}
	if !g.offerBail(false) {
		g.advance(g.Current)
	}
}

func (g *Game) advance(previous int) {
	for {
		g.Current = (g.Current + 1) % len(g.Players)
		if g.Current == g.First {
			g.closePeriod()
			if g.Round >= g.Rounds || g.goalReached() {
				g.finish()
				return
			}
			g.Round++
			if g.Rules.DrawFirst {
				g.First = g.drawFirst(previous)
				g.notice(-1, 0, "本期从 %s 的座位开始轮转", g.Players[g.First].Name)
			}
			g.Current = g.First
			if g.Round > g.Until {
				g.Expensive = ""
			}
			g.refreshHazards()
			if (g.Round-1)%3 == 0 {
				g.notice(-1, 0, "路边红包已换位置，停在红包格领取 8 万")
			}
			if (g.Round-1)%5 == 0 {
				g.notice(-1, 0, "路边礼盒已刷新，未领取的礼盒移到新位置")
			}
		}
		if g.Players[g.Current].Out {
			continue
		}
		if g.Players[g.Current].BailPending && g.offerBail(true) {
			return
		}
		if g.restDay() {
			if g.Debt != nil {
				return
			}
			if g.activeCount() <= 1 || g.goalReached() {
				g.finish()
				return
			}
			continue
		}
		if g.Current == previous {
			g.notice(-1, 0, "其他玩家均未能行动，轮到 %s 继续", g.Players[g.Current].Name)
		}
		break
	}
	g.begin()
}

// Keep the last mover out of the draw whenever a different seat can act.
// Day counters and bills are still settled only by restDay, in seat order.
func (g *Game) drawFirst(previous int) int {
	var ready, resting []int
	for i, p := range g.Players {
		if i == previous || p.Out {
			continue
		}
		if p.Wait > 0 || g.hotelOpenFor(i) {
			resting = append(resting, i)
		} else {
			ready = append(ready, i)
		}
	}
	if len(ready) == 0 {
		ready = resting
	}
	// endTurn only starts a new period with at least two active seats.
	return ready[g.rng.Intn(len(ready))]
}

// Test only after a whole transaction, including both legs of a transfer.
// Simultaneous results (e.g. the shared period close) use ordinary ranking.
func (g *Game) goalReached() bool {
	if g.Rules.WealthGoal <= 0 {
		return false
	}
	g.revalue()
	first := g.Players[g.Ranking[0]]
	return !first.Out && first.Worth >= g.Rules.WealthGoal
}

func (g *Game) finish() {
	g.Phase, g.Choice, g.Cost, g.Offered = "done", "", 0, nil
	g.ShopBought = nil
	g.revalue()
	first := g.Players[g.Ranking[0]]
	if goal := g.Rules.WealthGoal; goal > 0 && !first.Out && first.Worth >= goal {
		g.notice(-1, 0, "%s 率先达成总资产 %d 目标，以 %d 获胜", first.Name, goal, first.Worth)
		return
	}
	g.notice(-1, 0, "核算结束，%s 以总资产 %d 排名第一", first.Name, first.Worth)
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
		b.BasePrice = g.site(i).Price
		b.Asking = g.ask(i)
		b.UpgradeCost = g.improvementCost(i)
		b.Bonus = g.streetBonus(i)
		b.ParkBonus = g.parkBonus(i)
		b.Rent = g.rentWithParks(i, b.ParkBonus)
		b.ParkFee = 0
		if b.ParkBonus > 0 {
			for _, part := range g.parkDividends(i, b.Rent) {
				b.ParkFee += part.Amount
			}
		}
		b.Value = g.value(i)
		if b.Owner < 0 {
			continue
		}
		p := &g.Players[b.Owner]
		p.Count++
		p.Realty += b.Value
		p.Worth += b.Value
	}
	// Share title data but never copy obstacles between road squares.
	for i, s := range Sites {
		if s.Anchor != i {
			slot := g.Plots[i]
			view := g.Plots[s.Anchor]
			view.Meeting, view.MeetingBy = slot.Meeting, slot.MeetingBy
			view.Hazard, view.Placed, view.PitBy = slot.Hazard, slot.Placed, slot.PitBy
			g.Plots[i] = view
		}
	}
	g.CleanTargets = nil
	if g.Phase == "roll" && g.Players[g.Current].has("clean") {
		g.CleanTargets = g.cleanTargets()
	}
	g.Theft = nil
	if g.Players[g.Current].has("steal") && (g.Phase == "roll" || g.canBridge(g.Phase, g.Cost)) {
		offer := g.nearestCash()
		if offer.Amount > 0 {
			g.Theft = &offer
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
