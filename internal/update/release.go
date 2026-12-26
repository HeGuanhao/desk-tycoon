// Package update checks the public Desk Tycoon release and prepares a verified
// Windows executable. The application owns the decision to save and restart.
package update

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	repository  = "HeGuanhao/desk-tycoon"
	webLatest   = "https://github.com/" + repository + "/releases/latest"
	latestURL   = "https://api.github.com/repos/" + repository + "/releases/latest"
	releasePath = "https://github.com/" + repository + "/releases/download/"
	binaryName  = "desk-tycoon.exe"
	maxSize     = 96 << 20
)

var (
	tagPattern  = regexp.MustCompile(`^v(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})\.(0|[1-9][0-9]{0,7})$`)
	errRate     = errors.New("[DT-U701] GitHub 暂时限制访问，请稍后重试。")
	errRelease  = errors.New("[DT-U702] 未找到可验证的 Windows 正式版，请稍后再试或查看发布页。")
	errNetwork  = errors.New("[DT-U701] 无法连接 GitHub。请检查网络或代理，稍后再试。")
	errFile     = errors.New("[DT-U704] 无法写入程序目录，请检查磁盘空间和文件夹的写入权限。")
	errChecksum = errors.New("[DT-U703] 下载的文件未通过完整性校验，已取消更新，请重新检查版本。")
)

// Only stable tags from our packaging command are comparable. Do not order
// strings lexicographically (v1.10.0 is newer than v1.9.0).
func Stable(tag string) bool { return tagPattern.MatchString(tag) }
func newer(candidate, current string) bool {
	a, b := tagPattern.FindStringSubmatch(candidate), tagPattern.FindStringSubmatch(current)
	if a == nil || b == nil {
		return false
	}
	for i := 1; i <= 3; i++ {
		x, _ := strconv.Atoi(a[i])
		y, _ := strconv.Atoi(b[i])
		if x != y {
			return x > y
		}
	}
	return false
}

type release struct {
	signed Manifest
	tag    string
	size   int64
	hash   [sha256.Size]byte
}
type releaseAsset struct {
	Name   string `json:"name"`
	Size   int64  `json:"size"`
	Digest string `json:"digest"`
	State  string `json:"state"`
	URL    string `json:"browser_download_url"`
}
type metadata struct {
	Tag        string         `json:"tag_name"`
	Draft      bool           `json:"draft"`
	Prerelease bool           `json:"prerelease"`
	Assets     []releaseAsset `json:"assets"`
}

func (r release) downloadURL() string { return releasePath + r.tag + "/" + binaryName }
func parseRelease(data []byte) (release, error) {
	var m metadata
	if json.Unmarshal(data, &m) != nil || !Stable(m.Tag) || m.Draft || m.Prerelease {
		return release{}, errRelease
	}
	r := release{tag: m.Tag}
	for _, a := range m.Assets {
		if a.Name != binaryName {
			continue
		}
		if r.size != 0 || a.Size <= 0 || a.Size > maxSize || a.State != "uploaded" || a.URL != r.downloadURL() || !strings.HasPrefix(a.Digest, "sha256:") {
			return release{}, errRelease
		}
		b, err := hex.DecodeString(strings.TrimPrefix(a.Digest, "sha256:"))
		if err != nil || len(b) != sha256.Size {
			return release{}, errRelease
		}
		r.size = a.Size
		copy(r.hash[:], b)
	}
	if r.size == 0 {
		return release{}, errRelease
	}
	return r, nil
}

func releaseRedirect(req *http.Request, via []*http.Request) error {
	u := req.URL
	if len(via) == 0 || len(via) > 3 || via[0].URL.Host != "github.com" || u.Scheme != "https" || u.User != nil {
		return errRelease
	}
	switch u.Host {
	case "release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com":
		return nil
	}
	return errRelease
}

// Keep platform proxy settings scoped to the updater. A local game must
// never need GitHub or a proxy to open its workbook, resume or play.
func newHTTP(proxy *url.URL) *http.Client {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	if proxy != nil && os.Getenv("HTTPS_PROXY") == "" && os.Getenv("https_proxy") == "" && os.Getenv("NO_PROXY") == "" && os.Getenv("no_proxy") == "" {
		tr.Proxy = http.ProxyURL(proxy)
	}
	tr.DisableKeepAlives = true
	tr.ResponseHeaderTimeout = 15 * time.Second
	return &http.Client{Transport: tr, CheckRedirect: releaseRedirect, Timeout: 3 * time.Minute}
}
func request(ctx context.Context, c *http.Client, endpoint string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, errRelease
	}
	req.Header.Set("User-Agent", "DeskTycoon-Updater")
	req.Header.Set("Cache-Control", "no-cache")
	if endpoint == latestURL {
		req.Header.Set("Accept", "application/vnd.github+json")
	} else {
		req.Header.Set("Accept-Encoding", "identity")
	}
	resp, err := c.Do(req)
	if err != nil {
		return nil, errNetwork
	}
	if resp.StatusCode == http.StatusOK {
		return resp, nil
	}
	resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusForbidden, http.StatusTooManyRequests:
		return nil, errRate
	case http.StatusNotFound:
		return nil, errRelease
	}
	return nil, errNetwork
}
func latest(ctx context.Context, c *http.Client) (release, error) {
	r, err := apiLatest(ctx, c)
	if errors.Is(err, errNetwork) || errors.Is(err, errRate) {
		r, err = webRelease(ctx, c)
	}
	if err != nil {
		return release{}, err
	}
	return authenticate(ctx, c, r)
}

// Discovery can switch channels. Trust never switches to unsigned metadata.
func authenticate(ctx context.Context, c *http.Client, r release) (release, error) {
	if !Stable(r.tag) {
		return release{}, errRelease
	}
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	resp, err := request(ctx, c, releasePath+r.tag+"/"+ManifestName)
	if errors.Is(err, errRelease) {
		return release{}, ErrSignature
	}
	if err != nil {
		return release{}, err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, ManifestLimit+1))
	if err != nil {
		return release{}, errNetwork
	}
	m, err := ParseManifest(raw)
	if err != nil || m.Version != r.tag || (r.size != 0 && (r.size != m.Size || hex.EncodeToString(r.hash[:]) != m.SHA256)) {
		return release{}, ErrSignature
	}
	hash, _ := hex.DecodeString(m.SHA256)
	copy(r.hash[:], hash)
	r.size, r.signed = m.Size, m
	return r, nil
}

func apiLatest(ctx context.Context, c *http.Client) (release, error) {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	resp, err := request(ctx, c, latestURL)
	if err != nil {
		return release{}, err
	}
	defer resp.Body.Close()
	const limit = 1 << 20
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return release{}, errNetwork
	}
	if len(data) > limit {
		return release{}, errRelease
	}
	return parseRelease(data)
}

// The public API has a per-address quota. On a shared office connection the
// official latest-page redirect can still identify the tag to authenticate.
func webRelease(ctx context.Context, c *http.Client) (release, error) {
	ctx, cancel := context.WithTimeout(ctx, 18*time.Second)
	defer cancel()
	noRedirect := *c
	noRedirect.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, webLatest, nil)
	req.Header.Set("User-Agent", "DeskTycoon-Updater")
	req.Header.Set("Cache-Control", "no-cache")
	resp, err := noRedirect.Do(req)
	if err != nil {
		return release{}, errNetwork
	}
	resp.Body.Close()
	tagURL, err := resp.Location()
	if err != nil || resp.StatusCode < 300 || resp.StatusCode > 399 {
		return release{}, errNetwork
	}
	prefix := "https://github.com/" + repository + "/releases/tag/"
	tag := strings.TrimPrefix(tagURL.String(), prefix)
	if !Stable(tag) || tagURL.String() != prefix+tag {
		return release{}, errRelease
	}
	return release{tag: tag}, nil
}

// Download only the asset derived from a stable tag. Neither the LAN client
// nor release notes can select an arbitrary executable, URL or filesystem path.
func fetch(ctx context.Context, c *http.Client, r release, dir string, progress func(int)) (string, error) {
	if r.signed.Verify() != nil || r.tag != r.signed.Version || r.size != r.signed.Size || hex.EncodeToString(r.hash[:]) != r.signed.SHA256 {
		return "", ErrSignature
	}
	// Pin confirmation to this exact tag and signed payload, even if "latest"
	// now refers to another build. Replaced assets require a new check.
	fresh, err := authenticate(ctx, c, r)
	if err != nil {
		return "", err
	}
	if fresh != r {
		return "", ErrSignature
	}
	resp, err := request(ctx, c, r.downloadURL())
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if r.size <= 0 || r.size > maxSize || resp.ContentLength >= 0 && resp.ContentLength != r.size {
		return "", errChecksum
	}
	f, err := os.CreateTemp(dir, ".desk-tycoon-update-*.exe")
	if err != nil {
		return "", errFile
	}
	file := f.Name()
	keep := false
	defer func() {
		if !keep {
			f.Close()
			os.Remove(file)
		}
	}()
	h := sha256.New()
	src := io.LimitReader(resp.Body, r.size+1)
	buf := make([]byte, 64<<10)
	var total int64
	for {
		n, readErr := src.Read(buf)
		if n > 0 {
			total += int64(n)
			if total > r.size {
				return "", errChecksum
			}
			if _, err = f.Write(buf[:n]); err != nil {
				return "", errFile
			}
			h.Write(buf[:n])
			progress(min(99, int(100*total/r.size)))
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil || ctx.Err() != nil {
			return "", errNetwork
		}
	}
	if total != r.size || subtle.ConstantTimeCompare(h.Sum(nil), r.hash[:]) != 1 {
		return "", errChecksum
	}
	if f.Sync() != nil || f.Close() != nil {
		return "", errFile
	}
	if ctx.Err() != nil {
		return "", errNetwork
	}
	keep = true
	progress(100)
	return file, nil
}
