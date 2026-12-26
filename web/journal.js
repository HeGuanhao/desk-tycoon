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

export function journal(g, seat) {
  const log = g.log || []
  const last = g.round || log.at(-1)?.round || 1
  const round = S.feedRound > 0 && S.feedRound <= last ? S.feedRound : 0
  const limit = round ? Infinity : S.feedLimit || 60
  const entries = []
  let count = 0
  for (let i = log.length - 1; i >= 0; i--) {
    const l = log[i]
    if ((round && round !== l.round) || (seat >= 0 && seat !== l.who)) continue
    count++
    if (count > limit) continue
    entries.push(`<div class="entry" data-record="${i}"><span class="when">${pad(l.round)} 期</span>
      <div>${l.who >= 0 ? '<b>' + esc(g.players[l.who].name) + '</b>　' : ''}${journalText(l)}
      ${l.delta ? ' <span class="delta ' + (l.delta > 0 ? 'plus' : '') + '">' + signed(l.delta) + '</span>' : ''}</div></div>`)
  }
  const move = (r, text) => button('feedRound:' + r, text, 'green', r < 1 || r > last ? 'disabled' : '')
  const picker = `<div class="feed-period">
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
  return picker + '<div class="feed-items" data-filter="' + [seat, round].join('-') + '">' +
    (entries.join('') || '<p class="caption">' + (seat < 0 ? '暂无动态' : '这位玩家暂无动态') + '</p>') + '</div>'
}
