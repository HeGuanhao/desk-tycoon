package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"syscall"
	"testing"
	"time"
	"unsafe"
)

// Opt-in integration test for the packaged host. Only interact with the
// hidden tray window of our own child process, on a random loopback port.
func TestPackagedTrayRestart(t *testing.T) {
	src := os.Getenv("DESK_TYCOON_TRAY_EXE")
	if src == "" {
		t.Skip("set DESK_TYCOON_TRAY_EXE to the release build on a Windows desktop")
	}
	executable := filepath.Join(t.TempDir(), "工位大亨.exe")
	data, err := os.ReadFile(src)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(executable, data, 0700); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	defer cancel()
	client := &http.Client{Transport: &http.Transport{}, Timeout: 5 * time.Second}
	defer client.CloseIdleConnections()
	code, token := "", ""
	for launch := 0; launch < 2; launch++ {
		cmd := exec.CommandContext(ctx, executable, "-addr", "127.0.0.1:0", "-open=false")
		cmd.Dir = t.TempDir()
		cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
		output, err := cmd.StdoutPipe()
		if err != nil {
			t.Fatal(err)
		}
		cmd.Stderr = os.Stderr
		if err = cmd.Start(); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			if cmd.ProcessState == nil {
				_ = cmd.Process.Kill()
				_ = cmd.Wait()
			}
		})
		url := ""
		scanner := bufio.NewScanner(output)
		for scanner.Scan() {
			url = regexp.MustCompile(`http://127\.0\.0\.1:\d+`).FindString(scanner.Text())
			if url != "" {
				break
			}
		}
		if url == "" {
			t.Fatal("no loopback server")
		}
		type snapshot struct {
			Code, Token    string
			Version        uint64
			Paused, Saving bool
		}
		post := func(path string, in map[string]any) snapshot {
			t.Helper()
			body, _ := json.Marshal(in)
			res, e := client.Post(url+"/api/"+path, "application/json", bytes.NewReader(body))
			if e != nil {
				t.Fatal(e)
			}
			defer res.Body.Close()
			var s snapshot
			if res.StatusCode != 200 || json.NewDecoder(res.Body).Decode(&s) != nil || !s.Saving {
				t.Fatal("bad snapshot", path, res.StatusCode)
			}
			return s
		}
		if launch == 0 {
			s := post("create", map[string]any{"quick": true, "limit": 2, "rounds": 20, "name": "林晓"})
			code, token = s.Code, s.Token
			if !post("action", map[string]any{"code": code, "token": token, "type": "pause", "version": s.Version}).Paused {
				t.Fatal("pause failed")
			}
		} else if s := post("watch", map[string]any{"code": code, "token": token}); s.Code != code || !s.Paused {
			t.Fatal("room, seat or paused state lost")
		}
		var wnd uintptr
		for {
			wnd, _, _ = user32.NewProc("FindWindowExW").Call(0, wnd, uintptr(unsafe.Pointer(wide("DeskTycoon.NotificationArea"))), 0)
			if wnd == 0 {
				t.Fatal("notification window not found")
			}
			var pid uint32
			user32.NewProc("GetWindowThreadProcessId").Call(wnd, uintptr(unsafe.Pointer(&pid)))
			if int(pid) == cmd.Process.Pid {
				break
			}
		}
		if ok, _, _ := user32.NewProc("IsWindowVisible").Call(wnd); ok != 0 {
			t.Fatal("unexpected host window")
		}
		if ok, _, e := postMessage.Call(wnd, wmCommand, menuQuit, 0); ok == 0 {
			t.Fatal(e)
		}
		if err = cmd.Wait(); err != nil {
			t.Fatal(err)
		}
		if _, err = os.Stat(filepath.Join(filepath.Dir(executable), "desk-tycoon-data", code+".gwroom")); err != nil {
			t.Fatal(err)
		}
	}
}
