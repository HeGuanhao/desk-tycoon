## 工位大亨 v1.6.2

**[下载 Windows x64 安装包](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.2/desk-tycoon-setup-windows-x64.exe)**　·　[便携 EXE](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.2/desk-tycoon.exe)　·　[便携 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.2/desk-tycoon-windows-x64.zip)

### 近期动态能查到谁动了你的钱

- 点「协作面板 → 近期动态 → 展开」，可同时按玩家、类型和期次筛选。筛选自己也会保留全员公告。看历史时，顶部仍会提示谁在行动。
- 选自己的名字和「道具使用」。有人对你用偷窃卡，会标明「失窃」、用卡人和实际损失。全员动态只展示一次，切换「现金收支」可逐笔核对双方金额。
- 补全主动与被动用卡、路障和地雷触发、随机事件的结果与相关玩家。点带箭头的事件、新闻、月报或开奖标签回看当期结果。点带下划线的房名，棋盘连续高亮三次。
- 旧存档保留原流水。已有新闻、月报和开奖记录可以恢复回看入口。缺少参与者信息的旧记录按原文展示。回看不会再次发奖或扣钱。

### 重复启动只保留一个托盘图标

同一 Windows 会话里，再次双击相同版本、程序和存档目录的游戏，会打开已有游戏的页面。短时间连点会合并打开请求。异常退出后从原路径重启，会清理该图标的残留。其他玩家仍可用浏览器联机。

如遇 `DT-S306`，继续当前游戏请点击托盘小人。要换版本或目录，请先在原托盘点「保存并退出」，再点「重试」。命令行 `-tray=false` 仍可运行独立的无托盘服务。

[实机视频](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.2/desk-tycoon-3d.mp4) 从 **01:02** 开始演示怎样查失窃记录、新闻和随机事件。

### 从旧版继续玩

- **希望在 Windows 中管理安装和卸载**　请先在旧程序的托盘菜单点「保存并退出」，然后运行安装包。选择一个位置，向导会在其中创建「工位大亨」文件夹。首次安装默认只勾选「创建桌面快捷方式」。开始菜单和开机自动启动均可自选。
- **迁移存档**　向导自动查找旧数据，确认后才复制。若未找到，将安装包放到原 EXE 旁再打开。旧文件保留，同名冲突以当前目录为准，副本在 `desk-tycoon-data\Backups`。用原浏览器和原地址首次打开时，可确认是否复制个人偏好。
- **继续用便携版**　可在开服电脑点「帮助 → 版本与更新 → 检查更新」。原地升级保留原目录与进行中对局。准备中的房间、已结束的对局和批注不会跨服务重启保留。
- **卸载**　安装版可在 Windows「已安装的应用」「应用和功能」或安装向导中卸载。存档和设置保留在原目录。开服电脑的游戏设置、日志和备份跟随游戏目录。席位凭据仍由各自的浏览器保管。

### 更新和问题排查

默认启动时检查更新。可在「版本与更新」另行开启「空闲时自动安装」。如旧版没有自动安装，请在「版本与更新」中手动更新一次，无需删除存档。更新程序验证 [Ed25519 发布清单](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.2/desk-tycoon-update.json)，原程序保留一份 `.bak` 备份。

出现异常可复制 DT 错误码，查阅[错误码说明](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.2/web/manual.md#安装更新与错误码)。断电、闪退或强制结束后，下一次启动会提示查看保存进度。

[安装包 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.2/desk-tycoon-setup-windows-x64.exe.sha256)　·　[便携文件 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.2/SHA256SUMS.txt)　·　[说明书](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.2/web/manual.md)　·　[全部事件](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.2/docs/events.md)

清单签名用于游戏内的 EXE 更新验证。安装包和 EXE 暂无 Windows Authenticode 签名，系统可能提示「未知发布者」。
