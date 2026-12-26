package main

import (
	"errors"
	"syscall"
	"unsafe"
)

func installedProfile(id string) (string, string, error) {
	name, err := syscall.UTF16PtrFromString(`Software\HeGuanhao\DeskTycoon\` + id)
	if err != nil {
		return "", "", err
	}
	var key syscall.Handle
	if err := syscall.RegOpenKeyEx(syscall.HKEY_CURRENT_USER, name, 0, syscall.KEY_READ|syscall.KEY_WOW64_64KEY, &key); err != nil {
		return "", "", err
	}
	defer syscall.RegCloseKey(key)
	value := func(field string) (string, error) {
		n, err := syscall.UTF16PtrFromString(field)
		if err != nil {
			return "", err
		}
		var kind uint32
		var buf [1024]uint16
		size := uint32(len(buf) * 2)
		if err := syscall.RegQueryValueEx(key, n, nil, &kind, (*byte)(unsafe.Pointer(&buf[0])), &size); err != nil {
			return "", err
		}
		if kind != syscall.REG_SZ || size < 4 || size%2 != 0 {
			return "", errors.New("安装路径格式无效")
		}
		return syscall.UTF16ToString(buf[:size/2]), nil
	}
	dir, err := value("InstallLocation")
	if err != nil {
		return "", "", err
	}
	data, err := value("DataDirectory")
	return dir, data, err
}
