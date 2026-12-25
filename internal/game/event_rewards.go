package game

import (
	"fmt"
	"strings"
)

// Apply a bundle one item at a time. A single free slot can still hold the
// first gift, and only the second one becomes two points.
func (g *Game) personalReward(id string, t *eventTargets) string {
	p := &g.Players[g.Current]
	give := func(cash, points int, cards ...string) string {
		var parts []string
		if cash > 0 {
			parts = append(parts, eventMoney(cash))
		}
		if points > 0 {
			p.Points += points
			parts = append(parts, fmt.Sprintf("%d 道具点", points))
		}
		if cash != 0 || points != 0 {
			g.change(g.Current, cash, "%s · %s", eventByID[id].Title, strings.Join(parts, "、"))
		}
		if len(cards) == 2 && len(p.Hand) == HandLimit {
			p.Points += 4
			g.notice(g.Current, 0, "背包已满，两件道具改领 4 道具点")
			return p.Name + " 背包已满，两件道具改领 4 道具点"
		}
		for _, card := range cards {
			parts = append(parts, g.awardCard(g.Current, card))
		}
		return p.Name + " 获得 " + strings.Join(parts, "、")
	}
	switch id {
	case "plan", "bike", "car", "build", "take", "meet", "pit", "guard", "lower", "wreck", "proof", "reverse":
		return give(0, 0, id)
	case "free":
		return p.Name + " 获赠 " + g.awardTicket(g.Current)
	case "moon":
		first := g.awardTicket(g.Current)
		return p.Name + " 获赠 " + first + "、" + g.awardTicket(g.Current)
	case "bonus":
		return give(120000, 0)
	case "coffee":
		return give(80000, 0)
	case "printer":
		return give(60000, 0)
	case "found":
		return give((3+g.rng.Intn(8))*10000, 0)
	case "refund":
		return give((4+g.rng.Intn(4))*10000, 0)
	case "points":
		return give(0, 4)
	case "soldOut":
		return give(50000, 0)
	case "peace":
		return give(80000, 2)
	case "renovate":
		return give(0, 0, "build")
	case "insurance":
		return give(0, 0, "pass")
	case "navigator":
		return give(0, 0, "plan", "reverse")
	case "commute":
		return give(0, 0, "bike", "car")
	case "contractor":
		return give(0, 0, "build", "guard")
	case "security":
		return give(0, 0, "meet", "guard")
	case "buyout":
		return give(0, 0, "take", "plan")
	case "defense":
		return give(0, 0, "pass", "guard")
	case "pace":
		return give(0, 0, "bike", "plan")
	case "bulldozer":
		return give(0, 0, "lower", "wreck")
	case "scout":
		return give(0, 0, "meet", "pit")
	case "mural":
		return give(min(6, t.types["house"])*10000, 0)
	case "penthouse":
		return give(t.high*10000, 1)
	case "roomService":
		return give(min(3, t.types["hotel"])*30000, 0)
	case "picnic":
		return give(min(3, t.types["park"])*20000, min(3, t.types["park"]))
	case "fuelPerk":
		return give(min(3, t.types["gas"])*20000, 0, "bike")
	case "neighbors":
		return give(t.sameStreet*10000, 0)
	case "vacancy":
		return give(min(3, len(t.vacant))*20000, 0, "build")
	case "rentAward":
		return give(min(80000, max(10000, p.RentEarned/10)), 0)
	case "skyline":
		return give(len(t.types)*20000, 0)
	case "dragon":
		return give([]int{20000, 50000, 90000}[g.rng.Intn(3)], 0)
	case "mermaid":
		return give(0, 2, "guard")
	case "cat":
		return give(0, 0, t.missing[g.rng.Intn(len(t.missing))])
	case "penguin":
		return give(10000, 0, "car")
	case "magician":
		return give(0, 0, t.copyable[g.rng.Intn(len(t.copyable))])
	case "time":
		return give(min(8, max(1, g.eventSteps()))*10000, 0)
	case "rainbow":
		return give(0, 3+g.rng.Intn(4))
	case "pirate":
		return give(50000, 0, g.eventCard())
	case "volcano":
		return give(0, max(1, HandLimit-len(p.Hand)))
	case "polar":
		return give(20000, 0, "take")
	case "sand":
		return give(20000, 0, "plan")
	case "jungle":
		return give(0, 2, "bike")
	case "cloud":
		return give(30000, 0, "pass")
	case "coral":
		return give(len(p.Hand)*10000, 1)
	case "dinosaur":
		return give(20000, min(4, t.ownedSmall))
	case "lighthouse":
		return give(30000, 0, "reverse")
	default:
		panic("missing event effect: " + id)
	}
}
