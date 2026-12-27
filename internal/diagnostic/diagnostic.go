// Package diagnostic keeps a small local history of failures. Do not pass
// request bodies, tokens, player data, or OS error strings to the journal.
package diagnostic

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

const (
	Data        = "DT-D200"
	Save        = "DT-D201"
	Room        = "DT-D202"
	ReadPrefs   = "DT-D203"
	WritePrefs  = "DT-D204"
	Path        = "DT-S301"
	Port        = "DT-S302"
	Tray        = "DT-S303"
	Server      = "DT-S304"
	Browser     = "DT-S305"
	Instance    = "DT-S306"
	Panic       = "DT-G601"
	Interrupted = "DT-G602"
	Request     = "DT-G603"
)

var writeMu sync.Mutex

const maxSize = 256 * 1024
const marker = "DeskTycoon running v1\n"

func directory(data string) (string, error) {
	if data == "" || data == "off" {
		return "", os.ErrNotExist
	}
	dir := filepath.Join(data, "Logs")
	if err := os.Mkdir(dir, 0700); err != nil && !os.IsExist(err) {
		return "", err
	}
	info, err := os.Lstat(dir)
	if err != nil || !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
		return "", os.ErrInvalid
	}
	return dir, nil
}

// Record intentionally does not include the panic value, paths or function
// arguments. For code faults, keep a few frame names and source line numbers.
func Record(data, version, code string) {
	dir, err := directory(data)
	if err != nil {
		return
	}
	writeMu.Lock()
	defer writeMu.Unlock()
	path := filepath.Join(dir, "diagnostics.log")
	if info, err := os.Lstat(path); err == nil {
		if !info.Mode().IsRegular() {
			return
		}
		if info.Size() >= maxSize {
			if os.Rename(path, path+".1") != nil {
				return
			}
		}
	}
	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0600)
	if err != nil {
		return
	}
	defer f.Close()
	fmt.Fprintf(f, "%s [%s] %s\n", time.Now().Format(time.RFC3339), code, version)
	if code != Panic && code != Request {
		return
	}
	var callers [18]uintptr
	n := runtime.Callers(2, callers[:])
	frames := runtime.CallersFrames(callers[:n])
	for {
		frame, more := frames.Next()
		if strings.Contains(frame.Function, "desk-tycoon") {
			fmt.Fprintf(f, "  %s (%s:%d)\n", frame.Function, filepath.Base(frame.File), frame.Line)
		}
		if !more {
			break
		}
	}
}

// Begin is used by the Windows desktop build. An open marker cannot be
// removed on Windows, so a second process (including the update hand-off)
// never reports an actively running instance as a crash. After a forced exit
// only the exact marker written by this application can be consumed.
func Begin(data, version string) (closeSession func(), interrupted bool, err error) {
	dir, err := directory(data)
	if err != nil {
		return nil, false, err
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, false, err
	}
	for _, e := range entries {
		if !e.Type().IsRegular() || !strings.HasPrefix(e.Name(), "session-") || !strings.HasSuffix(e.Name(), ".pending") {
			continue
		}
		info, err := e.Info()
		if err != nil || info.Size() != int64(len(marker)) {
			continue
		}
		file := filepath.Join(dir, e.Name())
		if old, err := os.ReadFile(file); err == nil && string(old) == marker && os.Remove(file) == nil {
			interrupted = true
		}
	}
	if interrupted {
		Record(data, version, Interrupted)
	}
	f, err := os.CreateTemp(dir, "session-*.pending")
	if err != nil {
		return nil, interrupted, err
	}
	finish := func() { _ = f.Close(); _ = os.Remove(f.Name()) }
	if _, err = f.WriteString(marker); err == nil {
		err = f.Sync()
	}
	if err != nil {
		finish()
		return nil, interrupted, err
	}
	return finish, interrupted, nil
}
