package main

import (
	"net/url"
	"strings"
	"syscall"
	"unsafe"
)

// Go honors HTTPS_PROXY. For desktop users also recognize a manually
// configured Windows proxy, without evaluating PAC or discovery scripts.
func desktopProxy() *url.URL {
	var cfg struct {
		AutoDetect             int32
		AutoURL, Proxy, Bypass *uint16
	}
	getProxy := windowsLibrary("winhttp.dll").NewProc("WinHttpGetIEProxyConfigForCurrentUser")
	if getProxy.Find() != nil {
		return nil
	}
	ok, _, _ := getProxy.Call(uintptr(unsafe.Pointer(&cfg)))
	if ok == 0 {
		return nil
	}
	free := kernel32.NewProc("GlobalFree")
	for _, ptr := range []*uint16{cfg.AutoURL, cfg.Proxy, cfg.Bypass} {
		if ptr != nil {
			defer free.Call(uintptr(unsafe.Pointer(ptr)))
		}
	}
	str := func(p *uint16) string {
		if p == nil {
			return ""
		}
		size, _, _ := kernel32.NewProc("lstrlenW").Call(uintptr(unsafe.Pointer(p)))
		if size > 8192 {
			return ""
		}
		return syscall.UTF16ToString(unsafe.Slice(p, size))
	}
	for _, s := range strings.FieldsFunc(strings.ToLower(str(cfg.Bypass)), func(r rune) bool { return r == ';' || r == ' ' }) {
		if s == "*" || strings.Contains(s, "github.") || strings.Contains(s, "githubusercontent.") {
			return nil
		}
	}
	return parseProxy(str(cfg.Proxy))
}

func parseProxy(raw string) *url.URL {
	for _, p := range strings.FieldsFunc(raw, func(r rune) bool { return r == ';' || r == ' ' }) {
		scheme, value, found := strings.Cut(p, "=")
		if found {
			if !strings.EqualFold(scheme, "https") {
				continue
			}
			p = value
		}
		if !strings.Contains(p, "://") {
			p = "http://" + p
		}
		u, e := url.Parse(p)
		if e == nil && u.Hostname() != "" && u.User == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Path == "" && u.RawQuery == "" && u.Fragment == "" {
			return u
		}
	}
	return nil
}
