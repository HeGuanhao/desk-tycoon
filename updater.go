package main

import (
	"bufio"
	"context"
	"crypto/sha256"
	"debug/buildinfo"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/server"
	"github.com/HeGuanhao/desk-tycoon/internal/update"
)

// The replacement is a normal desktop process, launched directly without a
// shell. Only our own validated release and the original launch options are used.
const resumeKey = "DESK_TYCOON_UPDATE_RESUME"

var (
	errSaveUpdate    = errors.New("[DT-D201] 对局保存失败，当前服务继续运行。请检查存档目录后再试。")
	errInstall       = errors.New("[DT-U704] 无法替换程序，请检查文件夹写入权限或文件占用。当前版本仍可使用。")
	errBackup        = errors.New("[DT-U704] 无法使用程序旁的 .bak 备份文件，请将该文件移到别处，再检查更新。")
	errInvalidUpdate = errors.New("[DT-U703] 下载的程序与发布的 Windows 版本不符，已取消更新。")
	errRestart       = errors.New("[DT-U705] 新版未能恢复服务，已回到更新前的版本。")
	errRollback      = errors.New("[DT-U706] 未能还原程序文件。存档已保留，请退出后从旁边的 .bak 恢复或手动下载。")
)

type gameService struct {
	app     *server.Server
	http    *http.Server
	served  chan error
	address string
}

func (s *gameService) serve(listener net.Listener) {
	s.address = listener.Addr().String()
	s.http = &http.Server{
		Handler: s.app, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 25 * time.Second, IdleTimeout: 65 * time.Second, MaxHeaderBytes: 16384,
	}
	s.served = make(chan error, 1)
	srv, done := s.http, s.served
	go func() { done <- srv.Serve(listener) }()
}
func (s *gameService) close() {
	_ = s.http.Close()
	<-s.served
}

type installJob struct {
	file, tag string
	hash      [sha256.Size]byte
	reply     chan error
	automatic bool
}

type installation struct {
	current  string
	original os.FileInfo
	jobs     chan installJob
}

func desktopUpdates(ctx context.Context, app *server.Server, data string, auto, dev bool) *installation {
	if runtime.GOOS != "windows" || runtime.GOARCH != "amd64" || desktop != "1" || dev || !update.Stable(version) || data == "" || data == "off" {
		return nil
	}
	exe, err := os.Executable()
	if err != nil {
		return nil
	}
	info, err := os.Lstat(exe)
	if err != nil || !info.Mode().IsRegular() {
		return nil
	}
	installer := &installation{current: exe, original: info, jobs: make(chan installJob)}
	app.Updates = update.New(ctx, update.Options{
		Current: version, Dir: filepath.Dir(exe), Data: data, Auto: auto, Proxy: desktopProxy(),
		Idle: app.IdleForUpdate,
		Install: func(file, tag string, hash [sha256.Size]byte, automatic bool) error {
			job := installJob{file, tag, hash, make(chan error, 1), automatic}
			if !job.verified(ctx) {
				return errInvalidUpdate
			}
			select {
			case installer.jobs <- job:
				return <-job.reply
			case <-ctx.Done():
				return errInstall
			}
		},
	})
	return installer
}

func isGame(path string) bool {
	st, err := os.Lstat(path)
	if err != nil || !st.Mode().IsRegular() {
		return false
	}
	info, err := buildinfo.ReadFile(path)
	return err == nil && info.Path == "github.com/HeGuanhao/desk-tycoon"
}

func matchesHash(path string, want [sha256.Size]byte) bool {
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	h := sha256.New()
	if _, err = io.Copy(h, f); err != nil {
		return false
	}
	return [sha256.Size]byte(h.Sum(nil)) == want
}

func (job installJob) verified(ctx context.Context) bool {
	if !isGame(job.file) || !matchesHash(job.file, job.hash) {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, job.file, "-version").Output()
	return err == nil && strings.TrimSpace(string(out)) == "Desk Tycoon "+job.tag
}

// Keep one old executable beside the new one. Never overwrite a user's
// unrelated .bak file. No data directory or working directory is moved.
func (i *installation) replace(job installJob) error {
	backup := i.current + ".bak"
	st, err := os.Lstat(i.current)
	if err != nil || !os.SameFile(i.original, st) || filepath.Dir(job.file) != filepath.Dir(i.current) || !matchesHash(job.file, job.hash) {
		return errInstall
	}
	if _, err = os.Lstat(backup); !errors.Is(err, os.ErrNotExist) && !isGame(backup) {
		return errBackup
	}
	if err = os.Rename(i.current, backup); err != nil {
		return errInstall
	}
	if err = os.Rename(job.file, i.current); err != nil {
		if i.restore() != nil {
			return errRollback
		}
		return errInstall
	}
	return nil
}
func (i *installation) restore() error {
	backup := i.current + ".bak"
	st, err := os.Lstat(backup)
	if err != nil || !os.SameFile(i.original, st) {
		return errRollback
	}
	for n := 0; n < 25; n++ {
		if os.Rename(backup, i.current) == nil {
			return nil
		}
		time.Sleep(80 * time.Millisecond)
	}
	return errRollback
}

func (s *gameService) upgrade(i *installation, job installJob, launch func(string, string, string, int) error) error {
	if job.automatic {
		if !s.app.StopIfIdle() {
			return update.ErrBusy
		}
	} else if err := s.app.SaveAndStop(); err != nil {
		return errSaveUpdate
	}
	if err := i.replace(job); err != nil {
		s.app.ResumeAfterFailedUpdate()
		return err
	}
	n := s.app.SavedMatches()
	s.close()
	if err := launch(i.current, job.tag, s.address, n); err == nil {
		return nil
	}
	recovery := i.restore()
	s.app.ResumeAfterFailedUpdate()
	var listener net.Listener
	var err error
	for retry := 0; retry < 25; retry++ {
		listener, err = net.Listen("tcp", s.address)
		if err == nil {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if err != nil {
		// The original port was taken during the hand-off. Surface the failure
		// rather than silently serving a different URL or discarding the save.
		s.served <- fmt.Errorf("原端口无法重新打开，对局已保存，请重新启动。%w", err)
	} else {
		s.serve(listener)
	}
	if recovery != nil {
		return errRollback
	}
	return errRestart
}

func readyLine(tag string) string { return "DeskTycoonReady " + tag }

func launchReplacement(exe, tag, address string, expected int) error {
	args := append([]string{}, os.Args[1:]...)
	args = append(args, "-addr", address)
	cmd := exec.Command(exe, args...)
	cmd.Env = append(os.Environ(), resumeKey+"="+strconv.Itoa(expected))
	pipe, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	defer pipe.Close()
	if err = cmd.Start(); err != nil {
		return err
	}
	ready := make(chan bool, 1)
	go func() {
		scan := bufio.NewScanner(pipe)
		for scan.Scan() {
			if scan.Text() == readyLine(tag) {
				ready <- true
				return
			}
		}
		ready <- false
	}()
	select {
	case ok := <-ready:
		if ok {
			// The child owns the tray, port and games from now on.
			_ = cmd.Process.Release()
			return nil
		}
	case <-time.After(25 * time.Second):
	}
	// Only the process just started above can be stopped here.
	_ = cmd.Process.Kill()
	_ = cmd.Wait()
	return errRestart
}
