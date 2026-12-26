package main

import (
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Windows Installer owns the marker and its per-user directory registration.
// Neither is overwritten when the signed updater replaces only the game EXE.
func desktopDataPath(exe string) (string, error) {
	return dataPath(exe, installedProfile)
}

func dataPath(exe string, lookup func(string) (string, string, error)) (string, error) {
	dir := filepath.Dir(exe)
	file := filepath.Join(dir, "desk-tycoon.install")
	body, err := os.ReadFile(file)
	if errors.Is(err, os.ErrNotExist) {
		return filepath.Join(dir, "desk-tycoon-data"), nil
	}
	if err != nil {
		return "", err
	}
	lines := strings.Split(strings.TrimSpace(strings.ReplaceAll(string(body), "\r\n", "\n")), "\n")
	invalid := errors.New("安装版数据路径信息不完整，请使用安装程序修复，或用 -data 指定原存档目录")
	if len(lines) != 2 || lines[0] != "DeskTycoon.Windows.v1" || len(lines[1]) != 32 {
		return "", invalid
	}
	if _, err := hex.DecodeString(lines[1]); err != nil {
		return "", invalid
	}
	location, data, err := lookup(lines[1])
	if err != nil {
		return "", fmt.Errorf("%w（%v）", invalid, err)
	}
	data = filepath.Clean(data)
	if !strings.EqualFold(filepath.Clean(location), filepath.Clean(dir)) ||
		!filepath.IsAbs(data) || !strings.EqualFold(data, filepath.Join(dir, "desk-tycoon-data")) {
		return "", invalid
	}
	return filepath.Join(dir, "desk-tycoon-data"), nil
}
