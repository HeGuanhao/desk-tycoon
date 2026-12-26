## 工位大亨 v1.6.0

**[下载 Windows x64 安装包](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.0/desk-tycoon-setup-windows-x64.exe)**　·　[便携 EXE](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.0/desk-tycoon.exe)　·　[便携 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.0/desk-tycoon-windows-x64.zip)　·　[有声实机演示](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.0/desk-tycoon-3d.mp4)

### 从旧版继续玩

- **希望在 Windows 中管理安装和卸载**　请先在旧程序的托盘菜单点「保存并退出」，然后运行安装包。选择一个位置，向导会在其中创建「工位大亨」文件夹。默认勾选桌面和开始菜单快捷方式，开机自动启动默认关闭。
- **迁移存档**　向导自动查找旧数据，确认后才复制。若未找到，将安装包放到原 EXE 旁再打开。旧文件保留，同名冲突以当前目录为准，副本在 `desk-tycoon-data\Backups`。用原浏览器和原地址首次打开时，可确认是否复制个人偏好。
- **继续用便携版**　可在开服电脑点「帮助 → 版本与更新 → 检查更新」。原地升级保留原目录与进行中对局。准备中的房间、已结束的对局和批注不会跨服务重启保留。
- **卸载**　安装版可在 Windows「已安装的应用」「应用和功能」或安装向导中卸载。存档和设置保留在原目录。开服电脑的游戏设置、日志和备份跟随游戏目录。席位凭据仍由各自的浏览器保管。

### 新局的资金与房产

- **开局 300 万，每 10 期末各领 30 万和 3 道具点**，专门的到账卡或月报会交代来源。取消逐期经营预算和低余额周转补贴。
- 每 30 期给末位合计 5 万，并列均分，全部并列不发。停在自己的满级建筑领 3 万。正向经过财务中心领 16 万、2 道具点和道具，正好停下再领 6 万。
- 按 2、3、4 人分别调整地价、升级成本、租金、房费、油费和事件奖励。强制收购按基础地价的 130% 加已有楼层升级费结算。旧档保留原地价、升级价和待办。
- 付不起租金等账单时先卖股票，再由玩家选择房产，确认后拆除并按估值半价收回现金。还差钱可继续选，耗尽资产仍付不清才破产。
- [3,600 局 150 期模拟](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.0/docs/rules.md#现金紧张时怎么办)中，最后 30 期有 889 次购地现金不足，占 18,233 次购地机会的 4.88%。

### 棋盘、角色与声音

- 四个角色开局可选，可旋转预览、试动作、听台词。保留原有头身比例和配色，细化发束、五官、衣领和配饰。
- 自行车、汽车每次只消耗一张车卡，下次行动有卡就能继续用。地雷和路障也对布置者生效。红包、礼物、地雷和路障只显示立体模型，保留原地块底色和标志。
- 新增 **偷窃卡**，商店售价 6 点。向最近对手拿取 5 万加其每宗房产 1 万，最多 20 万且不超过现有现金。也可用于补齐购房或升级差额。新增送卡与直接触发的两张问号事件。
- 近期动态支持回看往期、按玩家筛选。点房名直接定位，地块连续高亮 3 次。街区改造、火灾等事件的拆除和降级在棋盘上有对应动画。
- 开奖会播报号码和结果。免租、领薪、住院和入狱有四套角色配音。点扬声器可按场景试听。
- 股票开盘参考线和后续涨跌每局独立。托管、暂停、设置、退出移至面板顶部。移除轻量地图和翻转按钮，保留旋转与翻面手势。

### 更新和问题排查

默认启动时检查更新。可在「版本与更新」另行开启「空闲时自动安装」。有房间、存档异常或上次意外退出时只提示。更新程序验证 [Ed25519 发布清单](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.0/desk-tycoon-update.json)，原程序保留一份 `.bak` 备份。

出现异常可复制 DT 错误码，查阅[错误码说明](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.0/web/manual.md#安装更新与错误码)。断电、闪退或强制结束后，下一次启动会提示查看保存进度。

[安装包 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.0/desk-tycoon-setup-windows-x64.exe.sha256)　·　[便携文件 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.0/SHA256SUMS.txt)　·　[说明书](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.0/web/manual.md)　·　[全部事件](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.0/docs/events.md)

清单签名用于游戏内的 EXE 更新验证。安装包和 EXE 暂无 Windows Authenticode 签名，系统可能提示「未知发布者」。
