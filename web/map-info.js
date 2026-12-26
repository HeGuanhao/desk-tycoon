import { facilityOutput, fuelRange } from './tariffs.js'
import { at, num, roadNote, colors } from './ui.js'
import { tiers, structure } from './architecture.js'
import { road } from './plan-data.js'
import { xy } from './town.js'

// Property quotes always come from the authoritative board. A hovered
// footprint is only a sketch, and never issues a command to the room.
export function mapHint(pos, parcel, g, cat, who = 0) {
  const barrier = g?.plots?.[pos] ?? g?.returnRoad?.[pos]
  const placement = barrier?.meeting
    ? (g.players[barrier.meetingBy ?? barrier.owner]?.name || '放置人') + ' 可通过 · 其他人经过即停'
    : barrier?.hazard
      ? roadNote(barrier.hazard, g)
      : ''
  if (pos >= 120) {
    const hospital = pos < 125,
      step = pos % 5
    return {
      name: (hospital ? '中心医院' : '园区监狱') + (step ? ' · 回程支路' : ''),
      detail:
        placement || (step ? '单向通行，剩余 ' + (5 - step) + ' 步并入主路' : '停留 3 天，期间暂停收租'),
      foot: step ? '出口 · 第 ' + (hospital ? '026' : '105') + ' 格' : '自动休息 · 离开后走 5 步回主路',
    }
  }
  const tile = cat.sites[pos],
    plot = g.plots[pos]
  if (!parcel && (plot.meeting || plot.hazard)) {
    return {
      name: tile.name,
      detail: plot.meeting ? '路障 · ' + placement : placement,
      foot: '第 ' + (pos + 1) + ' 格',
    }
  }
  if (!tile.price) return { name: tile.name, detail: tile.note, foot: '第 ' + (pos + 1) + ' 格' }
  const id = tile.anchor,
    site = cat.sites[id],
    b = g.plots[id],
    big = site.kind === 'large'
  const owner = b.owner >= 0 ? g.players[b.owner].name : ''
  const name = site.name + ' · ' + (big ? '大地 3 格' : '小地')
  const p = road[id].plot
  if (!owner || !b.level) {
    const price = b.asking || site.price
    const count = site.street
      ? cat.sites.filter((c, i) => c.street === site.street && g.plots[i].owner === who).length
      : 0
    const extra = [
      price > site.price ? '地价 +30%' : '',

      b.parkBonus ? '公园 +' + b.parkBonus + '%' : '',

      count ? '买入可享同街 +' + count * 20 + '%' : '',
    ].filter(Boolean)
    return {
      name,
      detail: '购地 ' + num(price) + (big ? '　可建四类项目' : '　参考租金 ' + num(b.rent)),
      foot: big ? '可建宾馆、公园、加油站、研究中心' : extra.join(' · ') || '建成后从 1 级住宅开始',
      preview: { id, owner: who, type: big ? '宾馆' : '住宅' },
    }
  }
  const tags = [
    tiers[p.type]?.[b.level - 1],

    b.parkBonus ? '公园 +' + b.parkBonus + '%' : '',

    b.bonus ? '同街 +' + b.bonus + '%' : '',
    b.due ? '第 ' + b.due + ' 期末待拆' : '',
    b.parkFee ? '分给公园 ' + num(b.parkFee) : '',
    g.players[b.owner].wait && !['park', 'lab'].includes(b.building) ? '暂停收租' : '',
  ]
  if (b.building === 'gas' || b.building === 'lab')
    tags.push('每 10 期送' + facilityOutput(b.building, b.level))
  if (b.building === 'house' && b.rent === cat.rentCaps?.[b.level]) tags.push('本级租金已封顶')
  if (b.building === 'hotel') tags.push('转盘住 1–3 天，逐日付款')
  if (b.building === 'park')
    tags.push((cat.neighbors?.[id]?.join('、') || '邻街') + ' +' + cat.parkRate * b.level + '%')
  return {
    name,
    detail:
      owner +
      ' · ' +
      at(site, b) +
      (b.building === 'park' || b.building === 'lab'
        ? '　落脚无效果'
        : b.building === 'gas'
          ? '　油费 ' + fuelRange(cat, b.rent)
          : (b.building === 'hotel' ? '　每天 ' : '　租金 ') + num(b.rent)),
    foot: tags.filter(Boolean).join(' · '),
  }
}

export function preview({ id, owner, type }) {
  const p = road[id].plot
  const [x, y] = xy(p.x, p.y),
    [ox, oy] = xy(0, 0)
  return `<g transform="translate(${x - ox} ${y - oy})"><g class="preview-building">${structure(type, 1, colors[owner])}</g></g>`
}

export function lotChanges(before, current, changed = []) {
  if (!before) return []
  const changes = []
  for (const p of current) {
    const prev = before.get(p.id)
    if (!prev) continue
    if (!p.level && prev.level && changed?.some((c) => c.pos === p.id && c.demolished))
      changes.push({ id: p.id, effect: 'demolished' })
    else if (p.level !== prev.level)
      changes.push({ id: p.id, effect: p.level > prev.level ? 'built' : 'damaged' })
    else if (p.owner !== prev.owner) changes.push({ id: p.id, effect: 'transferred' })
  }
  return changes
}
// Prefer the area above the hovered slot. At the edge of the viewport
// or near players and map controls, use the least obstructed side instead.
export function placeTooltip(anchor, size, frame, obstacles) {
  const gap = 12
  const centerX = (anchor.left + anchor.right - size.width) / 2
  const centerY = (anchor.top + anchor.bottom - size.height) / 2
  const choices = [
    [centerX, anchor.top - gap - size.height],
    [centerX, anchor.bottom + gap],
    [anchor.right + gap, centerY],
    [anchor.left - gap - size.width, centerY],
  ]
  let result,
    best = Infinity
  for (const [x, y] of choices) {
    const left = Math.max(frame.left + 8, Math.min(x, frame.right - size.width - 8))
    const top = Math.max(frame.top + 6, Math.min(y, frame.bottom - size.height - 6))
    const intersection = (box) =>
      Math.max(0, Math.min(left + size.width, box.right) - Math.max(left, box.left)) *
      Math.max(0, Math.min(top + size.height, box.bottom) - Math.max(top, box.top))
    const score =
      intersection(anchor) * 10 +
      obstacles.reduce((s, o) => s + intersection(o), 0) +
      0.5 * (Math.abs(left - x) + Math.abs(top - y))
    if (score < best) {
      result = [left - frame.left, top - frame.top]
      best = score
    }
    if (!best) break
  }
  return result
}
