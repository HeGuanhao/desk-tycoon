package game

// BotAction produces one ordinary action. Bots see no other hands and never
// roll, debit an account, or change a position outside the public rule path.
func (g *Game) BotAction() Action {
	id := g.Current
	p := &g.Players[id]
	accept, skip := Action{Type: "accept"}, Action{Type: "skip"}
	left := g.Rounds - g.Round
	reserve := g.botReserve()
	if g.canBridge(g.Phase, g.Cost) {
		return Action{Type: "card", Card: "steal"}
	}
	switch g.Phase {
	case "bail":
		if (g.Bail.AtStart || left > 0) && p.Cash >= g.Bail.Total+reserve/2 {
			return accept
		}
		return skip
	case "debt":
		return Action{Type: "sell", Arg: g.cheapestTitle(id)}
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
		return g.botShop(reserve)
	case "take":
		if !g.botAcquire(Sites[p.Pos].Anchor, reserve) {
			return skip
		}
		return Action{Type: "card", Card: "take", Arg: Sites[p.Pos].Anchor}
	case "upgrade":
		if p.Cash < g.Cost {
			return skip
		}
		if p.Cash-g.Cost < reserve && left > 1 {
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
			accept.Arg = g.botBuilding(Sites[p.Pos].Anchor)
		}
		return accept
	case "roll":
	default:
		return skip
	}
	if p.has("build") {
		if i := g.botUpgrade(reserve); i >= 0 {
			return Action{Type: "card", Card: "build", Arg: i}
		}
	}
	if a, ok := g.botTrade(reserve); ok {
		return a
	}
	if p.has("steal") && (p.Cash < 900_000 || len(p.Hand) >= HandLimit || left < 3) && g.nearestCash().Amount > 0 {
		return Action{Type: "card", Card: "steal"}
	}
	for j, b := range g.Plots {
		if canonical(j) && b.Owner == id && b.Due > 0 && b.Level >= 2 && p.Cash > g.site(j).Price/2+45000 && !p.has("guard") {
			return Action{Type: "defend", Arg: j}
		}
	}
	if p.has("clean") && g.botNeedsClean() {
		return Action{Type: "card", Card: "clean"}
	}
	// Re-evaluate the board after each use. Movement is always last.
	for _, card := range p.Hand {
		switch card {
		case "reverse":
			if p.Detour > 0 {
				return Action{Type: "card", Card: card, Arg: id}
			}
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
	if p.has("plan") {
		if steps := g.botSteps(reserve); steps > 0 {
			return Action{Type: "card", Card: "plan", Arg: steps}
		}
	}
	if !g.roadAt(next(p.Pos, p.direction())).blocks() {
		for _, card := range []string{"car", "bike"} {
			if p.has(card) {
				return Action{Type: "card", Card: card}
			}
		}
	}
	return Action{Type: "roll"}
}

func (p *Player) botReach() int {
	if p.has("car") {
		return 18
	}
	if p.has("bike") {
		return 12
	}
	return 6
}

// Save a sweep for a reachable hazard. An earlier gift or packet is worth
// picking up first. Do not spend the card just to erase rewards.
func (g *Game) botNeedsClean() bool {
	p := &g.Players[g.Current]
	reach := p.botReach()
	for _, t := range g.cleanTargets() {
		if t.Step > reach || t.Item == "bag" || t.Item == "cash" {
			return false
		}
		if t.Item == "meet" || t.Item == "pit" && !p.has("proof") {
			return true
		}
	}
	return false
}

// Evaluate reachable *physical* stops. No knowledge of future dice, hidden
// hands, or future random events. Never plan an impossible move past a barrier.
func (g *Game) botSteps(reserve int) int {
	id := g.Current
	p := &g.Players[id]
	dir := p.direction()
	pos := p.Pos
	best, worst, steps, travel := -1_000_000, 1_000_000, 0, 0
	for d := 1; d <= 6; d++ {
		pos = next(pos, dir)
		if pos == 0 {
			travel += crossingSalary(dir)
		}
		b := g.roadAt(pos)
		score := travel
		unsafe := false
		if b != nil {
			switch b.Hazard {
			case "cash":
				score += 80_000
			case "bag":
				score += 45_000
			case "pit", "audit":
				unsafe = true
			}
		}
		if pos < Loop {
			s := g.site(pos)
			switch {
			case (s.Kind == "hospital" && g.Rules.Hospital) || (s.Kind == "jail" && g.Rules.Jail):
				unsafe = true
			case s.Kind == "detour":
				score -= dir * 50_000
			case s.Kind == "pay":
				score += StopSalary - crossingSalary(dir)
			case s.Kind == "shop":
				score += 30_000 + min(12, p.Points)*6_000
			case s.Kind == "supply":
				score += 45_000
			case s.Kind == "lottery" && g.hasDraw():
				score += 15_000
			case s.Land() && b.Owner == id:
				if b.Level < s.Limit() && p.Cash+travel >= g.improvementCost(pos)+reserve {
					score += 36_000
				}
			case s.Land() && b.Owner < 0 && p.Cash+travel >= g.ask(pos)+reserve:
				score += s.Base + 25_000
			case b.Owner >= 0:
				if b.Building == "hotel" {
					score -= 2 * b.Rent
				}
				if b.Building == "gas" {
					score -= b.Rent + 3*FuelStep
				}
				if b.Building == "house" && !p.has("pass") {
					score -= b.Rent
				}
			}
		}
		if unsafe {
			if p.has("proof") {
				score -= 35_000
			} else {
				score -= 300_000
			}
		}
		if score > best {
			steps, best = d, score
		}
		worst = min(worst, score)
		if b.blocks() {
			break
		}
	}
	if best-worst < 20_000 && g.Round < g.Rounds {
		return 0
	}
	return steps
}

// Compare eligible properties on the whole board instead of attacking the
// lowest numbered street every time. Only public board information is used.
func (g *Game) botTarget(card string) int {
	id := g.Current
	best, highest := -1, -1
	if card == "meet" || card == "pit" {
		if card == "pit" && !g.Rules.Hospital {
			return -1
		}
		// Both traps work on the placer. Avoid our own next six steps.
		for _, spot := range g.Players[id].nearbyRoad() {
			if spot.offset > 0 || !g.clearRoad(spot.pos) {
				continue
			}
			reach := 0
			occupied := false
			for i, q := range g.Players {
				if i == id || q.Out {
					continue
				}
				if q.Pos == spot.pos {
					occupied = true
					break
				}
				if q.Wait > 0 || q.Stay != nil {
					continue
				}
				pos := q.Pos
				for d := 1; d <= 6; d++ {
					pos = next(pos, q.direction())
					if pos == spot.pos {
						reach += 7 - d
						break
					}
					if g.roadAt(pos).blocks() {
						break
					}
				}
			}
			if occupied {
				continue
			}
			score := reach * 15_000
			if card == "meet" && spot.pos < Loop {
				b, s := g.Plots[spot.pos], g.site(spot.pos)
				switch {
				case b.Owner == id:
					score += b.Rent
				case b.Owner >= 0:
					score -= b.Rent
				case s.Kind == "shop" || s.Kind == "supply" || s.Kind == "pay":
					score -= 45_000
				}
			}
			if score > highest && score > 0 {
				highest, best = score, spot.pos
			}
		}
		return best
	}
	if !g.Rules.Damage {
		return -1
	}
	for j, b := range g.Plots {
		if !canonical(j) || b.Owner < 0 || b.Level < 1 {
			continue
		}
		own := b.Owner == id
		score := b.Rent
		if b.Building == "park" {
			score += b.Level * 4_000
		}
		if b.Building == "hotel" {
			score *= 2
		}
		if b.Building == "lab" {
			score += b.Level * 14_000
		}
		if b.Building == "gas" {
			score += b.Level * 12000
		}
		if card != "wreck" && card != "lower" || own || b.Due > 0 {
			continue
		}
		score += g.Players[b.Owner].Worth / 100
		if card == "lower" && b.Level >= 2 {
			score += g.improvementCost(j)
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
