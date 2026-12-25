// 工位大亨 Desk Tycoon · 无外部依赖的局域网服务器，前端资源随程序一起分发。
package main

import (
	"context"
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"sort"
	"strings"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/server"
)

//go:embed web
var assets embed.FS

// Set by the release build. Local go run builds are deliberately easy to distinguish.
var version = "dev"

// A physical LAN adapter is usually more useful than a host-only or VPN
// network. Keep alternatives available for machines with several valid LANs.
type lanAdapter struct {
	name string
	ip   net.IP
}

func adapterRank(name string) int {
	lower := strings.ToLower(name)
	for _, label := range []string{"vmware", "vbox", "virtualbox", "vethernet", "hyper-v", "vmnet", "docker", "virbr", "wsl", "host-only", "loopback", "虚拟", "tailscale", "zerotier", "wireguard", "vpn", "tun", "tap-"} {
		if strings.Contains(lower, label) {
			return 2
		}
	}
	for _, label := range []string{"以太网", "无线局域网", "ethernet", "wi-fi", "wifi", "wlan", "eth", "enp", "en0", "wlp"} {
		if strings.Contains(lower, label) {
			return 0
		}
	}
	return 1
}

func inviteAddresses(bind, port string, adapters []lanAdapter) []string {
	sort.SliceStable(adapters, func(i, j int) bool {
		return adapterRank(adapters[i].name) < adapterRank(adapters[j].name)
	})
	links := []string{}
	seen := map[string]bool{}
	for _, adapter := range adapters {
		ip := adapter.ip
		if ip.To4() == nil || !ip.IsPrivate() || seen[ip.String()] {
			continue
		}
		if bind != "" && bind != "0.0.0.0" && bind != "::" && ip.String() != bind {
			continue
		}
		seen[ip.String()] = true
		links = append(links, "http://"+net.JoinHostPort(ip.String(), port))
	}
	return links
}

func addresses(bind, port string) []string {
	var adapters []lanAdapter
	interfaces, _ := net.Interfaces()
	for _, nic := range interfaces {
		if nic.Flags&net.FlagUp == 0 || nic.Flags&net.FlagLoopback != 0 {
			continue
		}
		ips, _ := nic.Addrs()
		for _, addr := range ips {
			ip, _, err := net.ParseCIDR(addr.String())
			if err == nil {
				adapters = append(adapters, lanAdapter{nic.Name, ip})
			}
		}
	}
	return inviteAddresses(bind, port, adapters)
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	if err := cmd.Run(); err != nil {
		log.Printf("请手动访问 %s", url)
	}
}

// A second double-click should reopen the existing local service. Never
// open a browser for a different app that happens to occupy this port.
func alreadyRunning(base string) bool {
	c := http.Client{
		Timeout:       1500 * time.Millisecond,
		Transport:     &http.Transport{DisableKeepAlives: true},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	resp, err := c.Get(base + "/api/config")
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode == http.StatusOK && resp.Header.Get("X-Desk-Tycoon") == "1"
}

func startupError(format string, args ...any) {
	log.Printf(format, args...)
	if runtime.GOOS == "windows" && len(os.Args) == 1 {
		fmt.Println("  按回车键关闭此窗口。")
		_, _ = fmt.Scanln()
	}
	os.Exit(1)
}

func main() {
	printVersion := flag.Bool("version", false, "显示程序版本后退出")
	addr := flag.String("addr", ":8765", "监听地址，可指定 127.0.0.1:8765 仅供本机使用")
	open := flag.Bool("open", runtime.GOOS == "windows", "启动后打开浏览器")
	dev := flag.Bool("dev", false, "开发时从当前目录 web/ 读取前端文件")
	data := flag.String("data", "desk-tycoon-data", "进行中对局的存档目录，设为 off 仅使用内存")
	flag.Parse()
	if *printVersion {
		fmt.Printf("Desk Tycoon %s\n", version)
		return
	}
	listener, err := net.Listen("tcp", *addr)
	if err != nil {
		const localURL = "http://127.0.0.1:8765"
		if *open && !*dev && *addr == ":8765" && len(os.Args) == 1 && alreadyRunning(localURL) {
			fmt.Println("  已有协作服务在运行。正在打开", localURL)
			openBrowser(localURL)
			return
		}
		startupError("无法监听 %s，请检查端口占用或使用 -addr :8766 选择其他端口。详细信息 %v", *addr, err)
	}
	bind, port, _ := net.SplitHostPort(listener.Addr().String())
	links := func() []string { return addresses(bind, port) }
	local := bind
	if bind == "" || bind == "::" || bind == "0.0.0.0" {
		local = "127.0.0.1"
	}
	url := "http://" + net.JoinHostPort(local, port)
	web, _ := fs.Sub(assets, "web")
	if *dev {
		web = os.DirFS("web")
	}
	app := server.New(web, links)
	if *data != "" && *data != "off" {
		count, err := app.Load(*data)
		if err != nil {
			startupError("无法打开存档目录 %s，请把程序移至可写文件夹，或指定 -data off 临时运行。详细信息 %v", *data, err)
		}
		fmt.Printf("  进行中对局保存在 %s，已恢复 %d 场。\n", *data, count)
	} else {
		fmt.Println("  临时模式，服务停止后进度将清除。")
	}
	srv := &http.Server{
		Handler: app, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 25 * time.Second, IdleTimeout: 65 * time.Second, MaxHeaderBytes: 16384,
	}
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	go app.Run(ctx)
	fmt.Printf("\n  园区资产运营表  |  局域网协作服务  %s\n\n  本机     %s\n", version, url)
	for _, link := range links() {
		fmt.Printf("  局域网   %s\n", link)
	}
	fmt.Println("\n  联机时保持此窗口运行。按 Ctrl+C 停止服务。")
	if *open {
		go openBrowser(url)
	}
	go func() { <-ctx.Done(); _ = srv.Close() }()
	if err := srv.Serve(listener); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
