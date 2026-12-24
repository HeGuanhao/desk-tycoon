package server

import (
	"encoding/json"
	"net/http/httptest"
	"testing"
	"testing/fstest"
)

func TestInviteRefreshAndVisibility(t *testing.T) {
	addr := "http://10.9.8.7:8765"
	s := New(fstest.MapFS{}, func() []string { return []string{addr} })
	get := func(remote, route string) []string {
		t.Helper()
		req := httptest.NewRequest("GET", route, nil)
		req.RemoteAddr = remote
		w := httptest.NewRecorder()
		s.ServeHTTP(w, req)
		if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("uncached address response expected", w.Code)
		}
		var links []string
		if route == "/api/config" {
			var response struct {
				Links []string `json:"links"`
			}
			if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
				t.Fatal(err)
			}
			links = response.Links
		} else if err := json.Unmarshal(w.Body.Bytes(), &links); err != nil {
			t.Fatal(err)
		}
		return links
	}
	for _, route := range []string{"/api/config", "/api/links"} {
		if list := get("10.9.8.6:1694", route); list == nil || len(list) != 0 {
			t.Fatal("other interfaces exposed to LAN", list)
		}
		if list := get("127.0.0.1:1694", route); len(list) != 1 || list[0] != addr {
			t.Fatal("current host IP missing", list)
		}
	}
	addr = "http://192.168.0.120:8765"
	if list := get("[::1]:1694", "/api/links"); len(list) != 1 || list[0] != addr {
		t.Fatal("address out of date", list)
	}
}
