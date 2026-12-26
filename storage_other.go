//go:build !windows

package main

import "errors"

func installedProfile(string) (string, string, error) {
	return "", "", errors.New("此平台不支持 Windows 安装包")
}
