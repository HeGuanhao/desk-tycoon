package main

import (
	"errors"
	"os"
	"runtime"
	"strings"
	"syscall"
	"testing"
	"time"
	"unsafe"
)

func TestDesktopIconResources(t *testing.T) {
	if runtime.GOARCH != "amd64" {
		t.Skip("Windows release targets x64")
	}
	if unsafe.Sizeof(notifyData{}) != 976 || unsafe.Sizeof(windowMessage{}) != 48 {
		t.Fatal("unexpected Shell or User32 structure packing")
	}
	mod, _, _ := moduleHandle.Call(0)
	for _, size := range []uintptr{16, 20, 24, 32, 40, 48, 64, 96, 128, 256} {
		if gameIcon(mod, size) == 0 {
			t.Fatalf("missing icon at %d px", size)
		}
	}
}

func TestTrayOnDesktop(t *testing.T) {
	if os.Getenv("DESK_TYCOON_TRAY_TEST") != "1" {
		t.Skip("requires a Windows desktop session")
	}
	events := make(chan string, 8)
	tries := 0
	tray, err := newTray(trayOptions{
		saving: true, open: func() { events <- "opened" },
		manual:     func() { events <- "manual" },
		updates:    func() { events <- "updated" },
		updateText: func() string { return "检查更新" },
		warn:       func(msg string) { events <- msg },
		saveExit: func() error {
			tries++
			if tries == 1 {
				return errors.New("模拟只读目录")
			}
			events <- "saved"
			return nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	defer tray.close()
	if !strings.Contains(syscall.UTF16ToString(tray.data.tip[:]), "保存并退出") {
		t.Fatal("missing tray hint")
	}
	expect := func(id uintptr, want string) {
		t.Helper()
		sent, _, e := postMessage.Call(tray.data.window, wmCommand, id, 0)
		if sent == 0 {
			t.Fatal(e)
		}
		select {
		case got := <-events:
			if !strings.Contains(got, want) {
				t.Fatalf("got %q, want %q", got, want)
			}
		case <-time.After(4 * time.Second):
			t.Fatal("notification area command timeout")
		}
	}
	expect(menuManual, "manual")
	expect(menuUpdate, "updated")
	expect(menuQuit, "模拟只读目录")
	expect(menuOpen, "opened")
	expect(menuQuit, "saved")
	tray.close()
	if tries != 2 {
		t.Fatal("unexpected save count")
	}
}

func TestWindowsProxySelection(t *testing.T) {
	for input, want := range map[string]string{
		"": "", "proxy.invalid:8080": "http://proxy.invalid:8080",
		"http=first.invalid:3128;https=second.invalid:8888": "http://second.invalid:8888",
		"http=first.invalid:8080":                           "", "socks=example.invalid:1080": "",
		"https=untrusted.invalid:1234/path": "",
	} {
		got := ""
		if u := parseProxy(input); u != nil {
			got = u.String()
		}
		if got != want {
			t.Fatalf("proxy %q: %q, want %q", input, got, want)
		}
	}
}
