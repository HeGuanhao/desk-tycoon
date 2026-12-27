## 工位大亨 v1.6.3

**[下载 Windows x64 安装包](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.3/desk-tycoon-setup-windows-x64.exe)**　·　[便携 EXE](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.3/desk-tycoon.exe)　·　[便携 ZIP](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.3/desk-tycoon-windows-x64.zip)

### 先放地雷，再用降级卡，最后开车

- 轮到自己时，移动前可连续用多张主动道具卡，同一种也能连用。用过地雷卡后不再误报「不在你的回合」。指定升级卡每张付费升一级。免租、保释等结算用卡仍在相应时机提示。
- 每回合仍只移动一次。步行、骑车、开车或指定步数任选一种。自行车和汽车按张消耗，下一回合有卡就能再用。
- 使用指定升级卡时保留你已选好的缩放、朝向和位置。可以直接点地图上的房子，也可以手动切换目标，确认费用后再升级。

### 清洁卡 · 3 道具点

按当前行走方向，从下一格开始清理前方 15 格里的路障、地雷、红包和礼包。反向行走时也跟着转向。先看清单再确认，清掉的红包和礼包不会领奖。范围内没有目标就保留卡片。

在商店可用 3 点首购，也能从随机事件「扫帚快递」获得。清理结果记入「近期动态 → 道具使用」。路障在两个方向都能拦车，自己放的也有效。

### 财务中心怎么算钱

| 本次移动 | 现金 |
| --- | ---: |
| 开局站在财务中心或从这里出发 | 0 |
| 正向经过 | 8 万 |
| 反向经过 | 5 万 |
| 任一方向停在中心，含路障截停 | 15 万 |

停下时只领 15 万。正向经过或停下沿用原有的 2 道具点和随机道具奖励，反向只领现金。到账时能听到角色语音，也能在近期动态核对金额。

[观看新版演示](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.3/desk-tycoon-3d.mp4)　00:33 选地升级　·　00:42 连续用卡与反向清扫　·　00:52 财务中心　·　00:59 道具商店

人机升级前会留出周转金，出发前也会考虑沿路地价。真人仍可自由决定是否升级。详见[不同人数和策略的 150 期模拟结果](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.3/docs/rules.md#150-期还能买到房吗)。

### 从旧版继续玩

房主更新并重启游戏后，其他玩家刷新页面即可。旧存档已经用过道具的回合仍能继续用卡，原有现金和流水保留，新的财务中心金额从下次到达时生效。

- **希望在 Windows 中管理安装和卸载**　请先在旧程序的托盘菜单点「保存并退出」，然后运行安装包。选择一个位置，向导会在其中创建「工位大亨」文件夹。首次安装默认只勾选「创建桌面快捷方式」。开始菜单和开机自动启动均可自选。
- **迁移存档**　向导自动查找旧数据，确认后才复制。若未找到，将安装包放到原 EXE 旁再打开。旧文件保留，同名冲突以当前目录为准，副本在 `desk-tycoon-data\Backups`。用原浏览器和原地址首次打开时，可确认是否复制个人偏好。
- **继续用便携版**　可在开服电脑点「帮助 → 版本与更新 → 检查更新」。原地升级保留原目录与进行中对局。准备中的房间、已结束的对局和批注不会跨服务重启保留。
- **卸载**　安装版可在 Windows「已安装的应用」「应用和功能」或安装向导中卸载。存档和设置保留在原目录。开服电脑的游戏设置、日志和备份跟随游戏目录。席位凭据仍由各自的浏览器保管。

### 更新和问题排查

默认启动时检查更新。可在「版本与更新」另行开启「空闲时自动安装」。如旧版没有自动安装，请在「版本与更新」中手动更新一次，无需删除存档。更新程序验证 [Ed25519 发布清单](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.3/desk-tycoon-update.json)，原程序保留一份 `.bak` 备份。

出现异常可复制 DT 错误码，查阅[错误码说明](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.3/web/manual.md#安装更新与错误码)。断电、闪退或强制结束后，下一次启动会提示查看保存进度。

[安装包 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.3/desk-tycoon-setup-windows-x64.exe.sha256)　·　[便携文件 SHA-256](https://github.com/HeGuanhao/desk-tycoon/releases/download/v1.6.3/SHA256SUMS.txt)　·　[说明书](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.3/web/manual.md)　·　[全部事件](https://github.com/HeGuanhao/desk-tycoon/blob/v1.6.3/docs/events.md)

清单签名用于游戏内的 EXE 更新验证。安装包和 EXE 暂无 Windows Authenticode 签名，系统可能提示「未知发布者」。
