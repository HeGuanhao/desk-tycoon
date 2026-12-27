import { S, esc, button, icon, pad, signed } from './ui.js'

// New records carry the canonical title. Only match the known prefixes of
// older purchase receipts, never a player's name or an arbitrary message.
export function journalText(entry, sites = S.cat?.sites || []) {
  const text = entry.text
  let pos = entry.plot
  if (pos == null && /^(购入|并购|转让)/.test(text)) {
    const name = text.slice(2).split('，')[0]
    pos = sites.findIndex((s, i) => s?.anchor === i && s.price && s.name === name)
  }
  const s = sites[pos]
  if (!s?.price || s.anchor !== pos || !s.name) return esc(text)
  const start = text.indexOf(s.name)
  if (start < 0) return esc(text)
  return esc(text.slice(0, start)) +
    button('journalPlot:' + pos, esc(s.name), 'journal-plot', 'title="在棋盘上高亮 3 次 · ' + esc(s.name) + '"') +
    esc(text.slice(start + s.name.length))
}

const categories = [
  ['all', '全部类型'],
  ['card', '道具使用'],
  ['event', '随机事件'],
  ['news', '园区新闻'],
  ['period', '期末结算'],
  ['cash', '现金收支'],
]

const publicTopics = new Set(['news', 'month', 'draw'])
const periodTopics = new Set(['month', 'draw', 'grant', 'bonus'])
const topicNames = { card: '用卡', trap: '触发', event: '事件', news: '新闻', month: '月报', draw: '开奖' }

// The ledger is authoritative for money. A card, a bulletin and its animation
// are not three transactions. Old saves have no typed receipts, so only match
// known, stable templates and titles. Never infer participants from a name.
export function oldEventTitle(row) {
  if (!row || row.event || row.card || row.topic || row.delta || row.who < 0) return ''
  // Individual point grants and zero-value bills can carry a title too.
  // An event bulletin also has a separator followed by its actual result.
  const end = row.text.indexOf(' · ')
  if (end < 1 || /^\d+ 道具点$/.test(row.text.slice(end + 3))) return ''
  return row.text.slice(0, end)
}

function topicOf(row) {
  if (row.card) return 'card'
  if (row.event) return 'event'
  if (row.topic) return row.topic
  const text = row.text
  if (row.who === -1 && text.startsWith('园区新闻 · ')) return 'news'
  if (/^彩票开出 \d+ 号/.test(text)) return 'draw'
  if (text.startsWith('十期经营补贴')) return 'grant'
  if (text.startsWith('园区月报 · ') && row.delta > 0) return 'bonus'
  if (/^偷窃卡 · (被|从)|^使用(自行车|汽车|指定步数卡|免租卡|保释卡|反向卡|拆楼卡|降级卡)|^在.{1,34}(使用强制收购卡|放置路障|放置地雷)$|，使用免处罚卡，|使用防拆盾，/.test(text)) return 'card'
  return ''
}

// Rebuild index links for pre-v1.6.2 saves without changing the stored log
// or any pending decision's receipt offsets. An award is not a monthly report.
function* receipts(g) {
  const log = g.log || []
  const archived = new Map()
  function remember(topic, round, text) {
    archived.set(`${topic}-${round}`, { who: -1, round, topic, text })
  }
  for (const { round, number } of g.draws || []) {
    if (number) remember('draw', round, `彩票开出 ${pad(number)} 号`)
  }
  for (const { id, round, result } of g.city || []) {
    const item = S.cat?.cityBook?.find((n) => n.id === id)
    if (result) remember('news', round, item ? item.title + ' · ' + result : result)
  }
  for (const { round, from } of g.months || []) {
    remember('month', round, `第 ${from}–${round} 期资产与收支已汇总`)
  }
  for (const row of log) {
    if (!archived.size) break
    const topic = row.topic || (row.who === -1 || row.text.startsWith('彩票开出 ') ? topicOf(row) : '')
    if (publicTopics.has(topic)) archived.delete(`${topic}-${row.round}`)
  }
  const missing = [...archived.entries()].sort((a, b) => a[1].round - b[1].round)
  const latest = g.events?.at(-1)
  const pending = latest?.pending ? log.findLastIndex((row) => row.topic === 'choice' &&
    row.event === latest.id && row.round === latest.round && row.who === latest.who) : -1
  for (let i = log.length - 1; i >= -1; i--) {
    while (missing.length && (i < 0 || log[i].round <= missing.at(-1)[1].round)) yield missing.pop()
    if (i >= 0 && (log[i].topic !== 'choice' || i === pending)) yield [i, log[i]]
  }
}

function theftPair(debit, credit) {
  if (!debit || !credit || debit.round !== credit.round || debit.who === credit.who ||
    debit.delta >= 0 || credit.delta !== -debit.delta) return false
  return (debit.card === 'steal' && credit.card === 'steal') ||
    (debit.text.startsWith('偷窃卡 · 被') && credit.text.startsWith('偷窃卡 · 从'))
}

function entryText(row, topic) {
  // A concise verb also makes a previous version's credit intelligible.
  if (topic === 'card' && row.text.startsWith('偷窃卡 · 从'))
    return esc(row.text.replace('偷窃卡 · 从', '使用偷窃卡，从'))
  if (topic === 'news' || topic === 'month') return esc(row.text.replace(/^园区(新闻|月报) · /, ''))
  return journalText(row)
}

function topicLabel(g, row, topic, index) {
  if (!Object.hasOwn(topicNames, topic)) return ''
  let target = ''
  if (topic === 'news' && g.city?.some((n) => n.round === row.round)) target = 'issues:news:' + row.round
  if (topic === 'month' && g.months?.some((m) => m.round === row.round)) target = 'issues:months:' + row.round
  if (topic === 'draw' && g.draws?.some((d) => d.round === row.round)) target = 'replayDraw:' + row.round
  if (topic === 'event' && row.event && S.cat?.events?.some((event) => event.id === row.event))
    target = 'journalEvent:' + index
  const stolen = topic === 'card' && row.delta < 0 &&
    (row.card === 'steal' || row.text.startsWith('偷窃卡 · 被'))
  const label = stolen ? '失窃' : topicNames[topic]
  const cls = 'journal-tag jt-' + topic + (stolen ? ' jt-loss' : '')
  if (!target || !Number.isInteger(row.round)) return `<span class="${cls}">${label}</span>`
  const hint = `回看第 ${row.round} 期${label}`
  return button(target, label + icon('right', 10), cls, `title="${hint}" aria-label="${hint}"`)
}

export function journal(g, seat) {
  const log = g.log || []
  const last = g.round || log.at(-1)?.round || 1
  const round = S.feedRound > 0 && S.feedRound <= last ? S.feedRound : 0
  const type = categories.some(([v]) => v === S.feedType) ? S.feedType : 'all'
  const titles = new Map(S.cat?.events?.map((e) => [e.title, e.id]))
  const limit = round ? Infinity : S.feedLimit || 60
  const entries = []
  let count = 0
  for (const [i, row] of receipts(g)) {
    if (round && round !== row.round) continue
    const legacy = titles.get(oldEventTitle(row))
    const l = legacy ? { ...row, event: legacy } : row
    const topic = topicOf(l)
    if (type === 'cash') {
      if (!l.delta || (seat >= 0 && l.who !== seat)) continue
    } else {
      if (type === 'period' && !periodTopics.has(topic)) continue
      if (type === 'card' && topic !== 'card' && topic !== 'trap') continue
      if ((type === 'event' || type === 'news') && type !== topic) continue
      if (seat >= 0 && seat !== l.who && !(l.related & (1 << seat)) && !publicTopics.has(topic)) continue
      // Show the transfer once in the public feed. Personal views keep their
      // own side. Cash and full-ledger views always retain both exact amounts.
      if (seat < 0 && topic === 'card' && theftPair(l, log[i + 1])) continue
    }
    count++
    if (count > limit) continue
    const actor = l.who >= 0 ? '<b>' + esc(g.players[l.who].name) + '</b>　' : ''
    entries.push(`<div class="entry" data-record="${esc(i)}"><span class="when">${pad(l.round)} 期</span>
      <div>${topicLabel(g, l, topic, i)}${actor}${entryText(l, topic)}
      ${l.delta ? ' <span class="delta ' + (l.delta > 0 ? 'plus' : '') + '">' + signed(l.delta) + '</span>' : ''}</div></div>`)
  }
  const filter = `<select id="feed-type" aria-label="按类型筛选动态">${categories.map(([value, label]) =>
    `<option value="${value}"${type === value ? ' selected' : ''}>${label}</option>`).join('')}</select>`
  const move = (r, text) => button('feedRound:' + r, text, 'green', r < 1 || r > last ? 'disabled' : '')
  const picker = `<div class="feed-period">${filter}
    ${move((round || last) - 1, icon('left', 13) + '上期')}
    <select id="feed-round" aria-label="按期查看动态"><option value="0">全部期次${round ? '' : ' · ' + count + ' 条'}</option>
      ${Array.from({ length: last }, (_, i) => {
        const n = last - i
        return '<option value="' + n + '"' + (n === round ? ' selected' : '') + '>第 ' + n + ' 期' + (n === last ? '（当期）' : '') + '</option>'
      }).join('')}
    </select>
    ${round && round < last ? move(round + 1, '下期' + icon('right', 13)) : button('feedRound:0', '最新', 'green')}
  </div>`
  if (count > limit) entries.push(button('feedMore', '再看更早的动态 · 还有 ' + (count - limit) + ' 条', 'feed-more green'))
  return picker + '<div class="feed-items" data-filter="' + [seat, round, type].join('-') + '">' +
    (entries.join('') || '<p class="caption">' + (type !== 'all' ? '当前筛选下暂无动态' : seat < 0 ? '暂无动态' : '这位玩家暂无动态') + '</p>') + '</div>'
}
