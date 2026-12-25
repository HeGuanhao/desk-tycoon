//go:build !windows

package main

import "errors"

func showProblem(string) {}
func startTray(trayOptions) (func(), error) {
	return nil, errors.New("当前系统不支持 Windows 托盘")
}
