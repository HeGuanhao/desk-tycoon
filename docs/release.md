## 工位大亨 v1.3.0

**[下载 Windows 64 位单文件版](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.3.0/desk-tycoon.exe)**　·　[免安装 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.3.0/desk-tycoon-windows-x64.zip)　·　[有声实机演示](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.3.0/desk-tycoon-3d.mp4)

把程序放在可写文件夹中双击，浏览器会自动打开。房主建房后分享邀请链接，同一可信局域网内的朋友用浏览器加入即可。单人开局可由人机补位。

### 刚刚轮到谁，发生了什么？

- **行动明细** 记下买地、升级、交租、用卡和购票。侧栏优先显示与你有关的收支，点开可看加租原因、定位地块或回看最近一次移动。
- **彩票站指路** 在侧栏看还差几格。点「彩票」可以查看路线、奖池和每个人的票根。手里有指定步数卡且距离合适时，可以确认用卡到站。停在站上才可选号。
- **声音默认关闭**。点顶部扬声器开启，音乐、音效、四个角色的普通话配音各有音量控制。按 F8 进入报表、隐藏标签页或暂停时静音。音频已打包，离线也能播放。
- **有声演示** 新增了道具商店、反向卡、住宅升级、收租、事件插画、宾馆转盘、购买彩票等实机操作。

### 自动更新

- v1.1.0、v1.2.0 可从托盘「检查更新」或「帮助 → 版本与更新」直接升级。首次仍由旧客户端校验 SHA-256。v1.0.0 请手动更新。
- 从本版起，主路径和备用路径都要求验证 [Ed25519 更新清单](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.3.0/desk-tycoon-update.json)。下载前再次核对确认过的版本和文件摘要，安装前验签并检查实际文件。签名缺失或不匹配会停止更新。
- 下载期间可取消。保存对局并重启前会检查程序身份和版本。保留原 EXE 文件名与一份 `.bak` 备份，新版启动失败时尝试恢复。
- 手动更新时先在托盘「保存并退出」，将新 EXE 放在原来的 `desk-tycoon-data` 文件夹旁，用原端口启动。**准备区、已结算房间和批注不会跨重启保留。**

本次签名用于程序内更新。EXE 尚无 Windows Authenticode 签名。手动下载后可用 `Get-FileHash .\desk-tycoon.exe -Algorithm SHA256` 对照本页 `SHA256SUMS.txt`。

[完整图文说明](https://github.com/HeGuanhao/desk-tycoon/blob/v1.3.0/README.md) · [验签与发布流程](https://github.com/HeGuanhao/desk-tycoon/blob/v1.3.0/docs/development.md#验证正式版) · [游戏规则](https://github.com/HeGuanhao/desk-tycoon/blob/v1.3.0/docs/rules.md)
