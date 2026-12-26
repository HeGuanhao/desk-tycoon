package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDesktopDataPath(t *testing.T) {
	dir := t.TempDir()
	exe := filepath.Join(dir, "desk-tycoon.exe")
	desired := filepath.Join(dir, "desk-tycoon-data")
	const id = "c3df763d0f8e49fba798710147c34232"
	locate := func(key string) (string, string, error) {
		if key != id {
			t.Fatal("unexpected product key", key)
		}
		return dir, desired, nil
	}
	if d, err := dataPath(exe, locate); err != nil || d != filepath.Join(dir, "desk-tycoon-data") {
		t.Fatal("portable", d, err)
	}
	marker := filepath.Join(dir, "desk-tycoon.install")
	write := func(text string) {
		if err := os.WriteFile(marker, []byte(text), 0600); err != nil {
			t.Fatal(err)
		}
	}
	for _, bad := range []string{"", "bad", "DeskTycoon.Windows.v1\n..", "DeskTycoon.Windows.v1\n" + id + "\nextra"} {
		write(bad)
		if _, err := dataPath(exe, locate); err == nil {
			t.Fatal("must not silently switch to an empty profile", bad)
		}
	}
	write("DeskTycoon.Windows.v1\r\n" + id + "\r\n")
	if d, err := dataPath(exe, locate); err != nil || d != desired {
		t.Fatal("installed", d, err)
	}
	if _, err := dataPath(exe, func(string) (string, string, error) { return t.TempDir(), desired, nil }); err == nil {
		t.Fatal("copied marker silently opened another install's data")
	}
	if _, err := dataPath(exe, func(string) (string, string, error) { return dir, t.TempDir(), nil }); err == nil {
		t.Fatal("accepted a data directory outside of the chosen install folder")
	}
}
