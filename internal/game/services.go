package game

import (
	"errors"
	"fmt"
)

const (
	WaitLimit = 3
	ParkRate  = 15
)

// A hotel stay averages two nights, fuel averages 3.5 units. Use small,
// fixed increments: a three-cell title already gets three chances per lap.
var hotelRates = [4]int{0, 76_000, 110_000, 150_000}
var fuelRates = [4]int{0, 45_000, 62_000, 80_000}

const FuelStep = 2_000

// Rates are fixed at check-in. Honour existing bookings after a tariff change.
func validNightlyRate(rate int) bool {
	switch rate {
	case hotelRates[1], hotelRates[2], hotelRates[3], 78_000, 86_000, 94_000, 68_000, 124_000, 182_000:
		return true
	}
	return false
}

// Walk in both directions. Each corner benefits the nearest named street
// on each side even if a shop or another large lot lies in between.
var parkNeighbors = func() map[int][2]string {
	result := make(map[int][2]string, len(corners))
	for center := range corners {
		sides := [2]string{}
		for j, d := range []int{-1, 1} {
			for step := 1; step < Loop; step++ {
				if street := Sites[(center+d*step+Loop)%Loop].Street; street != "" {
					sides[j] = street
					break
				}
			}
		}
		result[center] = sides
	}
	return result
}()

func (g *Game) parkBonus(i int) int {
	street := Sites[i].Street
	if street == "" {
		return 0
	}
	sum := 0
	for index, sides := range parkNeighbors {
		if sides[0] != street && sides[1] != street {
			continue
		}
		b := g.Plots[index]
		if b.Owner >= 0 && b.Building == "park" {
			sum += ParkRate * b.Level
		}
	}
	return sum
}

// Left counts missed actions. Older saves without Prepaid still bill nightly.
type HotelStay struct {
	Prepaid bool `json:"prepaid,omitempty"`
	Anchor  int  `json:"anchor"`
	Rate    int  `json:"rate"`
	Days    int  `json:"days"`
	Left    int  `json:"left"`
}

type ServiceReceipt struct {
	Passes int    `json:"passes,omitempty"`
	Serial int    `json:"serial"`
	Round  int    `json:"round"`
	Who    int    `json:"who"`
	Owner  int    `json:"owner"`
	Anchor int    `json:"anchor"`
	Kind   string `json:"kind"`
	Roll   int    `json:"roll"`
	Rate   int    `json:"rate"`
	Paid   int    `json:"paid"`
	Waived bool   `json:"waived"`
	Step   int    `json:"step,omitempty"`
}

func (g *Game) canSpin() bool {
	pos := g.Players[g.Current].Pos
	if pos < 0 || pos >= Loop || Sites[pos].Kind != "large" {
		return false
	}
	i := Sites[pos].Anchor
	b := g.Plots[i]
	return b.Owner >= 0 && b.Owner != g.Current && b.Level > 0 && (b.Building == "hotel" || b.Building == "gas") && g.rent(i) > 0
}

func (g *Game) resolveVisit() error {
	if !g.canSpin() {
		return errors.New("当前地块无需结算")
	}
	id := g.Current
	p := &g.Players[id]
	i := Sites[p.Pos].Anchor
	b := g.Plots[i]
	r := &ServiceReceipt{Serial: g.Serial, Round: g.Round, Who: id, Owner: b.Owner, Anchor: i, Kind: b.Building, Rate: g.rent(i)}
	g.Visit = r
	earned := g.Players[b.Owner].RentEarned
	if b.Building == "gas" {
		r.Roll = 1 + g.rng.Intn(6)
		r.Step = FuelStep
		g.charge(id, Debt{Kind: "gas", To: b.Owner, Amount: r.Rate + r.Step*r.Roll, Reason: fmt.Sprintf("%s加油费 · 基础费 %d + %d 点 × %d", Sites[i].Name, r.Rate, r.Roll, r.Step)})
	} else {
		r.Roll = 1 + g.rng.Intn(3)
		p.Stay = &HotelStay{Prepaid: true, Anchor: i, Rate: r.Rate, Days: r.Roll, Left: r.Roll}
		for r.Passes < r.Roll && p.remove("pass") {
			r.Passes++
			g.notice(id, 0, "使用免租卡，抵扣一天房费").usedCard("pass", b.Owner).Plot = i
			g.cardEffect(id, "pass", "抵扣一天房费，节省 %d", r.Rate)
		}
		r.Waived = r.Passes == r.Roll
		if !r.Waived {
			g.charge(id, Debt{Kind: "hotel", To: b.Owner, Amount: r.hotelBill(), Reason: fmt.Sprintf("%s宾馆房费 · 入住 %d 天，计费 %d 天", Sites[i].Name, r.Roll, r.Roll-r.Passes)})
		}
	}
	r.Paid = g.Players[b.Owner].RentEarned - earned
	return nil
}

func (r ServiceReceipt) hotelBill() int { return (r.Roll - r.Passes) * r.Rate }

func (g *Game) billNight(id, owner int, s HotelStay) bool {
	label := fmt.Sprintf("%s宾馆房费 · 第 %d/%d 天", Sites[s.Anchor].Name, s.Days-s.Left+1, s.Days)
	if g.Players[id].remove("pass") {
		g.notice(id, 0, "使用免租卡，免去%s", label).usedCard("pass", owner).Plot = s.Anchor
		g.cardEffect(id, "pass", "免去%s，节省 %d", label, s.Rate)
		return true
	}
	g.charge(id, Debt{Kind: "hotel", To: owner, Amount: s.Rate, Reason: label})
	return false
}

func (g *Game) hotelOpenFor(id int) bool {
	s := g.Players[id].Stay
	if s == nil {
		return false
	}
	b := g.Plots[s.Anchor]
	return b.Level > 0 && b.Owner >= 0 && b.Owner != id && b.Building == "hotel" && g.Players[b.Owner].Wait == 0
}

// StayStep is a presentation receipt, not another move. A single game
// action can advance several resting players before returning to a browser.
type StayStep struct {
	Who    int  `json:"who"`
	Round  int  `json:"round"`
	Anchor int  `json:"anchor"`
	Day    int  `json:"day"`
	Days   int  `json:"days"`
	Paid   int  `json:"paid,omitempty"`
	Waived bool `json:"waived,omitempty"`
	Early  bool `json:"early,omitempty"`
}

func (g *Game) recordStay(step StayStep) {
	if t := g.tracking; t != nil {
		t.stays = append(t.stays, step)
	}
}

func (g *Game) checkout(id int, reason string) {
	p := &g.Players[id]
	if s := p.Stay; s != nil {
		g.recordStay(StayStep{Who: id, Round: g.Round, Anchor: s.Anchor, Day: s.Days - s.Left, Days: s.Days, Early: true})
		p.Stay = nil
		g.notice(id, 0, "%s宾馆 · %s，提前退房，后续不再停留或付费", Sites[s.Anchor].Name, reason)
	}
}

// Do this when the title changes, not at the guest's next turn: a new
// hotel built on the very same site can never inherit the old booking.
func (g *Game) checkoutGuests(anchor int) {
	for id, p := range g.Players {
		if p.Stay != nil && p.Stay.Anchor == anchor {
			g.checkout(id, "原宾馆停止营业")
		}
	}
}

// No human input or timeout is required for a day with no available move.
// The host advances even when every remaining player is temporarily resting.
func (g *Game) restDay() bool {
	id := g.Current
	p := &g.Players[id]
	if p.Wait > 0 {
		p.Wait--
		label := "住院"
		if p.Status == "jail" {
			label = "服刑"
		}
		if p.Wait == 0 {
			p.Status, p.WaitSource = "", nil
			g.notice(id, 0, "%s结束，下次行动从支路出发，走 5 格回到主路", label)
		} else {
			g.notice(id, 0, "%s休息一天，剩余 %d 天", label, p.Wait)
		}
		return true
	}
	if p.Stay == nil {
		return false
	}
	s := p.Stay
	if !g.hotelOpenFor(id) {
		g.checkout(id, "宾馆停止收费")
		return false
	}
	s.Left--
	step := StayStep{Who: id, Round: g.Round, Anchor: s.Anchor, Day: s.Days - s.Left, Days: s.Days}
	if s.Left == 0 {
		p.Stay = nil
		g.notice(id, 0, "%s宾馆 · 停留 %d/%d 天，本次跳过行动，已结清，下次可掷骰", Sites[s.Anchor].Name, step.Day, s.Days)
	} else {
		g.notice(id, 0, "%s宾馆 · 停留 %d/%d 天，本次跳过行动，还需停留 %d 天", Sites[s.Anchor].Name, step.Day, s.Days, s.Left)
		if !s.Prepaid {
			owner := g.Plots[s.Anchor].Owner
			before := g.Players[owner].RentEarned
			step.Waived = g.billNight(id, owner, *s)
			if g.Debt != nil {
				g.Debt.Kind, g.Debt.Night = "stay", &step
				return true
			}
			step.Paid = g.Players[owner].RentEarned - before
		}
	}
	g.recordStay(step)
	return true
}
