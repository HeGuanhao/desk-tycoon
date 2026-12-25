package server

import (
	"errors"
	"time"
)

// Reactions use the room's existing wake-up channel, but are independent
// of the game's revision, elapsed turn time, save file and chat history.
type gesture struct {
	Who   int    `json:"who"`
	Kind  string `json:"kind"`
	sent  time.Time
	pulse uint64
}
type reactions struct {
	Pulse    uint64    `json:"pulse"`
	Gestures []gesture `json:"gestures"`
}

func (r *room) gesture(id int, kind string, now time.Time) error {
	if r.g == nil || r.paused || r.g.Phase == "done" || r.g.Players[id].Out || r.members[id].Bot {
		return errors.New("当前无法互动")
	}
	switch kind {
	case "wave", "cheer", "bow":
	default:
		return errors.New("不支持这个动作")
	}
	// Keep only the latest short reaction per authenticated seat.
	if now.Sub(r.gestures[id].sent) < 800*time.Millisecond {
		return nil
	}
	r.pulse++
	r.gestures[id] = gesture{Who: id, Kind: kind, sent: now, pulse: r.pulse}
	r.wake()
	return nil
}
func (r *room) gesturesSince(id int, since uint64, now time.Time) reactions {
	out := reactions{Pulse: r.pulse, Gestures: []gesture{}}
	if r.g == nil || r.paused || r.g.Phase == "done" {
		return out
	}
	for i, signal := range r.gestures {
		if i == id || signal.pulse <= since || now.Sub(signal.sent) > 1500*time.Millisecond {
			continue
		}
		out.Gestures = append(out.Gestures, signal)
	}
	return out
}
