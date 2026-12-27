package main

import (
	"fmt"
	"log"
	"os"
	"syscall"
	"time"
	"unsafe"

	"github.com/HeGuanhao/desk-tycoon/internal/diagnostic"
)

// One desktop host per interactive Windows session. The name deliberately
// excludes the executable, port, version and save directory. Isolated test
// builds can select a private window class at link time.
var trayClass = "DeskTycoon.NotificationArea"

var (
	createMutex = kernel32.NewProc("CreateMutexW")
	findWindow  = user32.NewProc("FindWindowExW")
	windowPID   = user32.NewProc("GetWindowThreadProcessId")
)

// Retain a handle, not ownership by a particular OS thread. The last
// handle disappears even after a crash, without leaving a lock file.
func trayLease(name string) (syscall.Handle, bool, error) {
	h, _, err := createMutex.Call(0, 0, uintptr(unsafe.Pointer(wide("Local\\"+name))))
	if h == 0 {
		return 0, false, fmt.Errorf("CreateMutexW: %w", err)
	}
	return syscall.Handle(h), err == syscall.ERROR_ALREADY_EXISTS, nil
}

// The hidden window carries a fingerprint, never a path or a URL. The
// original host opens its own listening address, including a custom port.
func trayTitle(profile string) string { return "工位大亨 · " + version + " · " + profile }

func trayWindow(title string) uintptr {
	var match *uint16
	if title != "" {
		match = wide(title)
	}
	wnd, _, _ := findWindow.Call(0, 0, uintptr(unsafe.Pointer(wide(trayClass))), uintptr(unsafe.Pointer(match)))
	return wnd
}

func trayOwner(wnd uintptr) uint32 {
	var pid uint32
	windowPID.Call(wnd, uintptr(unsafe.Pointer(&pid)))
	return pid
}

// launchReplacement starts the verified child before the parent exits.
// Only a direct child of the running host may share the lease. This also
// works with older updaters whose tray predates the named mutex.
func claimTray(profile string, open bool) (release func(), predecessor uintptr, err error) {
	var parent int
	if resuming {
		parent = os.Getppid()
	}
	deadline := time.Now().Add(3 * time.Second)
	for {
		h, busy, err := trayLease(trayClass)
		if err != nil {
			return nil, 0, err
		}
		wnd := trayWindow("")
		if (!busy && wnd == 0) || (parent > 0 && wnd != 0 && int(trayOwner(wnd)) == parent) {
			return func() { _ = syscall.CloseHandle(h) }, wnd, nil
		}
		_ = syscall.CloseHandle(h)
		if resuming {
			return nil, 0, fmt.Errorf("更新时另一个游戏进程已占用托盘")
		}
		if !open {
			log.Printf("[%s] 工位大亨已在运行，跳过重复启动。", diagnostic.Instance)
			return nil, 0, nil
		}
		if wnd == 0 && time.Now().Before(deadline) {
			// The winner of a double click may still be restoring saves.
			time.Sleep(50 * time.Millisecond)
			continue
		}
		if wnd != 0 && profile != "" && trayWindow(trayTitle(profile)) == wnd {
			if ok, _, _ := postMessage.Call(wnd, trayReopen, 0, 0); ok != 0 {
				return nil, 0, nil
			}
		}
		if !retryTrayLaunch() {
			return nil, 0, nil
		}
		deadline = time.Now().Add(3 * time.Second)
	}
}

// A burst of clicks on a second installation should not stack dialogs.
func retryTrayLaunch() bool {
	h, busy, err := trayLease(trayClass + ".Notice")
	if err != nil {
		return false
	}
	defer syscall.CloseHandle(h)
	if busy {
		return false
	}
	msg := "[" + diagnostic.Instance + "] 工位大亨已经在运行或正在启动。每个 Windows 桌面只保留一个游戏托盘图标。\n\n继续当前游戏，请点「取消」，再单击托盘小人。\n若要切换版本或存档目录，请先右键小人选择「保存并退出」，再点「重试」。"
	log.Print(msg)
	return retryLaunch(msg)
}
