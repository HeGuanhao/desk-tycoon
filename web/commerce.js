import { S, game, me, mine, rollable, button, icon, pad, num, signed, netFee } from './ui.js'

import { nextStation, canReachStation } from './lottery.js'
import { itemArt } from './item-art.js'

// Display order, short description and colour of each card.
const cards = {
  bike: ['两颗骰子 · 2–12 格', 'drive'],
  car: ['三颗骰子 · 3–18 格', 'drive'],
  plan: ['自己选走 1–6 格', 'drive'],
  reverse: ['切换自己或对手的方向', 'drive'],
  meet: ['前后 1–6 格拦停对手', 'hit'],
  pit: ['前后 1–6 格，踩中住院', 'hit'],
  lower: ['对手的楼降一级', 'hit'],
  wreck: ['点楼即拆 · 全款退还原主', 'hit'],
  take: ['落点可收购 · 不限等级', 'estate'],
  build: ['任选自有地付费升级', 'estate'],
  guard: ['自动抵挡一次破坏', 'safe'],
  pass: ['抵一次租金或一天房费', 'safe'],
  proof: ['自动免一次入院或入狱', 'safe'],
}
export const itemSummary = (id) => cards[id][0]
export function itemSymbol(id) {
  const type = cards[id][1]
  return `<i class="item-icon ${type}">${itemArt(id)}</i>`
}
export function rideForecast(id, g) {
  const next = g.round + S.cat.rideRest[id] + 1
  return (
    '消耗 1 辆' +
    S.cat.tools[id].name +
    ' · ' +
    (next <= g.rounds ? '第 ' + next + ' 期可再用载具' : '本局内无法再用载具')
  )
}
const cta = (a, label, reason = '', skin = 'primary') =>
  button(a, label, skin, reason ? `disabled title="${reason}"` : '')
const tip = (s) => `<p class="market-tip" role="status">${s}</p>`
const balance = (label, value) => `<div><small>${label}</small><b>${value}</b></div>`
export const rideTip = (p, round) =>
  (p?.rideReady || 0) > round ? `载具冷却 · 第 ${p.rideReady} 期可用` : ''
export function storeCards(rules) {
  return Object.keys(cards).filter((k) => {
    if (k === 'pit') return rules.hospital
    if (k === 'proof') return rules.hospital || rules.jail
    if (['lower', 'wreck', 'guard'].includes(k)) return rules.damage
    return true
  })
}
// The basket is a local, reversible selection. The host validates every
// shelf index and computes the same total again in a single action.
export function shopBasket(raw, ids, cat) {
  if (!raw) return []
  return raw
    .split(',')
    .filter((s) => /^\d+$/.test(s) && ids[+s])
    .slice(0, cat.shopLimit || 3)
    .map((key, i) => ({ index: +key, id: ids[+key], cost: cat.pointPrices[ids[+key]] + i }))
}
export function storeWindow(choice, raw = '') {
  const p = me(),
    g = game(),
    cat = S.cat
  if (!p) return ['道具商店', '停在商店才能用道具点购买。']
  const local = mine() && g.phase === 'shop',
    free = mine() && g.phase === 'supply'
  const offer = local || free
  const ids = offer ? g.offered : storeCards(S.rules)
  const cart = local ? shopBasket(raw, ids, cat) : []
  const max = cat.shopLimit || 3
  const keys = cart.map((v) => v.index)
  const total = cart.reduce((sum, v) => sum + v.cost, 0)
  const price = (k) => (free ? 0 : cat.pointPrices[k] + (cart.length < max ? cart.length : 0))
  const id = ids.includes(choice) ? choice : ids.find((k) => price(k) + total <= p.points) || ids[0]
  if (!id) return ['道具商店', '暂时没有可选道具。']
  const cost = price(id),
    hand = S.room.hand || []
  const full = hand.length >= cat.handLimit
  const capped = cart.length >= max || hand.length + cart.length >= cat.handLimit
  const available = p.points - total
  const station = !offer && g.phase !== 'done' ? nextStation(g, S.room.you, cat.sites, 'shop') : null
  const reaches =
    station && station.steps <= 6 && canReachStation(g, station) && rollable() && hand.includes('plan')
  const block = !offer
    ? station
      ? `下一家商店还有 ${station.steps} 格。停在商店才可购买。`
      : '仅供查阅'
    : full
      ? '背包已满，先丢弃一件或使用指定升级卡腾出位置。'
      : capped
        ? '已选满，可结算或移除清单中的道具。'
        : cost > available
          ? `还差 ${cost - available} 道具点，可换一件。`
          : ''
  const waiting = cat.rideRest[id] && rideTip(p, g.round)
  const header = free
    ? '后勤补给 · 免费任选一件'
    : local
      ? '道具商店 · 到店 +' + cat.shopBonus + ' 道具点'
      : '道具价目表'
  const list = ids
    .map((k) => {
      const desc = itemSummary(k)
      const count = hand.filter((v) => v === k).length
      return button(
        'store:' + k + (keys.length ? ':' + keys.join(',') : ''),
        `${itemSymbol(k)}
        <span><b>${cat.tools[k].name}${count ? '<em>×' + count + '</em>' : ''}</b><small>${desc}</small></span>
        <strong class="${price(k) > available || capped ? 'dim' : ''}">${free ? '免费' : capped ? '原价 ' + cat.pointPrices[k] + ' 点' : price(k) + ' 点'}</strong>`,
        'item-card',
        `aria-pressed="${k === id}"`,
      )
    })
    .join('')
  const action = 'accept:' + ids.indexOf(id)
  const basket = local
    ? `<div class="basket">
    <div><b>清单 ${cart.length}/${max}</b><small>${cart.length ? '点 × 移除' : '可重复选择'}</small></div>
    ${Array.from({ length: max }, (_, i) => {
      const line = cart[i]
      if (!line)
        return `<span class="empty-slot">第 ${i + 1} 件 <b>${i ? '+' + i + ' 点' : '原价'}</b></span>`
      return button(
        'store:' + id + ':' + keys.filter((_, j) => i !== j).join(','),
        `<b>${cat.tools[line.id].name}</b><small>${line.cost} 点</small> ×`,
        'remove-slot',
        `aria-label="移除第 ${i + 1} 件${cat.tools[line.id].name}"`,
      )
    }).join('')}
    </div>`
    : ''
  const add =
    local && !full
      ? cta(
          'store:' + id + ':' + [...keys, ids.indexOf(id)].join(','),
          '+ 加入清单',
          block,
          'outline basket-add',
        )
      : ''
  const visit = local ? '本次最多 3 件 · 下次到店恢复原价' : '停在商店先领 ' + cat.shopBonus + ' 道具点'
  const checkout = !offer
    ? (station ? button('shopMap', icon('map', 15) + '查看商店路线', 'outline') : '') +
      (reaches ? button('step:' + station.steps, '指定 ' + station.steps + ' 格到店', 'primary') : '')
    : full
      ? button('hand', '整理背包', 'primary')
      : cart.length
        ? cta(
            'buyCards',
            '结算 ' + cart.length + ' 件 · ' + total + ' 点',
            total > p.points || hand.length + cart.length > cat.handLimit ? '余额或背包空间不足' : '',
          )
        : cta(action, free ? '免费领取' : '直接买 1 件 · ' + cost + ' 点', block)
  return [
    header,
    `<section class="commerce store-front">
    <div class="market-strip">${balance('道具点', p.points + ' 点')}${balance('背包', hand.length + ' / ' + cat.handLimit)}
      <div class="market-aside">${free ? '从三件道具中选一件' : visit}<br>${local ? '第 2 件加 1 点 · 第 3 件加 2 点' : free ? '免费领一件或跳过，随后结束回合' : '每次最多 3 件 · 第 2/3 件加 1/2 点'}</div></div>
    <div class="store-layout ${free ? 'sample-layout' : ''}"><div class="shelves ${free ? 'free-shelf' : ''}">${list}</div>
    <div class="item-focus">
     <div class="item-hero">${itemSymbol(id)}<b>${cat.tools[id].name}</b><small>${{ drive: '移动', hit: '干扰', estate: '建设', safe: '防护' }[cards[id][1]]} · ${cat.tools[id].target === 'passive' ? '自动触发' : cat.tools[id].target === 'landing' ? '到达后使用' : id === 'build' ? '自己回合使用' : id === 'plan' ? '代替掷骰' : '掷骰前使用'}</small></div>
     <div class="market-detail">${cat.tools[id].help}
     ${waiting ? '<div>' + waiting + '，可先放入背包。</div>' : ''}</div>
     <div class="item-cost"><span>背包内已有 ${hand.filter((k) => k === id).length} 件</span><strong>${free ? '免费' : capped ? '原价 ' + cat.pointPrices[id] + ' 点' : (cart.length ? cat.pointPrices[id] + ' + ' + cart.length + ' = ' : '') + cost + ' 点'}</strong></div>${add}
     ${block ? tip(block) : ''}
    </div></div>
    ${basket}<div class="checkout">${offer ? button('skip', cart.length ? '放弃购买' : '跳过', 'outline') : button('hand', '查看背包', 'outline')}
      <span>${cart.length ? '结算后剩 ' + available + ' 点' : !block && !free ? '购后剩 ' + (p.points - cost) + ' 点' : ''}</span>
      ${checkout}</div>
    </section>`,
  ]
}

export { ticketPool, drawReceipt, lotteryWindow } from './lottery.js'

export function position(p, i, price) {
  const shares = p?.shares?.[i] || 0,
    total = price * shares,
    basis = p?.basis?.[i] ?? total
  return { shares, total, profit: total - basis, average: shares ? (basis / shares).toFixed(2) : '—' }
}
export const trend = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat')
function curve(history) {
  const a = history.slice(-20),
    lo = Math.min(...a),
    hi = Math.max(...a)
  const y = (n) => (hi === lo ? 26 : 47 - (41 * (n - lo)) / (hi - lo))
  const x = (i) => (i * 240) / (a.length - 1)
  const pts = a.map((v, i) => `${x(i)},${y(v)}`).join(' ')
  const ticks = a
    .map((v, i) => {
      const pos = x(i),
        edge = 120 / (a.length - 1)
      const dx = Math.max(27, Math.min(215, pos))
      return `<g class="price-sample"><rect x="${pos - edge}" y="0" width="${edge * 2}" height="54" fill="transparent"/>
      <g pointer-events="none">
        <path d="M${pos} 0V54" stroke="currentColor" stroke-dasharray="3 2"/>
        <circle cx="${pos}" cy="${y(v)}" r="3" fill="currentColor" stroke="#fff"/>
        <rect x="${dx - 26}" y="${y(v) > 27 ? 1 : 32}" width="52" height="21" fill="#294942" rx="5"/>
        <text x="${dx}" y="${y(v) > 27 ? 16 : 47}" font-size="13" text-anchor="middle" fill="white">¥ ${v}</text>
      </g></g>`
    })
    .join('')
  return `<svg viewBox="0 0 244 54" aria-label="最近 ${a.length} 次报价的走势">
  <path fill="currentColor" opacity=".08" d="M0 54 L${pts} L240 54Z"/>
  <polyline fill="none" stroke="currentColor" stroke-width="2" points="${pts}"/>
  <circle cx="240" cy="${y(a.at(-1))}" r="3" fill="currentColor"/>${ticks}</svg>`
}
export function buyingRoom(p, prices, limit) {
  const market = prices.reduce((value, x, i) => value + x * (p?.shares?.[i] || 0), 0)
  const cap = Math.floor(((p?.worth || 0) * limit) / 100)
  return { market, cap, budget: Math.min(p?.cash || 0, Math.max(0, cap - market)) }
}
export function stockWindow(id, qty) {
  const g = game(),
    p = me(),
    cat = S.cat
  const i = Number.isInteger(id) && cat.stocks[id] ? id : 0
  const price = g.prices[i],
    lots = [10, 20, 30, 40, 50],
    q = lots.includes(qty) ? qty : 10
  const { shares, profit, average } = position(p, i, price)
  const cost = price * q,
    cash = p?.cash || 0
  const block = !rollable() ? '在自己的回合掷骰前可交易一笔' : g.traded ? '本期已交易，下期可继续买卖' : ''
  const { market, cap, budget } = buyingRoom(p, g.prices, cat.shareLimit)
  const maxShares = Math.min(50, Math.floor(budget / (price * cat.lot)) * cat.lot)
  const settled = g.shockRound?.[i] > 0 && g.shockRound[i] === g.round
  const capMove = Math.floor((price * cat.priceLimit) / 100)
  const reason = cost > cash ? '现金不足' : cost > budget ? '已超仓位上限' : ''
  const buy =
    cost > budget && cost <= cash
      ? `四只股票合计最多占总资产 ${cat.shareLimit}%`
      : cost <= cash
        ? `买后剩 ${netFee(cash - cost)} · 持有 ${shares + q} 股`
        : `买入还差 ${netFee(cost - cash)}`
  const sell = shares >= q ? `卖后有 ${netFee(cash + cost)} · 持有 ${shares - q} 股` : ''
  const previous = g.history[i].at(-2),
    diff = price - previous
  const tabs = cat.stocks
    .map((name, j) => {
      const d = g.prices[j] - g.history[j].at(-2)
      return button(
        'trade:' + j + ':' + q,
        `${name}<small class="${trend(d)}">${num(g.prices[j])}　${d > 0 ? '+' : ''}${((d / g.history[j].at(-2)) * 100).toFixed(1)}%</small>`,
        'stock-choice',
        `aria-pressed="${i === j}"`,
      )
    })
    .join('')
  return [
    '股票交易',
    `<section class="commerce trading">
    <div class="stock-choices">${tabs}</div>
    <div class="trade-quote">
      <div><b>${cat.stocks[i]}</b> · ${cat.districts[i]}
      <strong class="${trend(diff)}">${netFee(price)} <small>${diff > 0 ? '+' : ''}${((diff / previous) * 100).toFixed(1)}%</small></strong></div>
      <div class="${trend(diff)}">${curve(g.history[i])}<div class="curve-label"><small>最近 ${Math.min(20, g.history[i].length)} 个报价</small><small>低 ${num(Math.min(...g.history[i].slice(-20)))} · 高 ${num(Math.max(...g.history[i].slice(-20)))}</small></div></div></div>
     <div class="stock-limits">${settled
        ? '<span>突发消息已计价</span><span>本期价格锁定</span><span>下期恢复常规</span>'
        : `<span>常规 ±${cat.priceLimit}% · 消息最高 ±${cat.shockLimit}%</span><span>跌停 <b>${num(price - capMove)}</b></span><span>涨停 <b>${num(price + capMove)}</b></span>`}</div>
    <div class="market-strip">${balance('持有', shares + ' 股')}${balance('每股成本', average)}${balance('持仓盈亏', shares ? '<span class="' + trend(profit) + '">' + signed(profit) + '</span>' : '—')}${balance('可用现金', netFee(cash))}</div>
    <section class="stock-room">
 <div class="between"><b>持仓 ${netFee(market)} <small>/ ${netFee(cap)}</small></b><small>总资产的 ${cat.shareLimit}% 为买入上限</small></div>
 <div class="position-meter"><i style="width:${Math.min(100, (market * 100) / Math.max(1, cap))}%"></i></div>
 </section>
 <div class="between"><b>交易数量</b><small>每期 1 笔 · 本笔可买 ${block ? 0 : maxShares} 股</small></div>
    <div class="trade-lots">${lots.map((n) => button('trade:' + i + ':' + n, n + ' 股', '', `aria-pressed="${q === n}"`)).join('')}</div>
    <p class="trade-sum">${q} 股 × ${netFee(price)}<strong>${netFee(cost)}</strong></p>
    <div class="trade-actions">${cta('order:' + i + ':' + q, reason ? '买入 · ' + reason : '买入 · 付 ' + netFee(cost), block || reason)}
    ${cta('order:' + i + ':-' + q, shares < q ? '卖出 · 持股不足' : '卖出 · 收 ' + netFee(cost), block || (shares < q ? '持股不足' : ''), 'outline')}</div>
    ${block ? tip(block) : `<div class="trade-preview"><small>${buy}</small><small>${sell}</small></div>`}
    ${button('stocks', '查看全部持仓和行情 ' + icon('right', 14), 'green')}</section>`,
  ]
}
