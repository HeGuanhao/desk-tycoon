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
			wnd, _, _ = user32.NewProc("FindWindowExW").Call(0, wnd, uintptr(unsafe.Pointer(wide(trayClass))), 0)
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

// Shell_NotifyIconGetRect also works when the icon is in the overflow area.
// Windows identifies a GUID icon by its GUID (the path is only used to derive it).
func registeredTrayIcon(exe string) bool {
	type identifier struct {
		size   uint32
		window uintptr
		id     uint32
		guid   [16]byte
	}
	var bounds [4]int32
	key := identifier{guid: trayGUID(exe)}
	key.size = uint32(unsafe.Sizeof(key))
	status, _, _ := shell32.NewProc("Shell_NotifyIconGetRect").Call(uintptr(unsafe.Pointer(&key)), uintptr(unsafe.Pointer(&bounds)))
	return int32(status) >= 0
}

func TestPackagedTrayHandoff(t *testing.T) {
	src := os.Getenv("DESK_TYCOON_TRAY_EXE")
	if src == "" {
		t.Skip("requires a packaged host and Windows desktop")
	}
	if trayWindow("") != 0 {
		t.Skip("leave the running desktop game alone")
	}
	for _, legacy := range []bool{true, false} {
		name := "new"
		if legacy {
			name = "legacy"
		}
		t.Run(name, func(t *testing.T) {
			exe := filepath.Join(t.TempDir(), "接管测试.exe")
			data, err := os.ReadFile(src)
			if err != nil {
				t.Fatal(err)
			}
			if err = os.WriteFile(exe, data, 0700); err != nil {
				t.Fatal(err)
			}
			parent, err := os.Executable()
			if err != nil {
				t.Fatal(err)
			}
			var release func()
			if !legacy {
				release, _, err = claimTray("parent", false)
				if err != nil || release == nil {
					t.Fatal("cannot hold test lease", err)
				}
				defer func() {
					if release != nil {
						release()
					}
				}()
				// The parent lease is closed explicitly below, after the
				// child has signaled readiness just as in the real updater.
			}
			host, err := newTray(trayOptions{profile: "parent"})
			if err != nil {
				t.Fatal(err)
			}
			defer host.close()
			ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			defer cancel()
			cmd := exec.CommandContext(ctx, exe, "-addr", "127.0.0.1:0", "-data", "off", "-open=false")
			cmd.Env = append(os.Environ(), resumeKey+"=0")
			cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
			out, err := cmd.StdoutPipe()
			if err != nil {
				t.Fatal(err)
			}
			cmd.Stderr = os.Stderr
			if err = cmd.Start(); err != nil {
				t.Fatal(err)
			}
			defer func() {
				if cmd.ProcessState == nil {
					_ = cmd.Process.Kill()
					_ = cmd.Wait()
				}
			}()
			scan := bufio.NewScanner(out)
			ready := false
			for scan.Scan() {
				if bytes.HasPrefix(scan.Bytes(), []byte("DeskTycoonReady ")) {
					ready = true
					break
				}
			}
			if !ready {
				t.Fatal("replacement did not recover")
			}
			time.Sleep(240 * time.Millisecond)
			if !registeredTrayIcon(parent) || registeredTrayIcon(exe) {
				t.Fatal("icon changed before the parent released it")
			}
			host.close()
			if release != nil {
				release()
				release = nil
			}
			until := time.Now().Add(4 * time.Second)
			for !registeredTrayIcon(exe) && time.Now().Before(until) {
				time.Sleep(35 * time.Millisecond)
			}
			wnd := trayWindow("")
			if int(trayOwner(wnd)) != cmd.Process.Pid || !registeredTrayIcon(exe) || registeredTrayIcon(parent) {
				t.Fatal("icon did not transfer cleanly")
			}
			// A custom address and different data path cannot create another
			// host. In particular, it must not open or create the new profile.
			dir := filepath.Join(t.TempDir(), "未启用的存档")
			other := exec.CommandContext(ctx, exe, "-addr", "127.0.0.1:0", "-data", dir, "-open=false")
			output, err := other.CombinedOutput()
			if _, statErr := os.Stat(dir); err != nil || !os.IsNotExist(statErr) || !bytes.Contains(output, []byte("DT-S306")) {
				t.Fatalf("second host launched: %s %v", output, err)
			}
			if ok, _, err := postMessage.Call(wnd, wmCommand, menuQuit, 0); ok == 0 {
				t.Fatal(err)
			}
			if err := cmd.Wait(); err != nil {
				t.Fatal(err)
			}
			if registeredTrayIcon(exe) {
				t.Fatal("icon remained after a clean exit")
			}
			last, busy, err := trayLease(trayClass)
			if err != nil {
				t.Fatal(err)
			}
			_ = syscall.CloseHandle(last)
			if busy {
				t.Fatal("lease survived shutdown")
			}
		})
	}
}
