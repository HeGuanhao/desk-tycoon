import { S, colors, game, buildingName } from './ui.js'
import { sites, streets, marks, large } from './plan-data.js'
import { branches } from './facilities.js'
import { stopXZ } from './table-view.js'

// A label is optional, a face or a target is not. Place names after reserving
// the figures and active destinations. Hidden labels remain available on hover.
const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const rect = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h })
export function freePin(candidates, w, h, limits, avoid) {
  for (const [x, y] of candidates) {
    const r = rect(x, y, w, h)
    if (r.x < 2 || r.y < 2 || r.x + w > limits.w - 2 || r.y + h > limits.h - 2) continue
    if (!avoid.some((b) => intersects(r, b))) return r
  }
  return null
}
const tag = (item) => item.className + ' ' + item.label + ' ' + item.color
export function pins(root) {
  const cache = new Map()
  let occluded = []
  function reserve(map) {
    const m = map.getBoundingClientRect()
    occluded = [
      ...map.querySelectorAll(
        '.map-nav,.orbit-tools,.legend-card,.zoom-help,.reset-label,#aim-bar,#map-action,#move-notice,.piece-controls',
      ),
    ].flatMap((el) => {
      if (el.hidden) return []
      const r = el.getBoundingClientRect()
      return r.width && r.height
        ? [{ x: r.x - m.x - 3, y: r.y - m.y - 3, w: r.width + 6, h: r.height + 6 }]
        : []
    })
  }
  function move(key, box, data) {
    let el = cache.get(key)
    if (!el) {
      el = document.createElement('span')
      if (data.attr) el.dataset[data.attr] = data.id
      cache.set(key, el)
      root.append(el)
    }
    const code = tag(data)
    if (el.code !== code) {
      el.code = code
      el.className = 'board-pin ' + data.className
      el.style.setProperty('--piece', data.color)
      el.textContent = data.label
      if (data.title) el.title = data.title
    }
    el.frame = true
    const transform =
      'translate3d(' +
      Math.round(box.x + box.w / 2) +
      'px,' +
      Math.round(box.y + box.h / 2) +
      'px,0) translate(-50%,-50%)'
    if (el.last !== transform) {
      el.last = transform
      el.style.transform = transform
    }
    if (el.hidden) el.hidden = false
  }
  function position(project, frame, pieces, choices, dimmed) {
    const { w, h, zoom, angle } = frame
    const facing = (angle.tilt * Math.PI) / 180
    root.hidden = Math.sin(facing) < 0.15 || Math.cos(facing) < -0.05
    if (root.hidden) return
    cache.forEach((el) => (el.frame = false))
    const g = game()
    const occupied = [...occluded]
    const rows = []
    const main = g.current
    const me = S.room?.you ?? 0
    const add = (key, pts, width, height, label, color, className, kind, id, force = false, title = '') => {
      let r = freePin(pts, width, height, frame, occupied)
      if (!r && force) {
        const [x, y] = pts[0]
        if (x < 0 || y < 0 || x > w || y > h) return
        r = rect(
          Math.min(w - width / 2 - 4, Math.max(width / 2 + 4, x)),
          Math.min(h - height / 2 - 4, Math.max(height / 2 + 4, y)),
          width,
          height,
        )
      }
      if (!r) return
      occupied.push(r)
      move(key, r, { className, label, color, attr: kind, id, title })
    }
    for (const [id, p] of pieces.entries()) {
      if (!p.root.visible) continue
      const { position, scale } = p.root,
        size = scale.x
      const [x, y] = project(position.x, position.z, position.y + 0.944 * size)
      const [, top] = project(position.x, position.z, position.y + (1.468 + (p.bounce || 0)) * size)
      const [, foot] = project(position.x, position.z, position.y)
      const r = Math.max(5, size * frame.ppu * 0.316)
      const hi = Math.min(y - r * 1.445, top),
        lo = Math.max(foot + r * 0.529, y + r)
      occupied.push({ x: x - r, y: hi, w: r * 2, h: lo - hi })
      rows.push({ id, x, y, hi, lo, r })
    }
    for (const point of choices) {
      if (point.lot) {
        const [x, y] = project(...point.lot)
        // At shallow angles a tall roof can sit directly under the aiming
        // toolbar. Walk back down its own facade, never onto the next lot.
        const [u, v] = project(point.lot[0], point.lot[1], 0.25)
        add(
          'wrench' + point.pos,
          [
            [x, y - 5],
            [x, y + 6],
            [(2 * x + u) / 3, (2 * y + v) / 3],
            [(x + 2 * u) / 3, (y + 2 * v) / 3],
            [u, v],
          ],
          22,
          22,
          '',
          point.c,
          'stop-badge pickable wrench-pin' + (point.active ? ' selected' : ''),
          'plot',
          point.pos,
        )
        continue
      }
      const [u, v] = stopXZ(point.pos)
      const [x, y] = project(u, v, 0.21)
      const size = w < 630 ? 24 : 22
      const offset = marks[point.pos] && frame.ppu > 55 ? Math.min(0.33 * frame.ppu, 43) : 0
      add(
        'choice' + point.pos,
        [
          [x, y - offset],
          [x, y],
          [x + size, y],
          [x - size, y],
        ],
        point.label.length > 1 ? 32 : size,
        size,
        point.label,
        point.c,
        'stop-badge ' + (S.aim ? 'pickable ' : '') + (point.active ? 'selected' : ''),
        'road',
        point.pos,
        true,
      )
    }
    rows.sort(
      (a, b) => Number(b.id === me) - Number(a.id === me) || Number(b.id === main) - Number(a.id === main),
    )
    for (const { id, x, y, hi, lo, r } of rows) {
      const p = g.players[id]
      const mine = id === me
      const name = [...p.name].slice(0, 5).join('')
      const state = p.wait
        ? (p.status === 'hospital' ? '住院' : '服刑') + p.wait
        : p.stay
          ? '住店·停' + p.stay.left + '次'
          : p.detour
            ? '反向'
            : ''
      const label = name + (S.room?.game && mine ? ' · 我' : '') + (state ? ' ' + state : '')
      const width = [...label].length * 11 + 18,
        gap = r + width / 2 + 5
      const pts = [
        [x, hi - 14],
        [x, lo + 14],
        [x + gap, y],
        [x - gap, y],
        [x + gap, hi - 12],
        [x - gap, hi - 12],
      ]
      for (const i of [1, 2, 3]) {
        const rise = 14 + i * 23
        pts.push([x, hi - rise], [x, lo + rise])
        for (const d of [-1, 1]) {
          const at = x + d * (width * 0.61 + 12 + 8 * i)
          pts.push(
            [at, hi - rise + 20],
            [at, lo + rise - 20],
            [x + d * (width + 10), y + 18],
            [x + d * (width + 10), y - 13],
          )
        }
      }
      add(
        'person' + id,
        pts,
        width,
        21,
        label,
        colors[id],
        'person-pin ' + (p.stay ? 'sleeping-pin ' : '') + (id === main ? 'active-pin ' : ''),
        'person',
        id,
        false,
        p.name,
      )
    }
    if (!choices.length) {
      for (const p of sites) {
        if (!p.due) continue
        const [x, y] = project(p.x, p.y, 0.58)
        add(
          'danger' + p.id,
          [
            [x, y],
            [x, y - 16],
          ],
          23,
          20,
          '拆',
          '#bf5336',
          'danger-pin',
          'plot',
          p.id,
          true,
        )
      }
      if (w >= 620 || zoom > 1.5) {
        for (const [idx, b] of branches.entries()) {
          if (!S.rules[b.type]) continue
          const [x, y] = project(...b.center, 0.16)
          const gap = frame.ppu * 0.791
          add(
            'civic' + idx,
            [
              [x, y + gap],
              [x, y - gap * 1.41],
            ],
            62,
            17,
            b.title,
            b.color,
            'place-pin',
            'road',
            120 + idx * 5,
          )
        }
        for (const p of large) {
          if (dimmed(p.id)) continue
          const [x, y] = project(p.x, p.y, 0.054)
          const lot = g.plots[p.id]
          const label = lot.level
            ? (buildingName[lot.building] || '大地建筑') + ' ' + lot.level + '级'
            : '待售 · 3格'
          const gap = Math.min(frame.ppu * 0.78, 148)
          add(
            'parcel' + p.id,
            [
              [x, y + gap],
              [x - gap * 0.51, y + gap],
              [x + gap * 0.51, y + gap],
              [x, y + gap + 19],
              [x, y - gap - 12],
            ],
            69,
            17,
            label,
            colors[lot.owner] || '#546b60',
            'place-pin',
            'plot',
            p.id,
          )
        }
      }
      if (frame.ppu > 65 && angle.tilt > 26) {
        for (const p of sites) {
          if (p.big || !p.level || dimmed(p.id)) continue
          const [x, y] = project(p.x, p.y, 0.078)
          const d = frame.ppu * 0.32
          add(
            'small' + p.id,
            [
              [x + d, y + 0.77 * d],
              [x - d, y + 0.77 * d],
              [x, y + d],
            ],
            19,
            18,
            p.level + '',
            colors[p.owner],
            'rank-pin',
            'plot',
            p.id,
          )
        }
        for (const [idx, item] of streets.entries()) {
          const [x, y] = project(...item.label, 0.01)
          add('street' + idx, [[x, y]], 59, 18, item.name, '#537061', 'street-pin')
        }
      }
    }
    cache.forEach((el) => {
      if (!el.frame && !el.hidden) el.hidden = true
    })
  }
  return { reserve, position }
}
