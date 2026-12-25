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
	"regexp"
)

const binary = "desk-tycoon.exe"
const archive = "desk-tycoon-windows-x64.zip"

const quickStart = `工位大亨 · Desk Tycoon %s

1. 将压缩包解压到自己有写入权限的文件夹。双击 desk-tycoon.exe，浏览器会自动打开。
   如果浏览器没有打开，请手动访问 http://127.0.0.1:8765/ 。
2. 一个人玩，填写署名后点「单人开始」。多人联机时，只有房主需要运行此程序。
   房主点「创建房间 → 复制链接」，发给同一局域网中的同事。其他人用浏览器打开链接即可。
3. 底部「园区平面图」打开棋盘。滚轮缩放，左键平移，右键拖动旋转，按 0 复位。
   只有停在对应地块才能买地或升级。从上沿往下或下沿往上拖可翻面。
   可点「夜景」或倍速按钮。按空格掷骰，落定后读取顶面点数。点「我的资产」查看明细。
   点「房间明细」查看同局玩家的道具或调整人机速度。按 F8 切换报表，点「返回台账」恢复。
4. 关网页不停止服务。点击右下角通知区域里的小人可以重开网页，找不到时点任务栏的向上箭头。
   房主右键小人，选「保存并退出」。存档失败时服务继续运行，解决写入问题后可重试。
   进行中的房间保存在程序旁的 desk-tycoon-data 文件夹。更新时保留它，从原位置启动。
   返回示例页时，点「从备份恢复对局」找回进度。准备区和已经结束的房间不会存档。
   资产台账 H 列可以按持有人筛选。近期动态也能选玩家。帮助菜单有随机事件图鉴。
5. 双击启动时会在后台检查新版本，断网也能玩。右键托盘小人选择「检查更新」，
   或在本机网页打开「帮助 → 版本与更新」，可手动检查或关闭启动检查。
   点「更新并重启」并确认后，程序会下载、校验、保存对局、备份并重启。
   更新时所有人短暂断线，准备区、已结算房间和批注会清除。

请只在可信且允许互访的局域网内使用，不要把服务端口公开到互联网。
图文说明和常见问题 https://github.com/HeGuanhao/desk-tycoon
`

func build(version, out string) error {
	if !regexp.MustCompile(`^(dev|v[0-9]+\.[0-9]+\.[0-9]+)$`).MatchString(version) {
		return fmt.Errorf("版本号应为 dev 或 v1.1.0 这样的版本号")
	}
	if err := os.MkdirAll(out, 0755); err != nil {
		return err
	}
	target := filepath.Join(out, binary)
	cmd := exec.Command("go", "build", "-trimpath", "-buildvcs=false", "-ldflags", "-s -w -H=windowsgui -X main.desktop=1 -X main.version="+version, "-o", target, ".")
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
	start := bytes.ReplaceAll([]byte("\ufeff"+fmt.Sprintf(quickStart, version)), []byte("\n"), []byte("\r\n"))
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
	flag.Parse()
	if err := build(*version, *out); err != nil {
		log.Fatal(err)
	}
}
