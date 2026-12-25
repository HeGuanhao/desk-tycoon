# 开发、测试和发布

[返回首页](../README.md) · [下载 Windows 免安装版](https://github.com/HeGuanhao/desk-tycoon/releases/latest)

## 从源码运行

1. 房主安装 [Go 1.21 或更高版本](https://go.dev/dl/)。
2. [下载源码 ZIP](https://github.com/HeGuanhao/desk-tycoon/archive/refs/heads/main.zip) 并解压，进入能看到 `go.mod` 和 `main.go` 的目录。Windows 用户可以在这个目录的地址栏输入 `powershell` 并回车。
3. 在终端执行下面的命令。首次启动需要等待 Go 编译完成。

```sh
go run .
```

Windows 默认会自动打开浏览器。若没有自动打开，或使用其他操作系统，请访问 [http://127.0.0.1:8765/](http://127.0.0.1:8765/)。从源码运行时保留终端，按 `Ctrl+C` 停止服务。Windows 无参数启动也会显示托盘图标。下载的正式版双击后只在托盘运行。

习惯使用 Git 也可以直接运行下面三条命令。

```sh
git clone https://github.com/HeGuanhao/desk-tycoon.git
cd desk-tycoon
go run .
```

## 开发和测试

Go 标准库负责房间、规则、联机和存档，界面使用 JavaScript、CSS 和 SVG。立体棋盘、骰子和建筑图鉴按需加载随程序分发的 [Three.js r160](../web/vendor/three.module.min.js)（[MIT 许可](../web/vendor/LICENSE)）。角色、房屋、车辆和景观由本地代码建模，运行时无需连接外网。无需运行 `npm install`。开发模式直接读取 `web/`，改完页面后刷新浏览器即可。下面这条命令仅供本机调试，并关闭了磁盘存档。

```sh
go run . -dev -tray=false -open=false -addr 127.0.0.1:8765 -data off
```

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `-addr` | `:8765` | 默认监听所有网卡。局域网联机保留此设置即可。 |
| `-open` | Windows 开启 | 使用 `-open=false` 禁用自动打开浏览器。 |
| `-tray` | Windows 免安装版和无参数的 Windows 开发版开启 | `-tray=false` 关闭托盘，适合自动化测试与无桌面会话。 |
| `-data` | `desk-tycoon-data` | 免安装版默认保存在 EXE 旁。开发版默认使用当前工作目录。`-data off` 仅使用内存。 |
| `-version` | 关闭 | 显示版本号并退出。 |
| `-dev` | 关闭 | 从工作目录读取网页文件，默认使用已嵌入程序的资源。 |

运行后端测试和静态检查。

```sh
go test -count=1 ./...
go vet ./...
```

改动联机或存档逻辑后，可以额外运行 `go test -race -count=1 ./...`。Windows 上需要支持 cgo 的工具链。在 Go 1.21.5 和 MinGW-w64 8.1.0 的组合下，如果测试程序启动时报 `0xc0000139`，可显式链接 Windows 同步库。这只影响并发检测，普通玩家无需安装编译器。

```powershell
go test -race -p 1 -count=1 -ldflags '-s -w -linkmode=external -extldflags=-lsynchronization' ./internal/game ./internal/server
```

可选的平衡性测试会让四名人机分别按固定顺序和随机先手完整对战，共 1,200 局。日志按座位列出胜场、平均净资产、步数和载具使用次数。第二条命令再跑 800 局，比较租金、彩票和股票的影响。第三条跑 400 局，统计涨跌分布、消息波动和持有到期的盈亏。

```sh
go test -tags=balance -count=1 -v -run TestSeatBalance ./internal/game
go test -tags=balance -count=1 -v -run TestSideIncome ./internal/game
go test -tags=balance -count=1 -v -run TestMarketBalance ./internal/game
```

### 事件图鉴与恢复接口

- [事件目录](../internal/game/event_book.go) 同时提供抽取、页面和文档的数据。新增事件时，在 `web/events/` 放入以事件 ID 命名的 WebP 插图，补齐抽取条件与实际效果。在根目录运行 `go run ./cmd/event-guide` 更新 [配图表格](events.md)。测试会核对表格、图片、好运比例和效果。
- 服务器只保存每个登录凭据的摘要。本机创建的对局会额外记住创建者席位。`POST /api/backups` 和 `POST /api/recover` 仅对直接回环连接开放。领取离线席位前检查房间版本，存档写入成功后原凭据失效。房主转移不会转移本机恢复权限。
- 浏览器保存最近 16 个席位的重连信息。联机同事走常规的身份校验。请勿分享浏览器存储、原始网络请求或存档目录。

前端测试使用 Node.js 内置测试框架，建议使用 Node.js 22.7 或更新版本。

```sh
node --test web.test.mjs
```

| 位置 | 内容 |
| --- | --- |
| [main.go](../main.go) | 服务入口、内嵌网页、启动参数和局域网地址 |
| [tray_windows.go](../tray_windows.go) | Windows 通知区域、重新打开网页和保存退出 |
| [resources](../resources/) | 多尺寸人物图标和 Windows 资源描述 |
| [internal/game](../internal/game/) | 地图、回合、地产经济、事件、工具和人机策略 |
| [internal/server](../internal/server/) | 房间、席位、长轮询、存档和恢复 |
| [web](../web/) | 表格、园区地图、人物建筑、邀请弹窗和报表模式 |
| [docs/rules.md](rules.md) | 完整规则、道具效果、收益和结算方式 |

## 打包 Windows 版

正式版的构建命令会嵌入网页、版本和多尺寸托盘图标，目标是 Windows x64。使用 Go 的 `-H=windowsgui` 隐藏终端。可从支持 Go 的平台在项目根目录运行以下命令。

```sh
go run ./cmd/package-windows -version v1.2.0
```

版本号可换成要发布的标签，留空为 `dev`。输出目录 `dist/` 包含可执行文件、带快速说明和 Three.js 许可的 ZIP，以及两个文件的 SHA-256 校验值。网页资源从 `web/` 嵌入，更新前端后需要重新构建。

图标来自游戏中的林晓模型，`icon_windows_amd64.syso` 由资源脚本生成，普通打包无需安装额外工具。如替换 `resources/desk-tycoon.ico`，用 MinGW-w64 的资源编译器更新对应文件。

```powershell
windres.exe -I resources -i resources/icon.rc -O coff -o icon_windows_amd64.syso
```

在 Windows 的 PowerShell 7 中运行以下命令可验证校验值、图形界面子系统、解压后的版本、回环端口启动和离线资源。验证使用临时端口、禁用存档，不会修改正在玩的对局。

```powershell
./scripts/check-package.ps1 -Version v1.2.0
```

### 托盘与存档测试

在 Windows 桌面会话中还可单独验证图标加载、托盘菜单的保存失败重试和重启续局。测试会临时显示自己的托盘图标，另起本机随机端口，用隔离的临时目录写入存档。

```powershell
$env:DESK_TYCOON_TRAY_TEST = '1'
$env:DESK_TYCOON_TRAY_EXE = (Resolve-Path -LiteralPath 'dist/desk-tycoon.exe').Path
try {
    go test -count=1 -run 'TestDesktopIconResources|TestTrayOnDesktop|TestPackagedTrayRestart' .
} finally {
    Remove-Item Env:DESK_TYCOON_TRAY_TEST, Env:DESK_TYCOON_TRAY_EXE
}
```

## GitHub 版本发布

启用 GitHub Actions 并推送 `v主版本.次版本.修订号` 格式的新标签后，[发布工作流](../.github/workflows/release.yml) 会在 Windows 上执行静态检查、前后端测试、打包和启动验证，全部通过再创建 Release。说明来自 [发布说明](release.md)，附件名保持稳定，首页直接下载链接指向最新版本。

### Windows 版的更新流程

[版本检查](../internal/update/)面向打包的 Windows x64 正式版。双击启动时异步查询本仓库最新正式版，比较稳定版标签的三个数字段。手动入口位于帮助菜单和托盘。启动检查的关闭标记是存档目录里的 `updates-disabled`。源码调试、只监听局域网网卡或 `-data off` 时不提供就地更新。

- 版本查询只访问 GitHub，不上传房间、昵称或存档。首选 [GitHub Releases 接口](https://docs.github.com/en/rest/releases/releases#get-the-latest-release)，共享网络受限时也可以解析本仓库最新版页面的跳转和对应标签的 `SHA256SUMS.txt`。
- 局域网玩家只能看到版本号。更新接口检查回环连接、本机主机名、请求来源和本次启动的操作令牌。浏览器只能确认服务已查到的新版本，无法指定下载地址或本机文件路径。
- 保持 `desk-tycoon.exe` 和 `SHA256SUMS.txt` 这两个附件名。更新器检查文件大小、SHA-256、Go 模块路径以及程序报告的版本号。校验值来自同一个 GitHub 发布渠道，不能代替独立的代码签名。
- [桌面程序](../updater.go)在原目录备份并替换 EXE。新进程恢复存档并接管端口后，旧进程才会退出。启动失败时尝试恢复旧文件、端口和内存中的房间。

## 实机演示

[首页动图](demo/play.gif) 和 [完整视频](demo/desk-tycoon-3d.mp4) 录自立体棋盘。演示使用示例房间和预设路线，方便连续展示角色互动、顶面读点、三种出行方式和夜景。图文示例也使用了准备好的场景和本地测试房间。
