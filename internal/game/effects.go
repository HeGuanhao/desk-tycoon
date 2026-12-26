package game

import "fmt"

const (
	MayorInterval   = 10
	MayorPoints     = 3
	MayorCash       = 300_000
	InspectionBonus = 30_000
	effectLimit     = 32
)

// One action can trigger several passive cards, even on other seats. Each
// browser consumes these in order and can ignore old notices on reconnect.
type CardEffect struct {
	MayorCash int          `json:"mayorCash,omitempty"`
	Output    []Production `json:"output,omitempty"`
	ID        int          `json:"id"`
	Round     int          `json:"round"`
	Serial    int          `json:"serial"`
	Who       int          `json:"who"`
	Card      string       `json:"card"`
	Text      string       `json:"text"`
}

func (g *Game) cardEffect(who int, card, format string, args ...any) {
	id := 1
	if n := len(g.Effects); n > 0 {
		id = g.Effects[n-1].ID + 1
		if n >= effectLimit {
			g.Effects = g.Effects[n-effectLimit+1:]
		}
	}
	g.Effects = append(g.Effects, CardEffect{ID: id, Round: g.Round, Serial: g.Serial, Who: who, Card: card, Text: fmt.Sprintf(format, args...)})
}
