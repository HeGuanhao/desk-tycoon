package game

import "fmt"

const placementRange = 6

// Offsets are relative to the mover. A one-way return lane has no road
// behind its building. After the exit, only the loop direction is reversed.
type roadSpot struct {
	pos, offset int
}

func (p *Player) direction() int {
	if p.Detour > 0 {
		return -1
	}
	return 1
}

func (p *Player) nearbyRoad() []roadSpot {
	dir := p.direction()
	spots := make([]roadSpot, 0, placementRange*2)
	front, back := p.Pos, p.Pos
	for n := 1; n <= placementRange; n++ {
		front = next(front, dir)
		spots = append(spots, roadSpot{front, n})
		if back < Loop {
			back = next(back, -dir)
		} else if back%5 > 1 {
			back--
		} else {
			continue
		}
		spots = append(spots, roadSpot{back, -n})
	}
	return spots
}

func (g *Game) roadAt(pos int) *Plot {
	if pos >= Loop {
		return g.ReturnRoad[pos]
	}
	return &g.Plots[pos]
}

func (g *Game) roadName(pos int) string {
	if pos >= Loop {
		name := "医院"
		if pos >= Jail {
			name = "监狱"
		}
		return fmt.Sprintf("%s回程第 %d 格", name, pos%5)
	}
	return fmt.Sprintf("%03d · %s", pos+1, g.site(pos).Name)
}

// A roadblock is consumed by the first person through its square.
// Ownership records the placement in the activity log, not immunity.
func (b *Plot) blocks() bool {
	return b != nil && b.Meeting
}

func (g *Game) clearBlock(pos int) {
	if pos >= Loop {
		delete(g.ReturnRoad, pos)
		return
	}
	g.Plots[pos].Meeting, g.Plots[pos].MeetingBy = false, nil
}

// A receipt survives a pending choice or reconnect. It never arms the road.
type TrapHit struct {
	Card      string `json:"card"`
	By        int    `json:"by"` // -1 for a mine from an older save
	Protected bool   `json:"protected,omitempty"`
}

func (g *Game) trapLabel(hit *TrapHit) string {
	name := Tools[hit.Card].Name
	if hit.By < 0 || hit.By >= len(g.Players) {
		return name
	}
	by := g.Players[hit.By].Name
	if hit.By == g.Current {
		by = "自己"
	}
	return by + "放置的" + name
}

// Consume the physical square before resolving the underlying property,
// branch, immunity or any action that can end this turn.
func (g *Game) stopAtBlock(pos int) *TrapHit {
	b := g.roadAt(pos)
	if !b.blocks() {
		return nil
	}
	by := b.Owner
	if b.MeetingBy != nil {
		by = *b.MeetingBy
	}
	g.clearBlock(pos)
	return &TrapHit{Card: "meet", By: by}
}

func (g *Game) takeHazard(pos int) (string, *TrapHit) {
	b := g.roadAt(pos)
	if b == nil || b.Hazard == "" {
		return "", nil
	}
	k := b.Hazard
	var hit *TrapHit
	if k == "pit" {
		hit = &TrapHit{Card: k, By: -1}
		if b.PitBy != nil {
			hit.By = *b.PitBy
		}
	}
	b.Hazard, b.Placed, b.PitBy = "", false, nil
	if pos >= Loop {
		delete(g.ReturnRoad, pos)
	}
	return k, hit
}

func (g *Game) clearRoad(pos int) bool {
	b := g.roadAt(pos)
	return b == nil || (!b.Meeting && b.Hazard == "")
}

// Both people and bots choose a physical road square, never a title ID.
func (g *Game) placeObstacle(card string, pos int) error {
	if card == "pit" && !g.Rules.Hospital {
		return fmt.Errorf("本局未开启医院，不能放置地雷")
	}
	p := &g.Players[g.Current]
	offset := 0
	for _, spot := range p.nearbyRoad() {
		if spot.pos == pos {
			offset = spot.offset
			break
		}
	}
	if offset == 0 {
		return fmt.Errorf("只能放在人物前方或后方 1–6 格的路面上")
	}
	if !g.clearRoad(pos) {
		return fmt.Errorf("这一格已有路障、地雷或临时路况，请换一格")
	}
	b := g.roadAt(pos)
	if b == nil {
		if g.ReturnRoad == nil {
			g.ReturnRoad = make(map[int]*Plot)
		}
		b = &Plot{Owner: -1}
		g.ReturnRoad[pos] = b
	}
	who := g.Current
	if card == "meet" {
		b.Meeting, b.MeetingBy = true, &who
	} else {
		b.Hazard, b.Placed, b.PitBy = "pit", true, &who
	}
	g.Used = true
	p.remove(card)
	way := "前方"
	if offset < 0 {
		way, offset = "后方", -offset
	}
	msg := fmt.Sprintf("在%s %d 格（%s）放置%s", way, offset, g.roadName(pos), Tools[card].Name)
	g.notice(g.Current, 0, "%s", msg).usedCard(card)
	g.cardEffect(g.Current, card, "%s", msg)
	return nil
}
