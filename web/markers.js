// Markers use the same projection as the lots. No DOM labels are baked into
// either renderer, and nothing runs between actions when the map is still.
import { colors, esc, num, pad, S, signed, buildingName, posName } from './ui.js'
import { road, coordinates } from './plan-data.js'
import { xy } from './town.js'

const incomeNames = { salary: '财务中心', attendance: '全勤奖', packet: '红包', inspection: '巡视补贴' }
function incomeEntries(r) {
  const items = []
  for (const e of r.notes || []) {
    if (e.who === r.who && e.delta > 0 && Object.hasOwn(incomeNames, e.source))
      items.push([incomeNames[e.source], signed(e.delta)])
  }
  return items
}

export function landingIncome(r, entries = incomeEntries(r)) {
  return entries.map(item => item.join(' ')).join(' · ')
}

export function markerLabel(g, r, credits = landingIncome(r)) {
  const other = g.players[r.other]?.name || ''
  const fee = num(r.paid || 0)
  const prop = buildingName[r.building] || '住宅'
  switch (r.kind) {
    case 'buy':
      return '新建' + prop + '  −' + fee
    case 'take':
      return '收购' + prop + '  −' + fee
    case 'upgrade':
      return (
        (r.before ? prop + ' ' + r.before + ' → ' : '新建' + prop + ' ') +
        r.level +
        ' 级' +
        (r.paid ? '  −' + fee : ' · 免费')
      )
    case 'rent':
      if (r.parkShares?.length) {
        const share = r.parkShares.reduce((sum, v) => sum + v.amount, 0)
        return '房东 +' + num(r.paid - share) + ' · 公园分成 +' + num(share)
      }
      return r.paid ? '−' + fee + ' → ' + other + '  +' + fee : '本次免付'
    case 'hotel':
      return '强制住店' + (r.stayDays ? ' ' + r.stayDays + ' 天' : '') + (r.paid ? ' · 入住 −' + fee : '')
    case 'gas':
      return r.paid ? '−' + fee + ' → ' + other + '  +' + fee : '本次免付'
    case 'lottery':
      return '已出票  ' + r.picks?.map(pad).join(' · ')
    case 'bail':
      return '保释成功 · 免停留'
    case 'waived':
      return '免租卡生效'
    case 'closed':
      return '暂停营业 · 免租'
    case 'card':
      return r.card === 'reverse' ? (r.who === r.other ? '自己调头' : '让' + other + '调头') : r.text
    case 'supply':
    case 'shop':
      return r.text
    case 'event':
      return r.changes?.length ? r.changes.length + ' 处房产变动' : ''
    default:
      return credits || (r.cash?.[r.who] ? '现金 ' + signed(r.cash[r.who]) : '')
  }
}

let timer, live
export function locatingProperty() {
  return !!live?.manual
}
export function clearMarkers() {
  clearTimeout(timer)
  live?.root.remove()
  live = null
}

function makeLayer(host, ms, label, color, small) {
  clearMarkers()
  const root = document.createElement('div')
  root.className = 'map-feedback'
  root.style.setProperty('--marker', color)
  root.setAttribute('aria-hidden', 'true')
  root.innerHTML = `<svg width="100%" height="100%"><polyline/></svg>
    <div class="map-bubble">${label}${small ? '<small>' + esc(small) + '</small>' : ''}</div>`
  host.append(root)
  live = { root, host, label: root.lastElementChild, marks: new Map(), route: [] }
  timer = setTimeout(clearMarkers, ms)
}

function ring(pos, lot, color, active, change = '') {
  if (!road[pos]) return
  const site = lot && road[pos].plot
  const place = site ? xy(site.x, site.y) : coordinates(pos)
  const key = site ? 'lot' + site.id : 'road' + pos
  if (live.marks.has(key)) return
  const node = document.createElement('i')
  node.className = 'map-beacon' + (active ? ' prime' : '')
  node.style.setProperty('--marker', color)
  node.textContent = change
  live.root.append(node)
  live.marks.set(key, { node, point: place, big: !!site?.big })
}
export function showTitle(host, g, pos) {
  const lot = road[pos]?.plot
  if (!lot || !host?.isConnected || S.report || document.hidden || S.tab !== 'map') return
  const b = g.plots[lot.id]
  const color = colors[b.owner] || '#087d61'
  const owner = b.owner < 0 ? '当前待售' : '现属 ' + g.players[b.owner].name + ' · ' + b.level + ' 级'
  makeLayer(host, 5300, '<b>' + esc(posName(pos)) + '</b>', color, owner)
  live.manual = true
  live.root.classList.add('property-focus')
  live.target = xy(lot.x, lot.y)
  live.height = Math.min(210, 78 + b.level * 24)
  ring(pos, true, color, true)
}
export function showResult(host, g, r, manual) {
  if (live?.manual && !manual) return
  if (!host?.isConnected || S.report || document.hidden || S.tab !== 'map') return
  const entries = incomeEntries(r)
  const credits = landingIncome(r, entries)
  const text = markerLabel(g, r, credits) || credits
  if (!manual && !text) return
  const roadOnly = r.kind === 'card' && ['reverse', 'meet', 'pit', 'steal', 'clean'].includes(r.card)
  const pos = r.pos
  if (pos == null || pos < 0 || pos > 129) return
  const changed = r.changes?.[0]?.pos
  const at = r.kind === 'event' && road[changed] ? changed : pos
  const lot = !roadOnly && road[at]?.plot
  const color = colors[r.who]
  const who = g.players[r.who].name
  const linked = r.street ? '同街租金 +' + r.street + '%' : ''
  const park = r.park ? '公园 +' + r.park + '%' : ''
  // Keep each amount next to its source, even on narrow screens.
  const grouped = entries.length > 1
  const extras = [!grouped && credits !== text ? credits : '', linked, park].filter(Boolean).join(' · ')
  const title = grouped && text === credits ? '到账 ' + entries.length + ' 笔' : text || posName(pos)
  let label = `<b>${esc(who)}</b> ${esc(title)}`
  if (grouped) {
    const rows = entries.map(([name, amount]) => `<span>${esc(name)}</span><strong>${esc(amount)}</strong>`).join('')
    label += `<div class="map-receipts">${rows}</div>`
  }
  makeLayer(host, manual ? 5300 : grouped ? 4000 : 3200, label, color, extras)
  const focus = lot ? xy(lot.x, lot.y) : coordinates(at)
  live.target = focus
  live.height = lot ? Math.min(210, 78 + (g.plots[lot.id]?.level || 0) * 24) : 95
  const owner = g.plots[lot?.id]?.owner
  for (const c of r.changes || []) {
    const delta = c.level - c.before
    ring(c.pos, true, delta < 0 ? '#b85137' : colors[c.owner] || color, true, delta ? signed(delta) : '')
  }
  ring(at, !roadOnly, colors[owner] || color, true)
  for (const i of r.linked || []) ring(i, true, colors[g.plots[i]?.owner] || color, false)
  return true
}
export function showRoute(host, g, route, who, kind) {
  if (!host?.isConnected || S.report || S.tab !== 'map' || !route?.length) return
  const station = route.at(-1)
  const shop = kind === 'shop'
  makeLayer(
    host,
    7000,
    `${shop ? '道具商店' : '彩票站'} · ${route.length} 格`,
    '#ab5038',
    shop ? '停在这里领 3 点并购买道具' : '停在这里选 1–3 注',
  )
  live.target = coordinates(station)
  live.height = 45
  live.route = [g.players[who].pos, ...route].map(coordinates)
  ring(station, false, '#ab5038', true)
}
// A drop refresh can coincide with a turn receipt. Keep the two overlays independent.
let drops, dropTimer
export function highlightDrops(host, cells = []) {
  clearTimeout(dropTimer)
  drops?.root.remove()
  drops = null
  if (!cells.length || !host?.isConnected || S.report || S.tab !== 'map' || document.hidden) return
  const root = document.createElement('div')
  root.className = 'map-feedback drop-locations'
  root.setAttribute('aria-hidden', 'true')
  const pins = cells.map(({ pos, kind }) => {
    const node = document.createElement('i')
    node.className = 'map-beacon'
    node.dataset.drop = kind
    node.style.setProperty('--marker', kind === 'cash' ? '#e34232' : '#d98416')
    root.append(node)
    return { node, point: coordinates(pos) }
  })
  host.append(root)
  drops = { root, pins }
  dropTimer = setTimeout(() => highlightDrops(), 2850)
}
// Movement notices sit at the bottom on phones and at the top on desktop.
// In particular a receipt above a phone notice already has enough space.
export function fitBubble(left, top, half, height, w, h, x, box) {
  if (!box.width || top <= box.top - 6 || top - height >= box.bottom + 6 ||
      left - half >= box.right + 6 || left + half <= box.left - 6) return [left, top]
  const right = box.right + 6, edge = box.left - 6
  if (x > right + 10 && right + 2 * half + 6 <= w) return [right + half, top]
  if (x < edge - 10 && edge > 2 * half + 6) return [edge - half, top]
  const above = box.top - 6, below = box.bottom + height + 6
  if (above >= height + 7 && (below > h - 10 || top - above < below - top)) return [left, above]
  return [left, Math.min(h - 10, below)]
}

export function positionMarkers(project, scale) {
  if (!live && !drops) return
  if (live && !live.host.isConnected) clearMarkers()
  const tilt = Math.max(
    0.44,
    Math.min(1, Math.abs(project(xy(1, 2))[1] - project(xy(1, 1))[1]) / (80 * scale)),
  )
  function place({ node, point, big }) {
    const [x, y] = project(point, 5)
    const d = Math.max(19, scale * (big ? 164 : 78))
    Object.assign(node.style, { left: x + 'px', top: y + 'px', width: d + 'px', height: d * tilt + 'px' })
  }
  drops?.pins.forEach(place)
  if (!live) return
  const { host, label, route, marks, root } = live
  if (route.length)
    root.querySelector('polyline').setAttribute('points', route.map((p) => project(p).join(',')).join(' '))
  marks.forEach(place)
  const [x, y] = project(live.target, live.height)
  const w = host.clientWidth,
    h = host.clientHeight
  const [u, v] = project(live.target)
  label.hidden = u < -6 || v < -6 || u > w + 6 || v > h + 6
  if (label.hidden) return
  // The first purchase is right beside the minimap. Shift the label, but
  // keep the pointer aimed at the projected building, even while zooming.
  const half = label.offsetWidth / 2,
    height = label.offsetHeight
  let left = Math.max(half + 6, Math.min(w - half - 6, x))
  let top = Math.max(height + 7, Math.min(h - 10, y - 8))
  const canvas = host.getBoundingClientRect()
  for (const el of host.querySelectorAll('.map-nav, .orbit-tools, #move-notice:not([hidden])')) {
    const box = el.getBoundingClientRect()
    const local = {
      width: box.width,
      left: box.left - canvas.left,
      right: box.right - canvas.left,
      top: box.top - canvas.top,
      bottom: box.bottom - canvas.top,
    }
    ;[left, top] = fitBubble(left, top, half, height, w, h, x, local)
  }
  label.style.left = left + 'px'
  label.style.top = top + 'px'
  label.style.setProperty('--tip', Math.max(10, Math.min(2 * half - 10, x - left + half)) + 'px')
  label.classList.toggle('below', top > v)
}
