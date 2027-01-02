package game

import "slices"

// Leave cash for reachable properties before chaining upgrades or trading.
// Use the same one-way exits and roadblocks as the actual movement.
func (g *Game) botReserve() int {
	p := &g.Players[g.Current]
	if g.Round == g.Rounds {
		return 0
	}
	reserve := 160_000
	pos, dir := p.Pos, p.direction()
	reach := 6
	if g.Phase == "roll" {
		reach = p.botReach()
	}
	for step := 1; step <= reach; step++ {
		pos = next(pos, dir)
		if pos < Loop {
			i := Sites[pos].Anchor
			b := g.Plots[i]
			if g.Phase == "roll" && b.Owner < 0 && Sites[i].Land() {
				reserve = max(reserve, g.ask(i))
			}
			if b.Owner >= 0 && b.Owner != g.Current && b.Building == "hotel" {
				reserve = max(reserve, 2*b.Rent)
			}
		}
		if g.roadAt(pos).blocks() {
			break
		}
	}
	return reserve
}

// A trade may accompany a card. Read only published prices and our own
// remaining cost basis (including partial sales), never a future quote.
func (g *Game) botTrade(reserve int) (Action, bool) {
	id := g.Current
	p := &g.Players[id]
	if !g.Rules.Stocks {
		return Action{}, false
	}
	sell, urgency := -1, 0
	for j, n := range p.Shares {
		if g.TradedStocks[j] || n < Lot {
			continue
		}
		value := n * g.Prices[j]
		gain := value - p.Basis[j]
		score := 0
		switch {
		case p.Cash < reserve+150_000:
			score = 1_000_000 + gain
		case gain*100 <= -p.Basis[j]*6:
			score = -gain * 2
		case gain*100 >= p.Basis[j]*7:
			score = gain
		}
		if score > urgency {
			sell, urgency = j, score
		}
	}
	if sell >= 0 {
		return Action{Type: "trade", Arg: sell, Qty: -min(MaxOrder, p.Shares[sell])}, true
	}
	// Keep stocks as a secondary investment. Diversify in small tranches
	// instead of buying the hot district at any price.
	if g.Round+3 >= g.Rounds || (g.Round+id)%3 != 0 {
		return Action{}, false
	}
	budget := min(g.buyingPower(id), p.Cash-reserve-650_000)
	best, score := -1, -1
	for j, price := range g.Prices {
		if g.TradedStocks[j] || budget < Lot*price || price <= 0 || p.Shares[j]*price >= p.Worth/35 {
			continue
		}
		h := g.History[j]
		if len(h) < 2 {
			continue
		}
		mean := 0
		n := min(len(h), 6)
		for _, v := range h[len(h)-n:] {
			mean += v
		}
		mean /= n
		// Avoid chasing a spike or repeatedly buying a falling position.
		if price*100 > mean*103 || (p.Shares[j] > 0 && p.Shares[j]*price*100 < p.Basis[j]*97) {
			continue
		}
		value := 100 + (mean-price)*100/max(1, price) - p.Shares[j]/Lot
		if value > score {
			best, score = j, value
		}
	}
	if best < 0 {
		return Action{}, false
	}
	return Action{Type: "trade", Arg: best, Qty: min(2, budget/(Lot*g.Prices[best])) * Lot}, true
}

// Estimate the next floor's marginal return per unit of capital. A hotel
// charges two nights on average, while a gas station also issues vehicle cards.
func (g *Game) botUpgrade(reserve int) int {
	id := g.Current
	p := &g.Players[id]
	best, score := -1, 0
	for i, b := range g.Plots {
		if !canonical(i) || b.Owner != id || b.Level < 1 || b.Due != 0 || b.Level >= Sites[i].Limit() {
			continue
		}
		cost := g.improvementCost(i)
		if p.Cash-cost < reserve {
			continue
		}
		level := b.Level + 1
		var delta int
		switch b.Building {
		case "house":
			rent := g.houseAtLevel(i, g.parkBonus(i), level)
			delta = rent - b.Rent
		case "hotel":
			delta = 6 * (hotelRates[level] - hotelRates[b.Level])
		case "gas":
			delta = 3 * (fuelRates[level] - fuelRates[b.Level])
			if g.nextDeliveryUseful() && len(p.Garage) == 0 {
				delta += 24_000
			}
		case "lab":
			if g.nextDeliveryUseful() && p.Points < 15 {
				delta = 30_000
			}
		case "park":
			delta = g.localTitles(i) * 3_000
		}
		value := delta * 10_000 / max(1, cost)
		if value > score {
			best, score = i, value
		}
	}
	return best
}
func (g *Game) nextDeliveryUseful() bool {
	return (g.Round+MayorInterval-1)/MayorInterval*MayorInterval < g.Rounds
}

// Travel, research and park builds need time and a complementary portfolio.
// The hotel remains the default when no other project has a use.
func (g *Game) botBuilding(i int) int {
	p := &g.Players[g.Current]
	counts := map[string]int{}
	for j, b := range g.Plots {
		if canonical(j) && b.Owner == g.Current && Sites[j].Kind == "large" {
			counts[b.Building]++
		}
	}
	switch {
	case g.Rounds-g.Round >= 12 && counts["park"] == 0 && g.localTitles(i) >= 4:
		return 1
	case !g.nextDeliveryUseful():
		return 0
	case counts["lab"] == 0 && p.Points < 6 && g.Rounds-g.Round >= 18 && len(p.Hand) < HandLimit:
		return 3
	case counts["gas"] == 0 && !p.has("bike") && !p.has("car") && len(p.Garage) == 0 && g.Rounds-g.Round >= 10:
		return 2
	default:
		return 0
	}
}

// Value the current hand rather than always buying the same highest-ranked
// card. A free supply stop still grants exactly one. The paid basket uses
// the same slot surcharge and capacity rules as checkoutShop.
func (g *Game) botShop(reserve int) Action {
	p := &g.Players[g.Current]
	limit := min(ShopLimit-len(g.ShopBought), HandLimit-len(p.Hand))
	if g.Phase == "supply" {
		limit = min(limit, 1)
	}
	if limit <= 0 {
		return Action{Type: "skip"}
	}
	value := map[string]int{
		"plan": 85, "pass": 65, "proof": 52, "bail": 50, "clean": 18, "build": 24, "meet": 44, "pit": 44,
		"bike": 49, "car": 53, "reverse": 34, "guard": 18, "take": 25, "lower": 29, "wreck": 22, "steal": 40, "bodyguard": 42,
	}
	if p.Cash < 900_000 {
		value["steal"] += 62
	}
	if p.Detour > 0 {
		value["reverse"] += 60
	}
	if p.Cash > reserve+350_000 {
		value["take"] += 30
	}
	// Theft scales with the number of titles the target owns.
	value["bodyguard"] += 3 * min(p.Count, 15)
	if p.Count >= 3 {
		value["guard"] += 37
	}
	if g.botUpgrade(reserve) >= 0 {
		value["build"] += 44
	}
	if p.has("bike") || p.has("car") || len(p.Garage) > 0 {
		value["bike"] -= 30
		value["car"] -= 30
	}
	for _, spot := range p.nearbyRoad() {
		if spot.offset <= 0 || spot.pos >= Loop {
			continue
		}
		s, b := g.site(spot.pos), g.Plots[spot.pos]
		if s.Kind == "jail" && g.Rules.Jail || s.Kind == "hospital" && g.Rules.Hospital || b.Hazard == "pit" {
			value["proof"] += 36
		}
		if b.Owner >= 0 && b.Owner != g.Current {
			if b.Building == "hotel" || b.Building == "house" {
				value["pass"] += 20
			}
			if b.Building != "park" && p.Cash > reserve+g.takeoverCost(s.Anchor) {
				value["take"] += 22
			}
		}
	}
	if g.botNeedsClean() {
		value["clean"] += 70
	}
	if g.botTarget("meet") >= 0 {
		value["meet"] += 28
	}
	if g.botTarget("pit") >= 0 {
		value["pit"] += 22
	}
	if j := g.botTarget("wreck"); j >= 0 {
		value["lower"] += 32
		if Sites[j].Kind == "large" || g.Plots[j].Level >= 3 {
			value["wreck"] += 52
		}
	}
	a := Action{Type: "accept"}
	budget := p.Points
	for slot := 0; slot < limit; slot++ {
		best, score := -1, 0
		for j, k := range g.Offered {
			cost := PointPrices[k] + len(g.ShopBought) + slot
			if g.Phase == "shop" && cost > budget {
				continue
			}
			if slices.Contains(g.ShopBought, k) || slices.ContainsFunc(a.Picks, func(pick int) bool { return g.Offered[pick] == k }) {
				continue
			}
			// Deterministic tie breaking gives different seats different
			// preferences without consuming a random dice or event draw.
			v := value[k] + (g.Round*7+j*13+g.Current*5)%23
			if p.has(k) {
				v /= 3
			}
			if g.Phase == "shop" && budget < 10 {
				v -= cost * 3
			}
			if v > score {
				best, score = j, v
			}
		}
		if best < 0 {
			break
		}
		if slot == 0 {
			a.Arg = best
		}
		if g.Phase == "supply" {
			return a
		}
		a.Picks = append(a.Picks, best)
		budget -= PointPrices[g.Offered[best]] + len(g.ShopBought) + slot
	}
	if len(a.Picks) == 0 {
		return Action{Type: "skip"}
	}
	return a
}

// The original owner receives the whole transfer price. Pay a premium
// only when collecting rent, avoiding a stay or joining a street can cover
// it. Do not repeatedly buy back the most recently traded ordinary house.
func (g *Game) botAcquire(i, reserve int) bool {
	p := &g.Players[g.Current]
	left := g.Rounds - g.Round
	if left < 3 || p.Cash-g.Cost < max(reserve, 250_000) {
		return false
	}
	b := g.Plots[i]
	switch b.Building {
	case "hotel", "gas":
		return true
	case "lab":
		return g.nextDeliveryUseful() && p.Points < 8 && left >= 12
	case "house":
		for j, s := range Sites {
			if s.Street == Sites[i].Street && g.Plots[j].Owner == g.Current {
				return true
			}
		}
		if b.Level < 3 && g.streetBonus(i) < 40 {
			return false
		}
		base := g.site(i).Price
		premium := max(takeoverLand(base)-base, g.Cost-g.value(i))
		visits := left * (g.activeCount() - 1)
		return b.Rent*(Loop+visits) > premium*Loop
	}
	return false
}
