// Command package-windows builds the Windows distribution from the repository root.
// It has no dependencies other than the Go toolchain.
package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"flag"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/HeGuanhao/desk-tycoon/internal/update"
)

const binary = "desk-tycoon.exe"
const archive = "desk-tycoon-windows-x64.zip"

const quickStart = `工位大亨 · Desk Tycoon %s

1. 将压缩包解压到自己有写入权限的文件夹。双击 desk-tycoon.exe，浏览器会自动打开。
   如果浏览器没有打开，请手动访问 http://127.0.0.1:8765/ 。
2. 一个人玩，填写署名后点「单人开始」。多人联机时，只有房主需要运行此程序。
   房主点「创建房间 → 复制链接」，发给同一局域网中的同事。其他人用浏览器打开链接即可。
3. 底部「园区平面图」打开棋盘。滚轮缩放，左键平移，右键拖动旋转，按 0 复位。
   从上沿往下或下沿往上拖可翻面。默认按座次轮流行动。用「指定步数卡」可代替本次掷骰。
   普通购地和升级只看本次落点。用「指定升级卡」可在自己回合另选一块自有地付费施工。
   停在道具商店先领 3 点，再选购一件或跳过。地雷、路障能放在自己前后 1–6 格的空闲路面。
   可点「夜景」或倍速按钮。按空格掷骰，落定后读取顶面点数。点「我的资产」查看明细。
   点「房间明细」查看同局玩家的道具或调整人机速度。按 F8 切换报表，点「返回台账」恢复。
   点「明细」看谁刚买了地、给你交了多少租。点「彩票」查看路线，正好停在彩票站才能选号。
   在顶部或托盘菜单点击「游戏说明书」，即可离线查阅建筑费用。默认 120 期，可选先达总资产目标。
   每 15 期摇号，每 30 期推送月报。点侧栏「新闻与月报」查看本局所有公告。
   顶部扬声器可开启音乐、音效和角色语音。默认静音，进入报表或隐藏标签页会停止播放。
4. 关网页不停止服务。点击右下角通知区域里的小人可以重开网页，找不到时点任务栏的向上箭头。
   房主右键小人，选「保存并退出」。存档失败时服务继续运行，解决写入问题后可重试。
   进行中的房间保存在程序旁的 desk-tycoon-data 文件夹。更新时保留它，从原位置启动。
   返回示例页时，点「从备份恢复对局」找回进度。准备区和已经结束的房间不会存档。
   资产台账 H 列可以按持有人筛选。近期动态也能选玩家。帮助菜单有随机事件图鉴。
5. 双击启动时会在后台检查新版本，断网也能玩。右键托盘小人选择「检查更新」，
   或在本机网页打开「帮助 → 版本与更新」，可手动检查或关闭启动检查。
   点「更新并重启」并确认后，程序会复核发布签名、下载、校验、保存对局、备份并重启。
   下载期间可以取消。重启时所有人短暂断线，准备区、已结算房间和批注会清除。
   验签失败会保留当前版本，请从本项目发布页核实。更新清单签名与 Windows 程序代码签名不同。

请只在可信且允许互访的局域网内使用，不要把服务端口公开到互联网。
图文说明和常见问题 https://github.com/HeGuanhao/desk-tycoon
`

func build(version, out string, port int) error {
	if port < 1 || port > 65535 || (version != "dev" && port != 8765) {
		return fmt.Errorf("仅本地 dev 包可指定 1 至 65535 的独立试玩端口")
	}
	if version != "dev" && !update.Stable(version) {
		return fmt.Errorf("版本号应为 dev 或 v1.1.0 这样的版本号")
	}
	if err := os.MkdirAll(out, 0755); err != nil {
		return err
	}
	target := filepath.Join(out, binary)
	cmd := exec.Command("go", "build", "-trimpath", "-buildvcs=false", "-ldflags", "-s -w -H=windowsgui -X main.desktop=1 -X main.version="+version+" -X main.defaultPort="+strconv.Itoa(port), "-o", target, ".")
	cmd.Env = append(os.Environ(), "GOOS=windows", "GOARCH=amd64", "CGO_ENABLED=0")
	cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		return err
	}
	exe, err := os.ReadFile(target)
	if err != nil {
		return err
	}
	license, err := os.ReadFile("web/vendor/LICENSE")
	if err != nil {
		return err
	}
	intro := fmt.Sprintf(quickStart, version)
	if version == "dev" {
		intro = strings.ReplaceAll(intro, "8765", strconv.Itoa(port))
		intro, _, _ = strings.Cut(intro, "5. 双击启动时")
		intro += "5. 本地试玩版不会自动检查线上更新。请保留在单独的目录内运行。\n"
	}
	start := bytes.ReplaceAll([]byte("\ufeff"+intro), []byte("\n"), []byte("\r\n"))
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	for _, item := range []struct {
		name string
		data []byte
	}{
		{binary, exe}, {"快速开始.txt", start}, {"Three.js-LICENSE.txt", license},
	} {
		file, err := z.Create(item.name)
		if err != nil {
			return err
		}
		if _, err = file.Write(item.data); err != nil {
			return err
		}
	}
	if err = z.Close(); err != nil {
		return err
	}
	if err = os.WriteFile(filepath.Join(out, archive), buf.Bytes(), 0644); err != nil {
		return err
	}
	sums := fmt.Sprintf("%x  %s\n%x  %s\n", sha256.Sum256(exe), binary, sha256.Sum256(buf.Bytes()), archive)
	fmt.Print(sums)
	return os.WriteFile(filepath.Join(out, "SHA256SUMS.txt"), []byte(sums), 0644)
}

func main() {
	version := flag.String("version", "dev", "版本号，如 v1.0.0")
	out := flag.String("out", "dist", "产物目录")
	port := flag.Int("port", 8765, "本地 dev 包的独立试玩端口")
	flag.Parse()
	if err := build(*version, *out, *port); err != nil {
		log.Fatal(err)
	}
}
