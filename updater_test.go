package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"github.com/HeGuanhao/desk-tycoon/internal/server"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestUpdateGuardsLocalFiles(t *testing.T) {
	dir := t.TempDir()
	exe := filepath.Join(dir, "工位 大亨.exe")
	updateFile := filepath.Join(dir, "download.exe")
	if err := os.WriteFile(exe, []byte("old"), 0700); err != nil {
		t.Fatal(err)
	}
	before, err := os.Stat(exe)
	if err != nil {
		t.Fatal(err)
	}
	host := installation{current: exe, original: before}
	job := installJob{file: updateFile, hash: sha256.Sum256([]byte("new"))}
	if err = os.WriteFile(updateFile, []byte("wrong"), 0700); err != nil {
		t.Fatal(err)
	}
	if host.replace(job) != errInstall || job.verified(context.Background()) {
		t.Fatal("unverified data")
	}
	if err = os.WriteFile(updateFile, []byte("new"), 0700); err != nil {
		t.Fatal(err)
	}
	if job.verified(context.Background()) {
		t.Fatal("accepted a non-game file")
	}
	if err = os.WriteFile(exe+".bak", []byte("user file"), 0600); err != nil {
		t.Fatal(err)
	}
	if host.replace(job) != errBackup {
		t.Fatal("unrelated backup")
	}
	for file, expected := range map[string]string{exe: "old", exe + ".bak": "user file", updateFile: "new"} {
		got, err := os.ReadFile(file)
		if err != nil || string(got) != expected {
			t.Fatal("unexpected change", err)
		}
	}
}

func TestFailedLaunchRestoresFileListenerAndMatch(t *testing.T) {
	dir := t.TempDir()
	exe := filepath.Join(dir, "desk-tycoon.exe")
	updateFile := filepath.Join(dir, "download.exe")
	if err := os.WriteFile(exe, []byte("old"), 0700); err != nil {
		t.Fatal(err)
	}
	before, err := os.Stat(exe)
	if err != nil {
		t.Fatal(err)
	}
	host := installation{current: exe, original: before}
	if err = os.WriteFile(updateFile, []byte("new"), 0700); err != nil {
		t.Fatal(err)
	}
	job := installJob{file: updateFile, tag: "v2.0.0", hash: sha256.Sum256([]byte("new"))}
	web, err := fs.Sub(assets, "web")
	if err != nil {
		t.Fatal(err)
	}
	app := server.New(web, nil)
	data := filepath.Join(dir, "data")
	if _, err = app.Load(data); err != nil {
		t.Fatal(err)
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	svc := &gameService{app: app}
	svc.serve(ln)
	defer svc.close()
	addr := svc.address
	cli := http.Client{Transport: &http.Transport{DisableKeepAlives: true}, Timeout: 5 * time.Second}
	type response struct {
		Code, Token string
		Version     uint64
		Paused      bool
	}
	request := func(path string, body any) response {
		t.Helper()
		data, _ := json.Marshal(body)
		resp, e := cli.Post("http://"+addr+"/api/"+path, "application/json", bytes.NewReader(data))
		if e != nil {
			t.Fatal(e)
		}
		defer resp.Body.Close()
		var result response
		payload, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != 200 || json.Unmarshal(payload, &result) != nil {
			t.Fatalf("%s returned %d", path, resp.StatusCode)
		}
		return result
	}
	s := request("create", map[string]any{"quick": true, "limit": 2, "rounds": 20, "name": "甲"})
	attempts := 0
	launch := func(path, tag, listen string, expected int) error {
		attempts++
		if path != exe || tag != job.tag || listen != addr || expected != 1 {
			t.Error("incorrect hand-off")
		}
		return errors.New("test startup failed")
	}
	// A write error must prevent any switch and leave the old server writable.
	if err = os.Rename(data, data+".unavailable"); err != nil {
		t.Fatal(err)
	}
	if got := svc.upgrade(&host, job, launch); got != errSaveUpdate || attempts != 0 {
		t.Fatal("bad save must stop update", got)
	}
	if err = os.Rename(data+".unavailable", data); err != nil {
		t.Fatal(err)
	}
	paused := request("action", map[string]any{"code": s.Code, "token": s.Token, "version": s.Version, "type": "pause"})
	if !paused.Paused {
		t.Fatal("old game no longer writable")
	}
	if got := svc.upgrade(&host, job, launch); got != errRestart || attempts != 1 {
		t.Fatal("rollback failed", got)
	}
	restored, err := os.ReadFile(exe)
	if err != nil || strings.TrimSpace(string(restored)) != "old" || svc.address != addr {
		t.Fatal("original file and port not restored")
	}
	next := request("action", map[string]any{"code": s.Code, "token": s.Token, "version": paused.Version, "type": "pause"})
	if next.Paused || next.Version <= paused.Version {
		t.Fatal("previous room no longer active")
	}
}
