## 工位大亨 v1.2.0

**[下载 Windows 64 位单文件版](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.2.0/desk-tycoon.exe)**　·　[免安装 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.2.0/desk-tycoon-windows-x64.zip)　·　[实机演示](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.2.0/desk-tycoon-3d.mp4)

把程序放在可写文件夹中双击，无需 Go、Node.js 或数据库。浏览器会自动打开 [本机页面](http://127.0.0.1:8765/)。单人可用人机补位。联机只需房主启动程序，建房后把邀请链接发给同一可信局域网内的朋友。

### 这次更新

- **[108 张随机事件卡](https://github.com/HeGuanhao/desk-tycoon/blob/v1.2.0/docs/events.md)**　任何人踩到问号格，全房同步看 3 秒快讯。连续四次至少三次好运。帮助菜单的图鉴可回看最近 16 次。费用报表会隐藏快讯。
- **反向卡**　可以指定自己或对手。反向路牌、临时标记、事件和道具都切换行进方向，保持到下次反向。
- **股市有涨有跌**　常规每期最高 ±3%，利好或利空让单只股票立即涨跌 6%–8%，当期只结算一次。总仓位买入上限仍为 15%。
- **两处玩家筛选**　资产台账 H 列按持有人筛选，可再选片区和大小地。近期动态选择玩家后只看该席位最近 18 条。
- **恢复对局**　在示例棋盘或协作面板点「从备份恢复对局」。有原凭据可直接续玩。开服电脑还能恢复由本机创建的离线席位，不影响其他玩家的进度。

### 从旧版更新

v1.1.0 可从托盘「检查更新」或「帮助 → 版本与更新」安装。旧版单真人存档可在本机找回，旧版联机存档请保留原浏览器凭据。

手动更新时先在托盘「保存并退出」。将新 EXE 放在原来的 `desk-tycoon-data` 文件夹旁，使用原端口启动。准备区、已结算房间和批注不会跨重启保留。请勿将存档公开上传。

Windows 文件未签名。可在下载目录运行 `Get-FileHash .\desk-tycoon.exe -Algorithm SHA256`，与本页的 `SHA256SUMS.txt` 比对。

[完整图文说明](https://github.com/HeGuanhao/desk-tycoon#readme) · [详细玩法和测试结果](https://github.com/HeGuanhao/desk-tycoon/blob/main/docs/rules.md)
