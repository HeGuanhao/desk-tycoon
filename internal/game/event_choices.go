package game

import (
	"errors"
	"slices"
	"strings"
)

// Players on the road participate, regardless of who owns the houses.
// Use fixed catalog order to keep seeded games reproducible.
func (g *Game) busyStreets() []int {
	var ids []int
	for j, s := range Streets {
		for _, p := range g.Players {
			if !p.Out && p.Pos >= s.Start && p.Pos < s.Start+s.Size {
				ids = append(ids, j)
				break
			}
		}
	}
	return ids
}

func (g *Game) streetDetain(s Street, status string) {
	label, origin := "集中体检", "flu"
	if status == "jail" {
		label, origin = "专项稽查", "raid"
	}
	var names, exempt []string
	for id, p := range g.Players {
		if p.Out || p.Pos < s.Start || p.Pos >= s.Start+s.Size {
			continue
		}
		if g.detainFromEvent(id, status, s.Name+label, origin) {
			names = append(names, p.Name)
		} else {
			exempt = append(exempt, p.Name)
		}
	}
	if len(names) == 0 {
		g.bulletin("%s%s · %s 使用免处罚卡，全部放行", s.Name, label, strings.Join(exempt, "、"))
		return
	}
	where := "住院"
	if status == "jail" {
		where = "入狱"
	}
	note := ""
	if len(exempt) > 0 {
		note = " · " + strings.Join(exempt, "、") + " 用免处罚卡放行"
	}
	g.bulletin("%s%s · %s%s 3 天%s", s.Name, label, strings.Join(names, "、"), where, note)
}

func (g *Game) parkOptions(opponentsOnly bool) []int {
	var ids []int
	for i, b := range g.Plots {
		if canonical(i) && Sites[i].Kind == "large" && b.Owner >= 0 && b.Level > 0 && b.Building != "park" && (!opponentsOnly || b.Owner != g.Current) {
			ids = append(ids, i)
		}
	}
	return ids
}
func (g *Game) convertPark(i int) {
	b := &g.Plots[i]
	g.checkoutGuests(i)
	b.Building = "park"
	sides := parkNeighbors[i]
	g.bulletin("公园改造 · %s 的%s变为 %d 级公园，%s和%s住宅租金提高 %d%%", g.Players[b.Owner].Name, Sites[i].Name, b.Level, sides[0], sides[1], ParkRate*b.Level)
}

// A conversion choice identifies a single title and its new use. Send the
// allowed pairs to the UI; never trust its index or its display labels.
func (g *Game) conversionOptions() []int {
	var ids []int
	for i, b := range g.Plots {
		if !canonical(i) || Sites[i].Kind != "large" || b.Owner < 0 || b.Owner == g.Current || b.Level <= 0 || b.Due > 0 {
			continue
		}
		for j, target := range Buildings {
			if target.ID != b.Building {
				ids = append(ids, j*Loop+i)
			}
		}
	}
	return ids
}

func (g *Game) convertEstate(code int) {
	i, target := code%Loop, Buildings[code/Loop]
	b := &g.Plots[i]
	from := ""
	for _, old := range Buildings {
		if old.ID == b.Building {
			from = old.Name
		}
	}
	if g.shield(i, "大地改建") {
		g.bulletin("%s 的%s触发防拆盾，保留 %d 级%s", g.Players[b.Owner].Name, Sites[i].Name, b.Level, from)
		return
	}
	g.checkoutGuests(i)
	b.Building = target.ID
	g.bulletin("%s 将 %s 的%s由%s改建为 %d 级%s，产权不变", g.Players[g.Current].Name, g.Players[b.Owner].Name, Sites[i].Name, from, b.Level, target.Name)
}

func (g *Game) targetOptions() []int {
	if g.Choice == "convert" && g.Rules.Damage && g.Rules.StreetEvents {
		return g.conversionOptions()
	}
	if g.Choice == "park" && g.Rules.Damage && g.Rules.StreetEvents {
		return g.parkOptions(true)
	}
	if !(g.Choice == "jail" && g.Rules.Jail || g.Choice == "hospital" && g.Rules.Hospital) {
		return nil
	}
	var ids []int
	for id, p := range g.Players {
		if !p.Out && id != g.Current {
			ids = append(ids, id)
		}
	}
	return ids
}
func (g *Game) resolveTarget(i int) error {
	if !slices.Contains(g.targetOptions(), i) {
		return errors.New("请选择有效的对手或大地")
	}
	start := len(g.Log)
	other, protected := i, false
	if g.Choice == "convert" {
		old := g.Plots[i%Loop]
		other = old.Owner
		g.convertEstate(i)
		protected = g.Plots[i%Loop].Building == old.Building
	} else if g.Choice == "park" {
		other = g.Plots[i].Owner
		g.convertPark(i)
	} else {
		origin := "chooseHospital"
		if g.Choice == "jail" {
			origin = "chooseJail"
		}
		if g.detainFromEvent(i, g.Choice, g.Players[g.Current].Name+" 指定 "+g.Players[i].Name, origin) {
			label := "住院"
			if g.Choice == "jail" {
				label = "入狱"
			}
			g.bulletin("%s 指定 %s%s 3 天", g.Players[g.Current].Name, g.Players[i].Name, label)
		} else {
			protected = true
			g.bulletin("%s 使用免处罚卡，免去停留", g.Players[i].Name)
		}
	}
	if n := len(g.Events); n > 0 && g.Events[n-1].Pending && g.Events[n-1].Serial == g.Serial {
		r := g.eventRecord(g.Events[n-1].ID, start)
		r.include(other)
		if g.Choice == "convert" || g.Choice == "park" {
			r.Plot = i % Loop
		}
	}
	g.completeEvent(other, protected)
	return nil
}
