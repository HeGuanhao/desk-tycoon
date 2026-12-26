package update

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const testData = "sample release bytes"

type transport func(*http.Request) *http.Response

func (t transport) RoundTrip(r *http.Request) (*http.Response, error) { return t(r), nil }
func response(code int, body string) *http.Response {
	return &http.Response{StatusCode: code, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(body)), ContentLength: int64(len(body))}
}
func fixture() metadata {
	return metadata{Tag: "v1.10.0", Assets: []releaseAsset{{Name: binaryName, State: "uploaded", Digest: fmt.Sprintf("sha256:%x", sha256.Sum256([]byte(testData))), Size: int64(len(testData)), URL: releasePath + "v1.10.0/" + binaryName}}}
}
func raw(m metadata) []byte { b, _ := json.Marshal(m); return b }

func TestOnlyNewStableTagsAndPinnedAssets(t *testing.T) {
	for _, v := range []struct {
		next, old string
		ok        bool
	}{
		{"v1.10.0", "v1.9.8", true}, {"v2.0.0", "v1.99.99", true}, {"v1.1.2", "v1.1.1", true}, {"v1.0.0", "v1.0.0", false}, {"v2.0.0", "v3.0.1", false},
		{"dev", "v1.0.0", false}, {"v1.1.1", "dev", false}, {"v2.1.0-beta", "v1.0.0", false}, {"v3.04.0", "v2.0.0", false}, {"v2.0.0/extra", "v1.0.0", false},
	} {
		if newer(v.next, v.old) != v.ok {
			t.Errorf("version %s vs %s", v.next, v.old)
		}
	}
	if _, err := parseRelease(raw(fixture())); err != nil {
		t.Fatal(err)
	}
	for i, change := range []func(*metadata){
		func(m *metadata) { m.Draft = true }, func(m *metadata) { m.Prerelease = true },
		func(m *metadata) { m.Assets = nil }, func(m *metadata) { m.Assets = append(m.Assets, m.Assets[0]) },
		func(m *metadata) { m.Assets[0].URL = "https://example.invalid/desk-tycoon.exe" },
		func(m *metadata) { m.Assets[0].Size = maxSize + 1 }, func(m *metadata) { m.Assets[0].State = "starter" },
		func(m *metadata) { m.Assets[0].Digest = "" }, func(m *metadata) { m.Assets[0].Digest = "sha256:ff" },
		func(m *metadata) { m.Assets[0].Name = "other.exe" }, func(m *metadata) { m.Tag = "v1.11.0" },
	} {
		m := fixture()
		change(&m)
		if _, err := parseRelease(raw(m)); err == nil {
			t.Errorf("case %d accepted", i)
		}
	}
	prev, _ := http.NewRequest("GET", fixture().Assets[0].URL, nil)
	for _, target := range []string{"https://example.invalid/update", "http://release-assets.githubusercontent.com/download", "https://release-assets.githubusercontent.com:8000/file", "https://userinfo@objects.githubusercontent.com/asset"} {
		u, _ := url.Parse(target)
		if releaseRedirect(&http.Request{URL: u}, []*http.Request{prev}) == nil {
			t.Error(target)
		}
	}
}

func TestQuotaFallbackAndDownloadVerification(t *testing.T) {
	manifest := signedFixture(t, testKey(t), fixture().Tag, testData)
	var payload = testData
	var redirect = "https://github.com/" + repository + "/releases/tag/v1.10.0"
	c := &http.Client{CheckRedirect: releaseRedirect, Transport: transport(func(req *http.Request) *http.Response {
		if req.Header.Get("Authorization") != "" {
			t.Error("unexpected credentials")
		}
		switch req.URL.String() {
		case latestURL:
			return response(403, "quota")
		case webLatest:
			r := response(302, "")
			r.Header.Set("Location", redirect)
			return r
		case releasePath + "v1.10.0/" + ManifestName:
			return response(200, manifest)
		case fixture().Assets[0].URL:
			r := response(302, "")
			r.Header.Set("Location", "https://release-assets.githubusercontent.com/public.asset")
			return r
		case "https://release-assets.githubusercontent.com/public.asset":
			return response(200, payload)
		}
		return response(404, "")
	})}
	ctx := context.Background()
	dir := t.TempDir()
	r, err := latest(ctx, c)
	if err != nil || r.tag != "v1.10.0" {
		t.Fatalf("%+v: %v", r, err)
	}
	progress := 0
	file, err := fetch(ctx, c, r, dir, func(n int) { progress = n })
	if err != nil || progress != 100 || filepath.Dir(file) != dir {
		t.Fatal(err, progress)
	}
	if err = os.Remove(file); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"", testData[:3], testData + "wrong", strings.Repeat("-", len(testData))} {
		payload = bad
		progress = 0
		if _, err = fetch(ctx, c, r, dir, func(n int) { progress = n }); err == nil || progress == 100 {
			t.Error("bad download accepted")
		}
		if files, _ := os.ReadDir(dir); len(files) > 0 {
			t.Fatal("partial executable left behind")
		}
	}
	redirect = "https://example.invalid/releases/tag/v1.10.0"
	if _, err = latest(ctx, c); err == nil {
		t.Fatal("foreign release page")
	}
}

func waitFor(t *testing.T, m *Manager, phase string) {
	t.Helper()
	for stop := time.Now().Add(3 * time.Second); time.Now().Before(stop); {
		if m.Snapshot().Phase == phase {
			return
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatalf("timeout awaiting %s, got %s", phase, m.Snapshot().Phase)
}
func TestLocalExplicitUpdateOnly(t *testing.T) {
	manifest := signedFixture(t, testKey(t), fixture().Tag, testData)
	dir := t.TempDir()
	var downloads, installs atomic.Int32
	options := Options{Current: "v1.9.0", Dir: dir, Data: dir, Auto: true, Install: func(path, tag string, hash [32]byte, automatic bool) error {
		data, err := os.ReadFile(path)
		if err != nil || string(data) != testData || tag != "v1.10.0" || sha256.Sum256(data) != hash {
			t.Error("bad hand-off")
		}
		installs.Add(1)
		return errFile
	}}
	m := New(context.Background(), options)
	m.client.Transport = transport(func(req *http.Request) *http.Response {
		if req.URL.String() == latestURL {
			return response(200, string(raw(fixture())))
		}
		if req.URL.String() == releasePath+fixture().Tag+"/"+ManifestName {
			return response(200, manifest)
		}
		if req.URL.String() == fixture().Assets[0].URL {
			downloads.Add(1)
			return response(200, testData)
		}
		return response(404, "")
	})
	call := func(ip, host, origin, token, body string) int {
		method := "POST"
		if body == "" {
			method = "GET"
		}
		req := httptest.NewRequest(method, "http://"+host+"/api/updates", strings.NewReader(body))
		req.RemoteAddr = ip
		req.Header.Set("Origin", origin)
		req.Header.Set("X-Desk-Update", token)
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		m.ServeHTTP(rec, req)
		return rec.Code
	}
	const ip = "127.0.0.1:12345"
	const host = "127.0.0.1:8765"
	const origin = "http://" + host
	token := m.Snapshot().Token
	if len(token) != 48 {
		t.Fatal("local token")
	}
	send := func(body string) int { return call(ip, host, origin, token, body) }
	apply := fmt.Sprintf(`{"action":"apply","tag":"v1.10.0","sha256":"%x"}`, sha256.Sum256([]byte(testData)))
	if send(apply) != 409 {
		t.Fatal("install before check")
	}
	if send(`{"action":"auto","auto":false}`) != 200 || New(context.Background(), options).Snapshot().Auto {
		t.Fatal("auto opt-out")
	}
	if send(`{"action":"auto","auto":true}`) != 200 || !New(context.Background(), options).Snapshot().Auto {
		t.Fatal("auto opt-in")
	}
	m.Start()
	waitFor(t, m, "available")
	if m.Snapshot().SHA256 == "" || send(`{"action":"apply","tag":"v1.10.0"}`) != 409 || send(`{"action":"apply","tag":"v1.10.0","sha256":"wrong"}`) != 409 {
		t.Fatal("stale same-tag confirmation")
	}
	if downloads.Load() != 0 || installs.Load() != 0 {
		t.Fatal("automatic installation")
	}
	if call("192.0.2.30:1498", host, origin, token, "") != 403 ||
		call(ip, "example.invalid", "http://example.invalid", token, apply) != 403 ||
		call(ip, host, "", token, apply) != 403 || call(ip, host, "https://example.invalid", token, apply) != 403 ||
		call(ip, host, origin, "", apply) != 403 || call("192.0.2.12:2222", host, origin, token, apply) != 403 ||
		send(`{"action":"apply","tag":"v2.0.0"}`) != 409 || send(`{"action":"apply","tag":"v1.10.0","url":"https://example.invalid/"}`) != 400 {
		t.Fatal("control not restricted")
	}
	if send(apply) != 200 {
		t.Fatal("valid confirmation refused")
	}
	waitFor(t, m, "error")
	if send(apply) != 409 || downloads.Load() != 1 || installs.Load() != 1 {
		t.Fatal("replayed decision")
	}
	if files, _ := os.ReadDir(dir); len(files) > 0 {
		t.Fatal("failed installation left debris")
	}
}

type interruptedTransfer struct {
	ctx  context.Context
	sent chan struct{}
	once bool
}

func (b *interruptedTransfer) Read(buf []byte) (int, error) {
	if !b.once {
		b.once = true
		return copy(buf, testData[:4]), nil
	}
	close(b.sent)
	<-b.ctx.Done()
	return 0, b.ctx.Err()
}
func (*interruptedTransfer) Close() error { return nil }

func TestCancelDownloadBeforeInstall(t *testing.T) {
	ctx, stop := context.WithCancel(context.Background())
	defer stop()
	dir := t.TempDir()
	tag := fixture().Tag
	valid := signedFixture(t, testKey(t), tag, testData)
	started := make(chan struct{})
	var installs atomic.Int32
	m := New(ctx, Options{Current: "v1.2.0", Data: dir, Dir: dir, Install: func(path, tag string, hash [32]byte, automatic bool) error {
		installs.Add(1)
		return errFile
	}})
	m.client.Transport = transport(func(req *http.Request) *http.Response {
		switch req.URL.String() {
		case latestURL:
			return response(200, string(raw(fixture())))
		case releasePath + tag + "/" + ManifestName:
			return response(200, valid)
		case releasePath + tag + "/" + binaryName:
			res := response(200, testData)
			res.Body = &interruptedTransfer{ctx: req.Context(), sent: started}
			return res
		}
		return response(404, "")
	})
	if err := m.startCheck(); err != nil {
		t.Fatal(err)
	}
	waitFor(t, m, "available")
	digest := m.Snapshot().SHA256
	if err := m.apply(tag, digest); err != nil {
		t.Fatal(err)
	}
	select {
	case <-started:
	case <-time.After(4 * time.Second):
		t.Fatal("download did not start")
	}
	if m.Snapshot().Percent == 0 || m.cancel(tag, "stale") == nil {
		t.Fatal("stale cancel or no progress")
	}
	if err := m.cancel(tag, digest); err != nil {
		t.Fatal(err)
	}
	waitFor(t, m, "available")
	s := m.Snapshot()
	if s.Percent != 0 || s.SHA256 != digest || !strings.Contains(s.Message, "取消") || installs.Load() != 0 {
		t.Fatal("bad cancellation state")
	}
	if files, _ := os.ReadDir(dir); len(files) != 0 {
		t.Fatal("left a partial file")
	}
	if m.cancel(tag, digest) == nil {
		t.Fatal("accepted late cancellation")
	}
}

func TestManagerDoesNotOfferUnsignedRelease(t *testing.T) {
	dir := t.TempDir()
	m := New(context.Background(), Options{Current: "v1.2.0", Data: dir, Dir: dir})
	m.client.Transport = transport(func(req *http.Request) *http.Response {
		if req.URL.String() == latestURL {
			return response(200, string(raw(fixture())))
		}
		return response(404, "")
	})
	if err := m.startCheck(); err != nil {
		t.Fatal(err)
	}
	waitFor(t, m, "error")
	s := m.Snapshot()
	if s.Message != ErrSignature.Error() || s.SHA256 != "" || s.Latest != "" || s.Size != 0 {
		t.Fatal("unsigned release advertised")
	}
}

func TestAutoInstallConsentAndBusyRecheck(t *testing.T) {
	tag := fixture().Tag
	manifest := signedFixture(t, testKey(t), tag, testData)
	for _, test := range []struct {
		name                                                  string
		initialBusy, joinDuringDownload, manual, badSignature bool
		wantDownloads, wantInstalls                           int32
		phase                                                 string
	}{
		{"idle", false, false, false, false, 1, 1, "error"},
		{"existing room", true, false, false, false, 0, 0, "available"},
		{"new room", false, true, false, false, 1, 0, "available"},
		{"manual check", false, false, true, false, 0, 0, "available"},
		{"bad signature", false, false, false, true, 0, 0, "error"},
	} {
		t.Run(test.name, func(t *testing.T) {
			dir := t.TempDir()
			var downloads, installs atomic.Int32
			var busy atomic.Bool
			busy.Store(test.initialBusy)
			opts := Options{Data: dir, Dir: dir, Current: "v1.6.0", Auto: true, Idle: func() bool { return !busy.Load() },
				Install: func(path, version string, digest [32]byte, automatic bool) error {
					if !automatic || version != tag || digest != sha256.Sum256([]byte(testData)) {
						t.Error("bad handoff")
					}
					installs.Add(1)
					return errFile // simulate failed restart so the test reaches a terminal state
				},
			}
			setup := New(context.Background(), opts)
			if setup.Snapshot().AutoInstall || setup.automatic(true) != nil {
				t.Fatal("opt-in not respected")
			}
			m := New(context.Background(), opts)
			if !m.Snapshot().AutoInstall {
				t.Fatal("lost consent")
			}
			m.client.Transport = transport(func(req *http.Request) *http.Response {
				switch req.URL.String() {
				case latestURL:
					return response(200, string(raw(fixture())))
				case releasePath + tag + "/" + ManifestName:
					if test.badSignature {
						return response(200, "{}")
					}
					return response(200, manifest)
				case releasePath + tag + "/" + binaryName:
					downloads.Add(1)
					if test.joinDuringDownload {
						busy.Store(true)
					}
					return response(200, testData)
				}
				return response(404, "")
			})
			if test.manual {
				if err := m.startCheck(); err != nil {
					t.Fatal(err)
				}
			} else {
				m.Start()
			}
			waitFor(t, m, test.phase)
			if downloads.Load() != test.wantDownloads || installs.Load() != test.wantInstalls {
				t.Fatal("unexpected automatic update", downloads.Load(), installs.Load())
			}
			if m.auto(false) != nil || m.auto(true) != nil || New(context.Background(), opts).Snapshot().AutoInstall {
				t.Fatal("opt-out not persistent")
			}
		})
	}
}
