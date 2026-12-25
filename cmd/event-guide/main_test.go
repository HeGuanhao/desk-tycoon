package main

import (
	"bytes"
	"os"
	"testing"
)

func TestPublishedGuideMatchesCatalog(t *testing.T) {
	data, err := os.ReadFile("../../docs/events.md")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(bytes.ReplaceAll(data, []byte("\r\n"), []byte("\n")), guide()) {
		t.Fatal("事件图鉴与游戏内容不符，请在项目根目录运行 go run ./cmd/event-guide")
	}
}
