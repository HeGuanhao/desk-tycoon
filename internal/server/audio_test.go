package server

import (
	"net/http/httptest"
	"testing"
	"testing/fstest"
)

func TestOfflineAudioTypes(t *testing.T) {
	fs := fstest.MapFS{
		"audio/tea.mp3":       &fstest.MapFile{Data: []byte("ID3sample")},
		"audio/recording.wav": &fstest.MapFile{Data: []byte("RIFF")},
		"private.mp3":         &fstest.MapFile{Data: []byte("hidden")},
	}
	app := New(fs, nil)
	for _, path := range []string{"/audio/tea.mp3", "/audio/recording.wav", "/private.mp3", "/audio/../private.mp3"} {
		w := httptest.NewRecorder()
		app.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if path == "/audio/tea.mp3" {
			if w.Code != 200 || w.Header().Get("Content-Type") != "audio/mpeg" || w.Body.String() != "ID3sample" {
				t.Fatal("missing clip", w.Code)
			}
		} else if w.Code != 404 {
			t.Fatalf("unexpected resource %s", path)
		}
	}
}
