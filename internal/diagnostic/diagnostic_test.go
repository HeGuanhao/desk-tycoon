package diagnostic

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestSessionMarkers(t *testing.T) {
	dir := t.TempDir()
	logs := filepath.Join(dir, "Logs")
	end, crashed, err := Begin(dir, "v1.6.0")
	if err != nil || crashed {
		t.Fatal(err, crashed)
	}
	if runtime.GOOS == "windows" {
		second, crash, err := Begin(dir, "v1.6.0")
		if err != nil || crash {
			t.Fatal("live process misreported as a crash", err, crash)
		}
		second()
	}
	end()
	stale := filepath.Join(logs, "session-test.pending")
	other := filepath.Join(logs, "session-keep.pending")
	for file, content := range map[string]string{stale: marker, other: "user data"} {
		if err := os.WriteFile(file, []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
	}
	end, crashed, err = Begin(dir, "v1.6.0")
	if err != nil || !crashed {
		t.Fatal("missing warning", err)
	}
	end()
	end, crashed, err = Begin(dir, "v1.6.0")
	if err != nil || crashed {
		t.Fatal("repeated warning", err)
	}
	end()
	if b, _ := os.ReadFile(other); string(b) != "user data" {
		t.Fatal("touched unrelated file")
	}
	if b, _ := os.ReadFile(filepath.Join(logs, "diagnostics.log")); !strings.Contains(string(b), Interrupted) {
		t.Fatal("missing code")
	}
}

func TestMissingProfileAndLogRotation(t *testing.T) {
	dir := t.TempDir()
	missing := filepath.Join(dir, "unmounted")
	Record(missing, "v1.6.0", Save)
	if _, err := os.Stat(missing); !os.IsNotExist(err) {
		t.Fatal("logging recreated a missing profile")
	}
	Record(dir, "v1.6.0", Port)
	file := filepath.Join(dir, "Logs", "diagnostics.log")
	if err := os.Truncate(file, maxSize); err != nil {
		t.Fatal(err)
	}
	Record(dir, "v1.6.0", Request)
	if data, err := os.ReadFile(file); err != nil || len(data) > 4096 || !strings.Contains(string(data), Request) {
		t.Fatal("log rotation failed", err)
	}
	if info, err := os.Stat(file + ".1"); err != nil || info.Size() != maxSize {
		t.Fatal("missing previous log", err)
	}
}
