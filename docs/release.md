## 工位大亨 v1.6.1

**[下载 Windows x64 安装包](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.1/desk-tycoon-setup-windows-x64.exe)**　·　[便携 EXE](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.1/desk-tycoon.exe)　·　[便携 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.1/desk-tycoon-windows-x64.zip)　·　[有声实机演示](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.1/desk-tycoon-3d.mp4)

### 这次有什么新玩法

- **每 7 期全员新闻**　从第 7 期起，每隔 7 期全房收到同一条随机新闻。固定日期，内容随机。遇到经营补贴或开奖照常播出，玩满 150 期有 21 条。「园区动态」能看下期时间，「新闻与月报」能回看。
- **保释卡**　道具商店原价 3 点，也可以从随机补给和问号事件「信鸽送来金钥匙」获得。住院、入狱或入住宾馆时可以付 5 万免去这次全部停留，也可以保留卡片。关闭提示后可以从行动区重新打开。
- **保释后从哪里走**　仍会前往医院或监狱，下次行动从回程支路出发。持有免处罚卡会优先自动抵挡这两种处罚。住宾馆需结清房费，每张免租卡抵一天。确认前会列出费用和付款后余额。
- **路障也会触发入口**　在急诊入口或稽查岗被路障提前拦停会触发相应事件，包括自己放的路障。路过仍然安全。
- **四位角色各有保释台词**　音乐、音效、语音默认开启，首次与页面互动后播放。已保存的静音、音量选择仍然有效。

### 启动与更新修复

- 如果旧 EXE 仍在运行，启动新版会提示 `DT-S306`。请先在旧程序的托盘菜单点「保存并退出」，再点「重试」。从这版打开后不会再误进旧版的载具冷却页面。汽车和自行车各消耗一张对应车卡。先用路障、反向卡或偷窃卡照样可以用车。每回合只移动一次，下次有卡就能继续用。旧存档中的冷却和限行均已失效。
- 「小鸭列队过马路」改为凑道具点搭桥，每人每满 5 点出 1 点，最多 2 点。旧新闻不补扣点数。
- 已保存且无人在线的旧局不会阻止空闲更新。无法读取的旧档按原文件保留。有人在线、有准备中的房间、存档尚未写好或上次意外退出时只提示更新。
- [3,600 局 150 期人机模拟](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.1/docs/rules.md#150-期还能买到房吗)中，最后 30 期共有 18,818 次购地机会，因现金不足错过 1,055 次，占 5.61%。

### 从旧版继续玩

- **希望在 Windows 中管理安装和卸载**　请先在旧程序的托盘菜单点「保存并退出」，然后运行安装包。选择一个位置，向导会在其中创建「工位大亨」文件夹。首次安装默认只勾选「创建桌面快捷方式」。开始菜单和开机自动启动均可自选。
- **迁移存档**　向导自动查找旧数据，确认后才复制。若未找到，将安装包放到原 EXE 旁再打开。旧文件保留，同名冲突以当前目录为准，副本在 `desk-tycoon-data\Backups`。用原浏览器和原地址首次打开时，可确认是否复制个人偏好。
- **继续用便携版**　可在开服电脑点「帮助 → 版本与更新 → 检查更新」。原地升级保留原目录与进行中对局。准备中的房间、已结束的对局和批注不会跨服务重启保留。
- **卸载**　安装版可在 Windows「已安装的应用」「应用和功能」或安装向导中卸载。存档和设置保留在原目录。开服电脑的游戏设置、日志和备份跟随游戏目录。席位凭据仍由各自的浏览器保管。

### 更新和问题排查

默认启动时检查更新。可在「版本与更新」另行开启「空闲时自动安装」。如旧版没有自动安装，请在「版本与更新」中手动更新一次，无需删除存档。更新程序验证 [Ed25519 发布清单](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.1/desk-tycoon-update.json)，原程序保留一份 `.bak` 备份。

出现异常可复制 DT 错误码，查阅[错误码说明](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.1/web/manual.md#安装更新与错误码)。断电、闪退或强制结束后，下一次启动会提示查看保存进度。

[安装包 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.1/desk-tycoon-setup-windows-x64.exe.sha256)　·　[便携文件 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.1/SHA256SUMS.txt)　·　[说明书](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.1/web/manual.md)　·　[全部事件](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.1/docs/events.md)

清单签名用于游戏内的 EXE 更新验证。安装包和 EXE 暂无 Windows Authenticode 签名，系统可能提示「未知发布者」。
