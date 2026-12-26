package game

import (
	"strings"
	"testing"
)

func TestParkStartsAtConstructionAndNeverBillsVisitors(t *testing.T) {
	for level := 1; level <= 3; level++ {
		for _, pos := range []int{8, 9, 10} {
			g := fresh()
			owned(g, 1, 2, 1, "house")
			owned(g, 12, 0, 2, "house")
			owned(g, 19, 1, 3, "house")
			before := g.rent(1)
			owned(g, 9, 1, level, "park")
			if g.parkBonus(1) != 15*level || g.parkBonus(12) != 15*level || g.parkBonus(19) != 0 || g.rent(1) != before*(100+level*15)/100 {
				t.Fatal("park did not start at construction", level)
			}
			g.Players[0].Hand = []string{"pass", "take"}
			g.move(pos, nil)
			p := g.Players[0]
			if p.Pos != pos || !p.has("pass") || !p.has("take") || p.Cash != StartCash || g.Visit != nil || g.Current != 1 || g.Phase != "roll" || g.Players[1].Cash != StartCash || g.parkBonus(1) != level*15 || len(g.Effects) != 0 {
				t.Fatal("park triggered landing", pos, level, p, g.Phase)
			}
			if g.Last.Outcome != "" {
				t.Fatal("park triggered a notice", g.Last.Outcome)
			}
			for _, entry := range g.Log {
				if strings.Contains(entry.Text, "免租") {
					t.Fatal(entry)
				}
			}
		}
	}
	g := fresh()
	owned(g, 9, 0, 3, "park")
	g.move(9, nil)
	if g.Players[0].Cash != StartCash+InspectionBonus {
		t.Fatal("missing full-level inspection")
	}
}

func TestParkSplitIsLimitedToUpliftAndPaidOnce(t *testing.T) {
	for _, mode := range []string{"paid", "waived", "landlord", "guest", "closed", "bankrupt"} {
		t.Run(mode, func(t *testing.T) {
			g := fresh()
			owned(g, 1, 1, 1, "house")
			who := 2
			switch mode {
			case "waived":
				g.Players[0].Hand = []string{"pass"}
			case "landlord":
				who = 1
			case "guest":
				who = 0
			case "closed":
				g.Players[1].Wait = 1
				g.Players[1].Status = "jail"
				g.Players[1].Pos = Jail
				g.Players[1].ReturnLeft = 5
			case "bankrupt":
				g.Players[0].Cash = g.site(1).Base * 115 / 200
			}
			owned(g, 9, who, 1, "park")
			expected := g.site(1).Base * 15 / 1000
			paid := g.site(1).Base * 115 / 100
			switch mode {
			case "waived", "closed":
				expected, paid = 0, 0
			case "landlord":
				expected = 0
			case "bankrupt":
				expected, paid = expected/2, paid/2
			}
			g.Players[0].Hand = append(g.Players[0].Hand, "plan")
			check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
			r := g.Activity[len(g.Activity)-1]
			if r.Paid != paid || g.Players[1].RentEarned != paid-expected || g.Players[1].Cash != StartCash+paid-expected {
				t.Fatal("net receipts", r, g.Players)
			}
			if r.Cash[0]+r.Cash[1]+r.Cash[2] != 0 {
				t.Fatal("split created money", r)
			}
			if expected == 0 {
				if len(r.ParkShares) != 0 {
					t.Fatal("phantom share", r)
				}
			} else if len(r.ParkShares) != 1 || r.ParkShares[0].Amount != expected || r.ParkShares[0].Owner != who || g.Players[who].RentEarned != expected {
				t.Fatal("park owner receipt", r, g.Players[who])
			}
		})
	}
}

func TestOverlappingParksShareOneCap(t *testing.T) {
	g := fresh()
	// 云杉街 lies to the left of both 29 and 34.
	owned(g, 19, 1, 5, "house")
	owned(g, 29, 2, 1, "park")
	owned(g, 34, 0, 3, "park")
	b := g.Plots[19]
	fee := (min(rentCaps[5], g.site(19).Base*360*160/10000) - g.site(19).Base*360/100) / 10
	if b.ParkBonus != 60 || b.ParkFee != fee || b.ParkFee > ParkShareCap {
		t.Fatal("missing overlapping parks", b, parkNeighbors)
	}
	g.Players[0].Pos = 18
	g.Players[0].Hand = []string{"plan"}
	check(t, g, Action{Type: "card", Card: "plan", Arg: 1})
	r := g.Activity[len(g.Activity)-1]
	if len(r.ParkShares) != 2 || r.ParkShares[0].Amount != fee/4 || r.ParkShares[1].Amount != fee*3/4 || r.Paid != b.Rent || r.Cash != [4]int{-b.Rent + fee*3/4, b.Rent - fee, fee / 4, 0} {
		t.Fatal("cap/split mismatch", r)
	}
	g.damage(29, true, "测试")
	g.damage(34, true, "测试")
	g.revalue()
	if g.Plots[19].ParkBonus != 0 || g.Plots[19].ParkFee != 0 || g.rent(19) != g.site(19).Base*360/100 {
		t.Fatal("stale bonus or share")
	}
}
