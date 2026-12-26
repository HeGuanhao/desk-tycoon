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
- **好运和变数为 8∶2**　问号和园区新闻分开抽取，各自每组 5 张中有 4 张好运、1 张变数，变数间至少隔 3 张好运。只抽符合当前房间条件的事件。连续两次不会抽中同一张。表中的分类以触发者为准，变数也可能对你有利。
- **找最近的玩家**　比较主路两个方向的较短距离。支路上的玩家另加剩余回程格数。排除自己和已破产者，同距时随机选择。指定目标类由行动者另选。
- **道具与彩票**　背包最多 6 件，溢出的每件道具改成 2 道具点。赠票只会从未售号码中选择，赠票不增加奖池。房主关闭某项玩法后，依赖它的事件也会停用。
- **建筑与行情**　三格大地只算一宗。防拆盾可以抵挡一次损毁。突发股价变化立即计入市值，每期最多一条行情新闻，同一股票不会连续两期受新闻影响。

## 按主题查找

[园区新闻](#园区新闻)　·　[游戏说明书](../web/manual.md)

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
	b.WriteString("\n## 园区新闻\n\n不需要踩问号。每隔 12–18 期，房间在期末播出一条新闻。避开发点、开奖及其前后一期，最后 5 期不再播出。图鉴展示可选题材，实际抽取按照每五条中四条利好、一条波折。\n\n![园区新闻插图，按行从左到右排列](../web/city.webp)\n\n| 图号 | 标题和故事 | 分类和效果 |\n| --- | --- | --- |\n")
	for _, e := range game.CityBook {
		kind := "波折"
		if e.Good {
			kind = "利好"
		}
		fmt.Fprintf(&b, "| %02d | **%s**<br>%s | **%s** · %s |\n", e.Art+1, e.Title, e.Lead, kind, e.Rule)
	}
	b.WriteString("\n[回到目录](#按主题查找)　·　[返回首页](../README.md)\n")
	return b.Bytes()
}

func main() {
	if err := os.WriteFile("docs/events.md", guide(), 0644); err != nil {
		log.Fatal(err)
	}
}
