# 开发、测试和发布

[返回首页](../README.md) · [下载 Windows 免安装版](https://github.com/HeGuanhao/desk-tycoon/releases/latest)

## 从源码运行

1. 房主安装 [Go 1.21 或更高版本](https://go.dev/dl/)。
2. [下载源码 ZIP](https://github.com/HeGuanhao/desk-tycoon/archive/refs/heads/main.zip) 并解压，进入能看到 `go.mod` 和 `main.go` 的目录。Windows 用户可以在这个目录的地址栏输入 `powershell` 并回车。
3. 在终端执行下面的命令。首次启动需要等待 Go 编译完成。

```sh
go run .
```

Windows 默认会自动打开浏览器。若没有自动打开，或使用其他操作系统，请访问 [http://127.0.0.1:8765/](http://127.0.0.1:8765/)。**联机期间保持终端运行**，按 `Ctrl+C` 会停止服务，所有玩家都会断开。

习惯使用 Git 也可以直接运行下面三条命令。

```sh
git clone https://github.com/HeGuanhao/desk-tycoon.git
cd desk-tycoon
go run .
```

## 开发和测试

Go 标准库负责房间、规则、联机和存档，界面使用 JavaScript、CSS 和 SVG。立体棋盘、骰子和建筑图鉴按需加载随程序分发的 [Three.js r160](../web/vendor/three.module.min.js)（[MIT 许可](../web/vendor/LICENSE)）。角色、房屋、车辆和景观由本地代码建模，运行时无需连接外网。无需运行 `npm install`。开发模式直接读取 `web/`，改完页面后刷新浏览器即可。下面这条命令仅供本机调试，并关闭了磁盘存档。

```sh
go run . -dev -open=false -addr 127.0.0.1:8765 -data off
```

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `-addr` | `:8765` | 默认监听所有网卡。局域网联机保留此设置即可。 |
| `-open` | Windows 开启 | 使用 `-open=false` 禁用自动打开浏览器。 |
| `-data` | `desk-tycoon-data` | 指定对局存档目录。`-data off` 仅使用内存。 |
| `-version` | 关闭 | 显示版本号并退出。 |
| `-dev` | 关闭 | 从工作目录读取网页文件，默认使用已嵌入程序的资源。 |

运行后端测试和静态检查。

```sh
go test -count=1 ./...
go vet ./...
```

可选的平衡性测试会让四名人机分别按固定顺序和随机先手完整对战，共 1,200 局。日志按座位列出胜场、平均净资产、步数和载具使用次数。第二条命令再跑 800 局，比较租金、彩票和股票的影响。

```sh
go test -tags=balance -count=1 -v -run TestSeatBalance ./internal/game
go test -tags=balance -count=1 -v -run TestSideIncome ./internal/game
```

前端测试使用 Node.js 内置测试框架，建议使用 Node.js 22.7 或更新版本。

```sh
node --test web.test.mjs
```

| 位置 | 内容 |
| --- | --- |
| [main.go](../main.go) | 服务入口、内嵌网页、启动参数和局域网地址 |
| [internal/game](../internal/game/) | 地图、回合、地产经济、事件、工具和人机策略 |
| [internal/server](../internal/server/) | 房间、席位、长轮询、存档和恢复 |
| [web](../web/) | 表格、园区地图、人物建筑、邀请弹窗和报表模式 |
| [docs/rules.md](rules.md) | 完整规则、道具效果、收益和结算方式 |

## 打包 Windows 版

只想生成本机程序时，在 Windows 上使用 `go build -trimpath -o bin/desk-tycoon.exe .`。要生成正式的 64 位 Windows 包，可从任意支持 Go 的平台在项目根目录运行打包命令。

```sh
go run ./cmd/package-windows -version v1.0.0
```

版本号可换成要发布的标签，留空为 `dev`。输出目录 `dist/` 包含可执行文件、带快速说明和 Three.js 许可的 ZIP，以及两个文件的 SHA-256 校验值。网页资源从 `web/` 嵌入，更新前端后需要重新构建。

在 Windows 的 PowerShell 7 中运行以下命令可验证校验值、解压后的版本、回环端口启动和离线资源。验证使用临时端口、禁用存档，不会修改正在玩的对局。

```powershell
./scripts/check-package.ps1 -Version v1.0.0
```

## GitHub 版本发布

推送 `v主版本.次版本.修订号` 格式的新标签后，[发布工作流](../.github/workflows/release.yml) 会在 Windows 上执行静态检查、前后端测试、打包和启动验证，全部通过再创建 Release。说明来自 [发布说明](release.md)，附件名保持稳定，首页直接下载链接指向最新版本。

## 实机演示

[首页动图](demo/play.gif) 和 [完整视频](demo/desk-tycoon-3d.mp4) 录自立体棋盘。演示使用示例房间和预设路线，方便连续展示角色互动、投骰与三种出行方式。图文示例也使用了准备好的场景和本地测试房间。
