import { nextStop } from './plan-data.js'
import { drawLine } from './bulletins.js'
import { S, game, mine, me, rollable, posCode, button, icon, esc, pad, netFee, colors } from './ui.js'

export function ticketPool(tickets, size) {
  const claimed = new Set(tickets)
  return Array.from({ length: size }, (_, i) => i + 1).filter((n) => !claimed.has(n))
}
export function availableNumbers(g, size) {
  return ticketPool(
    g.players.flatMap((p) => p.tickets || []),
    size,
  )
}
export function ticketCost(n, price) {
  return (price * n * (n + 1)) / 2
}
export function selection(raw, g, cat) {
  const open = availableNumbers(g, cat.numbers)
  return [
    ...new Set(
      String(raw || '')
        .split(',')
        .map(Number),
    ),
  ]
    .filter((n) => open.includes(n))
    .slice(0, cat.ticketLimit)
}
export function updateSelection(action, arg, raw, g = game(), cat = S.cat) {
  let picks = selection(raw, g, cat)
  const pool = availableNumbers(g, cat.numbers)
  if (action === 'randomTicket') {
    picks = []
    while (picks.length < Math.min(arg, cat.ticketLimit) && pool.length) {
      picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0])
    }
  } else if (picks.includes(arg)) picks = picks.filter((n) => n !== arg)
  else if (pool.includes(arg) && picks.length < cat.ticketLimit) picks.push(arg)
  return picks
}
export function drawReceipt(g, who) {
  const record = g.drawResult
  if (!record || !g.lastDraw) return ''
  const n = record.hits[who] || 0
  const first = record.hits.findIndex((v) => v > 0)
  let label
  // Old save files may still contain one draw with multiple paid bets.
  if (record.winners > 1) {
    const each = Math.floor(record.pool / record.winners)
    label = n ? `你中 ${n} 注，获得 ${netFee(n * each)}` : `共 ${record.winners} 注中奖，每注 ${netFee(each)}`
  } else if (record.winners) {
    label = `${n ? '你' : esc(g.players[first]?.name || '中奖者')}独得 ${netFee(record.pool)}`
  } else
    label =
      g.phase === 'done' || record.round + 15 > g.rounds
        ? '无人中奖，本局开奖结束'
        : '无人中奖，号码和票款滚存，保底加 10 万'
  return `第 ${record.round} 期开出 ${pad(g.lastDraw)} 号 · ${label}`
}

function ticketHolders(g) {
  const cards = g.players
    .map((player, id) => {
      const held = [...(player.tickets || [])].sort((a, b) => a - b)
      const label = player.out ? '已退出' : id === S.room.you ? '我' : S.room.members[id]?.bot ? '人机' : ''
      const name = esc(player.name)
      const list = held.map((n) => '<span>' + pad(n) + '</span>').join('') || '<small>暂未持票</small>'
      return button(
        'showTickets:' + id,
        `<i class="holder-piece" aria-hidden="true"></i>
       <span class="holder-copy"><span class="holder-name"><b>${name}</b>${label ? '<small>' + label + '</small>' : ''}<em>${held.length} 注</em></span>
       <span class="ticket-tags">${list}</span></span>`,
        'holder-row',
        `style="--owner:${colors[id]};--slot:${(id * 100) / 3}%" data-holder="${id}" title="${name} · ${held.length ? held.map(pad).join('、') : '暂未持票'}" aria-label="查看${name}的号码，${held.length ? held.map(pad).join('、') : '暂未持票'}" aria-pressed="${S.ticketInspect === id}"`,
      )
    })
    .join('')
  return `<div class="ticket-holders" style="--seats:${g.players.length}" role="group" aria-label="每位玩家持有的彩票">${cards}</div>`
}

export function inspectTickets(id) {
  S.ticketInspect = S.ticketInspect === id ? null : id
  document
    .querySelectorAll('.holder-row')
    .forEach((node) => node.setAttribute('aria-pressed', String(+node.dataset.holder === S.ticketInspect)))
}

// Stop-only sales. Show distance to the next station, even when reaching
// it would take several turns. A foreign roadblock breaks this turn's path.
export function nextStation(g, who, sites, kind = 'lottery') {
  const p = g.players[who]
  if (!p || p.out || (kind === 'lottery' && g.rules?.lottery === false)) return null
  const route = []
  let pos = p.pos,
    block = null
  for (let n = 0; n < sites.length + 5; n++) {
    pos = nextStop(pos, p.detour ? -1 : 1)
    route.push(pos)
    const b = g.plots[pos] ?? g.returnRoad?.[pos]
    if (b?.meeting && (b.meetingBy ?? b.owner) !== who && !block) block = { pos, steps: n + 1 }
    if (sites[pos]?.kind === kind) return { pos, steps: route.length, route, block }
  }
  return null
}
// A barrier right on a station stops movement there, so the visit still works.
export function stationWarning(g, station) {
  const { pos, block } = station
  if (block && block.pos !== pos) return '第 ' + block.steps + ' 格有路障，遇到后这次移动会提前结束。'
  if (g.plots[pos]?.hazard === 'pit' && !S.room.hand?.includes('proof'))
    return '站点有地雷，踩中会先住院，无法进站。'
  return ''
}

export function ticketStatus(g, who, cat) {
  const next = Math.ceil(g.round / cat.drawInterval) * cat.drawInterval
  const closed = g.phase === 'done' || next > g.rounds || !g.rules.lottery
  const here = g.phase === 'lottery' && g.current === who
  const station = !closed && !here ? nextStation(g, who, cat.sites) : null
  const open = availableNumbers(g, cat.numbers)
  const label = closed
    ? '本局已停售'
    : !open.length
      ? '本期已售罄'
      : here
        ? '已到站，选 1–3 注'
        : station
          ? '下一站 ' + station.steps + ' 格' + (station.block ? ' · 前方有路障' : '')
          : '查看开奖'
  return { next, closed, here, open, station, label }
}

function routeCard(g, p, info) {
  const { station, closed, open, next, here } = info
  if (!station || closed || !open.length || here) {
    const title = closed ? '本局已停止售票' : !open.length ? '本期号码已售罄' : here ? '已到站' : '本局观赛中'
    return `<section class="route-card"><h3>${title}</h3>
      <p>${closed ? '本局剩余时间内没有下一次开奖。' : here ? '暂停或托管时无法操作，请先恢复行动。' : '可在下方查看每位玩家的票根。'}</p>
      ${g.drawResult ? '<div class="last-draw">' + drawReceipt(g, S.room.you) + '</div>' : ''}
    </section>`
  }
  const { steps, pos } = station
  const site = S.cat.sites[pos]
  const district = S.cat.districts[site.zone]
  const issue = stationWarning(g, station)
  const canPlan = !issue && steps <= 6 && rollable() && S.room.hand?.includes('plan')
  const dir = p.detour ? '反向' : '正向'
  const branch = p.pos >= 120 ? '先走回程支路 · ' : ''
  const location = p.pos >= 120 ? '回程' : posCode(p.pos)
  const title = p.wait
    ? '还需休息 ' + p.wait + ' 天'
    : p.stay
      ? '还需住店 ' + p.stay.left + ' 天'
      : '按当前方向'
  const warning = issue ? `<p class="route-block">${issue}</p>` : ''
  const prior = g.activity
    ?.slice()
    .reverse()
    .find(
      (r) =>
        r.kind === 'lottery' &&
        r.who === S.room.you &&
        r.round > (g.drawResult?.winners ? g.drawResult.round : 0),
    )
  return `<section class="route-card">
    <div class="route-kicker">${icon('pin', 15)}${branch}${dir} · ${title}</div>
    <h3>下一站还有 <b>${steps}</b> 格</h3>
    <div class="route-rail"><span><b>${location}</b>我的位置</span>
       <i>${icon('right', 18)}</i><span><b>${posCode(pos)}</b>${esc(district)} · 彩票站</span></div>
    <p><b>停在彩票站</b>才会打开选号页，路过不售票。每次限买 1–3 注，依次花 1 万、2 万、3 万。号码由全桌独占。</p>
    ${warning}
    <div class="route-buttons">${button('stationMap', icon('map', 15) + '在地图上看', 'outline')}
      ${canPlan ? button('step:' + steps, '指定 ' + steps + ' 格到站', 'primary', 'title="下一步确认使用指定步数卡"') : ''}</div>
    ${prior ? `<div class="route-order">上次购票　${prior.picks?.map(pad).join(' · ')}　${netFee(prior.paid)}</div>` : ''}
    <small>第 ${next} 期末开奖 · 本期还有 ${open.length} 个空号</small>
  </section>`
}

export function lotteryWindow(raw) {
  const g = game(),
    p = me(),
    cat = S.cat
  if (!p || !S.rules.lottery) return ['彩票站', '本局未开启彩票。']
  const total = cat.numbers,
    limit = cat.ticketLimit,
    interval = cat.drawInterval
  const info = ticketStatus(g, S.room.you, cat)
  const { next, closed, open } = info
  const here = mine() && info.here
  const canPick = here && !closed && open.length > 0
  const chosen = canPick ? selection(raw, g, cat) : []
  const cost = ticketCost(chosen.length, cat.ticketPrice)
  const owners = new Map()
  g.players.forEach((player, id) => player.tickets?.forEach((n) => owners.set(n, id)))
  const receipt = drawReceipt(g, S.room.you)
  const warning = closed
    ? '本局没有后续开奖，已停止售票'
    : !open.length
      ? '本期 99 个号码已全部选完'
      : !here
        ? '停到站里才能选号，经过不售票'
        : p.cash < cat.ticketPrice
          ? '现金不足 1 万，无法购票'
          : cost > p.cash
            ? '现金不足，请减少注数'
            : ''
  const held = [...(p.tickets || [])].sort((a, b) => a - b)
  const waiting = closed ? '本局开奖已结束' : next === g.round ? '本期结束开奖' : `第 ${next} 期末开奖`
  const picks = Array.from(
    { length: limit },
    (_, i) =>
      `<div class="slip-cell ${chosen[i] ? 'filled' : ''}"><span>${chosen[i] ? pad(chosen[i]) : '—'}</span><small>第 ${i + 1} 注 · ${((i + 1) * cat.ticketPrice) / 10000} 万</small></div>`,
  ).join('')
  const balls = Array.from({ length: total }, (_, i) => {
    const n = i + 1,
      owner = owners.get(n),
      sold = owner !== undefined,
      own = owner === S.room.you
    const active = chosen.includes(n),
      limitHit = !active && chosen.length >= limit
    const name = sold
      ? (own ? '我' : esc(g.players[owner].name)) + '已持有'
      : active
        ? '已选择，点击取消'
        : limitHit
          ? '已选满 3 注'
          : canPick
            ? '可选'
            : '未售'
    return button(
      'ticket:' + n,
      pad(n),
      'lotto-ball' + (sold ? ' sold' : '') + (own ? ' held' : ''),
      `aria-label="${pad(n)} 号，${name}" title="${pad(n)} 号 · ${name}" aria-pressed="${active}" ${sold ? 'style="--owner:' + colors[owner] + '" data-holder="' + owner + '"' : ''} ${!canPick || sold || limitHit ? 'disabled' : ''}`,
    )
  }).join('')
  const machine = (n) =>
    button(
      'randomTicket:' + n,
      (n === 1 ? icon('cycle', 14) : '') + `机选 ${n} 注`,
      'outline',
      !canPick || open.length < n || p.cash < ticketCost(n, cat.ticketPrice) ? 'disabled' : '',
    )
  const base = g.guarantee ?? cat.jackpotBase
  const bar = `<div class="draw-slip">
     <div class="slip-head">${icon('ticket', 20)}<b>${closed ? '末次开奖奖金' : '累计奖池'}</b><span>${waiting}</span></div>
     <strong>${netFee(closed && g.drawResult ? g.drawResult.pool : g.pot)}</strong>
     <div class="slip-prize"><div>保底 <b>${netFee(closed ? (g.drawResult?.guarantee ?? base) : base)}</b></div><span>＋</span><div>购票款 <b>${netFee(closed ? (g.drawResult?.stakes ?? g.stakes) : g.stakes)}</b></div></div>
     <div class="slip-edge"></div>
     ${here ? `<div class="slip-picks">${picks}</div>` : `<div class="held-slip"><b>我的票根 · ${held.length} 注</b><div>${held.map((n) => '<i>' + pad(n) + '</i>').join('') || '<span>还没有号码</span>'}</div></div>`}
     <div class="slip-serial"><i></i>${String(g.round).padStart(3, '0')}　·　${here ? pad(chosen.length) + ' / ' + pad(limit) : '01 — 99'}</div>
  </div>`
  return [
    '彩票站',
    `<section class="lottery-station">
   <div class="station-info">${bar}
    <div class="pool-count"><span>已售及赠票 <b>${total - open.length} / ${total}</b></span><span>我持有 <b>${held.length} 注</b></span></div>
    <p class="draw-policy">每 ${interval} 期从 01–99 中开一个号码，中奖独得全部奖金。无人中奖时保留号码和购票款，保底再加 10 万。下次到站从 1 万起购。</p>
    ${receipt && (here || (info.station && open.length)) ? '<div class="last-draw">' + receipt + '</div>' : ''}
   </div>
   ${
     here
       ? `<div class="number-desk">
    <div class="pick-toolbar"><b>${here ? '选择 1–3 注' : '号码一览'}</b><div>${canPick ? machine(1) + machine(2) + machine(3) : '<span>剩余 ' + open.length + ' 个号码</span>'}</div></div>
    <div class="lotto-balls" role="group" aria-label="01 至 99 号">${balls}</div>
    <div class="ball-legend"><span><i></i>可选</span><span><i></i>已选</span><span><i></i>我持有</span><small>点下方小人查看对应号码</small></div>
   </div>`
       : routeCard(g, p, info)
   }
   ${
     g.draws?.length
       ? `<details class="lotto-history"><summary>历史开奖 · ${g.draws.length} 次</summary>
    ${g.draws
      .slice()
      .reverse()
      .map(
        (d) =>
          `<div><span>第 ${d.round} 期</span><b>${pad(d.number)}</b><span>奖金 ${netFee(d.pool)}</span><strong>${esc(drawLine(g, d))}</strong></div>`,
      )
      .join('')}</details>`
       : ''
   }
   ${ticketHolders(g)}
   <footer class="station-footer">
     <div class="order-sum" aria-live="polite"><b>${chosen.length ? '已选 ' + chosen.map(pad).join('、') : '现金 ' + netFee(p.cash)}</b><small>${warning || (chosen.length ? '购后现金 ' + netFee(p.cash - cost) : '本次可选最多 3 注，号码全局独占')}</small></div>
     ${here ? button('skip', '跳过', 'outline') + button('buyTicket', chosen.length ? '确认购买 · ' + netFee(cost) : '确认购买', 'primary', warning || !chosen.length ? 'disabled' : '') : button('dismiss', '关闭', 'outline')}
   </footer>
 </section>`,
  ]
}
