import { S, game, mine, button, esc, netFee, icon, posName, colors } from './ui.js'
import { miniature } from './symbols.js'
import { portrait } from './people.js'

export const waitLabelFor = (p) =>
  p.wait
    ? (p.status === 'jail' ? '服刑' : '住院') + ' ' + p.wait + ' 天'
    : p.stay
      ? '住店 ' + p.stay.left + ' 天'
      : ''
export const visitSummary = (g, v) =>
  `${esc(g.players[v.who].name)} · ${v.kind === 'gas' ? v.roll + ' 点，载具停用 ' + v.roll + ' 天' : '入住 ' + v.roll + ' 天'} · ${v.waived ? '首日免租' : netFee(v.paid)}`
export function estateRate(b) {
  if (b.level > 0) {
    if (b.building === 'hotel') return netFee(b.rent) + ' / 天'
    if (b.building === 'park') return '免费 · 邻街 +' + S.cat.parkRate * b.level + '%'
    if (b.building === 'gas') return netFee(b.rent) + ' / 点'
  }
  return netFee(b.rent)
}
export function neighbors(anchor) {
  return S.cat.neighbors?.[anchor]?.join('、') || ''
}

// The pointer is fixed at twelve o'clock. The room supplies the result,
// the wheel only animates its way to the correct sector.
export function wheelAngle(roll, sectors) {
  return roll ? 1080 - ((roll - 1) * 360) / sectors : 0
}
function wheel(roll, count) {
  const fields =
    count === 3
      ? ['#1b806a', '#f7d9a0', '#42679c']
      : ['#177962', '#f5d294', '#516ea0', '#278c82', '#f1c57d', '#3d6192']
  const step = 360 / count
  const dx = 92 * Math.sin(Math.PI / count),
    y = 108 - 92 * Math.cos(Math.PI / count)
  const slice = (n) => `<g transform="rotate(${n * step} 108 108)">
  <path d="M108 108L${108 - dx} ${y}A92 92 0 0 1 ${108 + dx} ${y}Z" fill="${fields[n]}" stroke="#f9faf6" stroke-width="2"/>
  <text x="108" y="54" fill="${n % 3 === 1 ? '#5f401e' : 'white'}" font-size="${count === 3 ? 26 : 22}" text-anchor="middle" font-weight="700">${n + 1}<tspan dx="2" font-size="12">${count === 3 ? '天' : '点'}</tspan></text>
 </g>`
  const pegs = Array.from(
    { length: 24 },
    (_, i) => `<circle transform="rotate(${i * 15} 108 108)" cx="108" cy="10" r="2.1" fill="#f5e9c7"/>`,
  ).join('')
  return `<svg aria-hidden="true" class="visit-wheel" data-sectors="${count}" viewBox="0 -5 216 221">
 <circle cx="108" cy="108" r="103" fill="#204d48"/><circle cx="108" cy="108" r="94" fill="#fffdf5"/>
 <g class="wheel-face" style="--angle:${wheelAngle(roll, count)}deg">${pegs}${fields.map((_, i) => slice(i)).join('')}</g>
 <circle cx="108" cy="108" r="20" fill="#183c36" stroke="#fff9e4" stroke-width="4"/>
 ${count === 3 ? '<path d="M97 107L108 99L119 107V118H111V110H105V118H97Z" fill="#fae5b8"/>' : '<path d="M98 116h16v2H98zm2-17h12v17h-12zm14 4 3 3v8q0 3-3 0v-4h-2m2-7-1-2" fill="#fae5b8" stroke="#fae5b8" stroke-width="1.7" stroke-linejoin="round"/><rect x="102" y="101" width="8" height="6" rx="1" fill="#173e3a"/>'}
 <path d="M97 4Q97 0 101 0H115Q119 0 119 4L108 23Z" fill="#cb622d" stroke="#fffdf4" stroke-width="2"/>
 </svg>`
}
export function visitWindow(done = false) {
  const g = game(),
    v = done ? S.spinReceipt || g.visit : null
  if (done ? !v : !mine() || g.phase !== 'spin') return ['到站结算', '当前没有待结算的费用。']
  const id = v?.who ?? g.current,
    p = g.players[id],
    anchor = v?.anchor ?? S.cat.sites[p.pos].anchor
  const b = g.plots[anchor],
    gas = (v?.kind || b.building) === 'gas'
  const owner = g.players[v?.owner ?? b.owner],
    price = v?.rate ?? b.rent
  const roll = v?.roll
  const title = gas ? '加油站' : '宾馆'
  const lead = done
    ? gas
      ? `${roll} 点 · 载具停用 ${roll} 天`
      : `入住 ${roll} 天`
    : gas
      ? '转动加油转盘'
      : '转动入住转盘'
  const note = done
    ? gas
      ? '不占用下次行动，仍可步行或使用其他道具。'
      : roll === 1
        ? '下次行动休息一天，之后正常出发。'
        : `下一次行动开始逐日扣款，还需支付 ${roll - 1} 天房费。期间不必手动确认。`
    : gas
      ? '转到几点，就付几倍油费，同时停用自行车和汽车同等天数。经过免费，停下加油不耽误下次行动。'
      : '等概率入住 1–3 天。首日房费立即结算，之后每天扣一次，自动休息对应天数。每张免租卡抵一天。'
  const amount = done
    ? `<strong>${v.waived ? '免租卡抵扣' : netFee(v.paid)}</strong>${gas ? '本次油费' : '首日实付'}`
    : `<strong>${netFee(price)}</strong>${gas ? '每点油费' : '每日房费'}`
  return [
    title + (done ? ' · 结算单' : gas ? ' · 加油结算' : ' · 办理入住'),
    `<section class="service-visit ${done ? 'service-complete' : ''}">
  <div class="service-place">${!done ? miniature('large', b) : icon(gas ? 'car' : 'landmark', 26)}
  <span><b>${posName(anchor)} · ${title}</b><small>${esc(owner.name)} 经营　·　${esc(p.name)} 到访</small></span><div>${amount}</div></div>
  <div class="service-spin">${wheel(roll, gas ? 6 : 3)}</div>
  <div class="service-copy" role="status"><h3>${lead}</h3><p>${note}</p>
    ${done ? `<div class="service-calc">${netFee(price)} × ${roll} ${gas ? '点' : '天'}　·　${gas ? '合计' : '原价合计'} ${netFee(price * roll)}</div>` : ''}
  </div>
  ${button(done ? (g.phase === 'done' ? 'results' : 'dismiss') : 'spinNow', done ? (g.phase === 'done' ? '查看最终结算' : '知道了') : '转动转盘', 'primary visit-cta')}
 </section>`,
  ]
}

export function eventWindow() {
  const g = game()
  if (!mine() || g.phase !== 'target') return ['随机事件', '该事件已处理。']
  const park = g.choice === 'park',
    jail = g.choice === 'jail'
  const title = park ? '公园改造' : jail ? '专项稽查' : '临时体检'
  const lead = park ? '选一处对手的大地改为公园' : '选择一名对手' + (jail ? '入狱' : '住院')
  const note = park
    ? '保留产权和等级。公园不收费，两侧相邻街区所有住宅均可加租。'
    : '暂停 3 天，已有停留最多补至 3 天。对方的免处罚卡可自动抵消。'
  const rows = []
  const row = (i, id, image, label, desc) =>
    button(
      'accept:' + i,
      `${image}<span><b>${label}</b><small>${desc}</small></span>${icon('right', 16)}`,
      'outline event-pick',
      `style="--owner:${colors[id]}"`,
    )
  if (park) {
    g.plots.forEach((b, i) => {
      const s = S.cat.sites[i]
      if (
        s.anchor !== i ||
        s.kind !== 'large' ||
        b.owner === g.current ||
        b.owner < 0 ||
        !b.level ||
        b.building === 'park'
      )
        return
      rows.push(
        row(
          i,
          b.owner,
          miniature('large', b),
          `${esc(g.players[b.owner].name)} · ${s.name} · ${b.level} 级`,
          `${neighbors(i)} 租金 +${S.cat.parkRate * b.level}%`,
        ),
      )
    })
  } else {
    g.players.forEach((p, i) => {
      if (i === g.current || p.out) return
      rows.push(
        row(
          i,
          i,
          portrait(i),
          esc(p.name),
          `${waitLabelFor(p) || posName(p.pos)}　·　总资产 ${netFee(p.worth)}`,
        ),
      )
    })
  }
  return [
    '随机事件 · ' + title,
    `<section class="event-choice"><h3>${lead}</h3><p>${note}</p>${rows.join('')}</section>`,
  ]
}
