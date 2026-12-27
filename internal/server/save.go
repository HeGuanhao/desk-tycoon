package server

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/diagnostic"
	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

// Only matches in progress are saved. The directory is outside the static
// website. Chat, raw session tokens, and transient connectivity stay in memory.
type savedSeat struct {
	Role *int   `json:"role,omitempty"` // Older rooms used the seat index.
	ID   string `json:"id,omitempty"`
	Auto bool   `json:"auto,omitempty"`
}
type savedRoom struct {
	LocalOwner *int            `json:"localOwner,omitempty"` // nil on pre-recovery saves, -1 for remote creators.
	BotSpeed   int             `json:"botSpeed,omitempty"`
	Format     int             `json:"format"`
	Code       string          `json:"code"`
	Revision   uint64          `json:"revision"`
	Waiting    time.Time       `json:"waiting"`
	PausedAt   time.Time       `json:"pausedAt"`
	Host       int             `json:"host"`
	Seats      []savedSeat     `json:"seats"`
	Match      game.Checkpoint `json:"match"`
}

const fileExt = ".gwroom"

func seatKey(token string) string {
	if token == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
func (m member) key() string {
	if m.savedKey != "" {
		return m.savedKey
	}
	return seatKey(m.token)
}

func (r *room) save() error {
	if r.file == "" {
		return nil
	}
	if r.expired || r.g == nil || r.g.Phase == "done" {
		if !r.saved {
			return nil
		}
		err := os.Remove(r.file)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
		r.saved = false
		return nil
	}
	data := savedRoom{Format: 1, BotSpeed: r.speed(), Code: r.code, Revision: r.version, Host: r.host, Waiting: r.waiting,
		PausedAt: r.pausedAt, Match: r.g.Checkpoint()}
	owner := -1
	data.LocalOwner = &owner
	for i, m := range r.members {
		if m.localOwner && !m.Bot {
			owner = i
		}
		data.Seats = append(data.Seats, savedSeat{ID: m.key(), Auto: m.Auto, Role: &r.members[i].Role})
	}
	f, err := os.CreateTemp(filepath.Dir(r.file), ".saving-*")
	if err != nil {
		return err
	}
	name := f.Name()
	defer os.Remove(name)
	err = json.NewEncoder(f).Encode(data)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	if err = os.Rename(name, r.file); err != nil {
		return err
	}
	r.saved = true
	return nil
}
func (r *room) persist() error {
	err := r.save()
	if err != nil {
		if !r.saveFailed {
			diagnostic.Record(filepath.Dir(r.file), "", diagnostic.Save)
			log.Printf("[DT-D201] 房间 %s 暂未保存：%v", r.code, err)
		}
		r.saveFailed = true
	} else {
		r.saveFailed = false
	}
	return err
}

// A restored file is not a live session. Unreadable files are reserved
// separately and never rewritten by the automatic hand-off.
func (s *Server) IdleForUpdate() bool { return s.checkIdle(false) }

func (s *Server) StopIfIdle() bool { return s.checkIdle(true) }

func (s *Server) checkIdle(stop bool) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stopping.Load() || s.Interrupted != 0 {
		return false
	}
	// Hold every checked room until stopping is committed. A previously
	// looked-up watch/recovery can otherwise reconnect between the two.
	for _, r := range s.rooms {
		r.mu.Lock()
		defer r.mu.Unlock()
		if r.g == nil || r.g.Phase == "done" || r.expired || r.file == "" || !r.saved || r.saveFailed {
			return false
		}
		for _, m := range r.members {
			if !m.Bot && m.Online {
				return false
			}
		}
	}
	if stop {
		s.stopping.Store(true)
	}
	return true
}

// SaveAndStop drains in-flight moves under their room locks. Long-poll
// readers don't hold those locks while waiting. If a write fails the host
// can fix the directory and retry without losing the live game.
func (s *Server) SaveAndStop() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stopping.Swap(true) {
		return nil
	}
	var failures []error
	for _, r := range s.rooms {
		r.mu.Lock()
		if err := r.persist(); err != nil {
			failures = append(failures, fmt.Errorf("房间 %s：%w", r.code, err))
		}
		r.mu.Unlock()
	}
	if len(failures) > 0 {
		s.stopping.Store(false)
	}
	return errors.Join(failures...)
}

// SavedMatches is used after SaveAndStop. A replacement server must be
// able to resume every current match before its predecessor may exit.
func (s *Server) SavedMatches() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	total := 0
	for _, r := range s.rooms {
		r.mu.Lock()
		if r.saved {
			total++
		}
		r.mu.Unlock()
	}
	return total
}

// ResumeAfterFailedUpdate reopens the in-memory rooms when the replacement
// could not start. SaveAndStop already persisted a consistent snapshot.
func (s *Server) ResumeAfterFailedUpdate() { s.stopping.Store(false) }

func readRoom(file, code string, now time.Time) (*room, error) {
	f, err := os.Open(file)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	var data savedRoom
	d := json.NewDecoder(io.LimitReader(f, 4<<20))
	if err = d.Decode(&data); err != nil {
		return nil, err
	}
	invalid := errors.New("房间存档无效")
	if d.Decode(new(any)) != io.EOF || data.Format != 1 || data.Code != code || data.Waiting.IsZero() ||
		data.Host < 0 || data.Host >= len(data.Seats) || data.Revision > 1<<52 {
		return nil, invalid
	}
	g, err := data.Match.Restore(int64(binary.LittleEndian.Uint64(randomBytes(8))))
	if err != nil {
		return nil, err
	}
	if (data.BotSpeed != 0 && !validSpeed(data.BotSpeed)) || !settings(len(data.Seats), g.Rounds) || len(g.Players) != len(data.Seats) {
		return nil, invalid
	}
	r := &room{botSpeed: data.BotSpeed, code: code, file: file, saved: true, host: data.Host, limit: len(data.Seats), rounds: g.Rounds, rules: g.Rules,
		waiting: data.Waiting, pausedAt: data.PausedAt, paused: !data.PausedAt.IsZero(), g: g,
		version: max(data.Revision+1, uint64(now.UnixMilli())), lastSeen: now, updated: make(chan struct{})}
	for i, p := range data.Seats {
		role := i
		if p.Role != nil {
			role = *p.Role
		}
		if _, err := r.chooseRole(&role, -1); err != nil {
			return nil, invalid
		}
		m := member{Name: g.Players[i].Name, Role: role, Bot: p.ID == "", savedKey: p.ID, Auto: p.Auto, seen: now}
		if !validText(m.Name, 12) {
			return nil, invalid
		}
		if !m.Bot {
			if b, err := hex.DecodeString(p.ID); err != nil || len(b) != sha256.Size {
				return nil, invalid
			}
		}
		r.members = append(r.members, m)
	}
	if data.LocalOwner == nil {
		// Only an old single-player match has an unambiguous human seat.
		if r.humans() == 1 {
			r.members[r.host].localOwner = true
		}
	} else if i := *data.LocalOwner; i >= 0 && i < len(r.members) && !r.members[i].Bot {
		r.members[i].localOwner = true
	}
	if r.members[r.host].Bot {
		return nil, invalid
	}
	r.schedule(now)
	return r, nil
}

// Load must run before the HTTP listener or bot clock starts. Unreadable saves
// are left untouched and their numbers are reserved against reuse.
func (s *Server) Load(dir string) (int, error) {
	if dir == "" {
		return 0, nil
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return 0, err
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return 0, err
	}
	s.dir = dir
	s.reserved = map[string]bool{}
	now := time.Now()
	for _, entry := range entries {
		name := entry.Name()
		code := strings.TrimSuffix(name, fileExt)
		if !entry.Type().IsRegular() || code == name || len(code) != 6 || strings.Trim(code, "0123456789") != "" {
			continue
		}
		if len(s.rooms) >= maxRooms {
			return len(s.rooms), fmt.Errorf("活动房间超过 %d 个", maxRooms)
		}
		r, err := readRoom(filepath.Join(dir, name), code, now)
		if err != nil {
			diagnostic.Record(s.dir, s.Version, diagnostic.Room)
			log.Printf("[DT-D202] 跳过存档 %s：%v", name, err)
			s.reserved[code] = true
			continue
		}
		s.rooms[code] = r
	}
	return len(s.rooms), nil
}
