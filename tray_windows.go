package main

// The tray owns a hidden top-level window so it also receives TaskbarCreated
// when Explorer restarts. All window and shell calls run on the same OS thread.

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const (
	wmClose        = 0x0010
	wmEndSession   = 0x0016
	wmCommand      = 0x0111
	wmTimer        = 0x0113
	wmContextMenu  = 0x007b
	wmLeftUp       = 0x0202
	wmRightUp      = 0x0205
	ninSelect      = 0x0400
	ninKeySelect   = 0x0401
	trayNotify     = 0x8001
	trayShutdown   = 0x8002
	trayReopen     = 0x8003
	trayID         = 1
	menuOpen       = 1001
	menuQuit       = 1002
	menuUpdate     = 1003
	menuManual     = 1004
	nimAdd         = 0
	nimModify      = 1
	nimDelete      = 2
	nimSetVersion  = 4
	notifyVersion4 = 4
	nifMessage     = 1
	nifIcon        = 2
	nifTip         = 4
	nifGUID        = 32
	nifShowTip     = 128
	imageIcon      = 1
	lrShared       = 0x8000
	idApplication  = 32512
)

var (
	kernel32         = syscall.NewLazyDLL("kernel32.dll")
	user32           = windowsLibrary("user32.dll")
	shell32          = windowsLibrary("shell32.dll")
	moduleHandle     = kernel32.NewProc("GetModuleHandleW")
	messageBox       = user32.NewProc("MessageBoxW")
	registerClass    = user32.NewProc("RegisterClassW")
	unregisterClass  = user32.NewProc("UnregisterClassW")
	registerMessage  = user32.NewProc("RegisterWindowMessageW")
	createWindow     = user32.NewProc("CreateWindowExW")
	destroyWindow    = user32.NewProc("DestroyWindow")
	defWindowProc    = user32.NewProc("DefWindowProcW")
	postMessage      = user32.NewProc("PostMessageW")
	postQuitMessage  = user32.NewProc("PostQuitMessage")
	getMessage       = user32.NewProc("GetMessageW")
	translateMessage = user32.NewProc("TranslateMessage")
	dispatchMessage  = user32.NewProc("DispatchMessageW")
	loadImage        = user32.NewProc("LoadImageW")
	systemMetrics    = user32.NewProc("GetSystemMetrics")
	createMenu       = user32.NewProc("CreatePopupMenu")
	destroyMenu      = user32.NewProc("DestroyMenu")
	appendMenu       = user32.NewProc("AppendMenuW")
	getCursorPos     = user32.NewProc("GetCursorPos")
	foreground       = user32.NewProc("SetForegroundWindow")
	trackMenu        = user32.NewProc("TrackPopupMenu")
	setTimer         = user32.NewProc("SetTimer")
	killTimer        = user32.NewProc("KillTimer")
	notifyIcon       = shell32.NewProc("Shell_NotifyIconW")
)

// Don't search the download directory for system DLLs.
func windowsLibrary(name string) *syscall.LazyDLL {
	var path [syscall.MAX_PATH + 1]uint16
	n, _, _ := kernel32.NewProc("GetSystemDirectoryW").Call(uintptr(unsafe.Pointer(&path[0])), uintptr(len(path)))
	if n == 0 || n >= uintptr(len(path)) {
		panic("无法定位 Windows 系统目录")
	}
	return syscall.NewLazyDLL(filepath.Join(syscall.UTF16ToString(path[:]), name))
}

type windowClass struct {
	style                              uint32
	proc                               uintptr
	classExtra, windowExtra            int32
	instance, icon, cursor, background uintptr
	menu, name                         *uint16
}

type screenPoint struct{ x, y int32 }
type windowMessage struct {
	window  uintptr
	id      uint32
	w, l    uintptr
	time    uint32
	point   screenPoint
	private uint32
}

type notifyData struct {
	size                uint32
	window              uintptr
	id, flags, callback uint32
	icon                uintptr
	tip                 [128]uint16
	state, mask         uint32
	info                [256]uint16
	version             uint32
	title               [64]uint16
	infoFlags           uint32
	guid                [16]byte
	balloonIcon         uintptr
}

type nativeTray struct {
	trayOptions
	done                     chan struct{}
	data                     notifyData
	restart                  uintptr
	modern, exiting, visible bool
	lastOpen                 time.Time
}

func wide(text string) *uint16 {
	p, _ := syscall.UTF16PtrFromString(text)
	return p
}

func retryLaunch(msg string) bool {
	// MB_RETRYCANCEL | MB_ICONWARNING | MB_SETFOREGROUND
	answer, _, _ := messageBox.Call(0, uintptr(unsafe.Pointer(wide(msg))), uintptr(unsafe.Pointer(wide("工位大亨 · 检测到其他版本或安装位置"))), 0x05|0x30|0x10000)
	return answer == 4 // IDRETRY
}

func showProblem(msg string) {
	messageBox.Call(0, uintptr(unsafe.Pointer(wide(msg))), uintptr(unsafe.Pointer(wide("工位大亨 · Desk Tycoon"))), 0x10|0x10000)
}

func startTray(opts trayOptions) (func(), error) {
	t, err := newTray(opts)
	if err != nil {
		return nil, err
	}
	return t.close, nil
}

func newTray(opts trayOptions) (*nativeTray, error) {
	t := &nativeTray{trayOptions: opts, done: make(chan struct{})}
	started := make(chan error, 1)
	go t.loop(started)
	if err := <-started; err != nil {
		<-t.done
		return nil, err
	}
	return t, nil
}

func (t *nativeTray) close() {
	select {
	case <-t.done:
		return
	default:
		postMessage.Call(t.data.window, trayShutdown, 0, 0)
		<-t.done
	}
}

func gameIcon(instance, size uintptr) uintptr {
	icon, _, _ := loadImage.Call(instance, 1, imageIcon, size, size, lrShared)
	return icon
}

func (t *nativeTray) loop(started chan<- error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	defer close(t.done)
	mod, _, _ := moduleHandle.Call(0)
	name := wide(trayClass)
	wc := windowClass{proc: syscall.NewCallback(t.windowProc), instance: mod, name: name}
	cls, _, err := registerClass.Call(uintptr(unsafe.Pointer(&wc)))
	if cls == 0 {
		started <- fmt.Errorf("RegisterClassW: %w", err)
		return
	}
	defer unregisterClass.Call(cls, mod)
	t.restart, _, _ = registerMessage.Call(uintptr(unsafe.Pointer(wide("TaskbarCreated"))))
	// WS_EX_TOOLWINDOW, WS_POPUP without WS_VISIBLE. No taskbar entry.
	wnd, _, err := createWindow.Call(0x80, cls, uintptr(unsafe.Pointer(wide(trayTitle(t.profile)))), 0x80000000, 0, 0, 0, 0, 0, 0, mod, 0)
	if wnd == 0 {
		started <- fmt.Errorf("CreateWindowExW: %w", err)
		return
	}
	defer destroyWindow.Call(wnd)
	size, _, _ := systemMetrics.Call(49) // SM_CXSMICON
	icon := gameIcon(mod, size)
	if icon == 0 { // Local builds for an architecture without the x64 resource.
		icon, _, _ = loadImage.Call(0, idApplication, imageIcon, size, size, lrShared)
	}
	t.data = notifyData{size: uint32(unsafe.Sizeof(t.data)), window: wnd, id: trayID, flags: nifMessage | nifIcon | nifTip | nifShowTip, callback: trayNotify, icon: icon, version: notifyVersion4}
	if exe, e := os.Executable(); e == nil {
		t.data.guid = trayGUID(exe)
		t.data.flags |= nifGUID
	}
	tip := "工位大亨 · 单击打开，右键保存并退出"
	if !t.saving {
		tip = "工位大亨 · 临时模式，右键退出（不保存）"
	}
	copy(t.data.tip[:], syscall.StringToUTF16(tip))
	if t.initialOpen {
		t.lastOpen = time.Now()
	}
	if icon == 0 || !t.startIcon() {
		started <- errors.New("Windows 未能添加通知图标")
		return
	}
	defer func() {
		if t.visible {
			notifyIcon.Call(nimDelete, uintptr(unsafe.Pointer(&t.data)))
		}
	}()
	started <- nil
	var m windowMessage
	for {
		rc, _, _ := getMessage.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(rc) <= 0 {
			return
		}
		translateMessage.Call(uintptr(unsafe.Pointer(&m)))
		dispatchMessage.Call(uintptr(unsafe.Pointer(&m)))
	}
}

// Windows associates a notification GUID with the executable path. Keep
// the same identity across restarts and upgrades without tying portable
// copies in different folders to the old installation.
func trayGUID(exe string) (id [16]byte) {
	sum := sha256.Sum256([]byte("DeskTycoon.Tray\x00" + strings.ToLower(filepath.Clean(exe))))
	copy(id[:], sum[:])
	id[7] = id[7]&15 | 0x80 // GUID fields on Windows are little-endian.
	id[8] = id[8]&63 | 0x80
	return id
}

func (t *nativeTray) startIcon() bool {
	if t.predecessor != 0 && trayOwner(t.predecessor) != 0 {
		// The updater keeps its own icon until this process signals
		// readiness. Wait asynchronously so a failed update can roll back.
		ok, _, _ := setTimer.Call(t.data.window, trayID, 100, 0)
		return ok != 0
	}
	return t.restoreIcon()
}

func (t *nativeTray) restoreIcon() bool {
	if t.predecessor != 0 {
		if trayOwner(t.predecessor) != 0 {
			return false
		}
		t.predecessor = 0
	}
	if t.visible {
		if ok, _, _ := notifyIcon.Call(nimModify, uintptr(unsafe.Pointer(&t.data))); ok != 0 {
			return true
		}
	} else if t.data.flags&nifGUID != 0 {
		// A force-terminated host may have left a stale shell entry.
		notifyIcon.Call(nimDelete, uintptr(unsafe.Pointer(&t.data)))
	}

	ok, _, _ := notifyIcon.Call(nimAdd, uintptr(unsafe.Pointer(&t.data)))
	if ok == 0 {
		return false
	}
	ok, _, _ = notifyIcon.Call(nimSetVersion, uintptr(unsafe.Pointer(&t.data)))
	t.modern = ok != 0
	t.visible = true
	return true
}

func (t *nativeTray) windowProc(hwnd, msg, w, l uintptr) uintptr {
	switch msg {
	case trayNotify:
		event := l & 0xffff
		switch {
		case t.modern && (event == ninSelect || event == ninKeySelect), !t.modern && event == wmLeftUp:
			t.choose(menuOpen)
		case t.modern && event == wmContextMenu, !t.modern && event == wmRightUp:
			t.menu(hwnd)
		}
	case trayReopen:
		// Coalesce rapid launches, including the original double click.
		if time.Since(t.lastOpen) > 1500*time.Millisecond {
			t.choose(menuOpen)
		}
	case wmCommand:
		t.choose(w & 0xffff)
	case wmClose:
		t.choose(menuQuit)
	case wmEndSession:
		if w != 0 {
			_ = t.saveExit()
		}
	case trayShutdown:
		postQuitMessage.Call(0)
	case t.restart, wmTimer:
		if msg == 0 || t.data.window == 0 {
			return 0
		}
		if t.restoreIcon() {
			killTimer.Call(hwnd, trayID)
		} else if t.predecessor == 0 {
			// Explorer may send the broadcast before its notification
			// area accepts icons again.
			setTimer.Call(hwnd, trayID, 2000, 0)
		}
	default:
		v, _, _ := defWindowProc.Call(hwnd, msg, w, l)
		return v
	}
	return 0
}

func (t *nativeTray) choose(id uintptr) {
	if t.exiting {
		return
	}
	switch id {
	case menuOpen:
		if time.Since(t.lastOpen) > 500*time.Millisecond {
			t.lastOpen = time.Now()
			t.open()
		}
	case menuManual:
		if t.manual != nil {
			t.manual()
		}
	case menuUpdate:
		if t.updates != nil {
			t.updates()
		}
	case menuQuit:
		t.exiting = true
		if err := t.saveExit(); err != nil {
			t.warn("[DT-D201] 存档失败，游戏仍在运行。请检查存档目录的写入权限和磁盘空间，处理后重新选择「保存并退出」。\n\n" + err.Error())
			t.exiting = false
		}
	}
}

func (t *nativeTray) menu(hwnd uintptr) {
	menu, _, _ := createMenu.Call()
	if menu == 0 {
		return
	}
	defer destroyMenu.Call(menu)
	appendMenu.Call(menu, 0, menuOpen, uintptr(unsafe.Pointer(wide("打开工位大亨"))))
	if t.manual != nil {
		appendMenu.Call(menu, 0, menuManual, uintptr(unsafe.Pointer(wide("游戏说明书"))))
	}
	if t.updates != nil && t.updateText != nil {
		appendMenu.Call(menu, 0, menuUpdate, uintptr(unsafe.Pointer(wide(t.updateText()))))
	}
	appendMenu.Call(menu, 0x800, 0, 0) // MF_SEPARATOR
	exit := "保存并退出"
	if !t.saving {
		exit = "退出（临时模式，不保存）"
	}
	appendMenu.Call(menu, 0, menuQuit, uintptr(unsafe.Pointer(wide(exit))))
	var pt screenPoint
	getCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	foreground.Call(hwnd)
	// TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_NONOTIFY
	id, _, _ := trackMenu.Call(menu, 0x182, uintptr(pt.x), uintptr(pt.y), 0, hwnd, 0)
	postMessage.Call(hwnd, 0, 0, 0)
	t.choose(id)
}
