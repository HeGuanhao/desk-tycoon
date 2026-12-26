package game

import "strings"

// Two reserved spaces allow a complete level-three delivery even with a
// full hand. A garage cannot be converted to points or bypass ride cooldowns.
const garageLimit = 2

type Production struct {
	Who    int `json:"who"`
	Points int `json:"points,omitempty"`
	Bikes  int `json:"bikes,omitempty"`
	Cars   int `json:"cars,omitempty"`
	Stored int `json:"stored,omitempty"`
	Full   int `json:"full,omitempty"`
}

func (g *Game) collectGarage() {
	for i := range g.Players {
		p := &g.Players[i]
		for !p.Out && len(p.Hand) < HandLimit && len(p.Garage) > 0 {
			id := p.Garage[0]
			p.Hand = append(p.Hand, id)
			p.Garage = p.Garage[1:]
			g.notice(i, 0, "车库补入背包 · %s", Tools[id].Name)
		}
	}
}

// Only the title at the period close counts. Do not pay for all three
// entrances or for a title that was sold, converted or demolished.
func (g *Game) produce() []Production {
	totals := make([]Production, len(g.Players))
	for pos, b := range g.Plots {
		if !canonical(pos) || b.Owner < 0 || b.Level == 0 || g.Players[b.Owner].Out {
			continue
		}
		row := &totals[b.Owner]
		switch b.Building {
		case "lab":
			row.Points += b.Level
		case "gas":
			if b.Level != 2 {
				row.Bikes++
			}
			if b.Level >= 2 {
				row.Cars++
			}
		}
	}
	g.collectGarage()
	var receipt []Production
	for i, r := range totals {
		if r.Points+r.Cars+r.Bikes == 0 {
			continue
		}
		r.Who = i
		p := &g.Players[i]
		if r.Points > 0 {
			p.Points += r.Points
			g.notice(i, 0, "研究中心生产 +%d 道具点", r.Points)
		}
		var cards []string
		// Deliver cars first so a single remaining space is useful.
		for j := 0; j < r.Cars+r.Bikes; j++ {
			card := "bike"
			if j < r.Cars {
				card = "car"
			}
			switch {
			case len(p.Hand) < HandLimit:
				p.Hand = append(p.Hand, card)
			case len(p.Garage) < garageLimit:
				p.Garage = append(p.Garage, card)
				r.Stored++
			default:
				r.Full++
				continue
			}
			cards = append(cards, Tools[card].Name)
		}
		if len(cards) > 0 {
			g.notice(i, 0, "加油站送来%s，暂存车库 %d 张", strings.Join(cards, "、"), r.Stored)
		}
		if r.Full > 0 {
			g.notice(i, 0, "背包和车库已满，另有 %d 张车卡未领到", r.Full)
		}
		r.Cars = min(r.Cars, len(cards))
		r.Bikes = len(cards) - r.Cars
		receipt = append(receipt, r)
	}
	return receipt
}
