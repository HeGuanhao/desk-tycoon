//go:build !windows

package main

import (
	"errors"
	"net/url"
)

func desktopProxy() *url.URL { return nil }

func showProblem(string)                              {}
func retryLaunch(string) bool                         { return false }
func claimTray(string, bool) (func(), uintptr, error) { return func() {}, 0, nil }
func startTray(trayOptions) (func(), error) {
	return nil, errors.New("当前系统不支持 Windows 托盘")
}
