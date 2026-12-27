// 工位大亨 Desk Tycoon · 无外部依赖的局域网服务器，前端资源随程序一起分发。
package main

import (
	"context"
	"crypto/sha256"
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
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/HeGuanhao/desk-tycoon/internal/diagnostic"
	"github.com/HeGuanhao/desk-tycoon/internal/server"
	"github.com/HeGuanhao/desk-tycoon/internal/update"
)

//go:embed web
var assets embed.FS

// Set by the release build. Local go run builds are deliberately easy to distinguish.
var version = "dev"

// Preview packages may use their own port so a running release, its
// browser storage and its saves remain independent.
var defaultPort = "8765"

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
		diagnostic.Record(logDir, version, diagnostic.Browser)
		message := "[DT-S305] 无法自动打开浏览器，请手动访问 " + url
		log.Print(message)
		if desktop == "1" && *trayEnabled {
			showProblem(message)
		}
	}
}

// A port can belong to a different installation, including a portable
// copy with its own saves. Keep local paths out of the discovery response.
func profileID(data string) string {
	exe, err := os.Executable()
	if err != nil {
		return ""
	}
	if data != "" && data != "off" {
		data, err = filepath.Abs(data)
		if err != nil {
			return ""
		}
	}
	key := filepath.Clean(exe) + "\x00" + data
	if runtime.GOOS == "windows" {
		key = strings.ToLower(key)
	}
	return fmt.Sprintf("%x", sha256.Sum256([]byte(key)))
}

// Only reuse this exact release and profile. A recognizable but incompatible
// service gets a retry prompt, never a browser redirect to older game rules.
func runningGame(base, profile string) (reuse bool, conflict string) {
	c := http.Client{
		Timeout:       1500 * time.Millisecond,
		Transport:     &http.Transport{DisableKeepAlives: true},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	resp, err := c.Get(base + "/api/config")
	if err != nil {
		return false, ""
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK || resp.Header.Get("X-Desk-Tycoon") != "1" {
		return false, ""
	}
	tag := resp.Header.Get("X-Desk-Tycoon-Version")
	if tag == version && profile != "" && resp.Header.Get("X-Desk-Tycoon-Profile") == profile {
		return true, ""
	}
	if !update.Stable(tag) {
		tag = "版本未知"
	}
	return false, tag
}

// The GUI package saves alongside the executable even when a shortcut
// starts it in a different working directory.
var desktop = "0"
var resuming bool
var logDir string
var trayEnabled = flag.Bool("tray", runtime.GOOS == "windows" && (len(os.Args) == 1 || desktop == "1"), "在 Windows 通知区域显示托盘图标")

type trayOptions struct {
	profile     string
	predecessor uintptr
	initialOpen bool
	open        func()
	manual      func()
	saveExit    func() error
	warn        func(string)
	saving      bool
	updates     func()
	updateText  func() string
}

func startupError(code, format string, args ...any) {
	diagnostic.Record(logDir, version, code)
	msg := "[" + code + "] " + fmt.Sprintf(format, args...)
	log.Print(msg)
	if !resuming && runtime.GOOS == "windows" && (len(os.Args) == 1 || (desktop == "1" && *trayEnabled)) {
		showProblem(msg)
	}
	os.Exit(1)
}

func main() {
	defer func() {
		if recover() != nil {
			startupError(diagnostic.Panic, "游戏意外停止，请重新启动并从备份恢复对局。若问题重复出现，请提供版本和错误码。")
		}
	}()
	resumeCount, restart := os.LookupEnv(resumeKey)
	resuming = restart
	_ = os.Unsetenv(resumeKey)
	printVersion := flag.Bool("version", false, "显示程序版本后退出")
	addr := flag.String("addr", ":"+defaultPort, "监听地址，可指定 127.0.0.1:8765 仅供本机使用")
	open := flag.Bool("open", runtime.GOOS == "windows", "启动后打开浏览器")
	dev := flag.Bool("dev", false, "开发时从当前目录 web/ 读取前端文件")
	data := flag.String("data", "desk-tycoon-data", "对局和本机偏好目录，安装版默认使用安装时选定的路径，设为 off 仅使用内存")
	flag.Parse()
	if *printVersion {
		fmt.Printf("Desk Tycoon %s\n", version)
		return
	}
	useDefault := desktop == "1"
	flag.Visit(func(f *flag.Flag) {
		if f.Name == "data" {
			useDefault = false
		}
	})
	if useDefault {
		exe, err := os.Executable()
		if err != nil {
			startupError(diagnostic.Path, "无法定位程序目录，%v", err)
		}
		*data, err = desktopDataPath(exe)
		if err != nil {
			startupError(diagnostic.Path, "无法定位存档目录，%v", err)
		}
	}
	logDir = *data
	profile := profileID(*data)
	var predecessor uintptr
	if *trayEnabled {
		release, previous, err := claimTray(profile, *open)
		if err != nil {
			startupError(diagnostic.Instance, "无法确认游戏托盘状态，请检查是否已有游戏正在运行。%v", err)
		}
		if release == nil {
			return
		}
		defer release()
		predecessor = previous
	}
	var listener net.Listener
	for {
		var err error
		listener, err = net.Listen("tcp", *addr)
		if err == nil {
			break
		}
		if *open && !*dev && *addr == ":"+defaultPort && len(os.Args) == 1 {
			localURL := "http://127.0.0.1:" + defaultPort
			if reuse, other := runningGame(localURL, profile); reuse {
				fmt.Println("  已有协作服务在运行。正在打开", localURL)
				openBrowser(localURL)
				return
			} else if other != "" {
				msg := fmt.Sprintf("[%s] 工位大亨 %s 正在运行，版本或存档位置与本次启动的 %s 不同。\n\n请右键点击通知区域的工位大亨图标，选择「保存并退出」，然后点击「重试」。取消将保留正在运行的游戏。", diagnostic.Instance, other, version)
				log.Print(msg)
				if retryLaunch(msg) {
					continue
				}
				return
			}
		}
		startupError(diagnostic.Port, "无法监听 %s，请检查端口占用或使用 -addr :8766 选择其他端口。详细信息 %v", *addr, err)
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
	app.Version = version
	app.ProfileID = profile
	if *data != "" && *data != "off" {
		count, err := app.Load(*data)
		if err != nil {
			startupError(diagnostic.Data, "无法打开存档目录 %s，请把程序移至可写文件夹，或指定 -data off 临时运行。详细信息 %v", *data, err)
		}
		if resuming {
			n, e := strconv.Atoi(resumeCount)
			if e != nil || count < n {
				startupError(diagnostic.Room, "新版无法恢复全部对局，正在返回旧版。")
			}
		}
		fmt.Printf("  进行中对局保存在 %s，已恢复 %d 场。\n", *data, count)
	} else {
		fmt.Println("  临时模式，服务停止后进度将清除。")
	}
	service := &gameService{app: app}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	var jobs <-chan installJob
	var installer *installation
	if net.ParseIP(local).IsLoopback() {
		installer = desktopUpdates(ctx, app, *data, true, *dev)
		if installer != nil {
			jobs = installer.jobs
		}
	}
	var hostLock sync.Mutex
	closing := false
	signals := make(chan os.Signal, 1)
	signal.Notify(signals, os.Interrupt)
	defer signal.Stop(signals)
	quit := make(chan struct{}, 1)
	saveExit := func() error {
		hostLock.Lock()
		defer hostLock.Unlock()
		if closing {
			return nil
		}
		if err := app.SaveAndStop(); err != nil {
			return err
		}
		closing = true
		select {
		case quit <- struct{}{}:
		default:
		}
		return nil
	}
	launch := func() { go openBrowser(url) }
	closeTray := func() {}
	if *trayEnabled {
		options := trayOptions{
			profile: profile, predecessor: predecessor, initialOpen: *open && !resuming,
			open: launch, manual: func() { go openBrowser(url + "/manual.html") }, saveExit: saveExit, warn: showProblem,
			saving: *data != "" && *data != "off",
		}
		if app.Updates != nil {
			options.updates = func() { go openBrowser(url + "/#updates") }
			options.updateText = func() string {
				state := app.Updates.Snapshot()
				switch state.Phase {
				case "available":
					return "发现新版本 " + state.Latest + "…"
				case "checking":
					return "正在检查更新…"
				case "downloading":
					return fmt.Sprintf("正在下载更新 · %d%%", state.Percent)
				case "restarting":
					return "正在保存并重启…"
				}
				return "检查更新 · " + version
			}
		}
		var err error
		closeTray, err = startTray(options)
		if err != nil {
			_ = listener.Close()
			startupError(diagnostic.Tray, "无法在 Windows 通知区域显示工位大亨。请检查资源管理器是否正常运行，或用 -tray=false 在命令行启动。\n%v", err)
		}
		defer closeTray()
	}
	if desktop == "1" && runtime.GOOS == "windows" && *data != "" && *data != "off" {
		endSession, interrupted, err := diagnostic.Begin(*data, version)
		if err != nil {
			closeTray() // startupError exits without running deferred cleanup.
			startupError(diagnostic.Data, "无法写入游戏数据，请检查 %s 目录权限和可用空间。%v", *data, err)
		}
		defer endSession()
		if interrupted {
			app.Interrupted = time.Now().UnixMilli()
			log.Printf("[%s] 上次程序未正常退出。已尝试恢复存档。", diagnostic.Interrupted)
		}
	}
	go app.Run(ctx)
	service.serve(listener)
	if resuming {
		fmt.Println(readyLine(version))
	} else if app.Updates != nil && *trayEnabled && (len(os.Args) == 1 || (len(os.Args) == 2 && os.Args[1] == "-open=false")) {
		app.Updates.Start()
	}
	fmt.Printf("\n  园区资产运营表  |  局域网协作服务  %s\n\n  本机     %s\n", version, url)
	for _, link := range links() {
		fmt.Printf("  局域网   %s\n", link)
	}
	if *trayEnabled {
		fmt.Println("\n  右键单击通知区域的工位大亨图标即可退出。")
	} else {
		fmt.Println("\n  按 Ctrl+C 停止服务。")
	}
	if *open && !resuming {
		launch()
	}
	for {
		select {
		case <-signals:
			if err := saveExit(); err != nil {
				log.Printf("[DT-D201] 存档失败，服务仍在运行。修复后请重试。%v", err)
			}
		case job := <-jobs:
			hostLock.Lock()
			if closing {
				hostLock.Unlock()
				job.reply <- errInstall
				continue
			}
			err := service.upgrade(installer, job, launchReplacement)
			closing = err == nil
			hostLock.Unlock()
			job.reply <- err
			if err == nil {
				return
			}
		case <-quit:
			cancel()
			// The room locks already drained game mutations. Close long polls
			// immediately rather than keeping the port busy for 15 seconds.
			service.close()
			return
		case err := <-service.served:
			if err != nil && err != http.ErrServerClosed {
				_ = app.SaveAndStop()
				closeTray()
				startupError(diagnostic.Server, "服务已停止，%v", err)
			}
			return
		}
	}
}
