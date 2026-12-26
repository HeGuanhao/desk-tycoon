package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"
)

func TestRejectMissingOrUnrelatedKey(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "desk-tycoon.exe"), []byte("sample"), 0600); err != nil {
		t.Fatal(err)
	}
	_, key, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	for _, val := range []string{"", "bad", base64.StdEncoding.EncodeToString(key.Seed())} {
		t.Setenv("DESK_TYCOON_SIGNING_SEED", val)
		if run(dir, "v1.3.0", false) == nil {
			t.Fatal("signed with invalid seed")
		}
	}
	if files, _ := os.ReadDir(dir); len(files) != 1 {
		t.Error("failed signing produced an artifact")
	}
	if run(dir, "v1.3.0", true) == nil || run(dir, "dev", false) == nil {
		t.Fatal("bad tag or missing manifest")
	}
}
