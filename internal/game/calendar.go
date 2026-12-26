package game

// Only settled reports go to clients. The next issue and the opening
// balances stay in the private room checkpoint, never in a shared snapshot.
const MonthLength = 30
const encouragement = 50_000

var BulletinMS = map[string]int{"mayor": 3000, "draw": 6000, "city": 4000, "month": 7200}

type Calendar struct {
	Due      int             `json:"due,omitempty"`
	Tile     int             `json:"tile,omitempty"`
	From     int             `json:"from"`
	Partial  bool            `json:"partial,omitempty"`
	Accounts [4]MonthAccount `json:"accounts"`
}

type MonthAccount struct {
	Cash  int `json:"cash"`
	Worth int `json:"worth"`
	Rent  int `json:"rent"`
	Small int `json:"small"`
	Large int `json:"large"`
}

type MonthRow struct {
	Bonus  int  `json:"bonus,omitempty"`
	Who    int  `json:"who"`
	Worth  int  `json:"worth"`
	Profit int  `json:"profit"`
	Cash   int  `json:"cash"`
	Delta  int  `json:"delta"`
	Rent   int  `json:"rent"`
	Small  int  `json:"small"`
	Large  int  `json:"large"`
	Out    bool `json:"out,omitempty"`
}

type MonthlyReport struct {
	MayorCash int          `json:"mayorCash,omitempty"`
	Output    []Production `json:"output,omitempty"`
	Serial    int          `json:"serial"`
	Round     int          `json:"round"`
	From      int          `json:"from"`
	Partial   bool         `json:"partial,omitempty"`
	Rows      []MonthRow   `json:"rows"` // frozen in the room's ordinary ranking order
}

func (g *Game) openMonth(first int) {
	g.clock.From, g.clock.Partial = first, false
	for i, p := range g.Players {
		g.clock.Accounts[i] = MonthAccount{Cash: p.Cash, Worth: p.Worth, Rent: p.RentEarned}
	}
}

func (g *Game) recordPurchase(id int, large bool) {
	if large {
		g.clock.Accounts[id].Large++
	} else {
		g.clock.Accounts[id].Small++
	}
}

// Freeze performance before paying encouragement. A receipt is read-only.
// Count purchases as they occur so a later demolition or sale cannot erase one.
func (g *Game) closeMonth() {
	if n := len(g.Months); n > 0 && g.Months[n-1].Round >= g.Round {
		return
	}
	g.revalue()
	report := MonthlyReport{Serial: g.Serial, Round: g.Round, From: g.clock.From, Partial: g.clock.Partial}
	for _, effect := range g.Effects {
		if effect.Card == "mayor" && effect.Round == g.Round {
			report.Output = effect.Output
			report.MayorCash = effect.MayorCash
		}
	}
	for _, id := range g.Ranking {
		p, a := g.Players[id], g.clock.Accounts[id]
		report.Rows = append(report.Rows, MonthRow{Who: id, Worth: p.Worth, Profit: p.Worth - a.Worth, Cash: p.Cash, Delta: p.Cash - a.Cash, Rent: p.RentEarned - a.Rent, Small: a.Small, Large: a.Large, Out: p.Out})
	}
	// Split a single award among tied active players. All tied means
	// there is no last place. Elimination does not qualify for a payout.
	n := g.activeCount()
	if n > 1 && report.Rows[0].Worth > report.Rows[n-1].Worth {
		first := n - 1
		for first > 0 && report.Rows[first-1].Worth == report.Rows[n-1].Worth {
			first--
		}
		for j := first; j < n; j++ {
			row := &report.Rows[j]
			row.Bonus = encouragement / (n - first)
			g.change(row.Who, row.Bonus, "园区月报 · 第 %d 期末位鼓励金", g.Round)
		}
		// The award is neither this month's operating income nor next
		// month's profit. The opening ledger includes the credited cash.
		g.revalue()
	}
	g.Months = append(g.Months, report)
	g.openMonth(g.Round + 1)
}

func (g *Game) restoreCalendar(c Calendar) bool {
	if !g.validCityHistory() || c.Tile < 0 || c.Tile >= 5 || len(g.Months) > g.Rounds/MonthLength {
		return false
	}
	previous := 0
	for _, m := range g.Months {
		if m.Round%MonthLength != 0 || m.Round <= previous || m.Round >= g.Round || m.From <= m.Round-MonthLength || m.From > m.Round || m.Serial > g.Serial || len(m.Rows) != len(g.Players) {
			return false
		}
		var seen [4]bool
		for _, row := range m.Rows {
			if row.Who < 0 || row.Who >= len(g.Players) || seen[row.Who] || row.Small < 0 || row.Large < 0 || row.Bonus < 0 || row.Bonus > encouragement || row.Out && row.Bonus > 0 {
				return false
			}
			seen[row.Who] = true
		}
		previous = m.Round
	}
	if c.From == 0 {
		// Old snapshots lack opening balances. Label the first partial report
		// instead of guessing past purchases from a truncated log.
		g.revalue()
		g.openMonth(g.Round)
		g.clock.Partial = true
		g.scheduleCity(g.Round - 1)
		return true
	}
	if c.From > g.Round || c.From < 1 || (c.Due != 0 && (!g.Rules.CityNews || c.Due < g.Round || c.Due > g.Rounds-5 || !citySlot(c.Due))) {
		return false
	}
	for _, a := range c.Accounts {
		if a.Small < 0 || a.Large < 0 || a.Small+a.Large > MonthLength {
			return false
		}
	}
	g.clock = c
	return true
}

// Four favourable draws and one twist per independent block of five.
// Keep three intervening good cards even across block boundaries.
func (g *Game) favourable(n, sinceBad int) bool {
	pos := n % 5
	return sinceBad <= max(3, pos) || g.rng.Intn(5-pos) != 0
}

// BulletinDelay mirrors the client sequence. On a month end the mayor's
// award is printed inside the report, instead of an additional popup.
func (g *Game) BulletinDelay(from int) int {
	ms := 0
	for n := from; n < g.Round; n++ {
		if n%MonthLength == 0 {
			ms += BulletinMS["month"]
		} else if n%MayorInterval == 0 {
			ms += BulletinMS["mayor"]
		}
		if g.Rules.Lottery && n%DrawInterval == 0 {
			ms += BulletinMS["draw"]
		}
	}
	for _, s := range g.City {
		if s.Round >= from && s.Round < g.Round {
			ms += BulletinMS["city"]
		}
	}
	return ms
}
