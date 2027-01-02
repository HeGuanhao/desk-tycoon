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
2. 填好署名、选好角色后点「单人开始」。多人联机只需房主运行程序，准备区能换角色。
   房主点「创建房间 → 复制链接」，发给同一局域网中的同事。其他人用浏览器打开链接即可。
3. 底部「园区平面图」打开棋盘。滚轮缩放，左键平移，右键拖动旋转，按 0 复位。
   从上沿往下或下沿往上拖可翻面。默认按座次轮流行动。用「指定步数卡」可代替本次掷骰。
   普通购地和升级只看本次落点。用「指定升级卡」可在自己回合另选一块自有地付费施工。
   停在商店先领 3 点，每次最多买三件不同的道具。移动前可连续用卡。自行车与汽车按张使用，无冷却，每回合移动一次。
   路障拦停第一个经过的人，地雷只在停下时引爆。两者也会对放置者生效。
   被路障拦在急诊入口或稽查岗也会触发。保释卡售价 3 点，可付 5 万免去本次停留。
   保释后仍从医院或监狱的支路出发。住宾馆入住时一次结清房费，每张免租卡抵一天。
   保镖卡原价 4 点，自动挡下一次偷窃。掷骰前每只股票可买或卖一次，每笔 10–100 股。
   可点「夜景」或倍速按钮。按空格掷骰，落定后读取顶面点数。点「我的资产」查看明细。
   点「房间明细」查看同局玩家的道具或调整人机速度。按 F8 切换报表，点「返回台账」恢复。
   点「明细」看谁刚买了地、给你交了多少租。点「彩票」查看路线，正好停在彩票站才能选号。
   在顶部或托盘菜单点击「游戏说明书」，即可离线查阅建筑费用。默认 120 期，可选先达总资产目标。
   起始 500 万，每 7 期播发全员新闻，每 10 期领 30 万和 3 道具点。每 15 期摇号，每 30 期推送月报。
   付不起租金时可自己选房产，按估值的一半卖回。股票、房产都用尽仍付不起才破产。
   展开「近期动态」可按玩家、类型和期次筛选。选自己和「道具使用」查看失窃金额。
   点新闻、月报、事件或开奖标签回看结果。点带下划线的地块名，在地图连续高亮三次。
   音乐、音效和语音默认开启，首次点击后播放。点顶部扬声器调节音量。进入报表或隐藏标签页会静音。
4. 关网页不停止服务。点击右下角通知区域里的小人可以重开网页，找不到时点任务栏的向上箭头。
   房主右键小人，选「保存并退出」。存档失败时服务继续运行，解决写入问题后可重试。
   程序旁的 desk-tycoon-data 保存进行中的对局、偏好设置、备份和错误日志。
   个人设置可查看路径。安装包可导入旧数据，卸载请打开 Windows 设置中的「已安装的应用」。
   卸载保留存档和偏好。联机身份仍由浏览器保管，请使用原浏览器和相同的地址及端口。
   返回示例页时，点「从备份恢复对局」找回进度。准备区和已经结束的房间不会存档。
   协作面板顶部可以直接设置、托管和退出，退出前请确认是否要把席位永久交给人机。
5. 双击启动时会在后台检查新版本，断网也能玩。右键托盘小人选择「检查更新」，
   或在本机网页打开「帮助 → 版本与更新」，可手动检查或关闭启动检查。
   可选「空闲时自动安装」。离线旧档不影响更新，在线对局、未保存房间或异常退出时只提示。
   点「更新并重启」并确认后，程序会复核发布签名、下载、校验、保存对局、备份并重启。
   下载期间可以取消。重启时所有人短暂断线，准备区、已结算房间和批注会清除。
   验签失败会保留当前版本，请从本项目发布页核实。更新清单签名与 Windows 程序代码签名不同。

6. 出现错误码时，在游戏说明书中搜索该编号。日志位于 desk-tycoon-data\Logs。
   同一 Windows 桌面只保留一个游戏托盘图标。再次双击同一份游戏会打开已有页面。
   DT-S306 表示已有游戏正在运行或启动。要切换版本或目录，先在原托盘「保存并退出」再重试。
   DT-S302 表示端口被占用，DT-D201 表示存档写入失败，DT-G602 表示上次意外退出。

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
