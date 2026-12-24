package game

// BotAction produces one ordinary action. Bots see no other hands and never
// roll, debit an account, or change a position outside the public rule path.
func (g *Game) BotAction() Action {
	id := g.Current
	p := &g.Players[id]
	accept, skip := Action{Type: "accept"}, Action{Type: "skip"}
	left := g.Rounds - g.Round
	reserve := 650 + id%3*350
	switch g.Phase {
	case "release":
		if p.Cash >= g.Cost && (p.Count >= 1 || left > 0 || p.Pos == Jail) {
			return accept
		}
		return skip
	case "lottery":
		return Action{Type: "accept", Arg: g.luckyNumber(p)}
	case "supply", "shop":
		if p.Cash < g.Cost+300 && g.Cost > 0 {
			return skip
		}
		best := -1
		for j, c := range g.Offered {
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
		return accept
	case "upgrade":
		if p.Cash-g.Cost < 300 && left > 1 {
			return skip
		}
		return accept
	case "buy":
		if p.Cash-g.Cost < reserve && left > 1 && p.Count >= 3 {
			return skip
		}
		if Sites[p.Pos].Kind == "large" {
			// Early parks, high-traffic fuel stops and high-rent hotels.
			accept.Arg = (id + g.Round + p.Pos) % 3
			if left >= 6 && p.Count < 2 {
				accept.Arg = 1
			}
			if left < 3 {
				accept.Arg = 0
			}
		}
		return accept
	case "roll":
	default:
		return skip
	}
	if !g.Used {
		for j, b := range g.Plots {
			if canonical(j) && b.Owner == id && b.Due > 0 && b.Level >= 2 && p.Cash > Sites[j].Price/2+450 && !p.has("guard") {
				return Action{Type: "defend", Arg: j}
			}
		}
		if p.has("build") {
			if idx := g.bestUpgrade(p, true); idx >= 0 {
				return Action{Type: "card", Card: "build", Arg: idx}
			}
		}
		if p.has("plan") && p.Pos < Loop {
			best, steps := -100000, 1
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
					score += 400
				case b.Owner >= 0:
					score -= b.Rent
				case s.Land() && b.Asking+reserve <= p.Cash:
					score += s.Base
					if s.Kind == "large" {
						score += 550
					}
					if s.Zone == g.Hot {
						score += 200
					}
				case s.Kind == "pay":
					score += 600
				case s.Kind == "supply":
					score += 380
				case s.Kind == "lottery":
					score += 200
				}
				if b.Hazard == "audit" || b.Hazard == "pit" {
					score -= 2100
				}
				if b.Hazard == "cash" {
					score += 800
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
				return Action{Type: "card", Card: card}
			case "reverse":
				if p.Pos > 5 && p.Pos < 22 {
					return Action{Type: "card", Card: card}
				}
			case "meet", "pit", "take", "lower", "wreck":
				for j, b := range g.Plots {
					if !canonical(j) || b.Owner < 0 || b.Level == 0 {
						continue
					}
					switch card {
					case "meet":
						if b.Owner != id || b.Meeting || b.Hazard != "" {
							continue
						}
					case "wreck", "lower":
						if b.Owner == id || b.Due > 0 || card == "wreck" && (left < 1 || b.Level < 2) {
							continue
						}
					case "pit":
						if Sites[j].Kind != "small" || b.Owner == id || b.Meeting || b.Hazard != "" {
							continue
						}
					case "take":
						if b.Due > 0 || b.Owner == id || b.Level != 1 || p.Cash < Sites[j].Price*3/2+3000 || left < 3 {
							continue
						}
					}
					return Action{Type: "card", Card: card, Arg: j}
				}
			}
		}
	}
	if g.Rules.Stocks && !g.Traded {
		for j, n := range p.Shares {
			if n > 0 && (p.Cash < 2000 || g.Prices[j] > History[j][len(History[j])-1]+20) {
				return Action{Type: "trade", Arg: j, Qty: -min(n, 50)}
			}
		}
		if p.Cash > 6800 && left > 1 && (g.Round+id)%3 == 0 {
			return Action{Type: "trade", Arg: g.Hot, Qty: Lot}
		}
	}
	if !g.Built && p.Cash > 4400 && g.Round > 1 && (g.Round+id)%2 == 0 {
		if idx := g.bestUpgrade(p, false); idx >= 0 {
			return Action{Type: "build", Arg: idx}
		}
	}
	if g.Rules.Lottery && !g.BoughtTicket && p.Cash > 2800 && (g.Round+id)%4 == 0 {
		return Action{Type: "ticket", Arg: g.luckyNumber(p)}
	}
	return Action{Type: "roll"}
}

func (g *Game) luckyNumber(p *Player) int {
	start := (g.Round*5 + g.Current*3 + p.Pos) % Numbers
	for j := 0; j < Numbers; j++ {
		n := (start+j)%Numbers + 1
		found := false
		for _, ticket := range p.Tickets {
			if n == ticket {
				found = true
				break
			}
		}
		if !found {
			return n
		}
	}
	return 1
}

func (g *Game) bestUpgrade(p *Player, free bool) int {
	idx, score := -1, -1
	for j, b := range g.Plots {
		if !g.canUpgrade(j) || (!free && p.Cash < Sites[j].Price/2+2000) {
			continue
		}
		w := b.Rent
		if b.Building == "park" {
			w += 650
		}
		if w > score {
			idx, score = j, w
		}
	}
	return idx
}
