## 下载即玩

Windows 64 位用户下载下方 **desk-tycoon.exe**，放在可写文件夹中双击。也可以选 **desk-tycoon-windows-x64.zip**，解压后打开其中的同名程序，压缩包附快速说明和第三方许可。无需安装 Go、Node.js 或数据库。

1. 运行程序后浏览器会自动打开。没有打开时，访问 [本机页面](http://127.0.0.1:8765/)。
2. 一个人可以直接点 **单人开始**。联机只需房主运行程序，创建房间后复制完整邀请链接，其他人在同一局域网用浏览器打开。
3. 游戏期间让服务窗口保持运行。按 `Ctrl+C` 停止。升级时先停止旧服务，保留原来的 `desk-tycoon-data` 目录。
4. 点击 **园区平面图**，滚轮放大、右键拖动旋转、按 `0` 复位。点自己的角色试试挥手或欢呼。

本版包含 120 格立体棋盘、载具掷骰、街区联动、宾馆和加油站转盘、独立商店与彩票站、股票走势和总资产结算。游戏下载后可在局域网内独立运行。

[完整图文说明和实机演示](https://github.com/HeGuanhao/desk-tycoon#readme) · [详细玩法](https://github.com/HeGuanhao/desk-tycoon/blob/main/docs/rules.md)

当前 Windows 文件未使用代码签名证书签名。可在下载目录用 PowerShell 执行 `Get-FileHash .\desk-tycoon.exe -Algorithm SHA256`，将结果与同一版本的 `SHA256SUMS.txt` 进行比对。
