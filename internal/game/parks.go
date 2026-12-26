package game

// A park earns a small part of the uplift, out of the landlord's receipts.
// The cap applies to the whole rent transaction, even with several parks.
const (
	ParkSharePercent = 10
	ParkShareCap     = 2000
)

type ParkShare struct {
	Anchor int `json:"anchor"`
	Owner  int `json:"owner"`
	Amount int `json:"amount"`
}

func (g *Game) parkDividends(pos, fee int) []ParkShare {
	s := Sites[pos]
	landlord := g.Plots[pos].Owner
	if s.Street == "" || landlord < 0 || fee <= 0 {
		return nil
	}
	total := g.parkBonus(pos)
	if total == 0 {
		return nil
	}
	budget := min(ParkShareCap, (g.houseRent(pos, total)-g.houseRent(pos, 0))*ParkSharePercent/100)
	if budget <= 0 {
		return nil
	}
	// Board order makes rounding deterministic. The landlord keeps the
	// portion attributable to their own park, with no artificial transfer.
	var result []ParkShare
	for i, b := range g.Plots {
		if b.Building != "park" || b.Level == 0 || b.Owner < 0 {
			continue
		}
		sides, ok := parkNeighbors[i]
		if !ok || sides[0] != s.Street && sides[1] != s.Street {
			continue
		}
		weight := ParkRate * b.Level
		share := budget * weight / total
		budget -= share
		total -= weight
		if b.Owner != landlord && share > 0 {
			result = append(result, ParkShare{Anchor: i, Owner: b.Owner, Amount: share})
		}
	}
	return result
}

func (g *Game) shareRent(pos int, plan []ParkShare, paid, fee int) {
	if paid <= 0 || fee <= 0 {
		return
	}
	owner := g.Plots[pos].Owner
	for _, part := range plan {
		// A forced sale may have disposed of the guest's own park.
		if g.Players[part.Owner].Out || g.Plots[part.Anchor].Owner != part.Owner {
			continue
		}
		part.Amount = int(int64(part.Amount) * int64(paid) / int64(fee))
		if part.Amount <= 0 {
			continue
		}
		g.Players[owner].RentEarned -= part.Amount
		g.Players[part.Owner].RentEarned += part.Amount
		g.change(owner, -part.Amount, "%s租金分给 %s 的%s公园", Sites[pos].Name, g.Players[part.Owner].Name, Sites[part.Anchor].Name)
		g.change(part.Owner, part.Amount, "%s公园收到%s的加租分成", Sites[part.Anchor].Name, Sites[pos].Name)
		if g.tracking != nil {
			g.tracking.shares = append(g.tracking.shares, part)
		}
	}
}
