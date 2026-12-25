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
			if g.Choice == "park" {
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
			if g.Phase == "shop" && p.Points < itemPrice(c, true) {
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
	case "upgrade":
		if p.Cash-g.Cost < 30000 && left > 1 {
			return skip
		}
		return accept
	case "buy":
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
	if !g.Shopped && len(p.Hand) < 3 && p.Points >= 6 && left > 0 {
		// Buy only when it fits the same budget and cooldown as a human.
		for _, k := range []string{"build", "pass", "car", "plan", "bike"} {
			if p.has(k) || p.Points < itemPrice(k, false) || k == "build" && g.bestUpgrade(p, true) < 0 || RideRest[k] > 0 && p.RideReady > g.Round {
				continue
			}
			return Action{Type: "shop", Card: k}
		}
	}
	if !g.Used {
		for j, b := range g.Plots {
			if canonical(j) && b.Owner == id && b.Due > 0 && b.Level >= 2 && p.Cash > Sites[j].Price/2+45000 && !p.has("guard") {
				return Action{Type: "defend", Arg: j}
			}
		}
		if p.has("build") {
			if idx := g.bestUpgrade(p, true); idx >= 0 {
				return Action{Type: "card", Card: "build", Arg: idx}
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
				b, s := g.Plots[pos], Sites[pos]
				score := 0
				if pos <= p.Pos && direction > 0 {
					score += Salary
				}
				switch {
				case b.Owner == id:
					score += 40000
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
				case s.Kind == "pay":
					score += 60000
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
				if b.Meeting && b.Owner != id {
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
				if p.Pos > 5 && p.Pos < 22 {
					return Action{Type: "card", Card: card}
				}
			case "meet", "pit", "take", "lower", "wreck":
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
	if !g.Built && p.Cash > 440000 && g.Round > 1 && (g.Round+p.Pos)%2 == 0 {
		if idx := g.bestUpgrade(p, false); idx >= 0 {
			return Action{Type: "build", Arg: idx}
		}
	}

	return Action{Type: "roll"}
}

func (g *Game) bestUpgrade(p *Player, free bool) int {
	idx, score := -1, -1
	for j, b := range g.Plots {
		if !g.canUpgrade(j) || (!free && p.Cash < Sites[j].Price/2+200000) {
			continue
		}
		w := b.Rent
		if b.Building == "park" {
			w += g.localTitles(j) * 35000
		}
		if w > score {
			idx, score = j, w
		}
	}
	return idx
}

// Compare eligible properties on the whole board instead of attacking the
// lowest numbered street every time. Only public board information is used.
func (g *Game) botTarget(card string) int {
	id, left := g.Current, g.Rounds-g.Round
	best, highest := -1, -1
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
		switch card {
		case "meet":
			if !own || b.Meeting || b.Hazard != "" {
				continue
			}
		case "pit":
			if own || Sites[j].Kind != "small" || b.Meeting || b.Hazard != "" {
				continue
			}
		case "wreck", "lower":
			if own || b.Due > 0 || (card == "wreck" && (left < 1 || b.Level < 2)) {
				continue
			}
			score += g.Players[b.Owner].Worth / 50
		case "take":
			if own || b.Due > 0 || b.Level != 1 || g.Players[id].Cash < Sites[j].Price*3/2+300000 || left < 3 {
				continue
			}
			if street := Sites[j].Street; street != "" {
				for k, q := range g.Plots {
					if q.Owner == id && Sites[k].Street == street {
						score += 35000
					}
				}
			}
		default:
			continue
		}
		if card == "meet" || card == "pit" {
			for i, q := range g.Players {
				if i == id || q.Out || q.Pos >= Loop {
					continue
				}
				d := (j - q.Pos + Loop) % Loop
				if q.Detour > 0 {
					d = (Loop - d) % Loop
				}
				if d >= 1 && d <= 12 {
					score += (13 - d) * 8500
				}
			}
		}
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
