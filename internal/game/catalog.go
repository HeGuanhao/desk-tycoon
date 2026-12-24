// Package game is the authoritative, synchronous turn engine. A room supplies
// one random seed and serializes all commands, including bot commands.
package game

import "fmt"

const (
	StartCash   = 12000
	Salary      = 1600
	Stipend     = 800
	HandLimit   = 6
	Lot         = 10
	TicketPrice = 200
	Numbers     = 12
	Loop        = 120
	// The two five-step branches use virtual positions outside the loop.
	Hospital     = Loop
	Jail         = Loop + 5
	HospitalExit = 25
	JailExit     = 104
)

type Rules struct {
	Hospital     bool `json:"hospital"`
	Jail         bool `json:"jail"`
	Stocks       bool `json:"stocks"`
	Lottery      bool `json:"lottery"`
	Damage       bool `json:"damage"`
	StreetEvents bool `json:"streetEvents"`
}

func DefaultRules() Rules { return Rules{true, true, true, true, true, true} }

type Site struct {
	Name   string `json:"name"`
	Kind   string `json:"kind"`
	Zone   int    `json:"zone"`
	Street string `json:"street"`
	Anchor int    `json:"anchor"`
	Price  int    `json:"price"`
	Base   int    `json:"base"`
	Note   string `json:"note"`
}
type Street struct {
	Name  string `json:"name"`
	Start int    `json:"start"`
	Size  int    `json:"size"`
	Price int    `json:"price"`
}

var Streets = []Street{
	{"青禾路", 1, 4, 1400}, {"梧桐里", 12, 6, 1800}, {"云杉街", 19, 7, 1600},
	{"金桥路", 37, 5, 2200}, {"新城街", 43, 3, 1800}, {"科技路", 49, 3, 2400},
	{"海棠街", 54, 5, 1600}, {"湖心路", 60, 4, 2000}, {"滨河街", 73, 5, 2000},
	{"星云路", 79, 6, 1800}, {"向阳路", 95, 3, 1600}, {"榆树巷", 99, 4, 1200},
	{"南园路", 110, 5, 1800}, {"春和里", 116, 3, 1400},
}
var corners = map[int]string{9: "梧桐广场", 29: "云杉公园", 34: "金桥东站", 47: "科创中心", 66: "湖畔驿站", 87: "晴空广场", 93: "向阳西站", 108: "南园广场"}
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
	add("pay", "财务中心", "正向经过领薪 1,600 和一件工具，停留再领 600", 0)
	add("shop", "道具商店", "花 300 任选一件工具", 7, 31, 36, 59, 78, 105)
	add("event", "随机事件", "随机发生一条园区事件", 5, 26, 42, 52, 64, 71, 91, 98, 106)
	add("supply", "后勤补给", "三件工具中免费领取一件", 11, 27, 69, 72, 90)
	add("lottery", "彩票站", "免费自选一注彩票，逢四期末开奖", 18, 53, 68, 85, 115)
	add("detour", "临时改道", "接下来两次反向行进，再次改道会恢复正向", 32, 70, 119)
	for _, s := range Streets {
		for j := 0; j < s.Size; j++ {
			i := s.Start + j
			if a[i].Kind != "road" {
				panic("street overlaps special site")
			}
			price := s.Price + (j%3)*100
			a[i] = Site{Anchor: i, Zone: i / 30, Kind: "small", Street: s.Name, Name: fmt.Sprintf("%s %d 号", s.Name, j+1),
				Price: price, Base: price / 4, Note: "小地占一格，同街区每多持有一宗小地，租金增加 20%"}
		}
	}
	for center, name := range corners {
		price := 2800 + ((center/5)%5)*200
		for i := center - 1; i <= center+1; i++ {
			if a[i].Kind != "road" {
				panic("corner overlaps another site")
			}
			a[i] = Site{Anchor: center, Zone: center / 30, Kind: "large", Name: name, Price: price, Base: price / 4,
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
	if !g.Rules.Lottery && s.Kind == "lottery" {
		s.Kind, s.Name, s.Note = "supply", "后勤补给", "三选一，免费领工具"
	}
	return s
}
func canonical(i int) bool { return i >= 0 && i < Loop && Sites[i].Anchor == i }

var Districts = [4]string{"文创园", "商务区", "生活街", "科技港"}
var Stocks = [4]string{"拾光传媒", "汇金商业", "四季生活", "云创科技"}
var History = [4][]int{
	{87, 91, 90, 95, 92, 96, 94, 99, 104, 101, 97, 100},
	{127, 121, 124, 117, 120, 126, 128, 124, 118, 121, 123, 120},
	{77, 81, 78, 79, 84, 81, 82, 87, 85, 89, 86, 90},
	{113, 110, 114, 109, 103, 107, 105, 109, 115, 112, 111, 110},
}

type Tool struct {
	Name   string `json:"name"`
	Help   string `json:"help"`
	Target string `json:"target"`
}

var Tools = map[string]Tool{
	"plan":    {"排期表", "指定移动 1 至 6 格，立即出发。途中仍会被会议拦下。", "steps"},
	"bike":    {"自行车", "本次骑车，掷两颗骰子，合计移动 2 至 12 格。", ""},
	"car":     {"汽车", "本次开车，掷三颗骰子，合计移动 3 至 18 格。", ""},
	"meet":    {"会议邀请", "在自己的无特殊标记地块设会议。下一名路过的对手必须在此停下并结算。", "own"},
	"build":   {"装修批文", "免费提升一处自有项目一级。小地最高五级，大地最高三级。", "upgrade"},
	"take":    {"并购函", "按原价的 150% 收购对手的一级建筑，款项转给原持有人。", "other"},
	"pass":    {"报销单", "自动抵扣一次停留租金，不能抵扣路过时的油费。", "passive"},
	"reverse": {"调头单", "按当前方向的反方向移动 1 至 6 格。逆向经过财务中心不发薪。", ""},
	"proof":   {"应急证明", "坐牢或住院时自动使用，免去本次停留及费用。", "passive"},
	"pit":     {"施工单", "在没有路况和会议的对手小地放置施工标记。下一位停留者会住院，你也不例外。", "empty"},
	"wreck":   {"拆除令", "指定对手一栋建筑，下一期结束时拆为空地。对手可事先解围，产权保留。", "demolish"},
	"lower":   {"降层单", "立即让对手的一栋建筑降低一级，降至空地后停收租金。", "occupied"},
	"guard":   {"加固券", "自动抵挡一次拆除、降层或街区改造，每张保护一宗地。", "passive"},
}
var allCards = []string{"plan", "bike", "car", "meet", "build", "take", "pass", "reverse", "proof", "pit", "lower", "guard", "wreck"}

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
	ID      string `json:"id"`
	Name    string `json:"name"`
	Effect  string `json:"effect"`
	Percent int    `json:"percent"`
}

var Buildings = []Building{
	{"hotel", "宾馆", "停留租金提高 35%", 135},
	{"park", "公园", "每期收入 150 × 等级，停留租金为 65%", 65},
	{"gas", "加油站", "路过收取 120 × 等级，停留租金为 85%", 85},
}
var Hazards = map[string]string{"cash": "红包", "bag": "工具箱", "pit": "施工", "audit": "稽查", "ticket": "赠票", "detour": "改道"}

func Catalog() any {
	return map[string]any{
		"sites": Sites, "streets": Streets, "districts": Districts, "tools": Tools, "history": History, "stocks": Stocks,
		"buildings": Buildings, "hazards": Hazards, "ticketPrice": TicketPrice, "numbers": Numbers, "rules": DefaultRules(),
		"startCash": StartCash, "handLimit": HandLimit, "lot": Lot,
	}
}
