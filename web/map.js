import { S, $, $$, esc, icon, ib, button, game, mine, rollable, colors, isSmallScreen } from './ui.js'
import { W, H, pt, xy } from './town.js'
import {
  road,
  turns,
  sites,
  symbolName,
  updatePlan,
  coordinates,
  nextStop,
  miniPlayers,
} from './plan-data.js'
import { graphics, streetIcon } from './avenues.js'
import { branches } from './facilities.js'
import { actor, portrait } from './people.js'

let map, scene, mini, view, observer
let scale = 1,
  fx = 0,
  fy = 0,
  magnify = 1,
  camera = null
let drag = null,
  slid = false,
  contacts = new Map(),
  pinch = null
let signature = '',
  lastSerial = 0,
  animation,
  openSite
const ring = (x, y, r, c, w, attrs = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.69}" stroke="${c}" stroke-width="${w}" fill="none" ${attrs}/>`
const legend = (id) =>
  `<span><svg width="21" height="21" viewBox="-32 -32 64 64">${streetIcon(id)}</svg>${symbolName[id]}</span>`
function start() {
  const track = branches
    .filter((b) => S.rules[b.type])
    .map(
      (b) =>
        `<path d="M${[b.center, ...b.steps].map(pt).join('L')}" stroke="${b.color}" fill="none" stroke-width="26" opacity=".75"/>`,
    )
    .join('')
  $('#grid').innerHTML = `<div class="plan-canvas" aria-label="园区平面图，可拖动和缩放">
    <svg id="city" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
       <g id="design"></g><g id="guides" pointer-events="none"></g><g id="plan-team"></g>
    </svg>
    <div class="map-nav concept-nav">
      <svg id="mini" viewBox="-100 -65 2664 1620" aria-label="小地图，点按定位">
        ${track}<path d="M${turns.map(pt).join('L')}Z" stroke="#c3d0ca" stroke-width="42" fill="#f1f6f3" stroke-linejoin="round"/>
        <rect id="viewbox" fill="#1a8a66" fill-opacity=".035" stroke="#198a69" stroke-width="18" rx="44"/>
        <g id="mini-team"></g>
      </svg>
      <div>${ib('out', 'minus', '缩小', 14)}<span class="scale">100%</span>${ib('in', 'plus', '放大', 14)}
      <i></i>${ib('locate', 'pin', '定位到我', 15)}${ib('reset', 'focus', '重置视角（0）', 15)}</div>
    </div>
    <div class="legend-card" data-a="roadInfo">
      <div class="legend-title">路面图例 <span>120 格 · 14 个街区</span></div>
      <div class="legend-items">${['chance', ...(S.rules.lottery ? ['lottery'] : []), 'shop', 'gift', 'turn'].map(legend).join('')}</div>
    </div>
    <div class="zoom-help">${button('reset', icon('focus', 15) + '重置视角', 'reset-label')}</div>
  </div>`
  map = $('.plan-canvas')
  scene = $('#city')
  mini = $('#mini')
  view = $('#viewbox')
  signature = ''
  lastSerial = game().serial || 0
  fx = camera?.fx || 0
  fy = camera?.fy || 0
  magnify = S.zoom / 100
  bind()
  observer?.disconnect()
  observer = new ResizeObserver(update)
  observer.observe(map)
  update()
}
function figures(g, who = -1, location, transport) {
  const positions = g.players.map((p, i) => (p.out ? -1 : i === who ? location : p.pos))
  const pieces = []
  for (const pos of new Set(positions)) {
    if (pos < 0) continue
    const [x, y] = coordinates(pos),
      list = positions.flatMap((v, i) => (v === pos ? [i] : []))
    const crowded =
      list.length > 1 ||
      positions.some((other) => {
        if (other < 0 || other === pos) return false
        const [u, v] = coordinates(other)
        return Math.abs(u - x) < 133 && Math.abs(v - y) < 131
      })
    for (const [k, i] of list.entries()) {
      const c = colors[i],
        p = g.players[i],
        main = g.current === i && g.phase !== 'done',
        you = i === S.room?.you
      const name = esc([...p.name].slice(0, 5).join(''))
      const width = Math.max(69, 23 * Math.min(5, [...p.name].length) + (you ? 65 : 27))
      const offset = k - (list.length - 1) / 2
      const column = pos < 120 && road[pos]?.sy !== 0
      const px = x + (column ? 25 : 53) * offset,
        py = y + (column ? 59 : 9) * offset + (pos === 0 ? 4 : 0)
      const top = (pos > 0 && pos < 30) || pos >= 120
      const m = i === who ? transport : you && rollable() ? S.modeTravel : 'walk'
      const bg = main && mine() ? '#fffbe4' : '#ffffff'
      const dir = road[pos]?.sx || 1
      const nameplate = `<g transform="translate(${px} ${py + (top ? -121 : 45)})">
        <rect x="${-width / 2}" y="-16" width="${width}" height="33" rx="9" fill="${c}" stroke="${bg}" stroke-width="2.7"/>
        <text y="8" text-anchor="middle" fill="white" font-size="21" font-weight="600">${name}${you ? ' · 我' : ''}</text>
      </g>`
      const glyph = actor(i, px, py + 11, m, dir * (p.detour ? -1 : 1) < 0)
      const content = `<g class="map-person" data-person="${i}"><title>${esc(p.name)} · ${pos >= 120 ? '回程支路' : '第 ' + (pos + 1) + ' 格'}</title>
        ${main ? ring(px, py + 6, 43, c, 4) : ''}${glyph}${crowded && !main ? '<g class="nearby-name">' + nameplate + '</g>' : nameplate}</g>`
      if (main) pieces.push(content)
      else pieces.unshift(content)
    }
  }
  $('#plan-team').innerHTML = pieces.join('')
  const miniatures = miniPlayers(positions)
  const lines = miniatures.map(
    ({ id, cx, cy, x, y }) => `<path d="M${x} ${y}L${cx} ${cy}" stroke="${colors[id]}" stroke-width="22"/>`,
  )
  const heads = miniatures.map(
    ({ id, cx, cy, pos }) =>
      `<g data-pin="${pos}" transform="translate(${cx - 119} ${cy - 119})"><title>${esc(g.players[id].name)}</title>${portrait(id, 238)}</g>`,
  )
  $('#mini-team').innerHTML = lines.join('') + heads.join('')
}

export function showGuides(steps = 0) {
  if (!map?.isConnected) return
  const g = game(),
    target = g.players[g.current],
    last = g.last,
    els = []
  if (last) {
    const [x, y] = coordinates(last.to)
    els.push(ring(x, y, 40, '#fff', 10), ring(x, y, 40, colors[last.who], 5))
  }
  if (g.phase !== 'done' && S.room?.game) {
    const [x, y] = coordinates(target.pos)
    els.push(ring(x, y, 51, colors[g.current], 6, 'stroke-dasharray="11 7"'))
    if (rollable()) {
      let pos = target.pos
      for (let i = 1; i <= steps; i++) {
        pos = nextStop(pos, target.detour ? -1 : 1)
        const [u, v] = coordinates(pos)
        els.push(`<circle cx="${u}" cy="${v - 3}" r="20" stroke="#fff" stroke-width="3" fill="${colors[g.current]}"/>
          <text font-size="23" font-family="Arial" fill="white" font-weight="bold" text-anchor="middle" x="${u}" y="${v + 5}">${i}</text>`)
        if (g.plots[pos]?.meeting && g.plots[pos].owner !== g.current) break
      }
    }
  }
  for (const p of sites) {
    if (!p.due) continue
    const [x, y] = xy(p.x, p.y, 48)
    els.push(
      `<circle cx="${x}" cy="${y}" r="18" fill="#bb5844" stroke="white" stroke-width="3"/><text x="${x}" y="${y + 7}" font-size="20" fill="white" text-anchor="middle">拆</text>`,
    )
  }
  $('#guides').innerHTML = els.join('')
  $$('.plan-lot.active').forEach((el) => el.classList.remove('active'))
  const anchor = S.cat.sites[S.pos]?.anchor
  if (anchor != null) $('.plan-lot[data-plot="' + anchor + '"]')?.classList.add('active')
}
export function drawMap(onPick) {
  openSite = onPick
  if (!map?.isConnected) start()
  const g = game()
  const key = updatePlan(g, S.cat)
  if (key !== signature) {
    $('#design').innerHTML = graphics(S.rules)
    signature = key
  }
  showGuides()
  clearTimeout(animation)
  const m = g.last
  if (
    m &&
    m.serial !== lastSerial &&
    S.movement &&
    !document.hidden &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    let n = 0
    const ride = m.dice?.length === 2 ? 'bike' : m.dice?.length === 3 ? 'car' : 'walk'
    const frame = () => {
      if (!map?.isConnected || S.report) return
      if (n >= m.path.length) {
        figures(g)
        return
      }
      figures(g, m.who, m.path[n++], ride)
      animation = setTimeout(frame, Math.max(35, Math.min(138, 820 / m.path.length)))
    }
    frame()
  } else figures(g)
  if (m && lastSerial !== m.serial && m.who === S.room?.you && magnify > 1.12)
    locate(g.players[m.who].pos, false)
  lastSerial = g.serial || 0
}
function update() {
  if (!map?.isConnected) return
  const w = map.clientWidth,
    h = map.clientHeight
  if (!w || !h) return
  const base = Math.min(w / W, h / H)
  scale = base * magnify
  const [sw, sh] = [W * scale, H * scale]
  const clamp = (n, m) => Math.max(-m, Math.min(m, n))
  fx = clamp(fx, Math.max(0, (sw - w) / 2) + w * 0.18)
  fy = clamp(fy, Math.max(0, (sh - h) / 2) + h * 0.2)
  const x = (w - sw) / 2 + fx,
    y = (h - sh) / 2 + fy
  scene.style.transform = `translate(${x}px,${y}px) scale(${scale})`
  scene.classList.toggle('enlarged', magnify > 1.18)
  const a = Math.max(0, -x / scale),
    b = Math.max(0, -y / scale)
  view.setAttribute('x', a)
  view.setAttribute('y', b)
  view.setAttribute('width', Math.max(0, Math.min(W, (w - x) / scale) - a))
  view.setAttribute('height', Math.max(0, Math.min(H, (h - y) / scale) - b))
  view.setAttribute('opacity', magnify <= 1 ? 0.25 : 1)
  S.zoom = S.mapZoom = Math.round(magnify * 100)
  $$('.scale').forEach((el) => (el.textContent = S.zoom + '%'))
  $('[data-a="zoom"]').innerHTML = S.zoom + '% ' + icon('down', 12)
  $('#status input').value = S.zoom
  $('.zoom-help').hidden = magnify === 1 && fx === 0 && fy === 0
  $('.legend-card').classList.toggle('reduced', magnify > 1.12 || w < 1020)
  const clearance = (h - H * base) / 2 + base * 269
  const miniWidth = Math.min(194, Math.max(111, (clearance - 46) / 0.608), base * 339)
  map.style.setProperty('--mini', Math.max(110, Math.floor(miniWidth)) + 'px')
  map.classList.toggle('nav-compact', clearance < 122)
}
export function zoomMap(percent, cx, cy) {
  const z = Math.min(isSmallScreen() ? 5 : 3, Math.max(0.55, percent / 100))
  const k = z / magnify,
    b = map.getBoundingClientRect()
  const x = cx == null ? 0 : cx - b.left - b.width / 2,
    y = cy == null ? 0 : cy - b.top - b.height / 2
  fx = x - (x - fx) * k
  fy = y - (y - fy) * k
  magnify = z
  update()
}
export function locate(pos, doZoom = true) {
  if (!map?.isConnected) return
  const [x, y] = coordinates(pos)
  if (doZoom) magnify = Math.max(magnify, isSmallScreen() ? 3.4 : 1.85)
  const k = Math.min(map.clientWidth / W, map.clientHeight / H) * magnify
  fx = (W / 2 - x) * k
  fy = (H / 2 - y + (y < 320 ? -76 : 62)) * k
  update()
}
export function resetMap() {
  magnify = 1
  fx = fy = 0
  update()
}
export function disposeMap(reset = false) {
  observer?.disconnect()
  camera = reset ? null : { fx, fy }
  clearTimeout(animation)
  drag = null
  contacts.clear()
  pinch = null
}
function miniMove(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(mini.getScreenCTM().inverse())
  if (magnify < 1.35) magnify = isSmallScreen() ? 3 : 1.9
  const k = Math.min(map.clientWidth / W, map.clientHeight / H) * magnify
  fx = (W / 2 - p.x) * k
  fy = (H / 2 - p.y) * k
  update()
}
function bind() {
  mini.onpointerdown = (e) => {
    e.stopPropagation()
    const pin = e.target.closest('[data-pin]')
    if (pin) {
      locate(+pin.dataset.pin)
      return
    }
    mini.setPointerCapture(e.pointerId)
    miniMove(e)
  }
  mini.onpointermove = (e) => {
    if (mini.hasPointerCapture(e.pointerId)) miniMove(e)
  }
  map.onwheel = (e) => {
    e.preventDefault()
    zoomMap(magnify * 100 * (e.deltaY < 0 ? 1.13 : 1 / 1.13), e.clientX, e.clientY)
  }
  function gesture() {
    const [a, b] = [...contacts.values()]
    return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }
  map.onpointerdown = (e) => {
    if (e.button !== 0 || e.target.closest('button,.map-nav,.legend-card')) return
    contacts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    map.setPointerCapture(e.pointerId)
    if (contacts.size === 2) {
      pinch = gesture()
      slid = true
      drag = null
      return
    }
    const element = e.target.closest('[data-plot],[data-road],[data-person]')
    drag = { x: e.clientX, y: e.clientY, fx, fy, element }
    slid = false
  }
  map.onpointermove = (e) => {
    if (!contacts.has(e.pointerId)) return
    contacts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (contacts.size === 2 && pinch) {
      const now = gesture()
      zoomMap((magnify * 100 * now.dist) / pinch.dist, now.x, now.y)
      pinch = now
      return
    }
    if (!drag) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!slid && Math.hypot(dx, dy) < 4) return
    slid = true
    fx = drag.fx + dx
    fy = drag.fy + dy
    map.classList.add('dragging')
    update()
  }
  map.onpointerup = map.onpointercancel = (e) => {
    contacts.delete(e.pointerId)
    if (!slid && drag?.element && e.type === 'pointerup') {
      const d = drag.element.dataset
      if (d.person != null) openSite(game().players[+d.person].pos, +d.person)
      else openSite(+(d.plot ?? d.road))
    }
    map.classList.remove('dragging')
    drag = null
    pinch = null
  }
}
