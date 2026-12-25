## 工位大亨 v1.1.0

**[下载 Windows 64 位单文件版](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.1.0/desk-tycoon.exe)**　·　[免安装 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.1.0/desk-tycoon-windows-x64.zip)　·　[实机演示](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.1.0/desk-tycoon-3d.mp4)

把程序放在可写文件夹中双击，无需 Go、Node.js 或数据库。浏览器会自动打开 [本机页面](http://127.0.0.1:8765/)。单人可用人机补位。联机只需房主启动程序，建房后把邀请链接发给同一可信局域网内的朋友。

- **Windows 托盘**　不再弹出黑色终端。点右下角小人可重开网页，右键选「保存并退出」。如果保存失败，服务会继续运行，修复后可重试。
- **版本更新**　双击启动时后台检查正式版。右键托盘小人选「检查更新」，或打开「帮助 → 版本与更新」。确认后自动下载、校验、保存对局并重启，在原文件旁保留一份 `.bak` 备份。联机玩家无需安装。
- **落点交易**　只能购买、升级、重建或收购本次停留的地块。买地和付费建设等额转入房产。点「我的资产」查看各宗房产、持仓和现金明细。
- **棋盘和掷骰**　右键拖动跟随手势，长按可翻看背面。增加夜景、窗灯、公园喷泉和路边地灯。骰子落定后固定俯视，读取顶面点数。
- **房间明细和道具包**　实时显示全员席位、现金和道具。卡片配有插图，切换头像可看其他玩家的道具。礼盒每五期换位，避开玩家和路障。
- **节奏和报表**　默认动作放慢，可调 0.75×、1×、1.5×、2×。人机节奏由房主控制，真人回合不限时。按 F8 或点「返回台账」恢复游戏。

### 从旧版更新

v1.0.0 用户需先手动下载一次本版 EXE。先停止旧版服务，把原来的 `desk-tycoon-data` 留在新 EXE 旁，使用相同端口和浏览器继续对局。请勿将存档公开上传。若网页仍显示旧版，请刷新页面。

Windows 文件未签名。可在下载目录运行 `Get-FileHash .\desk-tycoon.exe -Algorithm SHA256`，与本页的 `SHA256SUMS.txt` 比对。

[完整图文说明](https://github.com/HeGuanhao/desk-tycoon#readme) · [详细玩法和测试结果](https://github.com/HeGuanhao/desk-tycoon/blob/main/docs/rules.md)
