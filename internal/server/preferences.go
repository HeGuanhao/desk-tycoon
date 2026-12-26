package server

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"

	"github.com/HeGuanhao/desk-tycoon/internal/diagnostic"
	"github.com/HeGuanhao/desk-tycoon/internal/update"
)

const preferencesFile = "preferences.json"

// Only cosmetic host preferences belong here. Seat credentials, contact
// details for other hosts and browser sessions never leave the browser.
func allowedPreference(key, value string) bool {
	switch key {
	case "name":
		return validText(value, 12)
	case "role":
		return value == "0" || value == "1" || value == "2" || value == "3"
	case "browserImport", "night", "sound", "movement", "followPiece", "favorite", "autoHide":
		return value == "1" || value == "0"
	case "volume.music", "volume.effect", "volume.voice":
		x, err := strconv.Atoi(value)
		return err == nil && x >= 0 && x <= 100
	case "motionSpeed":
		return value == "0.75" || value == "1" || value == "1.5" || value == "2"
	case "shortcut":
		return value == "F7" || value == "F8" || value == "F9" || value == "F10"
	}
	return false
}

func readPreferences(path string) (map[string]string, error) {
	m := make(map[string]string)
	file, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return m, nil
	}
	if err != nil {
		return nil, err
	}
	defer file.Close()
	raw, err := io.ReadAll(io.LimitReader(file, 16385))
	if err != nil || len(raw) > 16384 || json.Unmarshal(raw, &m) != nil || m == nil {
		return nil, errors.New("无法读取偏好文件")
	}
	return m, nil
}

func writePreferences(path string, p map[string]string) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".saving-prefs-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(p)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

func (s *Server) preferences(w http.ResponseWriter, req *http.Request) {
	if !update.Local(req) {
		fail(w, req, http.StatusForbidden, "只允许在开服电脑本机管理偏好")
		return
	}
	if s.dir == "" {
		send(w, req, http.StatusOK, encode(nil))
		return
	}
	var patch map[string]string
	if req.Method == http.MethodPost {
		dec := json.NewDecoder(http.MaxBytesReader(w, req.Body, 4096))
		if dec.Decode(&patch) != nil || len(patch) == 0 || dec.Decode(new(any)) != io.EOF {
			fail(w, req, 400, "偏好内容无效")
			return
		}
		for k, v := range patch {
			if !allowedPreference(k, v) {
				fail(w, req, 400, "不支持该偏好设置")
				return
			}
		}
	}
	s.prefsMu.Lock()
	defer s.prefsMu.Unlock()
	file := filepath.Join(s.dir, preferencesFile)
	settings, err := readPreferences(file)
	if err != nil {
		diagnostic.Record(s.dir, s.Version, diagnostic.ReadPrefs)
		fail(w, req, 500, "[DT-D203] 本机偏好无法读取，原文件已保留")
		return
	}
	if len(patch) > 0 {
		for k, v := range patch {
			settings[k] = v
		}
		if writePreferences(file, settings) != nil {
			diagnostic.Record(s.dir, s.Version, diagnostic.WritePrefs)
			fail(w, req, 500, "[DT-D204] 本机偏好写入失败")
			return
		}
	}
	public := make(map[string]string)
	for k, v := range settings {
		if allowedPreference(k, v) {
			public[k] = v
		}
	}
	dir, _ := filepath.Abs(s.dir)
	send(w, req, http.StatusOK, encode(map[string]any{"directory": dir, "values": public, "unreadable": len(s.reserved), "interrupted": s.Interrupted}))
}
