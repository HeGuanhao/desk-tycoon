# 开发、测试和发布

[返回首页](../README.md) · [下载 Windows 安装包和便携版](https://github.com/HeGuanhao/desk-tycoon/releases/latest)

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

可选的平衡性测试分别检查先手顺序、副收入、股票、现金、新闻和道具使用。第四条命令默认跑 600 局，覆盖 2–4 人、常规及积极扩张两类策略，按 30 期一段统计现金和购地机会。用 PowerShell 设置 `$env:LIQUIDITY_GAMES = '600'` 后会跑 3,600 局，每局 150 期。完整比较见[长局模拟](rules.md#150-期还能买到房吗)和[人机行为](rules.md#人机会用哪些道具)。

```sh
go test -tags=balance -count=1 -v -run TestSeatBalance ./internal/game
go test -tags=balance -count=1 -v -run TestSideIncome ./internal/game
go test -tags=balance -count=1 -v -run TestMarketBalance ./internal/game
go test -tags=balance -count=1 -timeout 25m -v -run TestCashBalance ./internal/game
go test -tags=balance -count=1 -v -run TestLongBalance ./internal/game
go test -tags=balance -count=1 -v -run TestBotDecisions ./internal/game
```

### 事件图鉴与恢复接口

- [事件目录](../internal/game/event_book.go) 同时提供抽取、页面和文档的数据。新增事件时，在 `web/events/` 放入以事件 ID 命名的 WebP 插图，补齐抽取条件与实际效果。在根目录运行 `go run ./cmd/event-guide` 更新 [配图表格](events.md)。测试会核对表格、图片、好运比例和效果。
- [园区新闻](../internal/game/city.go) 通过 `art` 对应 `web/city.webp` 的四列三行，从 0 起逐行编号。与问号格共用图鉴生成命令。修改图集时同时核对 `cityArt`、图鉴顺序与打包检查。
- [月报](../internal/game/calendar.go) 按期初与期末快照计算。购地在实际购入时累计，三格共用一宗产权。月报固定发放前的排名和净赚，再记录末位鼓励金，下月期初已包含这笔钱。旧月报缺少奖金字段时不能追发。未公开的期初余额仅随服务端存档保存。[园区新闻](../internal/game/city.go)按期号每 7 期触发，旧档保留历史新闻，后续采用固定日程。联机时按记录编号与期次区分新增、回看、重连。改弹窗时长要一并检查 `BulletinMS`、`BulletinDelay` 和人机等待。
- [游戏说明书](../web/manual.md) 与网页、托盘共用，按二级标题分章。更改章节顺序时同步修改 `web/manual.js` 的章节锚点和检索测试。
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
| [web](../web/) | 表格、园区地图、角色模型、离线音频、事件图鉴和说明书 |
| [installer](../installer/) | 单路径安装向导、旧版识别、备份和按用户安装的 MSI |
| [internal/diagnostic](../internal/diagnostic/) | 异常中断和诊断记录 |
| [internal/update](../internal/update/) | 发布检查、可选自动安装、下载与签名验证 |
| [docs/rules.md](rules.md) | 完整规则、道具效果、收益和结算方式 |

## 打包 Windows 版

正式版的构建命令会嵌入网页、版本和多尺寸托盘图标，目标是 Windows x64。使用 Go 的 `-H=windowsgui` 隐藏终端。可从支持 Go 的平台在项目根目录运行以下命令。

```sh
go run ./cmd/package-windows -version v1.7.0
```

版本号可换成要发布的标签，留空为 `dev`。输出目录 `dist/` 包含可执行文件、带快速说明和 Three.js 许可的 ZIP，以及两个文件的 SHA-256 校验值。网页资源从 `web/` 嵌入，更新前端后需要重新构建。

本地试玩可用 `go run ./cmd/package-windows -version dev -port 18732 -out dist/preview`，让正式版继续使用 8765。目录不同，存档也独立。开发包不自动更新，正式打包固定使用默认端口。可用 `./scripts/check-package.ps1 -Version dev -Directory dist/preview` 验证。

图标来自游戏中的林晓模型，`icon_windows_amd64.syso` 由资源脚本生成，普通打包无需安装额外工具。如替换 `resources/desk-tycoon.ico`，用 MinGW-w64 的资源编译器更新对应文件。

```powershell
windres.exe -I resources -i resources/icon.rc -O coff -o icon_windows_amd64.syso
```

在 Windows 的 PowerShell 7 中运行以下命令可验证校验值、图形界面子系统、解压后的版本、回环端口启动和离线资源。验证使用临时端口、禁用存档，不会修改正在玩的对局。

```powershell
./scripts/check-package.ps1 -Version v1.7.0
```

### Windows 安装包

在 Windows 64 位主机上用 PowerShell 7 构建。工具包括 .NET Framework 4.x 的 64 位 C# 编译器和 WiX 3.14.1 的 `candle.exe`、`light.exe`。将 `WIX_BIN` 指向 WiX 的工具目录，或通过 `-WixPath` 指定。默认查找 `%USERPROFILE%\.nuget\packages\wix\3.14.1\tools`。运行时无需 WiX 或 Go。

```powershell
./scripts/build-installer.ps1 -Version v1.7.0 -Directory dist
./scripts/test-installer.ps1 -Version v1.7.0 -Directory dist
```

[构建脚本](../scripts/build-installer.ps1)核对 ZIP 和独立 EXE 的校验值、版本及二进制一致性，再封装安装文件。输出 `desk-tycoon-setup-windows-x64.exe` 和同名 `.sha256`。安装包中的游戏和便携版共用一个二进制。全新安装默认只勾选桌面快捷方式，维护安装时沿用之前的选择。安装位置从所选父目录推导，数据固定使用同级的 `desk-tycoon-data`。安装向导只匹配已知旧版目录，确认后先备份、再复制缺少的文件。既有数据优先，保留旧版原件，不导入自动安装许可。

[集成测试](../scripts/test-installer.ps1)使用随机测试产品编号、独立目录、测试快捷方式和模拟启动项，安装后验证 Windows 的卸载登记，并在结束前移除测试产品。可加 `-LegacyExe 'D:\测试\v1.5.1\desk-tycoon.exe'` 让上个正式版在隔离目录创建真实的待购地存档，验证安装后恢复座次、价格、现金和待办。脚本保留测试目录便于检查。不要上传测试目录、旧存档或任何凭据。

存档、个人偏好、更新开关、安装备份和诊断日志与程序目录一起管理。MSI 只拥有程序组件和系统集成项，卸载不会删除玩家档案。本机偏好接口仅允许直接回环访问，提交时合并白名单字段。浏览器首次导入需要确认，登录凭据不迁移到偏好文件。诊断码含义见[说明书](../web/manual.md#安装更新与错误码)。

### 托盘与存档测试

Windows 桌面版在监听端口和加载存档前，用会话级的命名互斥体限制托盘进程数量，同时检查旧版的隐藏窗口。版本、程序和数据目录一致时，重复启动会通知现有进程打开自己的地址。更改端口不会产生第二个托盘。其他版本或目录仍在运行时显示 `DT-S306`，从原托盘保存并退出后可重试。`-open=false` 会静默退出。`-tray=false` 用于无托盘的独立服务，测试时请使用独立端口和数据目录。

原地更新时，仅由原进程直接启动的接替进程可以在旧程序退出前就绪。新程序等原托盘退出后再注册图标。通知区域用程序路径生成稳定的标识，异常退出后再次启动时会先移除遗留的同名图标。

在空闲的 Windows 桌面会话中可验证重复启动、图标加载、保存退出、重启续局和更新交接。下面的命令会使用正式托盘标识，请先保存并退出正在运行的游戏。测试使用本机随机端口和独立临时目录。

```powershell
$env:DESK_TYCOON_TRAY_TEST = '1'
$env:DESK_TYCOON_TRAY_EXE = (Resolve-Path -LiteralPath 'dist/desk-tycoon.exe').Path
try {
    go test -count=1 -run 'TestDesktopIconResources|TestTray|TestPackagedTray' .
} finally {
    Remove-Item Env:DESK_TYCOON_TRAY_TEST, Env:DESK_TYCOON_TRAY_EXE
}
```

## GitHub 版本发布

先在主分支检查本次修改和 [发布说明](release.md)，更新其中的版本与下载链接。推送形如 `v1.7.0` 的正式标签后，[发布工作流](../.github/workflows/release.yml) 依次执行三项任务。

1. Windows 机器执行 Go 静态检查、后端测试、浏览器规则测试、打包和实际启动验证。只上传这一份 EXE、ZIP 和 `SHA256SUMS.txt` 供后续任务使用。
2. 签名任务使用独立的 `desk-tycoon-release` 环境。先编译 [签名工具](../cmd/sign-update/)，校验 Windows 产物，再仅给签名步骤注入环境密钥。工具会对最终 EXE 计算摘要，生成 `desk-tycoon-update.json`，并用程序内置公钥立即验签。签名后禁止重新构建 EXE。
3. 发布任务独占仓库内容写入权限，无权读取签名密钥。它复核清单和两个下载包，创建草稿，上传这四项附件与 `desk-tycoon-3d.mp4`。逐一核对 GitHub 返回的文件名、上传状态和摘要，五项都通过后才将草稿设为最新正式版。
4. 工作流发布五项附件后，从相同标签下载上面三项 Windows 产物与签名清单，按下节命令验签并执行安装测试。使用该份 ZIP 与 EXE 生成向导，上传安装包和独立摘要，再核对 GitHub 返回的两个文件摘要。保留便携更新清单和校验文件原样。

```powershell
./scripts/check-package.ps1 -Version v1.7.0 -Directory dist -RequireSignature
./scripts/test-installer.ps1 -Version v1.7.0 -Directory dist
./scripts/build-installer.ps1 -Version v1.7.0 -Directory dist
gh release upload v1.7.0 dist/desk-tycoon-setup-windows-x64.exe dist/desk-tycoon-setup-windows-x64.exe.sha256
```
如签名任务失败，先核实密钥与公钥是否匹配。若已生成草稿但发布前检查失败，核对草稿和工作流日志，修复后重新验证所有附件。保持已公开版本的附件和标签不变，修订使用新版本号。

### 验证正式版

从同一正式版下载 `desk-tycoon.exe`、`desk-tycoon-update.json`、`desk-tycoon-windows-x64.zip` 和 `SHA256SUMS.txt`，放在 `dist` 目录。使用可信来源的仓库代码及内置公钥。下面的第一条命令只读取清单和 EXE，不需要私钥，也不运行下载的程序。第二条命令先验签，再检查 ZIP、校验值和 Windows 实际启动。

```powershell
go run ./cmd/sign-update -verify -version v1.7.0 -dir dist
./scripts/check-package.ps1 -Version v1.7.0 -Directory dist -RequireSignature
```

Ed25519 清单绑定正式游戏 EXE 的版本、长度及 SHA-256。安装向导、ZIP 和演示视频不在该清单中。向导另附 SHA-256。清单签名也不改变 Windows Authenticode 的发布者状态。

### 维护发布密钥

- 生产仓库只提交 [验证公钥](../internal/update/key.go)。签名密钥为独立随机生成的 32 字节 Ed25519 种子，使用标准 Base64 编码，存放在 **Settings → Environments → desk-tycoon-release** 的环境密钥 `DESK_TYCOON_SIGNING_SEED`。勿使用仓库级密钥或复用其他项目的私钥。避免在日志、命令行参数、构建产物或提交历史中出现种子。
- 该环境仅允许匹配 `v*.*.*` 的标签部署。构建工具会继续严格校验三段数字版本号。能创建发布标签或修改标签对应工作流的人处在发布信任范围内，需限制这些权限。详见 [GitHub 部署环境保护规则](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)。
- 本机备份使用 Windows 当前用户的 [DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata) 加密，单独保存在仓库外。重装、换机或注销旧账户前先在原账户验证能解密且派生公钥匹配。迁移时通过安全介质和新环境重新加密，勿只拷贝密文后删除原账户。
- 正常轮换前先发布兼容新旧两把公钥的过渡客户端，用旧密钥签署。待仍受支持的客户端完成迁移再切换签名密钥，之后移除旧公钥。单签名格式下，跳过过渡版本的老客户端需要手动升级。若旧密钥疑似泄露，应先停发、撤销密钥并独立公布新公钥，避免继续依赖旧密钥建立信任。

### Windows 版的更新流程

[版本检查](../internal/update/)面向打包的 Windows x64 正式版。双击启动时异步查询本仓库最新正式版，比较稳定版标签的三个数字段。手动入口位于帮助菜单和托盘。启动检查的关闭标记是存档目录里的 `updates-disabled`。源码调试、只监听局域网网卡或 `-data off` 时不提供就地更新。
「空闲时自动安装」为用户单独开启的选项，标记为 `updates-auto-install`。关闭启动检查会同时撤销它。仅在正常启动时尝试，下载前、下载后和交接前再次检查房间和异常状态。只有已保存且没有真人在线的进行中对局允许留在服务器。无法读取的旧档按原文件保留，不写回。在线、准备中、已结算、未成功保存的房间，或上次异常退出会阻止本次自动安装。最后一次检查与停止接受新房间在同一个临界区完成。用户手动确认更新仍会先保存进行中对局。
- 首选 [GitHub Releases 接口](https://docs.github.com/en/rest/releases/releases#get-the-latest-release)。网络失败或限流时从最新版页面跳转获取标签。两条路径都必须验证该标签的签名清单。API 路径还要求附件大小和摘要与清单一致。缺少清单或验签失败会停止检查。
- [清单协议](../internal/update/manifest.go) 限制为 4 KiB，按固定顺序绑定 `DeskTycoon/1`、仓库、文件名、平台、带 v 的版本、精确字节数和小写 SHA-256。EXE 最大 96 MiB。JSON 字段顺序和缩进不影响签名，未知字段和重名字段会被拒绝。
- 更新接口仍只接受直接回环访问，修改操作要求同源和启动令牌。确认或取消下载时同时绑定版本和摘要。下载前重新读取并核验同一份清单，即使此时发布了更新的版本也不会切换目标。写盘并校验完成才显示 100%。取消下载会清理临时文件，安装阶段不可取消。
- 安装前再次验证签名、实际大小和摘要，再核对 Go 模块路径和 `-version`。随后 [桌面程序](../updater.go) 保存对局，复核摘要，备份并替换 EXE。新进程恢复存档并接管端口后，旧进程才会退出。启动失败时尝试恢复旧文件、端口和内存中的房间。
- 为兼容 v1.1.0 和 v1.2.0，保持 `desk-tycoon.exe`、`SHA256SUMS.txt` 名称及格式。旧客户端在首次升级时仍使用原来的 SHA-256 流程。新客户端不接受只有校验值的更新。

## 行动记录和声音

[行动记录](../internal/game/activity.go)在落点决策完成时生成，冻结实际价格和关联地块。最近 48 笔用于「明细」与重播。[近期动态](../web/journal.js)读取独立的经营流水，可查往期、按玩家筛选。地块记录保留产权中心格号，旧记录按已知的交易前缀和全名匹配。点击切回棋盘后只高亮 3 次，不影响游戏状态。

[前后路格](../internal/game/obstacles.go) 以人物所在的实际格号为准。三格大地共享产权和建设结果，临时路况逐格保存。更改走法时一并检查 [前端可选范围](../web/targeting.js) 和回程支路。存档的 `landVersion` 区分新旧价格，`invested` 记录未退的投入。旧档首次恢复时用原账面估值初始化。到店奖励通过 `shopAwarded` 防止重复发放。

[道具使用和奖励](../internal/game/effects.go) 使用单调递增的序号。前端只处理上一次同步后新增的记录，避免重连回放。施工特效使用地块中心的投影，切换地图、倍速和减少动态效果都需检查。

声音使用 Web Audio，首次交互解锁，默认开启，保留用户已保存的静音与各路音量。按需读取 `web/audio/`。游戏内音乐、音效、四个角色的普通话录音和开奖播报均可离线使用。[主索引](../web/sound-cues.js)、[补充索引](../web/reactions.js)和[场景录音](../web/special-voices.js)中的起点和时长单位为秒。普通反应以座次查角色，预览直接使用角色编号。财务中心、免租、住院、入狱、保释和开奖按队列播放，避免丢失关键信息。开奖按十位、个位和结果组合，保留前导零。修改音频需复测角色互换、试听、报表静音和暂停恢复。

角色网格由 [tokens.js](../web/tokens.js) 生成。棋盘和[开局预览](../web/character-preview.js)共用建模与动作，预览只在切换角色、交互或动作播放时绘制。新造型需检查俯视遮挡、步行、车卡、掷骰、挥手和欢呼，并用前端测试检查每个角色的绘制批次和几何数据。

## 实机演示

[首页动图](demo/play.gif) 和 [完整视频](demo/desk-tycoon-3d.mp4) 使用 v1.7.0 客户端与本机测试房间录制。片头和片尾由游戏中的四个立体角色直接演出。演示用不同的预设进度展示选角、载具、指定升级选地、连续用卡、反向清扫、财务中心收支、路障与保释、宾馆结算、全员新闻和地产变化。MP4 使用 H.264 和 AAC，1600 × 900，30 帧/秒，带章节。正式构建不包含录制用的预设局面。
