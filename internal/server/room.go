// Package server hosts independent LAN rooms. The room mutex
// protects a single shared simulation and each personalized response.
package server

import (
	crand "crypto/rand"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

const (
	offlineAfter = 35 * time.Second
	idleTTL      = 6 * time.Hour
	watchPeriod  = 15 * time.Second
	botTime      = 1300 * time.Millisecond
	maxRooms     = 128
)

type request struct {
	local   bool        // Set by the server for a direct loopback creator.
	Pulse   *uint64     `json:"pulse,omitempty"`
	Code    string      `json:"code"`
	Token   string      `json:"token"`
	Name    string      `json:"name"`
	Role    *int        `json:"role,omitempty"`
	Limit   int         `json:"limit"`
	Rounds  int         `json:"rounds"`
	Quick   bool        `json:"quick"`
	Version uint64      `json:"version"`
	Message string      `json:"message"`
	Rules   *game.Rules `json:"rules"`
	game.Action
}

type member struct {
	Name       string `json:"name"`
	Role       int    `json:"role"`
	Bot        bool   `json:"bot"`
	Auto       bool   `json:"auto"`
	Online     bool   `json:"online"`
	token      string
	savedKey   string
	localOwner bool
	seen       time.Time
	lastPost   time.Time
}

type comment struct {
	Name  string `json:"name"`
	Body  string `json:"body"`
	Round int    `json:"round"`
}

type room struct {
	pulse             uint64
	gestures          [4]gesture
	mu                sync.Mutex
	code              string
	limit, rounds     int
	rules             game.Rules
	waiting           time.Time
	members           []member
	host              int
	version           uint64
	updated           chan struct{}
	lastSeen          time.Time
	due               time.Time
	readyAt           time.Time
	botSpeed          int
	paused            bool
	pausedAt          time.Time
	file              string
	saved, saveFailed bool
	expired           bool
	g                 *game.Game
	comments          []comment
}

type snapshot struct {
	BotSpeed   int        `json:"botSpeed"`
	Bags       [][]string `json:"bags,omitempty"`
	Code       string     `json:"code"`
	Token      string     `json:"token,omitempty"`
	You        int        `json:"you"`
	Host       int        `json:"host"`
	Limit      int        `json:"limit"`
	Rounds     int        `json:"rounds"`
	Version    uint64     `json:"version"`
	Members    []member   `json:"members"`
	Game       *game.Game `json:"game"`
	Hand       []string   `json:"hand"`
	Paused     bool       `json:"paused"`
	SaveFailed bool       `json:"saveFailed,omitempty"`
	Saving     bool       `json:"saving"`
	Rules      game.Rules `json:"rules"`
	Elapsed    int64      `json:"elapsed"`
	Remaining  int64      `json:"remaining"`
	Comments   []comment  `json:"comments"`
}

var errSession = errors.New("协作已结束或席位失效，请重新加入")

func randomBytes(n int) []byte {
	b := make([]byte, n)
	if _, err := crand.Read(b); err != nil {
		panic(err)
	}
	return b
}
func newMember(name string, now time.Time) member {
	return member{Name: name, token: hex.EncodeToString(randomBytes(24)), seen: now, Online: true}
}

func validText(text string, limit int) bool {
	if text == "" || utf8.RuneCountInString(text) > limit {
		return false
	}
	for _, r := range text {
		if !unicode.IsPrint(r) {
			return false
		}
	}
	return true
}
func settings(limit, rounds int) bool {
	return limit >= 2 && limit <= 4 && (rounds == 12 || rounds == 20 || rounds == 30 || rounds == 32 || rounds == 40 || rounds == 45 || rounds == 60 || rounds == 80 || rounds == 120 || rounds == 150)
}

func (r *room) notify() {
	r.version++
	r.persist()
	r.wake()
}
func (r *room) wake() {
	close(r.updated)
	r.updated = make(chan struct{})
}
func (r *room) lookup(token string) int {
	if r.expired || token == "" {
		return -1
	}
	if len(token) != 48 {
		return -1
	}
	key := seatKey(token)
	for j, p := range r.members {
		if !p.Bot && p.key() == key {
			return j
		}
	}
	return -1
}
func (r *room) view(id int, now time.Time, login bool) snapshot {
	s := snapshot{
		BotSpeed: r.speed(), Saving: r.file != "", SaveFailed: r.saveFailed, Rules: r.rules, Code: r.code, You: id, Host: r.host, Limit: r.limit, Rounds: r.rounds, Version: r.version,
		Members: r.members, Game: r.g, Paused: r.paused, Comments: r.comments,
	}
	if login {
		s.Token = r.members[id].token
	}
	if r.g != nil {
		s.Hand = r.g.Players[id].Hand
		// Read-only information for authenticated room members. Actions
		// still resolve the caller's seat from the session token.
		s.Bags = make([][]string, len(r.g.Players))
		for i := range r.g.Players {
			s.Bags[i] = r.g.Players[i].Hand
		}
		if !r.paused && r.g.Phase != "done" {
			if r.automated(r.g.Current) {
				s.Remaining = max(int64(0), r.due.Sub(now).Milliseconds())
			}
			s.Elapsed = max(int64(0), now.Sub(r.waiting).Milliseconds())
		}
	}
	return s
}

// Character selection is cosmetic. Authentication, the host, turn order
// and all economic records stay attached to the original seat.
func (r *room) chooseRole(choice *int, seat int) (int, error) {
	var used [4]bool
	for i, m := range r.members {
		if i != seat {
			used[m.Role] = true
		}
	}
	if choice != nil {
		if *choice < 0 || *choice >= len(used) {
			return -1, errors.New("请选择棋盘上的四个角色之一")
		}
		if used[*choice] {
			return -1, errors.New("这个角色已有人使用，请换一个角色")
		}
		return *choice, nil
	}
	for role, taken := range used {
		if !taken {
			return role, nil
		}
	}
	return -1, errors.New("没有可用角色")
}

func (r *room) enter(name string, now time.Time) (int, error) {
	return r.enterAs(name, nil, now)
}

func (r *room) enterAs(name string, choice *int, now time.Time) (int, error) {
	if r.expired {
		return -1, errSession
	}
	if r.g != nil {
		return -1, errors.New("本场已开始，请等待房主返回准备区")
	}
	if len(r.members) >= r.limit {
		return -1, errors.New("协作人数已满")
	}
	name = strings.TrimSpace(name)
	if !validText(name, 12) {
		return -1, errors.New("署名需为 1 至 12 个可显示字符")
	}
	for _, p := range r.members {
		if strings.EqualFold(p.Name, name) {
			return -1, errors.New("该署名已在使用，换一个试试")
		}
	}
	role, err := r.chooseRole(choice, -1)
	if err != nil {
		return -1, err
	}
	m := newMember(name, now)
	m.Role = role
	r.members = append(r.members, m)
	r.lastSeen = now
	r.notify()
	return len(r.members) - 1, nil
}

func (r *room) touch(id int, now time.Time) {
	r.lastSeen = now
	m := &r.members[id]
	m.seen = now
	if !m.Online {
		m.Online = true
		if r.g != nil && r.g.Current == id {
			r.schedule(now)
		}
		r.notify()
	}
}

func (r *room) automated(id int) bool {
	m := r.members[id]
	return m.Bot || m.Auto
}
func validSpeed(n int) bool { return n == 75 || n == 100 || n == 150 || n == 200 }
func (r *room) speed() int {
	if r.botSpeed == 0 {
		return 100
	}
	return r.botSpeed
}

func (r *room) schedule(now time.Time) {
	if r.g == nil || r.g.Phase == "done" || r.paused {
		r.due = time.Time{}
		return
	}
	// A person always owns their turn, even after their browser is closed.
	r.due = time.Time{}
	if r.automated(r.g.Current) {
		r.due = now.Add(botTime * 100 / time.Duration(r.speed()))
		if r.due.Before(r.readyAt) {
			r.due = r.readyAt
		}
	}
}

func (r *room) start(now time.Time) {
	r.gestures = [4]gesture{}
	bots := []string{"许知行", "陆一鸣", "宋小满", "程可", "夏至", "周宁", "顾远", "林舟"}
	for _, name := range bots {
		if len(r.members) == r.limit {
			break
		}
		used := false
		for _, p := range r.members {
			if p.Name == name {
				used = true
				break
			}
		}
		if !used {
			role, _ := r.chooseRole(nil, -1) // at most three seats filled here
			r.members = append(r.members, member{Name: name, Role: role, Bot: true})
		}
	}
	names := make([]string, len(r.members))
	for i := range r.members {
		names[i] = r.members[i].Name
		r.members[i].Auto = false
	}
	r.readyAt = time.Time{}
	r.g = game.NewWithRules(names, r.rounds, int64(binary.LittleEndian.Uint64(randomBytes(8))), r.rules)
	r.waiting = now
	r.pausedAt = time.Time{}
	r.paused = false
	r.comments = nil
	r.schedule(now)
}

func (r *room) elect() {
	for i, p := range r.members {
		if !p.Bot && p.Online {
			r.host = i
			return
		}
	}
	for i, p := range r.members {
		if !p.Bot {
			r.host = i
			return
		}
	}
	r.expired = true
}
func (r *room) leave(id int, now time.Time) {
	r.gestures[id] = gesture{}
	if r.g == nil {
		r.members = append(r.members[:id], r.members[id+1:]...)
		if id < r.host {
			r.host--
		} else if id == r.host {
			r.elect()
		}
	} else {
		r.members[id] = member{Name: r.members[id].Name, Role: r.members[id].Role, Bot: true}
		if id == r.host {
			r.elect()
		}
		if r.g.Current == id {
			r.schedule(now)
		}
	}
	r.notify()
}

func (r *room) back() {
	r.gestures = [4]gesture{}
	newHost := 0
	humans := make([]member, 0, r.limit)
	for id, p := range r.members {
		if !p.Bot {
			if id == r.host {
				newHost = len(humans)
			}
			p.Auto = false
			humans = append(humans, p)
		}
	}
	r.members = humans
	r.host = newHost
	r.g = nil
	r.readyAt = time.Time{}
	r.paused = false
	r.comments = nil
}

func (r *room) apply(id int, a request, now time.Time) error {
	// Exit and takeover refer to the authenticated seat, independent of turn.
	switch a.Type {
	case "leave":
		r.leave(id, now)
		return nil
	case "auto":
		if r.g == nil || r.g.Phase == "done" {
			return errors.New("当前无需托管")
		}
		r.members[id].Auto = a.Arg == 1
		if id == r.g.Current {
			r.schedule(now)
		}
		r.notify()
		return nil
	case "comment":
		body := strings.TrimSpace(a.Message)
		if !validText(body, 60) {
			return errors.New("备注限 1 至 60 个字符")
		}
		if now.Sub(r.members[id].lastPost) < time.Second {
			return errors.New("请稍后再发")
		}
		r.members[id].lastPost = now
		round := 0
		if r.g != nil {
			round = r.g.Round
		}
		r.comments = append(r.comments, comment{Name: r.members[id].Name, Body: body, Round: round})
		if len(r.comments) > 40 {
			r.comments = r.comments[len(r.comments)-40:]
		}
		r.version++
		r.wake()
		return nil
	}
	if a.Version != r.version {
		return errors.New("表格已更新，请按当前状态重试")
	}
	switch a.Type {
	case "start", "settings", "kick", "back", "pause", "restart", "botSpeed":
		if id != r.host {
			return errors.New("只有发起人可以执行此操作")
		}
	}
	switch a.Type {
	case "role":
		if r.g != nil || a.Role == nil {
			return errors.New("只能在准备区选择角色")
		}
		role, err := r.chooseRole(a.Role, id)
		if err != nil {
			return err
		}
		r.members[id].Role = role
	case "botSpeed":
		if !validSpeed(a.Arg) {
			return errors.New("请选择可用的人机倍速")
		}
		r.botSpeed = a.Arg
		r.schedule(now)
	case "settings":
		if a.Rules != nil && !a.Rules.ValidGoal() {
			return errors.New("总资产目标应为 301 至 9999 万的整数，或选择期满排名")
		}
		if r.g != nil || !settings(a.Limit, a.Rounds) || a.Limit < len(r.members) {
			return errors.New("人数或周期设置无效")
		}
		r.limit, r.rounds = a.Limit, a.Rounds
		if a.Rules != nil {
			r.rules = *a.Rules
		}
	case "kick":
		if r.g != nil || a.Arg < 0 || a.Arg >= len(r.members) || a.Arg == id {
			return errors.New("不能移除此席位")
		}
		r.leave(a.Arg, now)
		return nil
	case "start":
		if r.g != nil {
			return errors.New("已经开始")
		}
		r.start(now)
	case "pause":
		if r.g == nil || r.g.Phase == "done" {
			return errors.New("当前无法暂停")
		}
		if r.paused {
			r.waiting = r.waiting.Add(now.Sub(r.pausedAt))
			r.pausedAt = time.Time{}
		} else {
			r.pausedAt = now
		}
		r.paused = !r.paused
		r.schedule(now)
	case "back", "restart":
		if r.g == nil || r.g.Phase != "done" {
			return errors.New("本场尚未结算")
		}
		r.back()
		if a.Type == "restart" {
			r.start(now)
		}
	default:
		if r.g == nil || r.paused {
			return errors.New("尚未开始或正在暂停")
		}
		if r.automated(id) {
			return errors.New("请先收回托管")
		}
		if err := r.applyGame(id, a.Action, now); err != nil {
			return err
		}
		r.schedule(now)
	}
	r.notify()
	return nil
}

func (r *room) applyGame(id int, a game.Action, now time.Time) error {
	before, phase, round, serial := r.g.Current, r.g.Phase, r.g.Round, r.g.Serial
	if err := r.g.Apply(id, a); err != nil {
		return err
	}
	if m := r.g.Last; m != nil && r.g.Serial != serial {
		pace := movePace(m, r.automated(id))
		rate := 100
		if r.automated(id) {
			rate = r.speed()
			pace.BotSpeed = rate
		}
		m.Pace = &pace
		// Keep a short landing beat. Humans never wait for a client to
		// acknowledge animation completion, even on a suspended tab.
		r.readyAt = now.Add(time.Duration(pace.ThrowMS+pace.TravelMS+480) * time.Millisecond * 100 / time.Duration(rate))
		// Reserve reading time for everyone, even at 2× bot speed. Human
		// actions and the room subscription never wait for acknowledgements.
		r.readyAt = r.readyAt.Add(time.Duration(r.g.EventDelay(m.Serial)) * time.Millisecond)
	}
	// The next bot waits for shared announcements even when a purchase,
	// rather than the original roll, closed the period. Human turns have no timer.
	if round < r.g.Round {
		ms := r.g.BulletinDelay(round)
		if ms > 0 {
			if r.readyAt.Before(now) {
				r.readyAt = now
			}
			r.readyAt = r.readyAt.Add(time.Duration(ms) * time.Millisecond)
		}
	}
	if before != r.g.Current || r.g.Phase != phase || r.g.Round != round {
		r.waiting = now
	}
	return nil
}

func movePace(m *game.Move, automated bool) game.MovePace {
	// Account for the actual path (including roadblocks), not the dice sum.
	perStep := [4]int{234, 234, 159, 114}
	overhead, limit, throw := 125, 2050, 1980
	if automated {
		perStep = [4]int{248, 248, 167, 120}
		overhead, limit, throw = 138, 2150, 1440
	}
	dice := len(m.Dice)
	if dice == 0 {
		throw = 0
	}
	return game.MovePace{ThrowMS: throw, TravelMS: min(limit, overhead+len(m.Path)*perStep[min(dice, 3)])}
}

// update is called by a single shared clock. No goroutines are kept per bot.
func (r *room) update(now time.Time) {
	if r.expired {
		return
	}
	if (r.g == nil || r.g.Phase == "done") && now.Sub(r.lastSeen) > idleTTL {
		r.expired = true
		r.notify()
		return
	}
	online, changed := 0, false
	for i := range r.members {
		m := &r.members[i]
		if m.Bot {
			continue
		}
		if m.Online && now.Sub(m.seen) > offlineAfter {
			m.Online = false
			if r.g != nil && r.g.Current == i {
				r.schedule(now)
			}
			changed = true
		}
		if m.Online {
			online++
		}
	}
	if online > 0 && !r.members[r.host].Online && now.Sub(r.members[r.host].seen) > time.Minute {
		r.elect()
		changed = true
	}
	if online > 0 && r.g != nil && r.g.Phase != "done" && !r.paused && r.automated(r.g.Current) && !r.due.IsZero() && !now.Before(r.due) {
		id := r.g.Current
		if err := r.applyGame(id, r.g.BotAction(), now); err != nil {
			a := game.Action{Type: "skip"}
			if r.g.Phase == "roll" {
				a.Type = "roll"
			}
			_ = r.applyGame(id, a, now)
		}
		r.schedule(now)
		changed = true
	}
	if changed {
		r.notify()
	}
}

func newCode() string {
	return fmt.Sprintf("%06d", binary.LittleEndian.Uint32(randomBytes(4))%1000000)
}
