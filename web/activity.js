import { S, button, buildingName, colors, esc, icon, netFee, num, pad, posName, signed } from './ui.js'
import { portrait } from './people.js'
import { drawReceipt } from './lottery.js'

const labels = {
  buy: '买地',
  upgrade: '升级',
  take: '收购',
  rent: '交租',
  waived: '免租',
  bail: '保释',
  decline: '保留卡片',
  closed: '停业',
  hotel: '宾馆',
  gas: '加油站',
  event: '随机事件',
  card: '用卡',
  lottery: '购彩',
  trade: '股票',
  shop: '买道具',
  supply: '免费补给',
  sell: '出售',
  defend: '申诉',
  discard: '弃卡',
  skip: '跳过',
  move: '落点',
}
const money = (v) => `<b class="rc-money ${v < 0 ? 'expense' : 'income'}">${signed(v)}</b>`
const person = (g, who) => esc(g.players[who]?.name || '')
const hasImpact = (r, you) =>
  (r.other === you && r.who !== you) ||
  !!r.after?.some((n) => n.who === you) ||
  (r.who !== you &&
    (!!r.cash?.[you] ||
      r.notes?.some((n) => n.who === you) ||
      r.changes?.some((c) => c.from === you || c.owner === you)))

// Boundaries are turns, not periods. A change of first player can put
// six opponents' moves or two consecutive human turns between clicks.
export function sinceLastTurn(g, you) {
  const history = g.activity || []
  let start = history.length - 1
  while (start >= 0 && !(history[start].turn && history[start].who === you)) start--
  const recent = history.slice(start + 1).reverse()
  if (start >= 0 && (history[start].after?.length || !recent.length)) recent.push(history[start])
  const impacts = recent.filter((r) => hasImpact(r, you))
  const delta = recent.reduce(
    (sum, r) =>
      sum +
      (r.who === you && r.turn ? 0 : r.cash?.[you] || 0) +
      (r.after || []).reduce((a, n) => a + (n.who === you ? n.delta : 0), 0),
    0,
  )
  return { recent, impacts, delta, moves: recent.filter((r) => r.turn && r.who !== you).length }
}

export function premiums(r) {
  return [
    r.street && '同街 +' + r.street + '%',
    r.park && '邻街公园 +' + r.park + '%',
    r.hot && '热点 +30%',
    r.cityRent && '巷口灯会 +' + num(r.cityRent),
  ].filter(Boolean)
}
const dice = (r) =>
  r.turn
    ? (r.dice?.length ? r.dice.join(' + ') + ' 点' : '指定步数') +
      (r.blocked ? ' · 路障截停后已撤除' : r.trap?.card === 'pit' ? ' · 地雷已消耗' : '') +
      ' · ' +
      (r.steps < 0 ? '反向 ' : '') +
      Math.abs(r.steps || 0) +
      ' 格'
    : labels[r.kind] || '操作'
export function shortResult(g, r, you, sites) {
  const name = r.who === you ? '你' : g.players[r.who].name
  const other = r.other === you ? '你' : g.players[r.other]?.name || ''
  const where = sites[r.pos]?.name || ''
  const price = r.paid ? ' · ' + num(r.paid) : ''
  const prop = buildingName[r.building] || '房产'
  switch (r.kind) {
    case 'buy':
      return name + '买下' + where + price
    case 'upgrade':
      return (
        name +
        (r.before ? '升级' : '新建') +
        where +
        ' · ' +
        prop +
        ' ' +
        (r.before ? r.before + '→' : '') +
        r.level +
        '级'
      )
    case 'take':
      return name + '收购了' + other + '的' + where + price
    case 'rent':
      if (r.parkShares?.length) {
        const share = r.parkShares.reduce((sum, v) => sum + v.amount, 0)
        return (
          name +
          '付租 ' +
          num(r.paid) +
          ' · ' +
          other +
          '实收 ' +
          num(r.paid - share) +
          ' · 公园分成 ' +
          num(share)
        )
      }
      return name + '付给' + other + '租金 ' + num(r.paid || 0) + ' · ' + where
    case 'hotel':
      if (r.stayDays)
        return name + '在' + where + '强制住店 ' + r.stayDays + ' 天 · 首日房费 ' + num(r.paid || 0)
    // Older saves may lack the number of nights.
    case 'gas':
      return r.paid
        ? name + '付给' + other + (r.kind === 'gas' ? '加油费' : '首日房费') + price
        : name + '到达' + where + ' · 本次免付'
    case 'lottery':
      return name + '买了 ' + (r.picks || []).map(pad).join('、') + ' 号'
    case 'card':
      if (['lower', 'wreck'].includes(r.card) && r.text?.includes(' · ')) return name + r.text
      return (
        name +
        r.text +
        (r.card === 'reverse'
          ? ' · ' + (r.other === r.who ? '自己' : other) + '调头'
          : where
            ? ' · ' + where
            : '')
      )
    default:
      return r.text?.startsWith(g.players[r.who].name) ? r.text : name + ' · ' + r.text
  }
}

function important(g, r, you) {
  const after = r.after?.find((e) => e.who === you)
  const note = r.notes?.find((e) => e.who === you && !e.delta)
  if (after) return '你 · ' + after.text + (after.delta ? ' ' + signed(after.delta) : '')
  if (r.kind === 'card' && r.other === you && r.who !== you && note) return note.text
  return shortResult(g, r, you, S.cat.sites)
}
export function summaryStrip(g, you) {
  const r = g.activity?.at(-1)
  if (!r) return ''
  const { impacts, moves, delta } = sinceLastTurn(g, you)
  const focus = impacts[0] || r
  const main = important(g, focus, you)
  const sub =
    focus !== r
      ? '刚刚 · ' + shortResult(g, r, you, S.cat.sites)
      : premiums(r).join('　') || (r.turn ? dice(r) + ' → ' + posName(r.pos) : '查看明细与关联地块')
  const label = impacts.length
    ? '与你有关 ' + impacts.length + ' 笔'
    : moves
      ? '上次行动后 · ' + moves + ' 次移动'
      : '刚刚完成'
  const replay = g.last?.path?.length && S.movement && !matchMedia('(prefers-reduced-motion: reduce)').matches
  return `<div class="rc-strip" style="--player:${colors[focus.who]}">
    <div class="rc-heading">${icon('list', 14)}${label}${delta ? money(delta) : ''}<span></span>
      ${replay ? button('replay:' + g.last.serial, icon('cycle', 13) + '回看', 'rc-replay', 'title="回看上一次移动"') : ''}
      ${button('recap', '明细' + icon('right', 13), 'rc-link')}
    </div>
    ${button('recap', `<b>${esc(main)}</b><small>${esc(sub)}</small>`, 'rc-latest', `title="${esc(main + ' · ' + sub)}"`)}
  </div>`
}

function receipt(g, r, you) {
  const own = r.who === you
  const rows = (records) =>
    (records || [])
      .map(
        (n) =>
          `<li class="${n.who === you ? 'for-me' : ''}"><b>${person(g, n.who)}</b><span>${esc(n.text)}</span>${n.delta ? money(n.delta) : ''}</li>`,
      )
      .join('')
  const detail = rows(r.notes),
    follow = rows(r.after)
  const site = S.cat.sites[r.pos]
  const props = (r.changes || [])
    .map((c) => {
      if (!S.cat.sites[c.pos]) return ''
      const verb =
        c.owner === -1
          ? r.kind === 'sell'
            ? '出售'
            : '拆除 · 无主待售'
          : c.level === 0
            ? '空地'
            : (buildingName[c.building] || '') +
              (c.before && c.before !== c.level ? ' ' + c.before + '→' : ' ') +
              c.level +
              ' 级'
      return button('property:' + Number(c.pos), esc(posName(c.pos) + ' · ' + verb), 'rc-plot')
    })
    .join('')
  const tags = premiums(r)
  for (const part of r.parkShares || [])
    tags.push(
      (g.players[part.owner]?.name || '园主') + ' · ' + posName(part.anchor) + '公园 +' + num(part.amount),
    )
  if (r.rent && r.building) {
    const unit = r.building === 'gas' ? ' + 转盘' : r.building === 'hotel' ? ' / 天' : ''
    tags.unshift(
      (r.building === 'gas' ? '基础油费 ' : '租金 ') +
        (r.kind === 'upgrade' && r.priorRent ? num(r.priorRent) + ' → ' : '') +
        num(r.rent) +
        unit,
    )
  }
  const extra =
    r.turn && (r.kind === 'hotel' || r.kind === 'gas')
      ? esc(r.text)
      : r.kind === 'lottery'
        ? '本次花费 ' + netFee(r.paid)
        : ''
  return `<article class="rc-card" data-receipt="${r.id}" style="--player:${colors[r.who]}">
    <div class="rc-who">${portrait(r.who, 32)}<span><b>${person(g, r.who)}${own ? ' · 我' : S.room.members[r.who]?.bot ? ' · 人机' : ''}</b>
      <small>第 ${pad(r.round)} 期　${esc(dice(r))}${site ? ' → ' + esc(site.name) : ''}</small></span>
      <em>${esc(labels[r.kind] || '操作')}</em></div>
    <strong>${esc(shortResult(g, r, you, S.cat.sites))}</strong>
    ${extra ? '<p>' + extra + '</p>' : ''}
    ${tags.length ? `<div class="rc-tags">${tags.map((s) => '<span>' + esc(s) + '</span>').join('')}</div>` : ''}
    ${props ? '<div class="rc-tags">' + props + '</div>' : ''}
    ${r.cash?.[you] ? `<div class="rc-net">你的现金变化 ${money(r.cash[you])}</div>` : ''}
    ${hasImpact(r, you) && !r.cash?.[you] ? '<ul class="rc-personal">' + rows(r.notes?.filter((n) => n.who === you)) + '</ul>' : ''}
    ${follow ? `<div class="rc-after">随后结算<ul>${follow}</ul></div>` : ''}
    <footer>
     ${site ? button('recapMap:' + r.id, icon('map', 14) + '地图定位') : ''}
     ${r.kind === 'lottery' ? button('ticket', '查看票根') : ''}
     ${r.kind === 'event' ? button('eventBook:recent', '事件回顾') : ''}
     ${g.visit?.serial === r.serial && ['gas', 'hotel'].includes(r.kind) ? button('receipt', '查看转盘') : ''}
     ${r.turn && g.last?.serial === r.serial && S.movement ? button('replay:' + r.serial, icon('cycle', 14) + '回看移动') : ''}
    </footer>
    ${detail ? `<details><summary>逐笔记录</summary><ul>${detail}</ul></details>` : ''}
  </article>`
}

export function recapWindow(g, you) {
  const { recent, impacts, moves, delta } = sinceLastTurn(g, you)
  const latest = recent[0]
  const ownTurn = recent.length === 1 && latest.turn && latest.who === you && !latest.after?.length
  const change = ownTurn ? latest.cash?.[you] : delta
  const headline = ownTurn
    ? '本次' + (labels[latest.kind] || '行动') + ' · ' + posName(latest.pos)
    : moves + ' 次移动 · ' + (impacts.length ? impacts.length + ' 笔与你有关' : '暂未影响你')
  const history = (g.activity || []).slice().reverse()
  const earlier = history.slice(recent.length)
  const pending = g.last && !['roll', 'done'].includes(g.phase)
  const draw = g.drawResult && drawReceipt(g, you)
  const highlight = impacts
    .map((r) =>
      button(
        'recapMap:' + r.id,
        esc(important(g, r, you)) + (r.pos >= 0 ? icon('pin', 15) : ''),
        'rc-impact',
        r.pos < 0 ? 'disabled' : '',
      ),
    )
    .join('')
  const list = (entries) => entries.map((r) => receipt(g, r, you)).join('')
  return [
    '行动明细',
    `<div class="rc-book">
      <section class="rc-summary">
        <div><span>${ownTurn ? '刚刚完成' : '自上次行动后'}</span><strong>${esc(headline)}</strong></div>
        <div><span>你的现金变化</span>${change ? money(change) : '<b>0</b>'}</div>
        <small>${ownTurn ? '含本次移动和落点收支' : '不含你的上次落点收支'}</small>
        ${highlight}
      </section>
      ${draw ? button('ticket', icon('ticket', 15) + draw, 'draw-news') : ''}
      ${pending ? `<p class="rc-wait">${person(g, g.current)} 停在 ${esc(posName(g.last.to))}，正在处理。</p>` : ''}
      ${list(recent)}
      ${earlier.length ? `<details class="rc-older"><summary>更早的行动（${earlier.length}）</summary>${list(earlier)}</details>` : ''}
      ${!history.length ? '<p class="caption">本局的下一次操作完成后会出现在这里。</p>' : ''}
      ${button('tab:logs', '查看完整经营流水' + icon('right', 14), 'rc-ledger')}
    </div>`,
  ]
}
