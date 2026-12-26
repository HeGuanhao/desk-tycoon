package game

import (
	"encoding/json"
	"slices"
	"testing"
)

func continueGame(t *testing.T, g *Game) *Game {
	t.Helper()
	saved, err := json.Marshal(g.Checkpoint())
	if err != nil {
		t.Fatal(err)
	}
	var c Checkpoint
	if err = json.Unmarshal(saved, &c); err != nil {
		t.Fatal(err)
	}
	restored, err := c.Restore(881)
	if err != nil {
		t.Fatal(err)
	}
	return restored
}
func TestActivityRestoresPendingPropertyAndSeparatesPrice(t *testing.T) {
	g := fresh()
	g.Players[0].Pos = Loop - 1
	g.Players[0].Hand = []string{"plan"}
	owned(g, 2, 0, 1, "house")
	check(t, g, Action{Type: "card", Card: "plan", Arg: 2})
	if g.Phase != "buy" || len(g.Activity) != 0 {
		t.Fatal("premature purchase")
	}
	g = continueGame(t, g)
	if g.Apply(0, Action{Type: "accept", Arg: 2}) == nil || len(g.Activity) != 0 {
		t.Fatal("invalid command was recorded")
	}
	check(t, g, Action{Type: "accept"})
	g = continueGame(t, g)
	if len(g.Activity) != 1 {
		t.Fatal("missing or repeated receipt")
	}
	r := g.Activity[0]
	if r.Kind != "buy" || r.Who != 0 || r.Pos != 1 || r.Level != 1 || r.Street != 20 || !slices.Equal(r.Linked, []int{1, 2}) || r.Paid != Sites[1].Price || r.Cash[0] != Salary-r.Paid || len(r.Changes) != 1 || r.Changes[0].Pos != 1 || g.Last.Card != "plan" {
		t.Fatalf("purchase %+v", r)
	}
}

func TestActivityMoneyAndTurnBoundaries(t *testing.T) {
	for _, waived := range []bool{false, true} {
		g := fresh()
		g.Current = 2
		owned(g, 1, 0, 1, "house")
		fee := g.Plots[1].Rent
		p := &g.Players[2]
		p.Hand = []string{"plan"}
		if waived {
			p.Hand = append(p.Hand, "pass")
			fee = 0
		}
		check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
		r := g.Activity[0]
		if r.Round != 1 || g.Round != 2 || r.Paid != fee || r.Cash[0] != fee || r.Cash[2] != -fee || r.Other != 0 || r.Who != 2 || (r.Kind == "waived") != waived || len(r.After) != 0 {
			t.Fatalf("unexpected rent or budget: %+v", r)
		}
	}
}
func TestActivitySharedPropertyAndCards(t *testing.T) {
	g := fresh()
	owned(g, 9, 0, 1, "hotel")
	g.Players[0].Hand = []string{"build"}
	g.move(10, nil)
	check(t, g, Action{Type: "card", Card: "build", Arg: 9})
	r := g.Activity[0]
	if r.Kind != "upgrade" || r.Before != 1 || r.Level != 2 || r.Paid != 0 || r.Rent <= r.PriorRent || len(r.Changes) != 1 || r.Changes[0].Pos != 9 {
		t.Fatalf("%+v", r)
	}
	g.Players[1].Hand = []string{"lower"}
	check(t, g, Action{Type: "card", Card: "lower", Arg: 9})
	r = g.Activity[1]
	if r.Turn || r.Other != 0 || r.Card != "lower" || r.Pos != 9 || len(r.Changes) != 1 || r.Changes[0].Level != 1 || r.Changes[0].Before != 2 {
		t.Fatalf("%+v", r)
	}
	g = continueGame(t, g)
	if len(g.Activity) != 2 || g.Activity[1].ID != 2 {
		t.Fatal("lost activity sequence")
	}
	g.Activity[1].Who = 99
	if len(continueGame(t, g).Activity) != 0 {
		t.Fatal("retained malformed optional history")
	}
}
func TestActivityTicketAndHistoryBound(t *testing.T) {
	g := fresh()
	for i, s := range Sites {
		if s.Kind != "lottery" {
			continue
		}
		g.Players[0].Pos = i - 1
		g.Players[0].Hand = []string{"plan"}
		check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
		picks := []int{13, 52, 99}
		check(t, g, Action{Type: "accept", Picks: picks})
		r := g.Activity[0]
		if r.Kind != "lottery" || r.Paid != 60000 || !slices.Equal(r.Picks, picks) {
			t.Fatalf("%+v", r)
		}
		break
	}
	if len(g.Activity) != 1 {
		t.Fatal("missing ticket")
	}
	for i := 0; i < activityLimit+10; i++ {
		g.appendResult(TurnResult{})
	}
	if len(g.Activity) != activityLimit || g.Activity[0].ID != 12 {
		t.Fatal("history bound or monotonic ids")
	}
}

func TestActivityReversalKeepsOriginalLocation(t *testing.T) {
	g := fresh()
	g.Players[1].Pos = 13
	g.Players[0].Hand = []string{"reverse"}
	check(t, g, Action{Type: "card", Card: "reverse", Arg: 1})
	g.Players[1].Pos = 12
	r := continueGame(t, g).Activity[0]
	if r.Pos != 13 || r.Other != 1 || r.Turn || r.Card != "reverse" {
		t.Fatalf("reversal should locate the original target: %+v", r)
	}
}
