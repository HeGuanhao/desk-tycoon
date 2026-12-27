package main

import (
	"fmt"
	"os"
	"syscall"
	"testing"
	"time"
)

func TestTrayLeaseAtomicAndReusable(t *testing.T) {
	name := fmt.Sprintf("DeskTycoon.Test.Lease.%d", os.Getpid())
	type result struct {
		h    syscall.Handle
		busy bool
		err  error
	}
	const total = 32
	claims := make(chan result, total)
	for n := 0; n < total; n++ {
		go func() {
			h, busy, err := trayLease(name)
			claims <- result{h, busy, err}
		}()
	}
	var handles []syscall.Handle
	owners := 0
	for n := 0; n < total; n++ {
		c := <-claims
		if c.err != nil {
			t.Error(c.err)
			continue
		}
		handles = append(handles, c.h)
		if !c.busy {
			owners++
		}
	}
	for _, h := range handles {
		_ = syscall.CloseHandle(h)
	}
	if owners != 1 {
		t.Fatalf("%d owners for simultaneous launches", owners)
	}
	h, busy, err := trayLease(name)
	if err != nil {
		t.Fatal(err)
	}
	defer syscall.CloseHandle(h)
	if busy {
		t.Fatal("session lock outlived its last handle")
	}
}

func TestTrayGUIDStablePerPath(t *testing.T) {
	id := trayGUID("C:/Games/工位大亨/desk-tycoon.exe")
	if id == [16]byte{} || id != trayGUID("c:/games/工位大亨/./DESK-TYCOON.EXE") ||
		id == trayGUID("D:/Games/工位大亨/desk-tycoon.exe") {
		t.Fatal("Windows tray identity must survive updates but not path changes")
	}
}

func TestTrayReopenOnlyMatchingProfile(t *testing.T) {
	if os.Getenv("DESK_TYCOON_TRAY_TEST") != "1" {
		t.Skip("requires a desktop")
	}
	old := trayClass
	trayClass = fmt.Sprintf("DeskTycoon.Test.Activation.%d", os.Getpid())
	defer func() { trayClass = old }()
	release, previous, err := claimTray("a", false)
	if err != nil || release == nil || previous != 0 {
		t.Fatal(err)
	}
	defer release()
	opens := make(chan bool, 16)
	host, err := newTray(trayOptions{profile: "a", open: func() { opens <- true }})
	if err != nil {
		t.Fatal(err)
	}
	defer host.close()
	if trayWindow(trayTitle("a")) != host.data.window || trayWindow(trayTitle("b")) != 0 {
		t.Fatal("profile mismatch")
	}
	// Hold the mismatch dialog slot to simulate it already being shown.
	guard, _, err := trayLease(trayClass + ".Notice")
	if err != nil {
		t.Fatal(err)
	}
	defer syscall.CloseHandle(guard)
	for _, args := range []struct {
		profile string
		open    bool
	}{{"b", true}, {"a", false}, {"", true}} {
		if duplicate, _, err := claimTray(args.profile, args.open); err != nil || duplicate != nil {
			t.Fatal("duplicate host", err)
		}
	}
	select {
	case <-opens:
		t.Fatal("opened a different profile or ignored -open=false")
	case <-time.After(75 * time.Millisecond):
	}
	for n := 0; n < 8; n++ {
		if duplicate, _, err := claimTray("a", true); err != nil || duplicate != nil {
			t.Fatal("duplicate host", err)
		}
	}
	select {
	case <-opens:
	case <-time.After(2 * time.Second):
		t.Fatal("running host did not receive open request")
	}
	select {
	case <-opens:
		t.Fatal("a burst of shortcuts opened multiple browser pages")
	case <-time.After(150 * time.Millisecond):
	}
}
