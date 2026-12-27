package game

import (
	"errors"
	"fmt"
)

// Preview and settlement use the same rule. A tied distance goes to the
// lowest seat number, so opening a dialog never advances the random stream.
type TheftOffer struct {
	Who      int `json:"who"`
	Distance int `json:"distance"`
	Amount   int `json:"amount"`
}

func (g *Game) nearestCash() TheftOffer {
	best := TheftOffer{Who: -1, Distance: Loop}
	from := g.Players[g.Current].Pos
	for i, p := range g.Players {
		if i == g.Current || p.Out {
			continue
		}
		if d := distanceToStop(from, p.Pos); d < best.Distance {
			best.Who, best.Distance = i, d
		}
	}
	if best.Who >= 0 {
		n := 0
		for i, b := range g.Plots {
			if canonical(i) && b.Owner == best.Who {
				n++
			}
		}
		best.Amount = min(g.Players[best.Who].Cash, 50_000+10_000*n, 200_000)
	}
	return best
}

// Offer a bridge only when the cards in hand can cover the shortfall.
// The nearest player's available cash caps the entire sequence.
func (g *Game) canBridge(phase string, cost int) bool {
	p := &g.Players[g.Current]
	if (phase != "buy" && phase != "upgrade") || p.Cash >= cost {
		return false
	}
	count := 0
	for _, card := range p.Hand {
		if card == "steal" {
			count++
		}
	}
	if count == 0 {
		return false
	}
	offer := g.nearestCash()
	return offer.Who >= 0 && min(count*offer.Amount, g.Players[offer.Who].Cash) >= cost-p.Cash
}

// A cash transfer never sells assets, triggers bankruptcy or counts as rent.
func (g *Game) transferCash(offer TheftOffer, id string) string {
	who, other := g.Current, offer.Who
	me, target := g.Players[who].Name, g.Players[other].Name
	if id == "steal" {
		// Exactly two ledger entries. Each side can see both names and
		// the actual transfer, including when the victim ran out of cash.
		g.change(other, -offer.Amount, "被 %s 用偷窃卡偷走现金", me).usedCard("steal")
		g.change(who, offer.Amount, "使用偷窃卡，从 %s 处偷得现金", target).usedCard("steal")
	} else {
		source := eventByID[id].Title
		g.change(other, -offer.Amount, "%s · 被%s偷走现金", source, me)
		g.change(who, offer.Amount, "%s · 从%s处偷得现金", source, target)
	}
	return fmt.Sprintf("%s 从最近的 %s 处偷得 %s", me, target, eventMoney(offer.Amount))
}

func (g *Game) useSteal(arg int) error {
	p := &g.Players[g.Current]
	if arg != 0 || !p.has("steal") || (g.Phase != "roll" && !g.canBridge(g.Phase, g.Cost)) {
		return errors.New("只能在掷骰前或买地、升级差钱时使用偷窃卡，目标自动选择")
	}
	offer := g.nearestCash()
	if offer.Amount <= 0 {
		return errors.New("最近的对手没有现金，偷窃卡已保留")
	}
	p.remove("steal")
	g.Used = true
	if g.tracking != nil {
		g.tracking.arg = offer.Who
	}
	result := g.transferCash(offer, "steal")
	g.cardEffect(g.Current, "steal", "%s", result)
	return nil
}
