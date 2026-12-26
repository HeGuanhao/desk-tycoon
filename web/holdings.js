import { waitLabelFor } from './visits.js'
import { S, game, esc, num, pad, netFee, colors } from './ui.js'
import { portrait } from './people.js'

// Keep integer order identical to the room. For example 180000 * 0.7
// rounds down to 125999.99999999999 in the browser.
export const salePrice = (value) => Math.floor((value * 7) / 10)
export const stockValue = (p, prices) =>
  p?.shares?.reduce((sum, qty, j) => sum + qty * (prices?.[j] || 0), 0) || 0

// Three road slots can point at a single property. Counting only the
// title cell also keeps an empty plot distinct from a finished building.
export function holdings(g, id, sites) {
  const p = g.players[id]
  let small = 0,
    large = 0,
    vacant = 0
  for (const [j, b] of g.plots.entries()) {
    if (!b || b.owner !== id || sites[j]?.anchor !== j) continue
    if (!b.level) vacant++
    else if (sites[j].kind === 'large') large++
    else small++
  }
  return {
    cash: p.cash,
    realty: p.realty,
    stocks: stockValue(p, g.prices),
    worth: p.worth,
    small,
    large,
    vacant,
    items: p.cards || 0,
    points: p.points || 0,
    tickets: [...(p.tickets || [])].sort((a, b) => a - b),
  }
}
export function moneyItems(totals) {
  const columns = [
    ['现金', totals.cash],
    ['房产估值', totals.realty],
    ['股票市值', totals.stocks],
  ]
  return `<dl class="holdings-values">${columns.map(([name, value]) => `<div><dt>${name}</dt><dd>${num(value)}</dd></div>`).join('')}</dl>`
}
// All rows use the same scale so bars compare absolute asset totals.
export function allocation(totals, highest) {
  const scale = Math.max(1, highest)
  return (
    '<div class="allocation" aria-hidden="true">' +
    [totals.cash, totals.realty, totals.stocks]
      .map((amount) => `<i style="width:${(100 * amount) / scale}%"></i>`)
      .join('') +
    '</div>'
  )
}
export function properties(totals) {
  return `小房子 ${totals.small}　大房子 ${totals.large}${totals.vacant ? '　空地 ' + totals.vacant : ''}`
}
export function numbers(tickets) {
  return tickets.length ? tickets.map((n) => `<span>${pad(n)}</span>`).join('') : '暂无'
}
export function briefing(g, id, peek = false) {
  const p = g.players[id]
  if (!p) return ''
  const totals = holdings(g, id, S.cat.sites)
  const tag = !S.room?.game
    ? '示例'
    : peek && id !== g.current
      ? '查看中'
      : p.out
        ? '已破产'
        : g.phase === 'done'
          ? '结算'
          : S.room.paused
            ? '暂停中'
            : '当前行动'
  const status =
    waitLabelFor(p) || (p.rideReady > g.round ? '载具停用至第 ' + (p.rideReady - 1) + ' 期末' : '')
  const labels = totals.tickets.map(pad).join('、')
  return `<div class="asset-card" data-seat="${id}" style="--seat:${colors[id]}">
   <div class="asset-head">${portrait(id, 23)}<b title="${esc(p.name)}">${esc(p.name)}</b><small>${tag}</small><span>总资产 <strong>${netFee(totals.worth)}</strong></span></div>
   ${status ? '<div class="holding-rest">' + status + '</div>' : ''}
    ${moneyItems(totals)}
   <div class="asset-counts"><span>小房子 <b>${totals.small}</b></span><span>大房子 <b>${totals.large}</b></span>${totals.vacant ? `<span>空地 <b>${totals.vacant}</b></span>` : ''}<span>道具 <b>${totals.items}</b> 件</span><span>道具点 <b>${totals.points}</b></span></div>
   ${S.rules.lottery ? `<div class="asset-tickets"><small>彩票${totals.tickets.length ? ' · ' + totals.tickets.length + ' 注' : ''}</small><div title="${labels}">${numbers(totals.tickets)}</div></div>` : ''}
 </div>`
}
export function focusSeat(id = null) {
  if (S.report || !S.cat) return
  const box = document.getElementById('holding')
  if (!box) return
  const g = game()
  const peek = id != null && !!g?.players[+id]
  const seat = peek ? +id : S.room?.game ? (g.phase === 'done' ? g.ranking[0] : g.current) : -1
  if (seat === Number(box.dataset.focus)) return
  box.dataset.focus = seat
  box.hidden = seat < 0
  box.innerHTML = seat < 0 ? '' : briefing(g, seat, peek)
}
