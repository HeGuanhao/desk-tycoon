package update

import (
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
)

const (
	ManifestName  = "desk-tycoon-update.json"
	Platform      = "windows-amd64"
	ManifestLimit = 4096
)

var ErrSignature = errors.New("[DT-U703] 更新清单缺失、签名无效或与发布信息不符，已保留当前版本。")

type Manifest struct {
	Version   string `json:"version"`
	Platform  string `json:"platform"`
	Size      int64  `json:"size"`
	SHA256    string `json:"sha256"`
	Signature string `json:"signature"`
}

// Sign the fixed protocol, not the JSON wire representation. Every variable
// field is validated first, so no value may introduce another line.
func (m Manifest) Payload() ([]byte, error) {
	hash, err := hex.DecodeString(m.SHA256)
	if !Stable(m.Version) || m.Platform != Platform || m.Size <= 0 || m.Size > maxSize || err != nil || len(hash) != sha256.Size || m.SHA256 != strings.ToLower(m.SHA256) {
		return nil, ErrSignature
	}
	return []byte(fmt.Sprintf("DeskTycoon/1\n%s\n%s\n%s\n%s\n%d\n%s\n", repository, binaryName, m.Platform, m.Version, m.Size, m.SHA256)), nil
}

func (m Manifest) Verify() error {
	data, err := m.Payload()
	sig, bad := base64.StdEncoding.Strict().DecodeString(m.Signature)
	if err != nil || bad != nil || len(verificationKey) != ed25519.PublicKeySize || len(sig) != ed25519.SignatureSize ||
		base64.StdEncoding.EncodeToString(sig) != m.Signature || !ed25519.Verify(verificationKey, data, sig) {
		return ErrSignature
	}
	return nil
}

// Require an unambiguous JSON object, even for clients with different
// capitalization, duplicate-key and trailing-value conventions.
func ParseManifest(raw []byte) (Manifest, error) {
	if len(raw) > ManifestLimit {
		return Manifest{}, ErrSignature
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	t, err := dec.Token()
	if err != nil || t != json.Delim('{') {
		return Manifest{}, ErrSignature
	}
	var m Manifest
	fields := map[string]any{"version": &m.Version, "platform": &m.Platform, "size": &m.Size, "sha256": &m.SHA256, "signature": &m.Signature}
	for dec.More() {
		token, err := dec.Token()
		name, ok := token.(string)
		dest := fields[name]
		if err != nil || !ok || dest == nil || dec.Decode(dest) != nil {
			return Manifest{}, ErrSignature
		}
		delete(fields, name)
	}
	if t, err = dec.Token(); err != nil || t != json.Delim('}') || len(fields) != 0 || dec.Decode(new(any)) != io.EOF || m.Verify() != nil {
		return Manifest{}, ErrSignature
	}
	return m, nil
}

// CheckFile validates the bytes that will actually be handed to the installer.
// Also used by the publishing tool on the final, already built executable.
func (m Manifest) CheckFile(path string) error {
	if err := m.Verify(); err != nil {
		return err
	}
	st, err := os.Lstat(path)
	if err != nil || !st.Mode().IsRegular() || st.Size() != m.Size {
		return errChecksum
	}
	f, err := os.Open(path)
	if err != nil {
		return errFile
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, io.LimitReader(f, m.Size+1))
	if err != nil || n != m.Size || hex.EncodeToString(h.Sum(nil)) != m.SHA256 {
		return errChecksum
	}
	return nil
}
