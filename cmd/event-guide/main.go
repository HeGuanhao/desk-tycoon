// Command event-guide regenerates the illustrated reference from the exact
// catalogue used to deal events. Run from the repository root.
package main

import (
	"bytes"
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/HeGuanhao/desk-tycoon/internal/game"
)

func guide() []byte {
	var b bytes.Buffer
	const intro = `# 工位大亨 · 随机事件图鉴

[返回首页](../README.md)　·　[完整玩法](rules.md)　·　[查看游戏中的图鉴](screenshots/events.png)

`
	b.WriteString(intro)
	var chapters []string
	good := 0
	for _, e := range game.EventBook {
		if len(chapters) == 0 || chapters[len(chapters)-1] != e.Chapter {
			chapters = append(chapters, e.Chapter)
		}
		if e.Good {
			good++
		}
	}
	fmt.Fprintf(&b, "共 **%d 张**插图，分为 **%d 个主题**。其中 **%d 张好运**、**%d 张变数**。\n\n", len(game.EventBook), len(chapters), good, len(game.EventBook)-good)
	b.WriteString(`## 落在问号格会发生什么

- **看快讯**　任何真人、人机或托管玩家停在问号上，全房都会看到同一张事件卡。卡片展示触发者、故事和实际结果，3 秒后自动收起。需要指定目标时，行动者随后选择，最终结果写入回顾。
- **找回刚才那一张**　点「帮助 → 随机事件图鉴 → 本局回顾」，可回看最近 16 次事件。在费用报表里不会弹出游戏画面。
- **好运至少占四分之三**　每次先决定好运或变数，再从符合条件的事件里抽取。基础好运概率为 75%，前三次内有变数就必出好运。连续两次不会抽中同一张。表中的分类以触发者为准，变数也可能对你有利。
- **找最近的玩家**　比较主路两个方向的较短距离。支路上的玩家另加剩余回程格数。排除自己和已破产者，同距时随机选择。指定目标类由行动者另选。
- **道具与彩票**　背包最多 6 件，溢出的每件道具改成 2 道具点。赠票只会从未售号码中选择，赠票不增加奖池。房主关闭某项玩法后，依赖它的事件也会停用。
- **建筑与行情**　三格大地只算一宗。防拆盾可以抵挡一次损毁。突发股价变化立即计入市值，每期最多一条行情新闻，同一股票不会连续两期受新闻影响。

## 按主题查找

`)
	for i, name := range chapters {
		if i%4 != 0 {
			b.WriteString("　·　")
		}
		fmt.Fprintf(&b, "[%s](#%s)", name, name)
		if (i+1)%4 == 0 {
			b.WriteString("\n\n")
		}
	}
	old := ""
	for i, e := range game.EventBook {
		if old != e.Chapter {
			if old != "" {
				b.WriteString("\n[回到目录](#按主题查找)\n\n")
			}
			old = e.Chapter
			fmt.Fprintf(&b, "## %s\n\n| 插图 | 事件与故事 | 实际效果 | 出现条件 |\n| --- | --- | --- | --- |\n", e.Chapter)
		}
		kind := "变数"
		if e.Good {
			kind = "好运"
		}
		safe := func(s string) string { return strings.ReplaceAll(s, "|", "\\|") }
		fmt.Fprintf(&b, "| <img src=\"../web/events/%s.webp\" alt=\"%s\" width=\"124\"> | **%03d · %s**<br>%s | **%s** · %s | %s |\n", e.ID, safe(e.Title), i+1, safe(e.Title), safe(e.Story), kind, safe(e.Effect), safe(e.Condition))
	}
	b.WriteString("\n[回到目录](#按主题查找)　·　[返回首页](../README.md)\n")
	return b.Bytes()
}

func main() {
	if err := os.WriteFile("docs/events.md", guide(), 0644); err != nil {
		log.Fatal(err)
	}
}
