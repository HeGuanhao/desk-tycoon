## 工位大亨 v1.5.1

**[下载 Windows 64 位单文件版](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.5.1/desk-tycoon.exe)**　·　[免安装 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.5.1/desk-tycoon-windows-x64.zip)　·　[有声实机演示](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.5.1/desk-tycoon-3d.mp4)

房主在开服电脑上点 **帮助 → 版本与更新 → 检查更新**，确认后即可从 v1.5.0 升级。其他玩家等房主更新完成，刷新页面即可。

### 红包和礼盒会换位置

- 路边奖金换成[立体红包](https://github.com/HeGuanhao/desk-tycoon/blob/v1.5.1/docs/screenshots/red-packet.png)。停在上面领 8 万，路过不领取。轻量棋盘也有红包图案。
- 红包每 3 期换位，礼盒每 5 期换位，第一次分别在第 4 期、第 6 期开始时刷新。新位置避开人物、路障、地雷和未领取的旧位置。
- 刷新时新位置短暂亮圈。把鼠标移到左下角的红包或礼盒图例，可再看分布和下次刷新期数。

### 买道具和用卡更直接

- 停在[道具商店](https://github.com/HeGuanhao/desk-tycoon/blob/v1.5.1/docs/screenshots/shop.png)先领 3 点。点卡片立即扣点入包，已买的变灰，其他卡自动更新价格。每次最多买 3 件不同道具，第二件加 1 点，第三件加 2 点。买满自动离店，也可以提前离开。
- 同一趟购物，关闭窗口、丢弃卡片或重连都不会重置限购。人机也遵守同一规则。
- [指定步数卡](https://github.com/HeGuanhao/desk-tycoon/blob/v1.5.1/docs/screenshots/steps.png)可以点骰面、点路格或按数字键 1–6 直接出发。左右箭头可预览，右键可取消。小屏自动对准可走的路段。
- 指定升级卡、降级卡，以及公园改造和机器人改建队事件，均可在地图上点楼选目标。保留详情、费用确认和列表入口。

### 修正通行与行情反应

- 稽查岗和急诊入口只在最后一步正好到达时触发。经过或被路障提前截停时不会入狱、住院，也不会耗掉免处罚卡。地雷和随机事件照常结算。
- 四位角色都补录了普通话股市台词。持股时上涨高兴、下跌失望，没买时上涨惋惜、下跌庆幸。按事件发生时的持仓判断。

### 更新和存档

升级前程序会验证签名并保存进行中的对局。重启会清除准备区、已结算的房间和批注。旧版未结账的购物清单只在旧页面中保留，建议先完成购物再升级。

v1.1.0、v1.2.0 首次升级沿用 SHA-256 校验。v1.0.0 请先退出旧程序，再下载新版。手动替换 EXE 时保留原来的 `desk-tycoon-data` 文件夹。

[签名清单](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.5.1/desk-tycoon-update.json) 用于程序内更新，EXE 未签署 Windows Authenticode。手动下载可对照 [SHA-256 校验值](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.5.1/SHA256SUMS.txt)。

[完整图文说明](https://github.com/HeGuanhao/desk-tycoon/blob/v1.5.1/README.md) · [道具价格、现金规则与模拟](https://github.com/HeGuanhao/desk-tycoon/blob/v1.5.1/docs/rules.md) · [随机事件表](https://github.com/HeGuanhao/desk-tycoon/blob/v1.5.1/docs/events.md)
