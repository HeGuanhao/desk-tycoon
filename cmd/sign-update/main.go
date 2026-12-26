// Command sign-update signs a final Windows package, or verifies it without
// any signing credentials. The seed is never accepted as a command-line flag.
package main

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/HeGuanhao/desk-tycoon/internal/update"
)

func sign(exe, tag, encoded string) (update.Manifest, error) {
	var m update.Manifest
	seed, err := base64.StdEncoding.Strict().DecodeString(encoded)
	if err != nil || len(seed) != ed25519.SeedSize || base64.StdEncoding.EncodeToString(seed) != encoded {
		return m, errors.New("需要独立的工位大亨发布密钥")
	}
	f, err := os.Open(exe)
	if err != nil {
		return m, err
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, f)
	if err != nil {
		return m, err
	}
	m = update.Manifest{Version: tag, Platform: update.Platform, Size: n, SHA256: hex.EncodeToString(h.Sum(nil))}
	data, err := m.Payload()
	if err != nil {
		return m, err
	}
	m.Signature = base64.StdEncoding.EncodeToString(ed25519.Sign(ed25519.NewKeyFromSeed(seed), data))
	if m.Verify() != nil {
		return update.Manifest{}, errors.New("签名与内置公钥不匹配，已中止发布")
	}
	return m, nil
}
func run(dir, tag string, verify bool) error {
	if !update.Stable(tag) {
		return errors.New("需要 v 开头的三段正式版本号")
	}
	exe := filepath.Join(dir, "desk-tycoon.exe")
	file := filepath.Join(dir, update.ManifestName)
	if !verify {
		m, err := sign(exe, tag, os.Getenv("DESK_TYCOON_SIGNING_SEED"))
		if err != nil {
			return err
		}
		raw, err := json.MarshalIndent(m, "", "  ")
		if err != nil {
			return err
		}
		if err = m.CheckFile(exe); err != nil {
			return err
		}
		if err = os.WriteFile(file, append(raw, '\n'), 0644); err != nil {
			return err
		}
	}
	raw, err := os.ReadFile(file)
	if err != nil {
		return err
	}
	m, err := update.ParseManifest(raw)
	if err != nil || m.Version != tag {
		return update.ErrSignature
	}
	return m.CheckFile(exe)
}
func main() {
	dir := flag.String("dir", "dist", "Windows 发布目录")
	tag := flag.String("version", "", "正式版标签")
	verify := flag.Bool("verify", false, "只验签，不读取私钥")
	flag.Parse()
	if err := run(*dir, *tag, *verify); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Println("已通过发布签名、文件大小和摘要校验", *tag)
}
