package game

// BotAction produces one ordinary action. Bots see no other hands and never
// roll, debit an account, or change a position outside the public rule path.
func (g *Game) BotAction() Action {
	id := g.Current
	p := &g.Players[id]
	accept, skip := Action{Type: "accept"}, Action{Type: "skip"}
	left := g.Rounds - g.Round
	reserve := 95000
	switch g.Phase {
	case "spin":
		return accept
	case "target":
		best := -1
		for _, i := range g.targetOptions() {
			var score int
			if g.Choice == "convert" {
				// Prefer turning an expensive hotel into a low-income park.
				score = g.value(i % Loop)
				if Buildings[i/Loop].ID == "park" {
					score += 2_000_000
				} else if Buildings[i/Loop].ID == "gas" {
					score += 1_000_000
				}
			} else if g.Choice == "park" {
				score = g.value(i)
			} else {
				score = g.Players[i].Worth / (g.Players[i].Wait + 1)
			}
			if score > best {
				accept.Arg, best = i, score
			}
		}
		return accept
	case "lottery":
		open := g.availableTickets()
		if !g.hasDraw() || len(open) == 0 {
			return skip
		}
		count := min(len(open), 1+(g.Round+id+len(p.Tickets))%TicketLimit)
		for count > 0 && p.Cash-TicketTotal(count) < reserve {
			count--
		}
		if count == 0 {
			return skip
		}
		for len(accept.Picks) < count {
			k := (g.Round*5 + p.Pos + id + len(accept.Picks)*17) % len(open)
			accept.Picks = append(accept.Picks, open[k])
			open = append(open[:k], open[k+1:]...)
		}
		return accept
	case "supply", "shop":
		if len(p.Hand) >= HandLimit {
			return skip
		}
		best := -1
		for j, c := range g.Offered {
			if g.Phase == "shop" && p.Points < PointPrices[c] {
				continue
			}
			score := map[string]int{"build": 9, "pass": 8, "plan": 7, "meet": 6, "take": 4, "bike": 5, "car": 6, "reverse": 2, "proof": 3, "pit": 3, "lower": 6, "wreck": 7, "guard": 5}[c]
			if c == "build" && p.Count == 0 {
				score = 2
			}
			if p.has(c) {
				score /= 2
			}
			if score > best {
				accept.Arg, best = j, score
			}
		}
		if best < 0 {
			return skip
		}
		return accept
	case "take":
		if p.Cash-g.Cost < 300000 || left < 3 {
			return skip
		}
		return Action{Type: "card", Card: "take", Arg: Sites[p.Pos].Anchor}
	case "upgrade":
		if p.Cash < g.Cost {
			return skip
		}
		if p.Cash-g.Cost < 30000 && left > 1 {
			return skip
		}
		return accept
	case "buy":
		if p.Cash < g.Cost {
			return skip
		}
		if p.Cash-g.Cost < reserve && left > 1 && p.Count >= 3 {
			return skip
		}
		if Sites[p.Pos].Kind == "large" {
			// Prefer a park when we also own much of either adjoining street.
			accept.Arg = 0
			if (p.Count+g.Round+p.Pos)%3 == 0 {
				accept.Arg = 2
			}
			if g.localTitles(Sites[p.Pos].Anchor) >= 2 && left >= 4 {
				accept.Arg = 1
			}
		}
		return accept
	case "roll":
	default:
		return skip
	}
	if !g.UpgradeUsed && p.has("build") {
		for j, b := range g.Plots {
			if canonical(j) && b.Owner == id && b.Level > 0 && b.Due == 0 && b.Level < Sites[j].Limit() && p.Cash >= g.improvementCost(j)+reserve {
				return Action{Type: "card", Card: "build", Arg: j}
			}
		}
	}
	if !g.Used {
		for j, b := range g.Plots {
			if canonical(j) && b.Owner == id && b.Due > 0 && b.Level >= 2 && p.Cash > g.site(j).Price/2+45000 && !p.has("guard") {
				return Action{Type: "defend", Arg: j}
			}
		}
		if p.has("plan") && p.Pos < Loop {
			best, steps := -10000000, 1
			for d := 1; d <= 6; d++ {
				direction := 1
				if p.Detour > 0 {
					direction = -1
				}
				pos := (p.Pos + direction*d + len(Sites)) % len(Sites)
				b, s := g.Plots[pos], g.site(pos)
				score := 0
				if pos <= p.Pos && direction > 0 {
					score += Salary
				}
				switch {
				case b.Owner == id:
					if b.Level < s.Limit() && p.Cash >= g.improvementCost(pos)+reserve {
						score += s.Base + 42000
					}
				case b.Owner >= 0:
					score -= b.Rent
				case s.Land() && b.Asking+reserve <= p.Cash:
					score += s.Base
					if s.Kind == "large" {
						score += 55000
					}
					if s.Zone == g.Hot {
						score += 20000
					}
				case s.Kind == "pay" && direction > 0:
					score += 60000
				case s.Kind == "shop":
					score += 34000
				case s.Kind == "supply":
					score += 38000
				case (s.Kind == "jail" && g.Rules.Jail) || (s.Kind == "hospital" && g.Rules.Hospital):
					score -= 210000
				case s.Kind == "lottery" && g.hasDraw():
					score += 20000
				}
				if b.Hazard == "audit" || b.Hazard == "pit" {
					score -= 210000
				}
				if b.Hazard == "cash" {
					score += 80000
				}
				if score > best {
					best, steps = score, d
				}
				if b.blocks(id) {
					break
				}
			}
			return Action{Type: "card", Card: "plan", Arg: steps}
		}
		for _, card := range p.Hand {
			switch card {
			case "bike", "car":
				if p.RideReady > g.Round {
					continue
				}
				return Action{Type: "card", Card: card}
			case "reverse":
				if p.Detour > 0 {
					return Action{Type: "card", Card: card, Arg: id}
				}
				// Turn a rival away from an imminent payday.
				for i, q := range g.Players {
					if i != id && !q.Out && q.Detour == 0 && q.Pos >= Loop-6 && q.Pos < Loop {
						return Action{Type: "card", Card: card, Arg: i}
					}
				}
			case "meet", "pit", "lower", "wreck":
				if j := g.botTarget(card); j >= 0 {
					return Action{Type: "card", Card: card, Arg: j}
				}
			}
		}
	}
	if g.Rules.Stocks && !g.Traded {
		for j, n := range p.Shares {
			if n > 0 && (p.Cash < 200000 || g.Prices[j] > History[j][len(History[j])-1]+100) {
				return Action{Type: "trade", Arg: j, Qty: -min(n, 50)}
			}
		}
		if p.Cash > 680000 && g.buyingPower(id) >= Lot*g.Prices[g.Hot] && left > 1 && (g.Round+p.Pos)%3 == 0 {
			return Action{Type: "trade", Arg: g.Hot, Qty: Lot}
		}
	}
	return Action{Type: "roll"}
}

// Compare eligible properties on the whole board instead of attacking the
// lowest numbered street every time. Only public board information is used.
func (g *Game) botTarget(card string) int {
	id, left := g.Current, g.Rounds-g.Round
	best, highest := -1, -1
	if card == "meet" || card == "pit" {
		if card == "pit" && !g.Rules.Hospital {
			return -1
		}
		for _, spot := range g.Players[id].nearbyRoad() {
			if !g.clearRoad(spot.pos) || card == "pit" && spot.offset > 0 {
				continue
			}
			score := 0
			if b := g.roadAt(spot.pos); card == "meet" && b != nil && b.Owner == id {
				score = b.Rent
			}
			for i, q := range g.Players {
				if i == id || q.Out {
					continue
				}
				for _, arrival := range q.nearbyRoad() {
					if arrival.offset > 0 && arrival.pos == spot.pos {
						score += (7 - arrival.offset) * 15000
					}
				}
			}
			if score > highest && (score > 0 || card == "pit") {
				highest, best = score, spot.pos
			}
		}
		return best
	}
	for j, b := range g.Plots {
		if !canonical(j) || b.Owner < 0 || b.Level < 1 {
			continue
		}
		own := b.Owner == id
		score := b.Rent
		if b.Building == "park" {
			score += b.Level * 35000
		}
		if b.Building == "gas" {
			score += b.Level * 12000
		}
		if card != "wreck" && card != "lower" || own || b.Due > 0 || (card == "wreck" && (left < 1 || b.Level < 2)) {
			continue
		}
		score += g.Players[b.Owner].Worth / 50
		if score > highest {
			highest, best = score, j
		}
	}
	return best
}

func (g *Game) localTitles(i int) int {
	sides := parkNeighbors[i]
	count := 0
	for j, p := range g.Plots {
		if p.Owner == g.Current && Sites[j].Kind == "small" && (Sites[j].Street == sides[0] || Sites[j].Street == sides[1]) {
			count++
		}
	}
	return count
}
