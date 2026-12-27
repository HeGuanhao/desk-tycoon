package game

import (
	"errors"
	"fmt"
	"strings"
)

const (
	JackpotBase  = 100_000
	SoldOutGift  = 50_000
	DrawInterval = 15
	TicketLimit  = 3
)

// Only sell when another scheduled draw is reachable in this game.
func (g *Game) hasDraw() bool {
	return g.Rules.Lottery && ((g.Round+DrawInterval-1)/DrawInterval)*DrawInterval <= g.Rounds
}

func TicketTotal(n int) int { return TicketPrice * n * (n + 1) / 2 }

// Availability is derived from the current issue's public receipts, including all the gift tickets.
func (g *Game) availableTickets() []int {
	var used [Numbers + 1]bool
	for _, p := range g.Players {
		for _, n := range p.Tickets {
			used[n] = true
		}
	}
	available := make([]int, 0, Numbers)
	for n := 1; n <= Numbers; n++ {
		if !used[n] {
			available = append(available, n)
		}
	}
	return available
}

func (g *Game) buyTickets(a Action) error {
	if !g.hasDraw() || g.Phase != "lottery" || g.Players[g.Current].Pos >= Loop || g.site(g.Players[g.Current].Pos).Kind != "lottery" {
		return errors.New("到达彩票站后才能购买")
	}
	picks := a.Picks
	if len(picks) == 0 && a.Arg != 0 {
		picks = []int{a.Arg}
	} else if a.Arg != 0 {
		return errors.New("请只提交一组号码")
	}
	if len(picks) < 1 || len(picks) > TicketLimit {
		return errors.New("一次请选择 1 到 3 注")
	}
	// Check the whole batch first. A stale, occupied or duplicate number
	// rejects the entire order without changing the ledger or the turn.
	var open [Numbers + 1]bool
	for _, n := range g.availableTickets() {
		open[n] = true
	}
	labels := make([]string, 0, len(picks))
	for _, n := range picks {
		if n < 1 || n > Numbers {
			return errors.New("号码范围是 01 到 99")
		}
		if !open[n] {
			return fmt.Errorf("%02d 号已被选择，请更换号码", n)
		}
		open[n] = false
		labels = append(labels, fmt.Sprintf("%02d", n))
	}
	p := &g.Players[g.Current]
	total := TicketTotal(len(picks))
	if total > p.Cash {
		return errors.New("现金不足，请减少注数")
	}
	p.Tickets = append(p.Tickets, picks...)
	g.Pot += total
	g.Stakes += total
	g.change(g.Current, -total, "彩票站购入 %d 注 · %s", len(picks), strings.Join(labels, "、"))
	return nil
}

func (g *Game) giftTicket() {
	if g.awardTicket(g.Current) != "" {
		r := &g.Log[len(g.Log)-1]
		r.Text = "路边赠票 · " + r.Text
	}
}

func (g *Game) awardTicket(who int) string {
	if !g.hasDraw() {
		return ""
	}
	available := g.availableTickets()
	if len(available) == 0 {
		g.change(who, SoldOutGift, "彩票已售罄，赠票折现")
		return "售罄折现 " + eventMoney(SoldOutGift)
	}
	n := available[g.rng.Intn(len(available))]
	p := &g.Players[who]
	p.Tickets = append(p.Tickets, n)
	g.notice(who, 0, "获赠彩票 %02d 号", n)
	return fmt.Sprintf("彩票 %02d 号", n)
}

func (g *Game) draw() {
	num := g.rng.Intn(Numbers) + 1
	g.LastDraw = num
	result := &DrawResult{Round: g.Round, Serial: g.Serial, Number: num, Pool: g.Pot, Guarantee: g.Guarantee, Stakes: g.Stakes}
	// At most ten receipts in a 150-period game. Store the settled pool,
	// before resetting or rolling it, so late readers see the same draw.
	defer func() { g.Draws = append(g.Draws, *result) }()
	g.DrawResult = result
	winner := -1
	for i := range g.Players {
		p := &g.Players[i]
		result.Seats = append(result.Seats, DrawSeat{Tickets: append([]int(nil), p.Tickets...), Out: p.Out})
		for _, n := range p.Tickets {
			if n == num && !p.Out {
				winner = i
			}
		}
	}
	if winner < 0 {
		g.Guarantee += JackpotBase
		g.Pot = g.Guarantee + g.Stakes
		if g.Round+DrawInterval <= g.Rounds {
			g.notice(-1, 0, "彩票开出 %02d 号，无人中奖。所有号码保留，保底加 10 万，下期奖池 %d", num, g.Pot).Topic = "draw"
		} else {
			g.notice(-1, 0, "彩票开出 %02d 号，本局最后一次开奖无人中奖", num).Topic = "draw"
		}
		return
	}
	result.Winners = 1
	result.Hits[winner] = 1
	g.change(winner, g.Pot, "彩票开出 %02d 号，独得全部奖金", num).Topic = "draw"
	for i := range g.Players {
		g.Players[i].Tickets = nil
	}
	g.Guarantee, g.Pot, g.Stakes = JackpotBase, JackpotBase, 0
}

func (d DrawResult) validSeats(count int) bool {
	if d.Seats == nil {
		return true // Receipts saved before per-seat ticket history.
	}
	if len(d.Seats) != count {
		return false
	}
	var seen [Numbers + 1]bool
	var hits [4]int
	winners := 0
	for id, seat := range d.Seats {
		for _, number := range seat.Tickets {
			if number < 1 || number > Numbers || seen[number] {
				return false
			}
			seen[number] = true
			if number == d.Number && !seat.Out {
				hits[id] = 1
				winners++
			}
		}
	}
	return d.Hits == hits && d.Winners == winners
}

// Older saves used a 12-number pool with repeated tickets and a 2,000
// minimum. Keep every original distinct number, reissue only duplicates
// and credit the original paid-in pot without double counting its minimum.
func (g *Game) restoreEconomy() bool {
	legacy := g.FinanceVersion == 0
	if g.FinanceVersion < 0 || g.FinanceVersion > 1 || g.Pot < 0 || g.Stakes < 0 || g.LastDraw < 0 || g.LastDraw > Numbers {
		return false
	}
	var claimed [Numbers + 1]bool
	var reissue [][2]int
	issued := 0
	for i, p := range g.Players {
		for j, n := range p.Tickets {
			issued++
			if issued > Numbers || n < 1 || n > Numbers || !g.Rules.Lottery {
				return false
			}
			if claimed[n] {
				if !legacy {
					return false
				}
				reissue = append(reissue, [2]int{i, j})
			}
			claimed[n] = true
		}
	}
	if legacy {
		for _, pair := range reissue {
			for n := 1; n <= Numbers; n++ {
				if !claimed[n] {
					claimed[n] = true
					g.Players[pair[0]].Tickets[pair[1]] = n
					g.notice(pair[0], 0, "旧版重复彩票已换为 %02d 号", n)
					break
				}
			}
		}
		for i := range g.Plots {
			b := &g.Plots[i]
			if !b.Placed && (b.Hazard == "audit" || b.Hazard == "pit" || Sites[i].Kind == "hospital" || Sites[i].Kind == "jail") {
				b.Hazard = ""
			}
		}
		g.Stakes = max(0, g.Pot-2000) * 100
		g.Pot = JackpotBase + g.Stakes
		g.Guarantee = JackpotBase
		// The old board used smaller units. Retain the same buying power,
		// cost basis and percentage holdings in unfinished games.
		for i := range g.Players {
			p := &g.Players[i]
			p.Cash *= 100
			p.RentEarned *= 100
			for j := range p.Shares {
				p.Shares[j] *= 10
				p.Basis[j] *= 100
			}
		}
		for j := range g.Prices {
			g.Prices[j] *= 10
			for i := range g.History[j] {
				g.History[j][i] *= 10
			}
		}
		for i := range g.Log {
			g.Log[i].Delta *= 100
		}
		if g.DrawResult != nil {
			g.DrawResult.Pool *= 100
		}
		if g.Phase != "shop" {
			g.Cost *= 100
		}
		g.FinanceVersion = 1
		g.notice(-1, 0, "沿用旧存档，现金和房产等额换算为新面额")
	}
	return g.Guarantee >= JackpotBase && g.Guarantee%JackpotBase == 0 && g.Guarantee <= JackpotBase*(1+g.Rounds/DrawInterval) && g.Stakes <= Numbers*TicketTotal(TicketLimit) && g.Pot == g.Guarantee+g.Stakes
}
