import { S, game, mine, button, esc, netFee, icon, posName, colors } from './ui.js'
import { fuelRange } from './tariffs.js'
import { miniature } from './symbols.js'
import { portrait } from './people.js'
import { itemArt } from './item-art.js'

export const waitLabelFor = (p) =>
  p.wait
    ? (p.status === 'jail' ? '服刑' : '住院') + ' ' + p.wait + ' 天'
    : p.stay
      ? '住店 · 停 ' + p.stay.left + ' 次'
      : ''
export const visitSummary = (g, v) =>
  `${esc(g.players[v.who].name)} · ${v.kind === 'gas' ? v.roll + ' 点 · 加油费' : '入住 ' + v.roll + ' 天'} · ${v.waived ? '入住免租' : netFee(v.paid)}`
export function estateRate(b) {
  if (b.level > 0) {
    if (b.building === 'hotel') return netFee(b.rent) + ' / 天'
    if (b.building === 'park') return '无费用 · 邻街 +' + S.cat.parkRate * b.level + '%'
    if (b.building === 'lab') return '免费 · 每 10 期产 ' + b.level + ' 道具点'
    if (b.building === 'gas') return fuelRange(S.cat, b.rent)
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
export function bailWindow() {
  const g = game()
  if (!mine() || g.phase !== 'bail') return ['保释卡', '当前没有待确认的停留。']
  return ['保释卡可用', bailPrompt(g)]
}

// The receipt already lists the first night. Quote only the additional
// amount to be paid now, including the fee even if all nights were waived.
function bailPrompt(g, receipt = false) {
  const { kind, days, fee, rent, passes, total, atStart } = g.bail
  const hotel = kind === 'hotel'
  const label = { hospital: '住院', jail: '入狱', hotel: '入住宾馆' }[kind]
  const cash = g.players[g.current].cash
  const line = (name, text) => '<div><span>' + name + '</span><strong>' + text + '</strong></div>'
  const detail = hotel
    ? '免去本次停留。'
    : '已转移至' + (kind === 'hospital' ? '中心医院' : '园区监狱') + '，' +
      (atStart ? '保释后本回合可掷骰' : '保释后下次行动可掷骰') + '，沿支路走 5 格回到主路。'
  return `<section class="bail-choice" aria-label="保释卡使用确认">
    <header>${itemArt('bail')}<div><b>${receipt ? '保释卡可用' : label} · 可免停 ${days} 天</b>
      <p>${detail}</p></div></header>
    <div class="bail-bill">
      ${hotel && !receipt ? line('入住房费', g.visit.waived ? '已用免租卡抵扣' : '已付 ' + netFee(g.visit.paid)) : ''}
      ${hotel && (rent || passes) > 0 ? line('剩余 ' + (days - 1) + ' 天房费' + (passes ? '（免租卡抵 ' + passes + ' 天）' : ''), netFee(rent)) : ''}
      ${line('保释金', netFee(fee))}
      ${line('本次合计', netFee(total))}
    </div>
    <p class="bail-balance${cash < total ? ' short' : ''}" role="status">${cash < total
      ? '现金还差 ' + netFee(total - cash) + '，本次无法保释，卡片会保留。'
      : '用 1 张保释卡，支付后还剩 ' + netFee(cash - total) + ' 现金。'}</p>
    <div class="bail-actions">
      ${button('bailUse', '保释 · 支付 ' + netFee(total), 'primary', cash < total ? 'disabled' : '')}
      ${button('bailKeep', '留卡 · 停 ' + days + ' 天', 'outline')}
    </div>
  </section>`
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
      ? `转到 ${roll} 点 · ${v.step ? '加油后正常通行' : '历史油费'}`
      : `强制入住 ${roll} 天 · 停 ${roll} 次行动`
    : gas
      ? '转动加油转盘'
      : '转动入住转盘'
  const owing = done && g.phase === 'debt' && v.serial === g.serial && ['gas', 'hotel'].includes(g.debt?.kind)
  const bail = done && !gas && g.phase === 'bail' && mine() && g.bail?.kind === 'hotel' && v.serial === g.serial
  const note = owing ? '现金不足，请选择房产变卖后完成本次支付。' : done
    ? gas
      ? v.step
        ? '不限制交通工具，也不额外停留。'
        : '该笔按当时的油价结算。'
      : roll === 1
        ? '本次房费已结清。下次轮到你会自动停留一次，再下一次才能掷骰。'
        : `房费已一次结清，接下来自动停留 ${roll} 天。`
    : gas
      ? `基础油费加转盘每点 ${netFee(S.cat.fuelStep)}，共 ${fuelRange(S.cat, price)}。不影响下次行动。`
      : '等概率入住 1–3 天。入住时一次结清全部房费，自动休息对应天数。每张免租卡抵一天。' +
        (S.room?.hand?.includes('bail') ? '你有保释卡，转盘结束后可付 5 万免停留，房费另计。' : '')
  const amount = owing ? `<strong>${netFee(g.debt.amount)}</strong>待支付` : done
    ? `<strong>${v.waived ? '免租卡抵扣' : netFee(v.paid)}</strong>${gas ? '本次油费' : '入住实付'}`
    : `<strong>${netFee(price)}</strong>${gas ? '基础油费' : '每日房费'}`
  return [
    title + (done ? ' · 结算单' : gas ? ' · 加油结算' : ' · 办理入住'),
    `<section class="service-visit ${done ? 'service-complete' : ''}">
  <div class="service-place">${!done ? miniature('large', b) : icon(gas ? 'car' : 'landmark', 26)}
  <span><b>${posName(anchor)} · ${title}</b><small>${esc(owner.name)} 经营　·　${esc(p.name)} 到访</small></span><div>${amount}</div></div>
  <div class="service-spin">${wheel(roll, gas ? 6 : 3)}</div>
  ${bail ? bailPrompt(g, true) : `<div class="service-copy" role="status"><h3>${lead}</h3><p>${note}</p>
    ${done && gas && v.step ? `<div class="service-calc">${netFee(price)} + ${roll} × ${netFee(v.step)}　·　应付 ${netFee(price + roll * v.step)}</div>` : done ? `<div class="service-calc">${netFee(price)} × ${roll} ${gas ? '点' : '天'}　·　${gas ? '合计' : '原价合计'} ${netFee(price * roll)}</div>` : ''}
  </div>
  ${button(owing ? 'debt' : done ? (g.phase === 'done' ? 'results' : 'dismiss') : 'spinNow', owing ? '选择房产抵债' : done ? (g.phase === 'done' ? '查看最终结算' : '知道了') : '转动转盘', 'primary visit-cta')}`}
 </section>`,
  ]
}

// Identical eligibility for clicking the board and the optional overview.
export function eventLots(g, sites) {
  if (g.phase !== 'target' || !['park', 'convert'].includes(g.choice)) return []
  return g.plots.flatMap((b, pos) => {
    const s = sites[pos]
    if (s?.kind !== 'large' || s.anchor !== pos || b.owner < 0 || b.owner === g.current || !b.level) return []
    if (g.choice === 'park' ? b.building === 'park' : b.due) return []
    return [{ pos, arg: pos }]
  })
}
const chooseEstate = (selected) => button('aim:eventLot',
  icon('map', 16) + (selected == null ? '在地图上选择大地' : '回到地图重新选择'), 'aim-launch outline')

export function eventWindow(selected) {
  const g = game()
  if (!mine() || g.phase !== 'target') return ['随机事件', '该事件已处理。']
  if (g.choice === 'convert') return conversionWindow(g, selected)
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
    rows.push(chooseEstate(selected))
    eventLots(g, S.cat.sites).forEach(({ pos: i }) => {
      if (selected != null && selected !== i) return
      const b = g.plots[i], s = S.cat.sites[i]
      rows.push(
        row(
          i,
          b.owner,
          miniature('large', b),
          `${esc(g.players[b.owner].name)} · ${s.name} · ${b.level} 级`,
          `改为公园 · ${neighbors(i)} 租金 +${S.cat.parkRate * b.level}%`,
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

export function conversionWindow(g, selected) {
  const rows = [chooseEstate(selected)]
  eventLots(g, S.cat.sites).forEach(({ pos: i }) => {
    if (selected != null && selected !== i) return
    const b = g.plots[i], site = S.cat.sites[i]
    const label = S.cat.buildings.find((x) => x.id === b.building)?.name || '大地建筑'
    const choices = S.cat.buildings
      .map((target, j) => {
        if (target.id === b.building) return ''
        const next = {
          ...b,
          building: target.id,
          rent:
            target.id === 'hotel'
              ? S.cat.hotelRates[b.level]
              : target.id === 'gas'
                ? S.cat.fuelRates[b.level]
                : 0,
        }
        const arg = j * S.cat.sites.length + i
        return button(
          'accept:' + arg,
          miniature('large', next) +
            '<span><b>改为' +
            target.name +
            '</b><small>' +
            (target.id === 'park' ? '临街加租 +' + S.cat.parkRate * b.level + '%' : estateRate(next)) +
            '</small></span>',
          'outline',
        )
      })
      .join('')
    rows.push(
      `<section class="convert-lot" style="--owner:${colors[b.owner]}"><div>${portrait(b.owner, 25)}<b>${esc(g.players[b.owner].name)}</b> · ${esc(site.name)} · ${label} ${b.level} 级</div><div>${choices}</div></section>`,
    )
  })
  return [
    '机器人改建队',
    `<div class="event-choice"><h3>改建对手的大地</h3><p>点选新用途，立即改建。产权和等级保留，原宾馆住客提前退房。防拆盾可抵挡这次改建。</p>${rows.join('')}</div>`,
  ]
}

export function stayPanel(g, who) {
  if (g.phase === 'done') return ''
  const p = g.players[who]
  if (p.out || p.wait) return ''
  const s = p.stay
  if (s) {
    const days = Array.from(
      { length: s.days },
      (_, i) => `<i class="${i < s.days - s.left ? 'spent' : ''}"></i>`,
    ).join('')
    return `<section class="stay-panel" role="status">${icon('landmark', 20)}<div><strong>${esc(posName(s.anchor))} · 强制住店</strong>
    <small>还需停 ${s.left} 次行动 · ${g.debt?.kind === 'hotel' && g.current === who ? '待结清房费' : !s.prepaid && s.left > 1 ? '下次房费 ' + netFee(s.rate) : '房费已结清'}</small><span>${days}</span></div>${button('recap', '明细', 'green')}</section>`
  }
  // A one-day stay can be consumed inside a single server update. Keep its
  // receipt visible until the player next acts, including across reloads.
  for (const entry of [...(g.activity || [])].reverse()) {
    const step = entry.staySteps?.findLast((x) => x.who === who)
    if (step) {
      if (step.early || step.day !== step.days) break
      return `<section class="stay-panel finished" role="status">${icon('landmark', 18)}<div><strong>住满 ${step.days} 天 · 已跳过 ${step.days} 次行动</strong><small>${g.current === who ? '已退房，本次可正常行动' : '房费已结清，下次可正常行动'}</small></div>${button('recap', '明细', 'green')}</section>`
    }
    if (entry.who === who && entry.turn) break
  }
  return ''
}
