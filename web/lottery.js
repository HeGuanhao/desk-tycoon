import { S, game, mine, me, button, icon, esc, pad, netFee, colors } from './ui.js'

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
    label = record.round + 15 > g.rounds ? '无人中奖，本局开奖结束' : '无人中奖，号码和票款滚存，保底加 10 万'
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

export function lotteryWindow(raw) {
  const g = game(),
    p = me(),
    cat = S.cat
  if (!p || !S.rules.lottery) return ['彩票站', '本局未开启彩票。']
  const total = cat.numbers,
    limit = cat.ticketLimit,
    interval = cat.drawInterval
  const next = Math.ceil(g.round / interval) * interval
  const closed = g.phase === 'done' || next > g.rounds
  const here = mine() && g.phase === 'lottery'
  const open = availableNumbers(g, total)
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
        ? '到达彩票站后可购买，当前仅供查看'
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
          : '可选'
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
      !canPick || open.length < n ? 'disabled' : '',
    )
  const base = g.guarantee ?? cat.jackpotBase
  const bar = `<div class="draw-slip">
     <div class="slip-head">${icon('ticket', 20)}<b>${closed ? '本局奖池' : '累计奖池'}</b><span>${waiting}</span></div>
     <strong>${netFee(g.pot)}</strong>
     <div class="slip-prize"><div>保底 <b>${netFee(base)}</b></div><span>＋</span><div>购票款 <b>${netFee(g.stakes)}</b></div></div>
     <div class="slip-edge"></div>
     <div class="slip-picks">${picks}</div>
     <div class="slip-serial"><i></i>${String(g.round).padStart(3, '0')}　·　${pad(chosen.length)} / ${pad(limit)}</div>
  </div>`
  return [
    '彩票站',
    `<section class="lottery-station">
   <div class="station-info">${bar}
    <div class="pool-count"><span>已售及赠票 <b>${total - open.length} / ${total}</b></span><span>我持有 <b>${held.length} 注</b></span></div>
    <p class="draw-policy">每 ${interval} 期从 01–99 中开一个号码，中奖独得全部奖金。无人中奖时保留号码和购票款，保底再加 10 万。下次到站从 1 万起购。</p>
    ${receipt ? '<div class="last-draw">' + receipt + '</div>' : ''}
   </div>
   <div class="number-desk">
    <div class="pick-toolbar"><b>${here ? '选择 1–3 注' : '号码一览'}</b><div>${canPick ? machine(1) + machine(3) : '<span>剩余 ' + open.length + ' 个号码</span>'}</div></div>
    <div class="lotto-balls" role="group" aria-label="01 至 99 号">${balls}</div>
    <div class="ball-legend"><span><i></i>可选</span><span><i></i>已选</span><span><i></i>我持有</span><small>点下方小人查看对应号码</small></div>
   </div>
   ${ticketHolders(g)}
   <footer class="station-footer">
     <div class="order-sum" aria-live="polite"><b>${chosen.length ? '已选 ' + chosen.map(pad).join('、') : '现金 ' + netFee(p.cash)}</b><small>${warning || (chosen.length ? '购后现金 ' + netFee(p.cash - cost) : '本次可选最多 3 注，号码全局独占')}</small></div>
     ${here ? button('skip', '跳过', 'outline') + button('buyTicket', chosen.length ? '确认购买 · ' + netFee(cost) : '确认购买', 'primary', warning || !chosen.length ? 'disabled' : '') : button('dismiss', '关闭', 'outline')}
   </footer>
 </section>`,
  ]
}
