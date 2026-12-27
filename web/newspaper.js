import { S, game, button, colors, esc, signed, icon, num, pad } from './ui.js'
import { portrait } from './people.js'

export function freshIssues(g, prev, catalog) {
  if (!prev || !g || prev.phase === 'done' || g.serial < prev.serial) return []
  const fresh = (key) => (g[key] || []).filter((item) => item.round > (prev[key]?.at(-1)?.round || 0))
  const stories = []
  for (const city of fresh('city')) {
    const info = catalog.cityBook?.find((x) => x.id === city.id)
    if (info) stories.push({ city, info, ms: catalog.showTimes?.city || 4000 })
  }
  for (const month of fresh('months')) {
    stories.push({
      month,
      players: g.players,
      ms: catalog.showTimes?.month || 7200,
      points: catalog.mayorPoints,
    })
  }
  return stories
}

export function cityArt(info) {
  const n = info.art
  return `<span role="img" aria-label="${esc(info.title)}" class="city-illustration" style="--cx:${((n % 4) * 100) / 3}%;--cy:${Math.floor(n / 4) * 50}%"></span>`
}

const oldCrossing = (entry) => entry?.id === 'walk' && entry.result?.startsWith('第 ')
const ruleHint = (info) =>
  ['cycling', 'market', 'shelter', 'equalizer', 'walk'].includes(info.id)
    ? '<p class="story-rule">' + esc(info.rule) + '</p>'
    : ''
export function cityMarkup({ city, info, ms }) {
  return `<article class="event-story city-story ${info.good ? 'lucky' : 'twist'}" data-city="${esc(info.id)}" style="--story-time:${ms}ms">
    <div class="story-scene">
      ${cityArt(info)}
      <span class="story-tag">${icon('file', 15)} 园区新闻 <i></i> 第 ${city.round} 期</span>
      <b class="city-seal">${info.good ? '利好' : '波折'}</b>
    </div>
    <div class="story-text"><h2>${esc(info.title)}</h2><p>${esc(info.lead)}</p>
    <div class="story-outcome">${esc(city.result)}</div>${ruleHint(info)}</div>
    <div class="story-clock" aria-hidden="true"></div></article>`
}

export function highlights(month) {
  const rows = month.rows
  const best = Math.max(...rows.map((p) => p.profit))
  const least = Math.min(...rows.map((p) => p.profit))
  return {
    first: rows[0],
    last: rows.at(-1),
    most: rows.filter((p) => p.profit === best),
    least: rows.filter((p) => p.profit === least),
  }
}

const delta = (v) => `<b class="month-${v === 0 ? 'even' : v > 0 ? 'up' : 'down'}">${signed(v)}</b>`
function balances(rows, name) {
  return `<details class="month-balances"><summary>查看期初与期末资金</summary>
    <div class="balance-columns"><b>玩家</b><b>总资产 · 期初 → 期末</b><b>现金 · 期初 → 期末</b></div>
    ${rows
      .map(
        (r) => `<div><b>${name(r)}</b>
      <span><small>总资产</small>${num(r.worth - r.profit)} → ${num(r.worth)}</span>
      <span><small>现金</small>${num(r.cash - r.delta)} → ${num(r.cash)}</span></div>`,
      )
      .join('')}
  </details>`
}
export function productionSummary(items, players) {
  if (!items?.length) return ''
  return `<div class="production-receipt">${items
    .map((r) => {
      const p = players[r.who]
      if (!p) return ''
      const gifts = [
        r.points ? '研究 +' + r.points + ' 点' : '',
        r.cars ? '汽车 ×' + r.cars : '',
        r.bikes ? '自行车 ×' + r.bikes : '',
        r.stored ? '暂存 ' + r.stored + ' 张' : '',
        r.full ? '已满，未领 ' + r.full + ' 张' : '',
      ].filter(Boolean)
      return `<div><b style="color:${colors[r.who]}">${esc(p.name)}</b> ${gifts.join(' · ')}</div>`
    })
    .join('')}</div>`
}
export function monthMarkup({ month, players, ms, points = 3 }) {
  const h = highlights(month)
  const name = (r) => esc(players[r.who].name)
  const active = month.rows.filter((r) => !r.out)
  const top = active.filter((r) => r.worth === active[0]?.worth)
  const bottom = active.filter((r) => r.worth === active.at(-1)?.worth)
  const tie = active.length === top.length
  const recipients = active.filter((r) => r.bonus > 0)
  const actors = (rows, mood) =>
    rows
      .map(
        (r) =>
          `<span class="month-piece ${mood}" data-seat="${r.who}" style="--slot:${(r.who * 100) / 3}%" aria-hidden="true"><i></i></span>`,
      )
      .join('')
  const podium = (label, group, mood) => `<div class="month-podium ${mood}">
    <span>${actors(group, mood)}</span><div><small>${label}</small><strong>${group.map(name).join('、')}</strong></div>
    </div>`
  const prize = recipients.length ? recipients.map((r) => name(r) + ' +' + num(r.bonus)).join('、') : ''
  const tag = (label, group) =>
    `<div><small>${label}</small><strong>${group.map(name).join('、')}</strong></div>`
  const rank = (r, i) => `<div class="month-row" data-player="${r.who}" style="--ink:${colors[r.who]}">
    <span><i>${i + 1}</i>${portrait(r.who, 26)}<b>${name(r)}${r.out ? ' · 出局' : ''}</b></span>
    <span><small>总资产</small><b>${num(r.worth)}</b></span>
    <span><small>净赚</small>${delta(r.profit)}</span>
    <span><small>现金变化</small>${delta(r.delta)}</span>
    <span><small>租金收入</small>${num(r.rent)}</span>
    <span><small>购入小地 / 大地</small>${r.small} / ${r.large}</span>
  </div>`
  return `<article class="month-sheet${ms ? ' event-story lucky' : ''}" data-month="${month.round}" style="--story-time:${ms || 0}ms">
    <header><span class="month-logo">${icon('chart', 24)}</span>
      <div><h2>园区月报 <small>NO. ${pad(month.round / 30)}</small></h2>
      <span>第 ${month.from} – ${month.round} 期${month.partial ? ' · 从存档恢复时开始统计' : ''}</span></div>
      ${ms ? button('closeMonth', icon('close', 17), 'icon-button', 'aria-label="收起月报" title="稍后可在侧栏回看"') : ''}
    </header>
    <div class="month-honors">
      ${tie ? '<div class="month-tie"><small>总资产排名</small><strong>全员并列</strong></div>' : podium('总资产第一', top, 'cheer') + podium('总资产末位', bottom, 'sad')}
      ${
        h.most.length === month.rows.length
          ? '<div class="month-tie"><small>本月净赚</small><strong>全员并列</strong></div>'
          : tag('本月净赚最多', h.most) + tag('本月净赚最少', h.least)
      }
    </div>
    <div class="month-lines">
      <div class="month-row month-labels"><span>资产排名</span><span>期末总资产</span><span>本月净赚</span><span>现金变化</span><span>租金收入</span><span>购入小地 / 大地</span></div>
      ${month.rows.map(rank).join('')}
    </div>
    ${prize ? `<div class="month-award">${icon('wallet', 17)}<b>末位鼓励金</b>${prize}<small>盘点后已到账</small></div>` : ''}
    <p class="month-caption">${prize ? '排名及净赚按发放鼓励金前统计。' : ''}净赚按总资产增减计算。租金含房费、油费及公园分成。购入含收购，大地三格只计一栋。</p>
    ${ms ? '' : balances(month.rows, name)}
    ${productionSummary(month.output, players)}
    <footer><b>${icon('star', 14)} ${month.mayorCash ? '十期经营补贴 · 现金 +' + num(month.mayorCash) + ' · ' : ''}全员道具点 +${points}</b><span>${ms ? '可在园区动态回看' : '历史盘点'}</span></footer>
    ${ms ? '<div class="story-clock" aria-hidden="true"></div>' : ''}</article>`
}

export function issueLink(g) {
  const n = g.months?.length || 0
  const next = Math.ceil(g.round / 30) * 30
  const forthcoming = g.phase !== 'done' && next <= g.rounds && (g.months?.at(-1)?.round || 0) < next
  const news = duePeriod(g, S.cat?.cityInterval || 7, g.rules.cityNews)
  const dates = []
  if (news.round) dates.push('新闻 ' + (news.round === g.round ? '本期末' : news.round + ' 期'))
  if (forthcoming) dates.push('月报 ' + (next === g.round ? '本期末' : next + ' 期'))
  const meta = dates.join(' · ') || (g.rules.cityNews ? (g.city?.length || 0) + ' 条新闻 · ' : '') + n + ' 份月报'
  return button(
    'issues',
    `${icon('file', 14)}<b>${g.rules.cityNews ? '新闻与月报' : '园区月报'}</b><span>${meta}</span>${icon('right', 14)}`,
    'paper-link',
  )
}

export function issueArchive(view, round = 0) {
  const g = game()
  const cat = S.cat
  const months = g?.months || []
  const city = g?.city || []
  const deck = cat.cityBook || []
  const latestIsMonth = months.length && (months.at(-1).round >= (city.at(-1)?.round || 0))
  const page = view || (latestIsMonth || !g?.rules?.cityNews ? 'months' : 'news')
  const tab = (id, label) => button('issues:' + id, label, 'story-chip', `aria-pressed="${page === id}"`)
  const story = (info, entry) => {
    const old = entry?.id === 'lanterns' && entry.until
    const crossing = oldCrossing(entry)
    return `<article class="story-index-item ${info.good ? 'lucky' : 'twist'}">
    ${cityArt(info)}
    <div><h4>${esc(info.title)}${old || crossing ? ' · 旧版记录' : ''} <small>${info.good ? '利好' : '波折'}</small></h4>
    <span>${entry ? '第 ' + entry.round + ' 期' : '园区新闻'}</span><p>${old ? '旧版临时加租效果已失效。' : crossing ? '旧版临时限行已取消。' : esc(info.lead)}</p>
    <strong>${crossing ? '有车卡即可使用，不补扣道具点。' : esc(entry?.result || info.rule)}</strong>${entry && !crossing ? ruleHint(info) : ''}</div></article>`
  }
  if (round > 0 && (page === 'news' || page === 'months')) {
    const month = page === 'months' && months.find((m) => m.round === round)
    const entry = page === 'news' && city.find((c) => c.round === round)
    const info = entry && deck.find((item) => item.id === entry.id)
    if (month || info) {
      const title = month ? '月报' : '新闻'
      const body = month
        ? monthMarkup({ month, players: g.players, points: cat.mayorPoints })
        : story(info, entry)
      return [`第 ${round} 期 · 园区${title}`,
        `<section class="story-index paper-archive paper-detail">${body}<div class="story-sections">${button('issues:' + page, '查看全部' + title, 'story-chip')}</div></section>`]
    }
  }
  let content
  if (page === 'months') {
    content = months.length
      ? months
          .slice()
          .reverse()
          .map((m) => monthMarkup({ month: m, players: g.players, points: cat.mayorPoints }))
          .join('')
      : '<div class="paper-empty">每满 30 期，所有玩家都会收到一份月报。提前结束的对局不补发未满期的月报。</div>'
  } else {
    const articles =
      page === 'archive'
        ? deck.map((info) => story(info))
        : city
            .slice()
            .reverse()
            .flatMap((entry) => {
              const info = deck.find((x) => x.id === entry.id)
              return info ? [story(info, entry)] : []
            })
    content = `<p>每 7 期末向全员播出一条随机新闻。与其他结算同一期时依次显示。每组 5 条中有 4 条利好和 1 条波折，与地面问号各自抽取。${g?.rules?.cityNews ? '' : '本局未开启园区新闻。'}</p>
      <div class="story-list">${articles.join('') || '<div class="paper-empty">本局还没有新闻。可以先翻阅新闻图鉴。</div>'}</div>`
  }
  return [
    '园区报刊室',
    `<section class="story-index paper-archive"><div class="story-sections">${tab('months', '月报 · ' + months.length)}${tab('news', '本局新闻 · ' + city.length)}${tab('archive', '新闻图鉴 · ' + deck.length)}</div>${content}</section>`,
  ]
}

// Periods are settled at the end of the round. Never promise a payment
// past the configured end of the game, or count a closed period twice.
export function duePeriod(g, every, enabled = true) {
  if (!enabled) return { label: '未开启', round: 0 }
  const round = Math.ceil(g.round / every) * every
  if (g.phase === 'done' || round > g.rounds)
    return { label: g.phase === 'done' ? '本局已结束' : '本局无下期', round: 0 }
  return { round, label: round === g.round ? '本期末' : '还有 ' + (round - g.round) + ' 期' }
}

function currentStory(id, title, body, credit) {
  return `<article class="live-story">
      <img src="/events/${encodeURIComponent(id)}.webp" width="80" height="53" alt="">
      <div><b>${esc(title)}</b><p>${esc(body)}</p></div>
      <small>${credit}</small>
    </article>`
}

// Keep a street-wide event together. Only include people still under its effect.
// Older saves have no event origin, so show plain player statuses for them.
function ongoing(g, cat) {
  if (g.phase === 'done') return ''
  const list = []
  const info = (id) => cat.events?.find((i) => i.id === id)
  const latest = (ids) =>
    g.events
      ?.slice()
      .reverse()
      .find((e) => ids.includes(e.id))
  if (g.expensive && g.until >= g.round) {
    const ev = latest(['price'])
    const who = ev && g.players[ev.who]
    const until = g.until === g.round ? '本期末结束' : '至第 ' + g.until + ' 期末'
    list.push(
      currentStory(
        'price',
        (info('price')?.title || '购地价格变动') + ' · ' + g.expensive,
        '未售小地购价 +30% · 租金不变',
        until + (who ? '<br>' + esc(who.name) + ' 触发' : ''),
      ),
    )
  }
  const quote = latest(['news', 'downturn'])
  if (quote?.round === g.round && g.rules?.stocks !== false && g.shockRound?.includes(g.round)) {
    list.push(
      currentStory(
        quote.id,
        info(quote.id)?.title || '个股消息',
        quote.result,
        '本期已结价<br>' + esc(g.players[quote.who].name) + ' 触发',
      ),
    )
  }
  const groups = new Map()
  const note = (src, name, label) => {
    if (!src || !info(src.id) || !g.players[src.who]) return false
    const key = [src.id, src.round, src.who].join(':')
    if (!groups.has(key)) groups.set(key, { src, lines: [] })
    groups.get(key).lines.push(name + ' ' + label)
    return true
  }
  const status = g.players.flatMap((p, i) => {
    if (p.out) return []
    const effects = []
    if (p.wait) {
      const label = (p.status === 'jail' ? '服刑' : '住院') + ' ' + p.wait + ' 天'
      if (!note(p.waitSource, p.name, label)) effects.push(label)
    }
    if (p.stay?.left) effects.push('住店 ' + p.stay.left + ' 天')
    if (p.detour && !note(p.reverseSource, p.name, '反向至再次转向')) effects.push('反向至再次转向')
    if (!effects.length) return []
    return [
      `<div>${portrait(i, 23)}<strong>${esc(p.name)}</strong><small>${effects.join(' · ')}</small></div>`,
    ]
  })
  for (const { src, lines } of groups.values()) {
    list.push(
      currentStory(
        src.id,
        info(src.id).title,
        lines.join(' · '),
        '第 ' + src.round + ' 期<br>' + esc(g.players[src.who].name) + ' 触发',
      ),
    )
  }
  if (status.length) list.push('<div class="live-people">' + status.join('') + '</div>')
  return list.join('') || '<p class="brief-empty">当前没有持续生效的事件</p>'
}

export function districtBrief(g, cat) {
  const tile = (label, mark, period, action, detail, enabled = true) => {
    const next = duePeriod(g, period, enabled)
    const body = `<span>${icon(mark, 17)}${label}</span>
      <strong>${next.label}</strong><small>${next.round ? '第 ' + next.round + ' 期末 · ' : ''}${detail}</small>`
    return action && enabled
      ? button(action, body, 'due-card', 'title="查看' + label + '"')
      : '<div class="due-card">' + body + '</div>'
  }
  const history = (g.city || [])
    .slice()
    .reverse()
    .map((e) => {
      const info = cat.cityBook?.find((i) => i.id === e.id)
      if (!info) return ''
      const archived = e.id === 'lanterns' && e.until
      return `<article class="brief-news" data-news="${esc(e.id)}">
        ${cityArt(info)}
        <div><div class="brief-byline"><b>${archived ? '巷口灯会 · 旧版记录' : esc(info.title)}</b><small>第 ${e.round} 期</small></div>
        <p>${oldCrossing(e) ? '旧版记录 · 车卡可照常使用' : esc(e.result)}${archived ? '（已失效）' : ''}</p></div>
    </article>`
    })
    .join('')
  const enabled = g.rules?.lottery !== false
  return [
    '园区动态',
    `<section class="district-brief">
    <header><span>${icon('time', 16)} 第 <b>${g.round}</b> / ${g.rounds} 期</span><span>${g.phase === 'done' ? '已结算' : '本期日程'}</span></header>
    <div class="due-grid">
      ${tile('全员新闻', 'file', cat.cityInterval || 7, 'issues:news', g.rules?.cityNews === false ? '新闻已关闭' : '随机播报', g.rules?.cityNews !== false)}
      ${tile('彩票开奖', 'ticket', cat.drawInterval || 15, 'ticket', enabled ? '奖池 ' + num(g.pot || 0) : '彩票已关闭', enabled)}
      ${tile('经营补贴', 'star', cat.mayorInterval || 10, '', '+' + num(cat.mayorCash || 300000) + ' · +' + (cat.mayorPoints || 3) + ' 道具点')}
      ${tile('园区盘点', 'chart', cat.monthLength || 30, 'issues:months', '鼓励金 ' + num(cat.encouragement || 50000))}
    </div>
    ${
      g.phase === 'done'
        ? ''
        : `<h4>持续事件与状态 ${button('eventBook:recent', '落地事件 ' + icon('right', 13), 'brief-link')}</h4>
    <div class="brief-live">${ongoing(g, cat)}</div>`
    }
    <h4>往期全员新闻 ${button('issues:archive', '新闻图鉴 ' + icon('right', 13), 'brief-link')}</h4>
    <div class="brief-history">${history || '<p class="brief-empty">' + (g.rules?.cityNews === false ? '本局未开启全员新闻' : '暂无新闻，固定每 7 期末播出') + '</p>'}</div>
    <footer>${button('issues:months', icon('file', 15) + ' 历次盘点', 'outline')}${button('tab:logs', icon('list', 15) + ' 经营流水', 'outline')}</footer>
  </section>`,
  ]
}
