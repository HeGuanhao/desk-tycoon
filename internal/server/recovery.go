package server

import (
	"errors"
	"sort"
	"time"
)

// The recovery index contains no session keys, checkpoint contents or paths.
// It is only available on the machine running the server. Remote members
// reconnect with their own browser credentials through the normal watch API.
type backup struct {
	Code    string `json:"code"`
	Version uint64 `json:"version"`
	Name    string `json:"name"`
	Players int    `json:"players"`
	Humans  int    `json:"humans"`
	Round   int    `json:"round"`
	Rounds  int    `json:"rounds"`
	Turn    string `json:"turn"`
	Phase   string `json:"phase"`
	Paused  bool   `json:"paused"`
	Online  bool   `json:"online"`
	Saved   bool   `json:"saved"`
	Updated int64  `json:"updated"`
}

func (r *room) humans() int {
	n := 0
	for _, m := range r.members {
		if !m.Bot {
			n++
		}
	}
	return n
}

// The right to recover follows the local creator, not a host elected later.
// Explicitly leaving a match relinquishes it along with the original seat.
func (r *room) localSeat() int {
	if r.expired || r.g == nil || r.g.Phase == "done" {
		return -1
	}
	for i, m := range r.members {
		if m.localOwner && !m.Bot {
			return i
		}
	}
	return -1
}

func (s *Server) backups() []backup {
	s.mu.Lock()
	list := make([]*room, 0, len(s.rooms))
	for _, r := range s.rooms {
		list = append(list, r)
	}
	s.mu.Unlock()
	entries := make([]backup, 0)
	for _, r := range list {
		r.mu.Lock()
		if i := r.localSeat(); i >= 0 {
			m := r.members[i]
			entries = append(entries, backup{
				Code: r.code, Version: r.version, Name: m.Name, Players: len(r.members), Humans: r.humans(),
				Round: r.g.Round, Rounds: r.rounds, Turn: r.members[r.g.Current].Name, Phase: r.g.Phase,
				Paused: r.paused, Online: m.Online, Saved: r.saved && !r.saveFailed, Updated: r.waiting.UnixMilli(),
			})
		}
		r.mu.Unlock()
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Updated > entries[j].Updated })
	return entries
}

// Rotate an offline creator's credential without rewinding a shared game.
// Called with the room locked. A failed write must leave the old key valid.
func (r *room) recoverLocal(version uint64, now time.Time) (int, error) {
	id := r.localSeat()
	if id < 0 {
		return -1, errSession
	}
	prior := r.members[id]
	if prior.Online {
		return -1, errors.New("原席位仍在线，请关闭原页面，约 35 秒后刷新备份")
	}
	if r.version != version {
		return -1, errors.New("进度已更新，请刷新备份后重新选择")
	}
	m := newMember(prior.Name, now)
	m.Role = prior.Role
	m.localOwner = true
	m.lastPost = prior.lastPost
	r.members[id] = m
	r.version++
	if err := r.persist(); err != nil {
		r.members[id] = prior
		r.version--
		return -1, errors.New("无法写入存档，原席位已保留。请检查存档目录")
	}
	r.lastSeen = now
	if r.g.Current == id {
		r.schedule(now)
	}
	r.wake()
	return id, nil
}
