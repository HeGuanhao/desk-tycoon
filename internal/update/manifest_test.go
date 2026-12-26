package update

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func testKey(t *testing.T) ed25519.PrivateKey {
	t.Helper()
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	old := verificationKey
	verificationKey = pub
	t.Cleanup(func() { verificationKey = old })
	return priv
}

func signedFixture(t *testing.T, priv ed25519.PrivateKey, tag, data string) string {
	t.Helper()
	m := Manifest{Version: tag, Platform: Platform, Size: int64(len(data)), SHA256: fmt.Sprintf("%x", sha256.Sum256([]byte(data)))}
	payload, err := m.Payload()
	if err != nil {
		t.Fatal(err)
	}
	expected := fmt.Sprintf("DeskTycoon/1\nHeGuanhao/desk-tycoon\ndesk-tycoon.exe\nwindows-amd64\n%s\n%d\n%s\n", tag, len(data), m.SHA256)
	if string(payload) != expected {
		t.Fatalf("signature protocol changed: %q", payload)
	}
	m.Signature = base64.StdEncoding.EncodeToString(ed25519.Sign(priv, payload))
	raw, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

func TestSignedManifestAndLocalFile(t *testing.T) {
	if len(verificationKey) != ed25519.PublicKeySize {
		t.Fatal("public key")
	}
	good := signedFixture(t, testKey(t), fixture().Tag, testData)
	m, err := ParseManifest([]byte(" \n" + good + "\n"))
	if err != nil {
		t.Fatal(err)
	}
	repacked, _ := json.MarshalIndent(map[string]any{"version": m.Version, "platform": m.Platform, "size": m.Size, "signature": m.Signature, "sha256": m.SHA256}, "", " ")
	if x, err := ParseManifest(repacked); err != nil || x != m {
		t.Error("JSON order and indentation changed payload")
	}
	fn := filepath.Join(t.TempDir(), binaryName)
	if m.CheckFile(fn) == nil {
		t.Fatal("missing EXE")
	}
	for _, s := range []string{testData, testData + "x", strings.ToUpper(testData)} {
		if err := os.WriteFile(fn, []byte(s), 0600); err != nil {
			t.Fatal(err)
		}
		if (m.CheckFile(fn) == nil) != (s == testData) {
			t.Fatalf("unexpected result for %q", s)
		}
	}
	for _, mutate := range []func(*Manifest){
		func(x *Manifest) { x.SHA256 = strings.ToUpper(x.SHA256) }, func(x *Manifest) { x.SHA256 = strings.Repeat("a", 64) },
		func(x *Manifest) { x.Version = "v1.10.1" }, func(x *Manifest) { x.Version = "1.10.0" },
		func(x *Manifest) { x.Size++ }, func(x *Manifest) { x.Size = maxSize + 1 }, func(x *Manifest) { x.Size = 0 },
		func(x *Manifest) { x.Platform = "windows-arm64" }, func(x *Manifest) { x.Signature += "\n" },
		func(x *Manifest) { x.Signature = "??" }, func(x *Manifest) { x.Signature = base64.StdEncoding.EncodeToString(make([]byte, 64)) },
	} {
		edited := m
		mutate(&edited)
		if !errors.Is(edited.Verify(), ErrSignature) {
			t.Fatal("accepted modified manifest")
		}
	}
	for _, data := range []string{"", "null", "[]", good + "{}", good + strings.Repeat(" ", ManifestLimit), good[:len(good)-1],
		strings.Replace(good, "version", "Version", 1), "{\"untrusted\":0," + good[1:], "{\"version\":\"v1.10.0\"," + good[1:]} {
		if _, err := ParseManifest([]byte(data)); !errors.Is(err, ErrSignature) {
			t.Errorf("invalid JSON accepted (length %d)", len(data))
		}
	}
	testKey(t)
	if m.Verify() == nil {
		t.Error("wrong key")
	}
	verificationKey = nil
	if m.Verify() == nil {
		t.Fatal("accepted invalid built-in key")
	}
}

func TestEveryDiscoveryPathRequiresSignature(t *testing.T) {
	key := testKey(t)
	tag := fixture().Tag
	for _, code := range []int{200, 403, 429, 502} {
		for _, body := range []string{"", "{}", signedFixture(t, key, "v1.9.9", testData), signedFixture(t, key, tag, testData)} {
			redirected := false
			c := &http.Client{Transport: transport(func(req *http.Request) *http.Response {
				switch req.URL.String() {
				case latestURL:
					return response(code, string(raw(fixture())))
				case webLatest:
					redirected = true
					r := response(302, "")
					r.Header.Set("Location", "https://github.com/"+repository+"/releases/tag/"+tag)
					return r
				case releasePath + tag + "/" + ManifestName:
					if body != "" {
						return response(200, body)
					}
				default:
					t.Error("unsigned fallback/download", req.URL)
				}
				return response(404, "")
			})}
			r, err := latest(context.Background(), c)
			valid := body == signedFixture(t, key, tag, testData)
			if (err == nil) != valid || redirected != (code != 200) || (valid && r.signed.Version != tag) || (!valid && !errors.Is(err, ErrSignature)) {
				t.Errorf("API %d valid %v, redirected %v, error %v", code, valid, redirected, err)
			}
		}
	}
}

func TestConfirmationPinsTagAndBytes(t *testing.T) {
	ctx := context.Background()
	key := testKey(t)
	meta := fixture()
	tag := meta.Tag
	body := signedFixture(t, key, tag, testData)
	calls, downloads := 0, 0
	c := &http.Client{Transport: transport(func(req *http.Request) *http.Response {
		switch req.URL.String() {
		case latestURL:
			calls++
			return response(200, string(raw(meta)))
		case releasePath + tag + "/" + ManifestName:
			return response(200, body)
		case releasePath + tag + "/" + binaryName:
			downloads++
			return response(200, testData)
		default:
			t.Fatal("unexpected alternate channel")
			return nil
		}
	})}
	for _, wrongSize := range []bool{true, false} {
		if wrongSize {
			meta.Assets[0].Size++
		} else {
			meta.Assets[0].Digest = "sha256:" + strings.Repeat("0", 64)
		}
		if _, err := latest(ctx, c); !errors.Is(err, ErrSignature) {
			t.Error("API mismatch")
		}
		meta = fixture()
	}
	r, err := latest(ctx, c)
	if err != nil {
		t.Fatal(err)
	}
	meta.Tag = "v1.11.0"
	dir := t.TempDir()
	attempt := func(ctx context.Context, r release) error { _, err := fetch(ctx, c, r, dir, func(int) {}); return err }
	body = signedFixture(t, key, tag, "other release")
	if !errors.Is(attempt(ctx, r), ErrSignature) {
		t.Fatal("replaced manifest")
	}
	body = signedFixture(t, key, tag, testData)
	changed := r
	changed.hash[0] ^= 1
	if !errors.Is(attempt(ctx, changed), ErrSignature) || downloads != 0 {
		t.Fatal("invalid handoff")
	}
	if err := attempt(ctx, r); err != nil || calls != 3 || downloads != 1 {
		t.Fatal("failed to pin confirmed release", err, calls, downloads)
	}
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	if attempt(cancelled, r) == nil {
		t.Fatal("cancelled download")
	}
	if entries, _ := os.ReadDir(dir); len(entries) != 1 {
		t.Fatal("unexpected file after cancellation")
	}
}
