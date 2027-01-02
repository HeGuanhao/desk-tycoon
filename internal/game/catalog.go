// Package game is the authoritative, synchronous turn engine. A room supplies
// one random seed and serializes all commands, including bot commands.
package game

import "fmt"

const (
	StartCash     = 5_000_000
	Salary        = 80_000
	ReverseSalary = 50_000
	StopSalary    = 150_000
	HandLimit     = 6
	Lot           = 10
	MaxOrder      = 100
	TicketPrice   = 10_000
	Numbers       = 99
	Loop          = 120
	// The two five-step branches use virtual positions outside the loop.
	Hospital     = Loop
	Jail         = Loop + 5
	HospitalExit = 25
	JailExit     = 104
)

// A zero goal selects ordinary end-of-period scoring.
const MaxWealthGoal = 99_990_000

func (r Rules) ValidGoal() bool {
	return r.WealthGoal == 0 || (r.WealthGoal > StartCash && r.WealthGoal <= MaxWealthGoal && r.WealthGoal%10000 == 0)
}

// A room created before the new opening balance keeps its original target.
func (g *Game) validSavedGoal() bool {
	target := g.Rules.WealthGoal
	if g.OpeningCash != 0 {
		return g.OpeningCash == StartCash && g.Rules.ValidGoal()
	}
	legacyCash := 3_000_000
	if g.LandVersion < 2 {
		legacyCash = 1_200_000
	}
	return target == 0 || (target > legacyCash && target <= MaxWealthGoal && target%10_000 == 0)
}

type Rules struct {
	CityNews     bool `json:"cityNews"`
	WealthGoal   int  `json:"wealthGoal,omitempty"`
	DrawFirst    bool `json:"drawFirst"`
	Hospital     bool `json:"hospital"`
	Jail         bool `json:"jail"`
	Stocks       bool `json:"stocks"`
	Lottery      bool `json:"lottery"`
	Damage       bool `json:"damage"`
	StreetEvents bool `json:"streetEvents"`
}

func DefaultRules() Rules {
	return Rules{CityNews: true, Hospital: true, Jail: true, Stocks: true, Lottery: true, Damage: true, StreetEvents: true}
}

type Site struct {
	previousPrice int
	Name          string `json:"name"`
	Kind          string `json:"kind"`
	Zone          int    `json:"zone"`
	Street        string `json:"street"`
	Anchor        int    `json:"anchor"`
	Price         int    `json:"price"`
	Base          int    `json:"base"`
	Note          string `json:"note"`
}
type Street struct {
	Name          string `json:"name"`
	Start         int    `json:"start"`
	Size          int    `json:"size"`
	Price         int    `json:"price"`
	previousPrice int
}

var Streets = []Street{
	{"青禾路", 1, 4, 110000, 140000}, {"梧桐里", 12, 6, 130000, 180000}, {"云杉街", 19, 7, 120000, 160000},
	{"金桥路", 37, 5, 160000, 220000}, {"新城街", 43, 3, 130000, 180000}, {"科技路", 49, 3, 170000, 240000},
	{"海棠街", 54, 5, 120000, 160000}, {"湖心路", 60, 4, 140000, 200000}, {"滨河街", 73, 5, 140000, 200000},
	{"星云路", 79, 6, 130000, 180000}, {"向阳路", 95, 3, 120000, 160000}, {"榆树巷", 99, 4, 100000, 120000},
	{"南园路", 110, 5, 130000, 180000}, {"春和里", 116, 3, 110000, 140000},
}

// List anchor prices explicitly. All three road cells share the same quote.
var corners = map[int]struct {
	Name          string
	Price         int
	previousPrice int
}{
	9: {"梧桐广场", 320_000, 520_000}, 29: {"云杉公园", 300_000, 480_000},
	34: {"金桥东站", 340_000, 560_000}, 47: {"科创中心", 360_000, 600_000},
	66: {"湖畔驿站", 340_000, 560_000}, 87: {"晴空广场", 320_000, 520_000},
	93: {"向阳西站", 300_000, 480_000}, 108: {"南园广场", 320_000, 520_000},
}
var Sites = makeBoard()

func makeBoard() (a [Loop]Site) {
	for i := range a {
		a[i] = Site{Anchor: i, Zone: i / 30, Kind: "road", Name: fmt.Sprintf("园区支路 %03d", i+1), Note: "普通路面，停留无需付费"}
	}
	add := func(kind, name, note string, slots ...int) {
		for _, i := range slots {
			a[i].Kind, a[i].Name, a[i].Note = kind, name, note
		}
	}
	add("pay", "财务中心", "开局不发薪。停在此处领 15 万，正向经过领 8 万，反向经过领 5 万，三者不叠加。正向另领 2 道具点和一件随机道具。", 0)
	add("shop", "道具商店", "到店领 3 道具点。点选即买，每次最多 3 件，同款限 1 件。第 2、3 件分别加 1、2 点。", 7, 31, 36, 59, 78, 105, 119)
	add("event", "随机事件", "随机发生一条园区事件", 5, 26, 42, 52, 64, 71, 91, 98, 104, 106)
	add("supply", "后勤补给", "三件道具中免费领取一件", 11, 27, 69, 72, 90)
	add("lottery", "彩票站", "到站可选 1–3 注，每 15 期末开奖，未中保留号码与购票款", 18, 53, 68, 85, 115)
	add("hospital", "急诊入口", "停在此格会送往医院，路障截停也会触发，路过安全，最多休息 3 天，出院后走 5 格返回主路", 6)
	add("jail", "稽查岗", "停在此格会送入监狱，路障截停也会触发，路过安全，最多服刑 3 天，出狱后走 5 格返回主路", 89)
	add("detour", "反向路牌", "切换主路行进方向，一直保持到下次反向", 32, 70, 103)
	for _, s := range Streets {
		for j := 0; j < s.Size; j++ {
			i := s.Start + j
			if a[i].Kind != "road" {
				panic("street overlaps special site")
			}
			price := s.Price + (j%3)*10_000
			a[i] = Site{Anchor: i, Zone: i / 30, Kind: "small", Street: s.Name, Name: fmt.Sprintf("%s %d 号", s.Name, j+1),
				Price: price, previousPrice: s.previousPrice + (j%3)*10_000, Base: price / 10, Note: "小地占一格，同街区每多持有一宗小地，租金增加 20%"}
		}
	}
	for center, corner := range corners {
		name, price := corner.Name, corner.Price
		for i := center - 1; i <= center+1; i++ {
			if a[i].Kind != "road" {
				panic("corner overlaps another site")
			}
			a[i] = Site{Anchor: center, Zone: center / 30, Kind: "large", Name: name, Price: price, previousPrice: corner.previousPrice, Base: price / 4,
				Note: "转角大地占连续三格，共用一份产权。独立计租，不参与街区加成。"}
		}
	}
	return
}
func (s Site) Land() bool { return s.Kind == "small" || s.Kind == "large" }
func (s Site) Limit() int {
	if s.Kind == "small" {
		return 5
	}
	if s.Kind == "large" {
		return 3
	}
	return 0
}
func (g *Game) site(pos int) Site {
	s := Sites[pos]
	if s.Land() {
		// Scale by the original table size. Bankruptcy never reprices remaining titles.
		if g.LandVersion < 2 {
			s.Price = s.previousPrice
		} else {
			s.Price = s.Price * (100 + 20*(len(g.Players)-2)) / 100
		}
		s.Base = s.Price / 10
		if s.Kind == "large" {
			s.Base = s.Price / 4
		}
	}
	if s.Kind == "large" && g.LandVersion == 0 {
		// A saved room keeps its original quotes and book values.
		s.Price = 280_000 + (s.Anchor/5%5)*20_000
		s.Base = s.Price / 4
	}
	if (!g.Rules.Hospital && s.Kind == "hospital") || (!g.Rules.Jail && s.Kind == "jail") {
		s.Kind, s.Name, s.Note = "road", fmt.Sprintf("园区支路 %03d", pos+1), "普通路面，停留无需付费"
	}
	if !g.Rules.Lottery && s.Kind == "lottery" {
		s.Kind, s.Name, s.Note = "supply", "后勤补给", "三选一，免费领道具"
	}
	return s
}
func canonical(i int) bool { return i >= 0 && i < Loop && Sites[i].Anchor == i }

var Districts = [4]string{"文创园", "商务区", "生活街", "科技港"}
var Stocks = [4]string{"拾光传媒", "汇金商业", "四季生活", "云创科技"}

// The lobby preview is separate from every live room's quote history.
var History = openingHistory(1)

type Tool struct {
	Name   string `json:"name"`
	Help   string `json:"help"`
	Target string `json:"target"`
}

var Tools = map[string]Tool{
	"plan":      {"指定步数卡", "代替掷骰，选 1–6 格立即出发。每回合只移动一次，遇到路障会提前停下。", "steps"},
	"bike":      {"自行车", "消耗一张自行车卡，掷两颗骰子，走 2–12 格。", ""},
	"car":       {"汽车", "消耗一张汽车卡，掷三颗骰子，走 3–18 格。", ""},
	"bodyguard": {"保镖卡", "自动抵挡一次偷窃卡或「浣熊跑腿」的偷窃。双方现金不变，每次消耗一张。", "passive"},
	"clean":     {"清洁卡", "掷骰前，按当前行进方向清除前方 1–15 格内全部礼包、红包、路障和地雷。清理不会领取奖励，也不会触发陷阱。没有目标时保留卡片。", "sweep"},
	"meet":      {"路障", "在前方或后方 1–6 格放置，不限产权。拦停第一个经过的人，包括自己，随后立即消失。被截停也会触发稽查岗和急诊入口。", "road"},
	"build":     {"指定升级卡", "自己回合任选一宗自有地产，按正常费用升一级。无主地必须先落脚购买。可连续用多张，每张升一级，不消耗移动机会。", "upgrade"},
	"take":      {"强制收购卡", "停在对手任意等级的住宅、宾馆、加油站或研究中心，可支付基础地价的 130% 加已有楼层的升级费，保留楼级，免去本次费用与停留。公园和待拆建筑除外。", "landing"},
	"pass":      {"免租卡", "自动抵扣一次住宅租金或一天房费，不能抵扣加油费。", "passive"},
	"reverse":   {"反向卡", "切换自己或一名对手的行进方向，持续到下次反向。用卡后仍可掷骰，回程支路始终单向。", "player"},
	"bail":      {"保释卡", "住院、入狱或入住宾馆时，可选择付 5 万免去本次全部停留。仍会转移到医院或监狱，宾馆房费另付，每张免租卡抵一天。免处罚卡优先。", "passive"},
	"proof":     {"免处罚卡", "坐牢或住院时自动使用，免去本次停留。", "passive"},
	"pit":       {"地雷", "在前方或后方 1–6 格放置，不限产权。经过安全，首位停在该格的人住院 3 天（包括自己），地雷随即消失。免处罚也会消耗地雷。", "road"},
	"wreck":     {"拆楼卡", "用扳手点中对手的建筑立即拆除，右键取消选楼。原业主全额收回购地和付费升级款，地块重新待售。防拆盾可自动抵挡一次。", "demolish"},
	"lower":     {"降级卡", "立即让对手的一栋建筑降低一级，降至零级时拆除，原业主收回购地和付费升级款，地块无主待售。", "occupied"},
	"steal":     {"偷窃卡", "自动选最近的在场对手，同距按座次。偷取 5 万加对方每宗房产 1 万，最多 20 万。现金不足只拿现有现金，不卖资产。被保镖卡挡下仍消耗偷窃卡。掷骰前可用，买地或升级差钱时也可补足。", "nearest"},
	"guard":     {"防拆盾", "自动抵挡一次拆除、降层或街区改造，每张保护一宗地。", "passive"},
}
var allCards = []string{"plan", "bike", "car", "meet", "build", "take", "pass", "reverse", "proof", "pit", "lower", "guard", "wreck", "steal", "bail", "clean", "bodyguard"}

func (g *Game) cards() []string {
	var out []string
	for _, k := range allCards {
		switch k {
		case "proof":
			if !g.Rules.Hospital && !g.Rules.Jail {
				continue
			}
		case "pit":
			if !g.Rules.Hospital {
				continue
			}
		case "lower", "guard", "wreck":
			if !g.Rules.Damage {
				continue
			}
		}
		out = append(out, k)
	}
	return out
}
func (g *Game) randomCard() string {
	cards := g.cards()
	return cards[g.rng.Intn(len(cards))]
}

type Building struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Effect string `json:"effect"`
}

// Level zero is an empty plot. The viewer uses the same level rates as settlement.
var rentRates = [...]int{0, 100, 150, 210, 280, 360}

var Buildings = []Building{
	{"hotel", "宾馆", "转盘入住 1–3 天，入住时一次结清房费，每天停一次行动"},
	{"park", "公园", "建成即为两侧最近的住宅街加租 15% / 30% / 45%，分得加租部分的 10%，每笔合计最多 2,000。访客免租"},
	{"gas", "加油站", "收基础油费加转盘每点 2,000，不限行。每 10 期送车卡，一级自行车，二级汽车，三级各一张"},
	{"lab", "研究中心", "不收租，落脚免费。每 10 期末按等级产出 1、2、3 道具点"},
}

func buildingLabel(id string) string {
	if id == "house" {
		return "住宅"
	}
	for _, b := range Buildings {
		if b.ID == id {
			return b.Name
		}
	}
	return "待开发"
}

var Hazards = map[string]string{"cash": "红包", "bag": "道具包", "pit": "地雷", "audit": "稽查", "ticket": "赠票", "detour": "反向"}

func Catalog() any {
	return map[string]any{
		"events": EventBook, "eventMS": EventMS,
		"cityInterval": CityInterval, "cityBook": CityBook, "showTimes": BulletinMS, "monthLength": MonthLength, "encouragement": encouragement,
		"cleanRange": CleanRange, "cleanNames": cleanNames,
		"bailFee": BailFee, "shopLimit": ShopLimit, "fuelStep": FuelStep, "pointPrices": PointPrices, "shopBonus": ShopBonus, "mayorInterval": MayorInterval, "mayorPoints": MayorPoints, "mayorCash": MayorCash, "startPoints": StartPoints, "cards": allCards, "sites": Sites, "streets": Streets, "districts": Districts, "tools": Tools, "history": History, "stocks": Stocks,
		"buildings": Buildings, "rentRates": rentRates, "hazards": Hazards, "ticketPrice": TicketPrice, "numbers": Numbers, "rules": DefaultRules(),
		"ticketLimit": TicketLimit, "jackpotBase": JackpotBase, "drawInterval": DrawInterval, "shareLimit": ShareLimit, "priceLimit": PriceLimit, "shockLimit": ShockLimit,
		"hotelRates": hotelRates, "fuelRates": fuelRates, "parkRate": ParkRate, "parkShare": ParkSharePercent, "parkCap": ParkShareCap, "waitLimit": WaitLimit, "neighbors": parkNeighbors,
		"startCash": StartCash, "maxWealthGoal": MaxWealthGoal, "handLimit": HandLimit, "lot": Lot, "maxOrder": MaxOrder,
		"inspectionBonus": InspectionBonus, "takeoverPercent": takeoverPercent,
	}
}
