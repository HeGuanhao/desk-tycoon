package game

import (
	"reflect"
	"strings"
	"testing"
)

// A popup is transient. Every card that can fire needs a permanent receipt,
// including passive cards and transactions settled on another player's turn.
func TestJournalCoversAllCards(t *testing.T) {
	for _, card := range allCards {
		t.Run(card, func(t *testing.T) {
			g := fresh()
			g.Players[0].Hand = []string{card}
			a := Action{Type: "card", Card: card, Arg: 1}
			switch card {
			case "clean":
				a.Arg = 0
				g.Plots[1].Hazard = "bag"
			case "bike", "car", "steal":
				a.Arg = 0
			case "bodyguard":
				g.Current = 1
				g.Players[1].Hand = []string{"steal"}
				a = Action{Type: "card", Card: "steal"}
			case "guard":
				owned(g, 1, 0, 2, "house")
				g.Current = 1
				g.Players[1].Hand = []string{"wreck"}
				a.Card = "wreck"
			case "pass", "take":
				owned(g, 1, 1, 1, "house")
				g.move(1, nil)
			case "lower", "wreck":
				owned(g, 1, 1, 2, "house")
			case "proof", "bail":
				g.move(6, nil)
				a = Action{Type: "accept"}
			case "build":
				owned(g, 1, 0, 1, "house")
			}
			if card != "pass" && card != "proof" {
				check(t, g, a)
			}
			var receipts []Record
			for _, r := range g.Log {
				if r.Card == card && r.Who == 0 {
					receipts = append(receipts, r)
				}
			}
			if len(receipts) != 1 || !strings.Contains(receipts[0].Text, Tools[card].Name) {
				t.Fatalf("missing or duplicate use of %s: %+v", card, g.Log)
			}
			r := receipts[0]
			switch card {
			case "reverse", "pass", "take", "lower", "wreck", "guard", "bodyguard":
				if r.Related&2 == 0 || r.Related&1 != 0 {
					t.Fatalf("other seat missing or actor counted twice: %+v", r)
				}
			}
			if card == "build" && (r.Plot != 1 || r.Delta >= 0) {
				t.Fatal("missing paid remote upgrade", r)
			}
		})
	}
}

func TestJournalTheftAndRestore(t *testing.T) {
	g := fresh()
	g.Current = 1
	g.Players[1].Hand = []string{"steal"}
	g.Players[0].Cash = 12345
	start := len(g.Log)
	check(t, g, Action{Type: "card", Card: "steal"})
	entries := g.Log[start:]
	if len(entries) != 2 || entries[0].Who != 0 || entries[1].Who != 1 || entries[0].Delta != -12345 ||
		entries[1].Delta != 12345 || !strings.Contains(entries[0].Text, "乙") || !strings.Contains(entries[1].Text, "使用偷窃卡，从 甲") {
		t.Fatal(entries)
	}
	restored := restoreEvent(t, g)
	if !reflect.DeepEqual(restored.Log, g.Log) {
		t.Fatal("saved journal changed")
	}
	rejectProperty(t, g, Action{Type: "card", Card: "steal"})
	if len(g.Log) != start+2 {
		t.Fatal("rejected use left a receipt")
	}
}

func TestJournalEveryEventAndAudience(t *testing.T) {
	for _, item := range EventBook {
		t.Run(item.ID, func(t *testing.T) {
			g := eventScenario(item.ID)
			start := len(g.Log)
			targets := g.eventTargets()
			g.resolveEvent(item.ID, &targets)
			r := g.Log[len(g.Log)-1]
			if r.Event != item.ID || !strings.HasPrefix(r.Text, item.Title) || r.Who != 0 {
				t.Fatalf("event popup has no named receipt: %+v", r)
			}
			for _, prior := range g.Log[start : len(g.Log)-1] {
				if prior.Who > 0 && r.Related&(1<<prior.Who) == 0 {
					t.Fatal("affected player cannot find the event", prior, r)
				}
			}
			switch item.ID {
			case "sanctuary", "lawyer":
				if r.Related&(1<<3) == 0 {
					t.Fatal("missing beneficiary")
				}
			case "pickpocket", "steal":
				for _, e := range g.Log[start:] {
					if e.Card == "steal" {
						t.Fatal("event logged as a card use", e)
					}
				}
			}
			if g.Phase == "target" {
				if r.Topic != "choice" {
					t.Fatal("prompt looks like a completed event", r)
				}
				arg := g.targetOptions()[0]
				other := arg
				if g.Choice == "convert" || g.Choice == "park" {
					other = g.Plots[arg%Loop].Owner
				}
				check(t, g, Action{Type: "accept", Arg: arg})
				done := false
				for _, e := range g.Log[start:] {
					if e.Event == item.ID && e.Topic != "choice" && e.Related&(1<<other) != 0 && strings.Contains(e.Text, item.Title) && e.Text != r.Text {
						done = true
					}
				}
				if !done {
					t.Fatal("target result missing", g.Log[start:])
				}
			}
		})
	}
}

func TestJournalPeriodReceiptsPersistBeyondAnimationHistory(t *testing.T) {
	g := New([]string{"甲", "乙", "丙", "丁"}, 150, 913)
	for n := 0; g.Phase != "done"; n++ {
		if n > 6800 {
			t.Fatal("stalled match")
		}
		check(t, g, g.BotAction())
	}
	count := map[string]int{}
	sum := [4]int{}
	for _, r := range g.Log {
		count[r.Topic]++
		if r.Who >= 0 {
			sum[r.Who] += r.Delta
		}
		if r.Topic == "news" && (r.Round%7 != 0 || r.Who != -1 || r.Delta != 0) {
			t.Fatal(r)
		}
		if r.Topic == "month" && (r.Round%30 != 0 || r.Who != -1 || r.Delta != 0) {
			t.Fatal(r)
		}
	}
	if count["news"] != 21 || count["draw"] != 10 || count["month"] != 5 || count["grant"] != 60 {
		t.Fatalf("missing period receipts %v", count)
	}
	for i, p := range g.Players {
		if sum[i]+StartCash != p.Cash {
			t.Fatalf("ledger mismatch %d: %d vs %d", i, sum[i]+StartCash, p.Cash)
		}
	}
	for _, n := range g.City {
		found := 0
		for _, r := range g.Log {
			if r.Round == n.Round && r.Topic == "news" && strings.Contains(r.Text, n.Result) {
				found++
			}
		}
		if found != 1 {
			t.Fatalf("lost or duplicated issue %d", n.Round)
		}
	}
}
