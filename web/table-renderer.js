import { roleFor } from './roles.js'
import { boardDice } from './board-throw.js'
import { releaseTime } from './throw-path.js'
import { S, $, esc, game, rollable, colors, icon } from './ui.js'
import { constructionTime } from './construction.js'
import { road, sites, marks } from './plan-data.js'
import { makeStudio, T, PI, TAU, group, part, Batch, disposeGeo, clamp } from './solid.js'
import { nightLighting } from './night.js'
import { makeLand, makeRoad } from './diorama.js'
import { estate } from './estates.js'
import { gestures } from './tokens.js'
import { figurine } from './transport.js'
import { stopXZ, units, focus, distance, fromPlan, deg } from './table-view.js'
import { sightLines } from './sight.js'
import { pins } from './board-pins.js'
import { mapHint, placeTooltip } from './map-info.js'

const moving = () => S.movement && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches
const positionOf = (pos) => {
  const [x, z] = stopXZ(pos)
  return [x, z + (pos === 120 || pos === 125 ? 0.505 : 0)]
}
const supportHeight = (pos) => (pos >= 120 ? 0.117 : marks[pos]?.length ? 0.166 : 0.105)
const gap = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const ease = (t) => t * t * (3 - 2 * t)
function shadowDisc(scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')
  const soft = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  soft.addColorStop(0, 'rgba(24,36,57,.39)')
  soft.addColorStop(0.53, 'rgba(32,43,62,.29)')
  soft.addColorStop(1, 'rgba(29,49,59,0)')
  ctx.fillStyle = soft
  ctx.fillRect(0, 0, 96, 96)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const geo = new T.PlaneGeometry(1, 1)
  const mat = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  return (w, d) => {
    const m = new T.Mesh(geo, mat)
    m.rotation.x = -PI / 2
    m.scale.set(w, d, 1)
    scene.add(m)
    return m
  }
}
function controlBar() {
  return `<span class="emote-label"></span>
 ${[
   ['wave', '挥手'],
   ['cheer', '欢呼'],
   ['bow', '鞠躬'],
   ['portrait', '特写'],
   ['info', '资料'],
 ]
   .map(([id, text]) => `<button type="button" data-gesture="${id}">${text}</button>`)
   .join('')}
 <button type="button" aria-label="收起互动" data-gesture="close">${icon('close', 14)}</button>`
}

export function createTable(map, handlers) {
  const canvas = map.querySelector('.board-surface')
  const labels = map.querySelector('.board-labels')
  const menu = map.querySelector('.piece-controls')
  const tip = map.querySelector('#map-tip')
  const s = makeStudio(canvas, 18.1)
  const { scene, mat, renderer } = s
  const lights = nightLighting(s)
  // Keep faces and team colours legible without another light or shadow pass.
  const pieceMaterial = mat.clone()
  // The camera always orbits at a fixed distance. A tight depth range
  // keeps raised window trim stable even at the maximum lens zoom.
  const cam = new T.PerspectiveCamera(18, 1, distance - 32, distance + 33)
  const caster = new T.Raycaster(),
    sight = sightLines(cam)
  const pin = pins(labels),
    shade = shadowDisc(scene)
  const street = makeRoad(s)
  let land = makeLand(s, S.rules)
  const blocks = new Map(),
    geometry = new Map(),
    players = [],
    targets = [],
    blockers = []
  let frame,
    hover = null,
    hoverTime = 0,
    req = 0,
    dead = false,
    dirty = true,
    movingId = -1,
    action,
    chosen = -1
  let choices = [],
    lifted = new Map(),
    shore = 0
  let signature = [S.rules.hospital, S.rules.jail].join()
  const cursor = group(scene)
  const ghost = group(scene)
  const guides = group(scene)
  const marker = new T.MeshBasicMaterial({ vertexColors: true })
  const preview = mat.clone()
  preview.transparent = true
  preview.opacity = 0.42
  preview.depthWrite = false
  const shapeFor = (type, level, owner, big) => {
    owner = roleFor(owner)
    const key = [type, level, owner, +big].join('-')
    if (!geometry.has(key)) {
      const b = new Batch()
      estate(b, type, level, owner, big)
      geometry.set(key, b.mesh(mat).geometry)
    }
    return geometry.get(key)
  }
  function project(x, z, y = 0) {
    const { angle, w, h, fx, fy, ppu } = frame
    const [u, v] = angle.project(x, z, y)
    return [w / 2 + fx + u * ppu, h / 2 + fy + v * ppu]
  }
  function touch() {
    if (!req && !dead) req = requestAnimationFrame(render)
  }
  function redraw() {
    dirty = true
    touch()
  }
  function setNight(on) {
    if (dead || on === mapNight) return
    sight.clear()
    if (lights.set(on)) {
      if (on) pieceMaterial.color.setRGB(2.33, 2.06, 1.69)
      else pieceMaterial.color.copy(mat.color)
      mapNight = on
      redraw()
    }
  }
  let mapNight = false
  function updateFrame(angle, w, h, scale, fx, fy, zoom, fast) {
    if (!w || !h) return
    const ppu = scale * units
    const limit = (navigator.deviceMemory || 8) <= 4 ? 1350000 : 2380000
    // A stable pixel ratio avoids reallocating the color and depth buffers
    // twice for each drag, camera follow and board flip.
    const floor = w < 1060 || limit === 1350000 ? 1 : 1.29
    const ratio = Math.min(2, Math.max(floor, devicePixelRatio), Math.sqrt(limit / (w * h)))
    const resized = !frame || frame.w !== w || frame.h !== h || frame.ratio !== ratio
    frame = { angle, w, h, fx, fy, ppu, zoom, ratio }
    if (resized) {
      renderer.setDrawingBufferSize(w, h, ratio)
    }
    cam.rotation.set(-angle.pitch, angle.yaw, 0, 'YXZ')
    cam.position
      .set(0, 0, distance)
      .applyQuaternion(cam.quaternion)
      .add(new T.Vector3(...focus))
    cam.fov = (2 * Math.atan(h / (2 * ppu * distance))) / deg
    cam.setViewOffset(w, h, -fx + angle.offset[0] * ppu, -fy + angle.offset[1] * ppu, w, h)
    cam.updateMatrixWorld(true)
    land.plane.visible = Math.sin(angle.pitch) > 0.012
    if (!fast) dirty = true
    touch()
  }
  function buildLot(p) {
    let shell = blocks.get(p.id)
    const model = shapeFor(p.type, p.level, p.owner, p.big)
    if (!shell) {
      shell = new T.Mesh(model, mat)
      shell.position.set(p.x, 0, p.y)
      shell.castShadow = shell.receiveShadow = true
      shell.userData = { pick: { plot: p.id }, shared: true }
      blocks.set(p.id, shell)
      scene.add(shell)
    }
    shell.geometry = model
    shell.scale.y = 1
    shell.userData.height = model.boundingBox.max.y
  }
  function refreshTargets() {
    targets.length = 0
    blockers.length = 0
    for (const obj of blocks.values()) {
      targets.push(obj)
      if (obj.userData.height > 0.4) blockers.push(obj)
    }
    for (const obj of street.parent.children) if (obj.userData.pick) targets.push(obj)
    for (const obj of land.world.children)
      if (obj.userData.facility) {
        targets.push(obj)
        blockers.push(obj)
      }
    for (const obj of land.world.children) if (obj.userData.obstacle) blockers.push(obj)
    targets.push(land.vessel)
  }
  function finishLift(id) {
    const state = lifted.get(id)
    if (!state) return
    state.shell?.removeFromParent()
    const m = blocks.get(id)
    m.position.y = m.rotation.z = 0
    m.scale.y = 1
    lifted.delete(id)
  }
  function sync(delta, changes) {
    let paint = false
    const next = [S.rules.hospital, S.rules.jail].join()
    if (signature !== next) {
      sight.clear()
      land.stamp.material.map.dispose()
      land.stamp.material.dispose()
      land.plane.material.dispose()
      disposeGeo(land.world)
      land = makeLand(s, S.rules)
      signature = next
      paint = true
    }
    if (delta && delta.tiles.size) {
      street.sync(delta.tiles)
      paint = true
    }
    if (mapNight && (delta?.lots.length || delta?.tiles.size)) sight.clear()
    const effects = new Map(moving() ? (changes || []).map((c) => [c.id, c.effect]) : [])
    for (const p of delta?.lots ?? sites) {
      finishLift(p.id)
      const effect = effects.get(p.id)
      const prev = blocks.get(p.id)
      let shell
      if ((effect === 'demolished' || effect === 'damaged') && prev) {
        // Geometry is cached. This temporary, non-pickable mesh has no
        // lights, parcel identity, or shadow to leave behind after impact.
        shell = new T.Mesh(prev.geometry, mat)
        shell.position.set(p.x, 0.006, p.y)
        shell.userData.shared = true
        scene.add(shell)
      }
      buildLot(p)
      if (effect === 'damaged' && shell) prev.scale.y = 0.001
      paint = true
      if (effect)
        lifted.set(p.id, {
          time: performance.now(),
          effect,
          shell,
          duration: effect === 'transferred' ? 438 / S.motionSpeed : constructionTime(),
        })
    }
    if (paint) {
      lights.refresh()
      refreshTargets()
      scene.updateMatrixWorld(true)
      renderer.shadowMap.needsUpdate = true
    }
    redraw()
  }
  const peerActions = new Map()
  const selectable = []
  const figuresByRole = []
  function grow(count) {
    if (players.length === count && players.every((f, i) => f.role === roleFor(i))) return
    // Reuse the four models when switching from the demo or joining a new
    // room. Picking, motion, gestures and network actions still use the seat.
    for (const f of players) f.root.visible = f.contact.visible = false
    players.length = 0
    for (let id = 0; id < count; id++) {
      const role = roleFor(id)
      if (!figuresByRole[role]) {
        const f = figurine(scene, pieceMaterial, role)
        figuresByRole[role] = { ...f, role, contact: shade(1.04, 0.83) }
        selectable.push(f.root)
      }
      const f = figuresByRole[role]
      f.root.userData.pick = { person: id }
      players.push({ ...f, id, ride: 'walk', heading: [0.16, -0.35, 0.28, -0.09][role] })
    }
  }
  function groundPiece(p) {
    const { x, y, z } = p.root.position
    p.contact.position.set(x + 0.033, y + 0.005, z - 0.035)
    const k = p.root.scale.x
    p.contact.scale.set(k * (p.ride === 'car' ? 1.34 : 0.89), k * (p.ride === 'walk' ? 0.826 : 1.42), 1)
    p.contact.rotation.order = 'YXZ'
    p.contact.rotation.y = p.root.rotation.y
  }
  function figures(g, positions, travelId) {
    grow(g.players.length)
    movingId = travelId
    if (movingId >= 0) peerActions.clear()
    if (chosen >= 0 && (travelId === chosen || !g.players[chosen] || g.players[chosen].out || S.aim))
      closeMenu()
    for (const f of players) {
      const i = f.id,
        player = g.players[i]
      if (i === travelId) continue
      const pos = positions[i]
      f.root.visible = f.contact.visible = !!player && pos >= 0
      if (!f.root.visible) continue
      const list = positions.flatMap((v, j) => (v === pos ? [j] : []))
      const k = list.indexOf(i),
        n = list.length
      const [x, z] = positionOf(pos)
      const compressed = n > 1
      const mode = i === S.room?.you && rollable() ? S.modeTravel : 'walk'
      const unit = pos === 120 || pos === 125 ? 0.75 : n >= 3 ? 0.616 : n === 2 ? 0.753 : 1
      const dx = compressed ? (n === 3 && k === 2 ? 0 : ((k % 2) - 0.5) * 0.475) : 0
      const dz = n >= 3 && pos !== 120 && pos !== 125 ? (Math.floor(k / 2) - 0.5) * 0.47 : 0
      const offset = (pos === 120 || pos === 125) && compressed ? (k - (n - 1) / 2) * 0.365 : dx
      f.root.position.set(x + offset, supportHeight(pos), z + dz)
      f.root.scale.setScalar(
        (mode === 'walk' ? 1 : 0.916) * (pos % 5 === 0 && pos >= 120 && n >= 3 ? 0.495 : unit),
      )
      if (f.pos !== pos || f.ride !== mode) {
        f.heading =
          mode === 'walk'
            ? [0.16, -0.35, 0.28, -0.09][i]
            : Math.atan2(road[pos]?.sx || 0, road[pos]?.sy ?? 1) + (player.detour ? PI : 0)
      }
      f.pos = pos
      f.ride = mode
      f.root.rotation.y = f.heading
      f.pose(mode, 0, 0)
      groundPiece(f)
    }
    if (chosen >= 0 && positions[chosen] < 0) closeMenu()
    redraw()
  }
  let dice
  function toss(move) {
    if (dead || !frame || Math.sin(frame.angle.pitch) < 0.1) return
    const f = players[move.who]
    const [x, z] = positionOf(move.from)
    if (!f) return
    const base = supportHeight(move.from)
    const [px, py] = project(x, z, base + 0.64)
    // If the camera was deliberately panned away, a local close-up keeps
    // the roll legible without changing the user's board orientation.
    if (px < 10 || px > frame.w - 10 || py < 10 || py > frame.h - 10) return
    dice ??= boardDice(scene, renderer, cam)
    const before = f.root.rotation.y
    const n = players.filter((p) => p !== f && p.pos === move.from && p.root.visible).length
    f.root.visible = f.contact.visible = true
    f.pos = -1
    f.ride = 'walk'
    dice.setup(f, move.dice)
    function advance(t) {
      if (dead) return
      const yaw = frame.angle.yaw
      const turn = ease(clamp(t / 0.144, 0, 1))
      const focus = turn * (1 - ease(clamp((t - 0.42) / 0.37, 0, 1)))
      const scale = 1 + focus * clamp(36 / frame.ppu - 0.14, 0.045, 0.49)
      f.root.scale.setScalar(scale)
      const offset = n ? 0.325 : 0
      f.root.position.set(x + offset * Math.sin(yaw), base + 0.047 * focus, z + offset * Math.cos(yaw))
      f.root.rotation.y = before + gap(before, yaw + (move.dice.length === 3 ? 0.806 : 0.511)) * turn
      f.pose('walk', 0, 0, 'throw', t, Math.min(0.57, frame.angle.pitch * 0.35), move.dice.length)
      groundPiece(f)
      const label = dice.position(t, frame, canvas.getBoundingClientRect())
      touch()
      return label
    }
    advance(0)
    return {
      advance,
      stop() {
        if (dead) return
        dice.stop()
        f.pose('walk', 0, 0)
        touch()
      },
    }
  }
  function step(id, ride, pt, before, after, progress, amp) {
    const f = players[id]
    if (!f) return
    const [x, z] = fromPlan(pt),
      a = fromPlan(before),
      b = fromPlan(after)
    const angle = Math.atan2(b[0] - a[0], b[1] - a[1])
    f.pos = -1
    f.ride = ride
    f.root.visible = f.contact.visible = true
    f.root.position.set(x, 0.149, z)
    f.root.rotation.y = angle
    f.root.scale.setScalar(ride === 'car' ? 0.938 : 1)
    f.pose(ride, progress, amp)
    groundPiece(f)
    touch()
  }

  function rimMark(b, x, z, size, color, y = 0.13) {
    const a = size / 2
    for (const d of [-1, 1]) {
      b.box(x + d * a, y, z, 0.039, 0.022, size + 0.03, color)
      b.box(x, y, z + d * a, size + 0.03, 0.022, 0.039, color)
    }
  }
  function resetOverlay(layer) {
    for (const item of [...layer.children]) {
      if (!item.userData.shared) item.geometry.dispose()
      layer.remove(item)
    }
  }
  function guide(g, path, items) {
    choices = []
    resetOverlay(guides)
    const b = new Batch()
    const active = items[S.aimIndex]
    if (g.phase !== 'done' && g.players[g.current]) {
      const [x, z] = positionOf(g.players[g.current].pos)
      b.ring(x, 0.17, z, 0.407, 0.038, '#fff9ce', undefined, 36)
      b.ring(x, 0.171, z, 0.445, 0.017, colors[g.current], undefined, 36)
    }
    if (S.aim && S.aim !== 'plan') {
      for (const item of items) {
        const { pos } = item
        const [x, z] = positionOf(pos)
        const p = road[pos]?.plot
        const selected = active === item
        const c = selected ? '#ffb11f' : item.offset < 0 ? '#3667ae' : '#0b9863'
        if (S.aim === 'wreck' && p) {
          rimMark(b, p.x, p.y, p.big ? 1.731 : 0.997, c, 0.131)
          const height = blocks.get(pos)?.userData.height ?? 0.65
          choices.push({ pos, lot: [p.x, p.y, height], active: selected, c })
          continue
        }
        rimMark(b, x, z, 0.865, c, 0.164)
        if (p && !item.offset) rimMark(b, p.x, p.y, p.big ? 1.731 : 0.997, c, 0.131)
        const label = item.offset ? (item.offset > 0 ? '前' : '后') + Math.abs(item.offset) : '✓'
        choices.push({ pos, label, active: selected, c })
      }
    } else {
      for (const item of path) {
        const { pos, arg } = item
        const [x, z] = positionOf(pos)
        const selected = active?.pos === pos
        const c = ['audit', 'pit'].includes((g.plots[pos] ?? g.returnRoad?.[pos])?.hazard)
          ? '#a45538'
          : colors[g.current]
        rimMark(b, x, z, 0.879, selected ? '#fcb637' : c, 0.16)
        choices.push({ pos, label: String(arg), active: selected, c })
      }
    }
    if (!S.aim && S.pos != null && road[S.pos]?.plot) {
      const lot = road[S.pos].plot
      rimMark(b, lot.x, lot.y, lot.big ? 1.724 : 0.988, '#1b7255')
    }
    if (b.pos.length) guides.add(b.mesh(marker, false))
    redraw()
  }
  function pick(clientX, clientY) {
    if (!frame || Math.sin(frame.angle.pitch) < 0.08) return null
    const box = canvas.getBoundingClientRect()
    const x = clientX - box.left,
      y = clientY - box.top
    caster.setFromCamera({ x: (x / frame.w) * 2 - 1, y: 1 - (y / frame.h) * 2 }, cam)
    const objects = S.aim ? targets : targets.concat(selectable.filter((o) => o.visible))
    const hits = caster.intersectObjects(objects, true)
    let behind
    for (const hit of hits) {
      let el = hit.object
      if (!el.visible) continue
      while (el && !el.userData?.pick && !el.userData?.facility && el !== land.vessel) el = el.parent
      if (!el || !el.visible) continue
      if (sight.hidden(el) && !S.aim) {
        behind ??= el.userData.pick ?? { road: el.userData.facility }
        continue
      }
      if (el === land.vessel) return { sail: true }
      if (el.userData.facility) {
        const id = el.userData.facility
        const cell = Array.from({ length: 5 }, (_, i) => id + i).find((n) => {
          const [u, v] = stopXZ(n)
          return Math.abs(hit.point.x - u) < 0.498 && Math.abs(hit.point.z - v) < 0.498
        })
        return { road: cell ?? id }
      }
      if (behind && el.userData.pick?.person == null) continue
      return el.userData.pick
    }
    return behind ?? null
  }
  function inspect(d) {
    if (
      d?.plot === hover?.plot &&
      d?.road === hover?.road &&
      d?.person === hover?.person &&
      d?.sail === hover?.sail
    )
      return
    const last = blocks.get(+hover?.plot)
    if (last && !lifted.has(+hover?.plot)) last.scale.y = 1
    hover = d
    hoverTime = performance.now()
    resetOverlay(cursor)
    resetOverlay(ghost)
    canvas.classList.toggle('selectable', !!d)
    tip.hidden = true
    if (d?.sail && moving()) shore = performance.now()
    touch()
    if (!d || d.sail || d.person != null) return
    const plot = d.plot != null,
      pos = +(d.plot ?? d.road),
      desc = mapHint(pos, plot, game(), S.cat, S.room?.you ?? 0)
    const lot = road[pos]?.plot
    const [x, z] = plot ? [lot.x, lot.y] : stopXZ(pos)
    const b = new Batch()
    let top = plot ? blocks.get(pos)?.userData.height : 0.156
    if (pos >= 120 && pos % 5 === 0) top = 1.5
    if (!S.aim && lot) {
      const owner = lot.owner < 0 ? S.room?.you : lot.owner
      if (lot.big) for (let i = lot.id - 1; i <= lot.id + 1; i++) rimMark(b, ...stopXZ(i), 0.938, '#087758')
      else
        for (const p of sites) {
          if (
            p.street &&
            p.street === lot.street &&
            owner != null &&
            owner >= 0 &&
            p.owner === owner &&
            p !== lot
          )
            rimMark(b, p.x, p.y, 0.987, '#49ad87')
        }
      rimMark(b, lot.x, lot.y, lot.big ? 1.706 : 0.969, '#087758')
      if (desc.preview) {
        const { type, owner } = desc.preview
        const geom = shapeFor(type, 1, owner, lot.big)
        const m = new T.Mesh(geom, preview)
        m.position.set(lot.x, 0.002, lot.y)
        m.userData.shared = true
        ghost.add(m)
        if (plot) top = geom.boundingBox.max.y
      }
    }
    if (!plot) rimMark(b, x, z, 0.906, '#0f8060', 0.142)
    cursor.add(b.mesh(marker, false))
    const [u, v] = project(x, z, 0.08),
      [, above] = project(x, z, top)
    const w = frame.ppu * (plot && lot.big ? 0.857 : 0.504)
    const bounds = map.getBoundingClientRect()
    const area = {
      left: bounds.left + u - w,
      right: bounds.left + u + w,
      top: bounds.top + above - w * 0.663,
      bottom: bounds.top + v + w * 0.66,
    }
    tip.innerHTML = `<strong>${esc(desc.name)}</strong><span>${esc(desc.detail)}</span><small>${esc(desc.foot)}</small>`
    tip.hidden = false
    const avoid = map.querySelectorAll(
      '.person-pin,.orbit-tools,.reset-label,.legend-card,#aim-bar,#map-action,#move-notice,.map-nav,.piece-controls',
    )
    const [left, y] = placeTooltip(
      area,
      tip.getBoundingClientRect(),
      bounds,
      Array.from(avoid, (el) => el.getBoundingClientRect()).filter((r) => r.width && r.height),
    )
    tip.style.left = left + 'px'
    tip.style.top = y + 'px'
  }
  function closeMenu() {
    if (action) {
      const f = players[action.id]
      if (f) {
        f.pose(f.ride, 0, 0)
        f.bounce = 0
      }
      action = null
    }
    chosen = -1
    menu.hidden = true
    redraw()
  }
  // Test sight lines at several heights before starting a portrait.
  // The cheapest clear view is usually along the road or across the park.
  function portraitAngle(person) {
    const origin = person.root.position.clone()
    const pitch = (27 * PI) / 180
    let best = Infinity,
      turn = frame.angle.turn
    for (const diff of [0, -35, 35, -68, 68, -101, 101, -143, 143, 180]) {
      const candidate = ((frame.angle.turn + diff) * PI) / 180
      const dir = new T.Vector3(
        Math.cos(pitch) * Math.sin(candidate),
        Math.sin(pitch),
        Math.cos(pitch) * Math.cos(candidate),
      )
      let cost = Math.abs(diff) * 0.002
      caster.far = 6
      for (const y of [0.12, 0.48, 0.98]) {
        origin.y = person.root.position.y + y * person.root.scale.y
        caster.set(origin, dir)
        if (caster.intersectObjects(blockers, false).length) cost += 1
        for (const p of players) {
          if (p === person || !p.root.visible) continue
          const center = p.root.position.clone()
          center.y += 0.853 * p.root.scale.y
          if (caster.ray.distanceToPoint(center) < 0.346 * p.root.scale.y) cost += 2
        }
      }
      if (cost < best) {
        best = cost
        turn = frame.angle.turn + diff
      }
      if (cost === 0) break
    }
    caster.far = Infinity
    return turn
  }
  function play(id, key = 'wave', target = frame.angle.yaw) {
    if (movingId >= 0 || !frame || !players[id]?.root.visible || S.aim || S.report) return
    if (chosen !== id) closeMenu()
    chosen = id
    menu.hidden = false
    const f = players[id]
    const p = game().players[id]
    const previous = f.root.rotation.y
    const heading = previous + gap(previous, target)
    f.heading = heading
    menu.querySelector('span').textContent = p.name
    const online =
      S.room?.game &&
      S.room.members?.some((m, j) => j !== id && !m.bot && m.online) &&
      !S.room.paused &&
      game().phase !== 'done'
    for (const button of menu.querySelectorAll('[data-gesture]')) {
      if (gestures.includes(button.dataset.gesture))
        button.title = online ? '同房间的立体棋盘可见' : '本机预览'
    }
    menu
      .querySelectorAll('[data-gesture]')
      .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.gesture === key)))
    action = { id, key, start: performance.now(), previous, heading }
    redraw()
  }
  function interact(id) {
    if (id !== (S.room?.game ? S.room.you : 0) || S.aim || movingId >= 0) return false
    play(id)
    return true
  }
  menu.innerHTML = controlBar()
  menu.onclick = (e) => {
    const command = e.target.closest('[data-gesture]')?.dataset.gesture
    if (!command) return
    if (command === 'close') closeMenu()
    else if (command === 'info') {
      const id = chosen
      closeMenu()
      handlers.info(game().players[id].pos, id)
    } else if (command === 'portrait') {
      const f = players[chosen]
      const turn = portraitAngle(f)
      handlers.focus(chosen, f.root.position, turn, f.root.scale.x)
      play(chosen, 'wave', (turn * PI) / 180)
    } else if (gestures.includes(command)) {
      play(chosen, command)
      handlers.share?.(command)
    }
  }
  function react(id, key) {
    if (
      !gestures.includes(key) ||
      id === S.room?.you ||
      !frame ||
      movingId >= 0 ||
      !players[id]?.root.visible ||
      !moving()
    )
      return
    const f = players[id]
    const previous = f.root.rotation.y
    const heading = previous + gap(previous, frame.angle.yaw)
    f.heading = heading
    peerActions.set(id, { id, key, start: performance.now(), previous, heading })
    touch()
  }
  function poseGesture(anim, now) {
    const { id, start, key, heading, previous } = anim
    const f = players[id]
    if (!f.root.visible || movingId === id) return false
    const t = moving() ? clamp(((now - start) * S.motionSpeed) / (key === 'cheer' ? 1360 : 1650), 0, 1) : 1
    f.root.rotation.y = previous + (heading - previous) * ease(Math.min(t * 4, 1))
    f.bounce =
      key === 'cheer' && t < 1 ? Math.max(0, 0.224 * Math.abs(Math.sin(t * TAU)) * Math.sin(PI * t)) : 0
    f.pose(f.ride, 0, 0, key, t, 0.267)
    return t < 1
  }
  function gesture(now) {
    for (const [id, anim] of peerActions) {
      if (!poseGesture(anim, now)) peerActions.delete(id)
    }
    if (action && !poseGesture(action, now)) {
      action = null
      menu.querySelectorAll('[data-gesture]').forEach((el) => el.removeAttribute('aria-pressed'))
    }
    return !!action || peerActions.size > 0
  }
  function render(now) {
    req = 0
    if (dead || !frame || !map.isConnected || S.report) return
    let again = gesture(now)
    if (shore) {
      const u = clamp((now - shore) / 1860, 0, 1)
      const v = Math.sin(PI * u)
      land.vessel.position.x = 7.94 + 0.275 * v
      land.vessel.rotation.z = 0.104 * v * Math.sin(PI * 4 * u)
      if (u === 1) shore = 0
      else again = true
    }
    if (hover?.plot != null && moving()) {
      const t = clamp((now - hoverTime) / 403, 0, 1)
      const lot = blocks.get(+hover.plot)
      if (lot && !lifted.has(+hover.plot)) lot.scale.y = 1 + 0.041 * Math.sin(t * PI)
      if (t < 1) {
        cursor.position.y = 0.061 * Math.sin(t * PI)
        ghost.scale.y = 0.73 + 0.27 * ease(t)
        again = true
      } else {
        cursor.position.y = 0
        ghost.scale.y = 1
      }
    } else {
      cursor.position.y = 0
      ghost.scale.y = 1
      const m = blocks.get(+hover?.plot)
      if (m && !lifted.has(+hover.plot)) m.scale.y = 1
    }
    for (const [id, anim] of lifted) {
      const m = blocks.get(id)
      const k = moving() ? clamp((now - anim.time) / anim.duration, 0, 1) : 1
      const progress = Math.sin(k * PI)
      if (anim.shell) {
        const drop = clamp((k - 0.215) / 0.365, 0, 1)
        const shake = Math.sin(PI * clamp(k / 0.58, 0, 1))
        anim.shell.rotation.z = 0.055 * Math.sin(k * PI * 11) * shake
        const lowered = anim.effect === 'damaged'
        anim.shell.scale.y = 1 - (lowered ? 0.38 : 1) * drop * drop
        anim.shell.visible = drop < 1
        if (lowered) {
          // Change models inside the dust cloud, then settle the remaining floors.
          const bounce = clamp((k - 0.58) / 0.31, 0, 1)
          m.scale.y = drop < 1 ? 0.001 : 1 + 0.12 * Math.sin(2 * PI * bounce) * (1 - bounce)
        }
      } else if (anim.effect === 'built') {
        const rise = clamp((k - 0.36) / 0.47, 0, 1)
        m.scale.y = 0.39 + 0.61 * ease(rise) + 0.1 * Math.sin(rise * PI)
      } else m.position.y = progress * 0.143
      if (k < 1) again = true
      else {
        finishLift(id)
        renderer.shadowMap.needsUpdate = true
      }
    }
    if (dirty) {
      pin.reserve(map)
      dirty = false
    }
    scene.updateMatrixWorld(true)
    if (sight.check(players, blockers, frame, now, moving())) again = true
    pin.position(project, frame, players, choices, (id) => sight.hidden(blocks.get(id)))
    lights.face(cam, sight.hidden)
    renderer.render(scene, cam)
    dice?.paint()
    if (again) touch()
  }
  function clearTurn() {
    closeMenu()
    inspect(null)
    peerActions.clear()
    for (const id of lifted.keys()) finishLift(id)
    sight.clear()
    dice?.stop()
    movingId = -1
    for (const f of players) {
      f.bounce = 0
      f.pos = -1
    }
    renderer.shadowMap.needsUpdate = true
  }
  function dispose() {
    dead = true
    cancelAnimationFrame(req)
    menu.onclick = null
    for (const geo of geometry.values()) geo.dispose()
    dice?.dispose()
    sight.dispose()
    lights.dispose()
    for (const m of [preview, marker, pieceMaterial]) m.dispose()
    s.dispose()
    labels.replaceChildren()
    menu.hidden = true
  }
  return {
    updateFrame,
    setNight,
    sync,
    figures,
    step,
    toss,
    guide,
    pick,
    inspect,
    interact,
    react,
    closeMenu,
    clearTurn,
    dispose,
  }
}
