package game

import (
	"fmt"
	"strings"
)

const CleanRange = 15

// A sweep crosses obstacles without landing on any square. Pos is a physical
// road square, not a property anchor. Step is measured along the actual route.
type CleanTarget struct {
	Pos  int    `json:"pos"`
	Step int    `json:"step"`
	Item string `json:"item"`
}

func (g *Game) cleanTargets() []CleanTarget {
	p := &g.Players[g.Current]
	pos, dir := p.Pos, p.direction()
	var out []CleanTarget
	for step := 1; step <= CleanRange; step++ {
		pos = next(pos, dir)
		b := g.roadAt(pos)
		if b == nil {
			continue
		}
		item := b.Hazard
		if b.Meeting {
			item = "meet"
		}
		if _, ok := cleanNames[item]; ok {
			out = append(out, CleanTarget{pos, step, item})
		}
	}
	return out
}

func (g *Game) useClean(arg int) error {
	if arg != 0 {
		return fmt.Errorf("清洁卡按行进方向清理，无需指定地块")
	}
	// Always check the live board, even on a restored game with a saved preview.
	targets := g.cleanTargets()
	if len(targets) == 0 {
		return fmt.Errorf("前方 %d 格没有可清理的物品，清洁卡已保留", CleanRange)
	}
	p := &g.Players[g.Current]
	p.remove("clean")
	g.Used = true
	counts := make(map[string]int)
	var owners []int
	for _, target := range targets {
		counts[target.Item]++
		if target.Item == "meet" {
			hit := g.stopAtBlock(target.Pos)
			owners = append(owners, hit.By)
		} else if _, hit := g.takeHazard(target.Pos); hit != nil {
			owners = append(owners, hit.By)
		}
	}
	var items []string
	for _, id := range []string{"meet", "pit", "bag", "cash"} {
		if n := counts[id]; n > 0 {
			items = append(items, fmt.Sprintf("%s ×%d", cleanNames[id], n))
		}
	}
	dir := "正向"
	if p.Detour > 0 {
		dir = "反向"
	}
	msg := fmt.Sprintf("使用清洁卡，%s清扫前方 %d 格 · %s", dir, CleanRange, strings.Join(items, "、"))
	g.notice(g.Current, 0, "%s", msg).usedCard("clean", owners...)
	g.cardEffect(g.Current, "clean", "%s", msg)
	return nil
}

var cleanNames = map[string]string{"meet": "路障", "pit": "地雷", "bag": "礼包", "cash": "红包"}
