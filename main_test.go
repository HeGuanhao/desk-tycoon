package main

import (
	"io/fs"
	"net"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/HeGuanhao/desk-tycoon/internal/server"
)

func TestInviteAddresses(t *testing.T) {
	all := []lanAdapter{
		{"VMware Network Adapter VMnet1", net.ParseIP("192.168.87.1")},
		{"vEthernet (Default Switch)", net.ParseIP("172.23.80.1")},
		{"以太网", net.ParseIP("10.8.0.9")},
		{"VirtualBox Host-Only Network", net.ParseIP("169.254.1.9")},
		{"Wi-Fi", net.ParseIP("10.8.0.9")},
		{"Loopback", net.ParseIP("127.0.0.1")},
		{"WAN", net.ParseIP("203.0.113.18")},
	}
	for _, tc := range []struct {
		host string
		want []string
	}{
		{"::", []string{"http://10.8.0.9:18767", "http://192.168.87.1:18767", "http://172.23.80.1:18767"}},
		{"127.0.0.1", []string{}},
		{"10.8.0.9", []string{"http://10.8.0.9:18767"}},
		{"192.168.87.1", []string{"http://192.168.87.1:18767"}},
	} {
		if got := inviteAddresses(tc.host, "18767", append([]lanAdapter{}, all...)); !reflect.DeepEqual(got, tc.want) {
			t.Errorf("listening on %q: got %q, want %q", tc.host, got, tc.want)
		}
	}
}

func TestLocalInviteConfigurationIsNotEmbedded(t *testing.T) {
	if _, err := fs.Stat(assets, "web/_local"); err == nil {
		t.Fatal("local networking files must stay out of the release")
	}
	if _, err := fs.Stat(assets, "web/invite.js"); err != nil {
		t.Fatal(err)
	}
}

func TestDoubleClickRecognisesOnlyOurServer(t *testing.T) {
	web, err := fs.Sub(assets, "web")
	if err != nil {
		t.Fatal(err)
	}
	profile := profileID(t.TempDir())
	app := server.New(web, nil)
	app.Version, app.ProfileID = version, profile
	ours := httptest.NewServer(app)
	defer ours.Close()
	if same, conflict := runningGame(ours.URL, profile); !same || conflict != "" {
		t.Fatal("running server not recognised")
	}
	if same, conflict := runningGame(ours.URL, profileID(t.TempDir())); same || conflict == "" {
		t.Fatal("reused another installation's profile")
	}
	for _, tag := range []string{"v1.5.1", "", "malformed"} {
		old := server.New(web, nil)
		old.ProfileID, old.Version = profile, tag
		s := httptest.NewServer(old)
		same, conflict := runningGame(s.URL, profile)
		s.Close()
		if same || conflict == "" || tag == "v1.5.1" && conflict != tag {
			t.Fatalf("opened outdated service %q or failed to warn", tag)
		}
	}
	lan := httptest.NewRecorder()
	app.ServeHTTP(lan, httptest.NewRequest("GET", "http://192.0.2.1/api/config", nil))
	if lan.Header().Get("X-Desk-Tycoon-Profile") != "" {
		t.Fatal("installation identifier exposed to a LAN guest")
	}
	unrelated := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer unrelated.Close()
	if same, conflict := runningGame(unrelated.URL, profile); same || conflict != "" {
		t.Fatal("another program must not be opened")
	}
	redirect := httptest.NewServer(http.RedirectHandler(ours.URL+"/api/config", http.StatusFound))
	defer redirect.Close()
	if same, conflict := runningGame(redirect.URL, profile); same || conflict != "" {
		t.Fatal("redirect mistaken for game")
	}
}
func TestRequiredOfflineAssets(t *testing.T) {
	for _, path := range []string{"web/app.js", "web/vendor/three.module.min.js", "web/vendor/LICENSE", "web/table-renderer.js", "web/lottery-crew.webp", "web/index.html",
		"web/audio/voice-more-1.mp3", "web/audio/voice-more-2.mp3", "web/audio/voice-more-3.mp3", "web/reactions.js",
		"web/newspaper.js", "web/newspaper.css", "web/city.webp", "web/bulletins.js", "web/rounds.css",
		"web/manual.md", "web/manual.js", "web/manual.css", "web/manual.html",
	} {
		b, err := assets.ReadFile(path)
		if err != nil || len(b) == 0 {
			t.Errorf("missing %s: %v", path, err)
		}
	}
}

func TestOfflineManualAndNews(t *testing.T) {
	web, err := fs.Sub(assets, "web")
	if err != nil {
		t.Fatal(err)
	}
	srv := server.New(web, nil)
	for _, test := range []struct {
		route      string
		code       int
		mime, text string
	}{
		{"/manual.md", 200, "text/markdown", "## 新闻与月报"},
		{"/manual.html", 200, "text/html", "/manual.js"},
		{"/city.webp", 200, "image/webp", "WEBP"},
		{"/README.md", 404, "", ""},
		{"/other/manual.md", 404, "", ""},
	} {
		w := httptest.NewRecorder()
		srv.ServeHTTP(w, httptest.NewRequest(http.MethodGet, test.route, nil))
		if w.Code != test.code || !strings.HasPrefix(w.Header().Get("Content-Type"), test.mime) || !strings.Contains(w.Body.String(), test.text) {
			t.Errorf("%s: status %d (%s)", test.route, w.Code, w.Header().Get("Content-Type"))
		}
	}
}
