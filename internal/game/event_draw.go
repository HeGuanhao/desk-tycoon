package game

import "slices"

// Targets are computed once, in board/seat order. Never sample a map, or count
// the side cells of a large property as additional buildings.
type eventTargets struct {
	people, opponents, patients, inmates, guests                     []int
	plots, tallest, owners, homes, large, vacant, due, mines, blocks []int
	titles                                                           [4][]int
	streets, residential, unsold                                     []int
	missing, copyable                                                []string
	types                                                            map[string]int
	ownedSmall, high, sameStreet                                     int
	renovation, sold                                                 bool
}

func (g *Game) eventTargets() eventTargets {
	t := eventTargets{types: make(map[string]int), streets: g.busyStreets()}
	for i, p := range g.Players {
		if p.Out {
			continue
		}
		t.people = append(t.people, i)
		if i == g.Current {
			continue
		}
		t.opponents = append(t.opponents, i)
		switch p.Status {
		case "hospital":
			t.patients = append(t.patients, i)
		case "jail":
			t.inmates = append(t.inmates, i)
		}
		if s := p.Stay; s != nil && s.Left > 1 {
			b := g.Plots[s.Anchor]
			if b.Owner >= 0 && b.Owner != g.Current && b.Owner != i && b.Level > 0 && b.Building == "hotel" && g.rent(s.Anchor) > 0 {
				t.guests = append(t.guests, i)
			}
		}
	}
	var highest int
	for i := 0; i < Jail+5; i++ {
		b := g.roadAt(i)
		if b.blocks(g.Current) {
			t.blocks = append(t.blocks, i)
		}
		if b != nil && b.Hazard == "pit" {
			t.mines = append(t.mines, i)
		}
	}
	for i, b := range g.Plots {
		if !canonical(i) || b.Owner < 0 || g.Players[b.Owner].Out {
			continue
		}
		s := Sites[i]
		if b.Owner == g.Current {
			if s.Kind == "small" {
				t.ownedSmall++
			}
			if b.Due > 0 {
				t.due = append(t.due, i)
			}
			if b.Level == 0 {
				t.vacant = append(t.vacant, i)
			} else {
				t.high = max(t.high, b.Level)
				t.types[b.Building]++
				if b.Due == 0 && b.Level < s.Limit() {
					if s.Kind == "small" {
						t.homes = append(t.homes, i)
					} else {
						t.large = append(t.large, i)
					}
				}
			}
		}
		if b.Level == 0 {
			continue
		}
		t.plots = append(t.plots, i)
		if b.Level > highest {
			t.tallest = nil
			highest = b.Level
		}
		if b.Level == highest {
			t.tallest = append(t.tallest, i)
		}
		if b.Due != 0 {
			continue
		}
		if b.Level < s.Limit() {
			t.renovation = true
		}
		if len(t.titles[b.Owner]) == 0 {
			t.owners = append(t.owners, b.Owner)
		}
		t.titles[b.Owner] = append(t.titles[b.Owner], i)
	}
	for index, s := range Streets {
		var built, open bool
		count := 0
		for i := s.Start; i < s.Start+s.Size; i++ {
			b := g.Plots[i]
			built = built || b.Level > 0
			open = open || b.Owner < 0
			if b.Owner == g.Current {
				count++
			}
		}
		t.sameStreet = max(t.sameStreet, count)
		if built {
			t.residential = append(t.residential, index)
		}
		if open {
			t.unsold = append(t.unsold, index)
		} else {
			t.sold = true
		}
	}
	p := &g.Players[g.Current]
	for _, id := range g.cards() {
		if id == "wreck" && g.Round >= g.Rounds {
			continue
		}
		if p.has(id) {
			t.copyable = append(t.copyable, id)
		} else {
			t.missing = append(t.missing, id)
		}
	}
	return t
}

// Walk the shorter arc of the main loop. A player on a branch has to walk
// the remaining branch steps to its junction first. A shared space costs zero.
func distanceToStop(from, to int) int {
	extra := 0
	if to >= Jail {
		extra, to = Jail+5-to, JailExit
	} else if to >= Hospital {
		extra, to = Hospital+5-to, HospitalExit
	}
	d := (to - from + Loop) % Loop
	return min(d, Loop-d) + extra
}

func (g *Game) pickEventTarget(ids []int) int { return ids[g.rng.Intn(len(ids))] }

func (g *Game) closest(ids []int, players bool) (int, int) {
	best := Loop
	var tied []int
	for _, id := range ids {
		pos := id
		if players {
			pos = g.Players[id].Pos
		}
		d := distanceToStop(g.Players[g.Current].Pos, pos)
		if d < best {
			best, tied = d, nil
		}
		if d == best {
			tied = append(tied, id)
		}
	}
	return g.pickEventTarget(tied), best
}

func (g *Game) canDraw(id string, t *eventTargets) bool {
	p := g.Players[g.Current]
	r := g.Rules
	switch id {
	case "overhaul":
		return r.StreetEvents && r.Damage && len(t.residential) > 0
	case "wind", "fire", "quake":
		return r.Damage && len(t.plots) > 0
	case "swap":
		return len(t.owners) > 1
	case "price":
		return r.StreetEvents && len(t.unsold) > 0
	case "green", "choosePark":
		return r.StreetEvents && r.Damage && len(g.parkOptions(id == "choosePark")) > 0
	case "renovate":
		return t.renovation
	case "ill", "checkup", "pit", "scout":
		return r.Hospital
	case "jail", "audit":
		return r.Jail
	case "chooseHospital", "nearestHospital":
		return r.Hospital && len(t.opponents) > 0
	case "chooseJail", "nearestJail":
		return r.Jail && len(t.opponents) > 0
	case "flu":
		return r.Hospital && r.StreetEvents && len(t.streets) > 0
	case "raid":
		return r.Jail && r.StreetEvents && len(t.streets) > 0
	case "news", "downturn":
		return r.Stocks && len(g.newsCandidates()) > 0
	case "free", "moon":
		return g.hasDraw()
	case "carnival":
		return g.hasDraw() && len(t.opponents) > 0
	case "wish":
		return len(t.opponents) > 0
	case "guard", "lower", "contractor", "security", "defense", "mermaid":
		return r.Damage
	case "wreck", "bulldozer":
		return r.Damage && g.Round < g.Rounds
	case "proof":
		return r.Jail || r.Hospital
	case "soldOut":
		return t.sold
	case "raiseHome", "panda":
		return len(t.homes) > 0
	case "raiseLarge":
		return len(t.large) > 0
	case "rebuild", "vacancy":
		return len(t.vacant) > 0
	case "express":
		return p.RideReady > g.Round+1 && g.Round < g.Rounds
	case "repeal":
		return r.Damage && len(t.due) > 0
	case "defuse":
		return r.Hospital && len(t.mines) > 0
	case "backOnTrack":
		return p.Detour > 0
	case "sanctuary":
		return r.Hospital && len(t.patients) > 0
	case "lawyer":
		return r.Jail && len(t.inmates) > 0
	case "bellhop":
		return len(t.guests) > 0
	case "cleanup":
		return len(t.blocks) > 0
	case "peace":
		return p.Cash < 300000
	case "mural":
		return t.types["house"] > 0
	case "penthouse":
		return t.high > 0
	case "roomService":
		return t.types["hotel"] > 0
	case "picnic":
		return t.types["park"] > 0
	case "fuelPerk":
		return t.types["gas"] > 0
	case "neighbors":
		return t.sameStreet >= 2
	case "rentAward":
		return p.RentEarned > 0
	case "skyline":
		return len(t.types) >= 2
	case "cat":
		return len(t.missing) > 0
	case "magician":
		return len(t.copyable) > 0 && len(p.Hand) < HandLimit
	case "dinosaur":
		return t.ownedSmall > 0
	default:
		return true
	}
}

// Prefer building and rescue stories when they have a valid target. Weights
// apply only within the chosen deck, never across good and mixed outcomes.
func eventWeight(id string) int {
	switch id {
	case "raiseHome", "raiseLarge", "rebuild", "repeal", "defuse":
		return 6
	case "news", "downturn", "overhaul", "fire", "renovate", "swap", "nearestHospital", "nearestJail", "panda", "express", "bellhop", "backOnTrack", "sanctuary", "lawyer", "cleanup":
		return 3
	default:
		return 1
	}
}

func (g *Game) event() {
	t := g.eventTargets()
	// A twist is possible on at most one in four draws. Also guarantee
	// that no sliding window of four actual draws contains two twists.
	good := g.rng.Intn(4) != 0 || slices.ContainsFunc(g.Events[max(0, len(g.Events)-3):], func(e EventReport) bool { return !eventByID[e.ID].Good })
	pool := make([]string, 0, len(EventBook))
	for _, e := range EventBook {
		if e.Good != good || e.ID == g.LastEvent || !g.canDraw(e.ID, &t) {
			continue
		}
		for n := eventWeight(e.ID); n > 0; n-- {
			pool = append(pool, e.ID)
		}
	}
	// Both decks contain several unconditional events even with no options on.
	g.resolveEvent(pool[g.rng.Intn(len(pool))], &t)
}
