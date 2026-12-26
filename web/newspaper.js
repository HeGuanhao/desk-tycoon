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

const ruleHint = (info) =>
  ['cycling', 'market', 'shelter', 'equalizer'].includes(info.id)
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
export function monthMarkup({ month, players, ms, points = 3 }) {
  const h = highlights(month)
  const name = (r) => esc(players[r.who].name)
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
      ${tag('总资产第一', [h.first])}${tag('总资产末位', [h.last])}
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
    <p class="month-caption">净赚按总资产增减计算。租金含房费、油费及公园分成。购入含收购，大地三格只计一栋。</p>
    ${ms ? '' : balances(month.rows, name)}
    <footer><b>${icon('star', 14)} 市长例奖 · 全员道具点 +${points}</b><span>月报排名不发奖励${ms ? ' · 侧栏可回看' : ''}</span></footer>
    ${ms ? '<div class="story-clock" aria-hidden="true"></div>' : ''}</article>`
}

export function issueLink(g) {
  const last = g.city?.at(-1)
  const active = last?.street && last.until >= g.round
  const n = g.months?.length || 0
  const next = Math.ceil(g.round / 30) * 30
  const forthcoming = g.phase !== 'done' && next <= g.rounds && (g.months?.at(-1)?.round || 0) < next
  const meta = active
    ? esc(last.street) + '加租至 ' + last.until + ' 期'
    : forthcoming
      ? (n ? n + ' 份 · 下份 ' : '下份月报 · 第 ') + next + ' 期'
      : n
        ? '已出 ' + n + ' 份月报'
        : (g.city?.length || 0) + ' 条新闻'
  return button(
    'issues',
    `${icon('file', 14)}<b>${g.rules.cityNews ? '新闻与月报' : '园区月报'}</b><span>${meta}</span>${icon('right', 14)}`,
    'paper-link',
  )
}

export function issueArchive(view) {
  const g = game()
  const cat = S.cat
  const months = g?.months || []
  const city = g?.city || []
  const deck = cat.cityBook || []
  const page = view || (months.length || !g?.rules?.cityNews ? 'months' : 'news')
  const tab = (id, label) => button('issues:' + id, label, 'story-chip', `aria-pressed="${page === id}"`)
  const story = (info, entry) => `<article class="story-index-item ${info.good ? 'lucky' : 'twist'}">
    ${cityArt(info)}
    <div><h4>${esc(info.title)} <small>${info.good ? '利好' : '波折'}</small></h4>
    <span>${entry ? '第 ' + entry.round + ' 期' : '园区新闻'}</span><p>${esc(info.lead)}</p>
    <strong>${esc(entry?.result || info.rule)}</strong>${entry ? ruleHint(info) : ''}</div></article>`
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
    content = `<p>园区新闻每隔 12–18 期自动播出，避开发奖、开奖和最后 5 期。每组 5 条中有 4 条利好和 1 条波折，与地面问号各自抽取。${g?.rules?.cityNews ? '' : '本局未开启园区新闻。'}</p>
      <div class="story-list">${articles.join('') || '<div class="paper-empty">本局还没有新闻。可以先翻阅新闻图鉴。</div>'}</div>`
  }
  return [
    '园区报刊室',
    `<section class="story-index paper-archive"><div class="story-sections">${tab('months', '月报 · ' + months.length)}${tab('news', '本局新闻 · ' + city.length)}${tab('archive', '新闻图鉴 · ' + deck.length)}</div>${content}</section>`,
  ]
}
