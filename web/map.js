import { clearConstruction, startConstruction, positionConstruction, constructionTime } from './construction.js'
import { showDice } from './toss.js'
import { effect, setNightMusic } from './sound.js'
import { showRoute, showResult, positionMarkers, clearMarkers, highlightDrops } from './markers.js'
import { focusSeat } from './holdings.js'
import {
  S,
  $,
  $$,
  get,
  put,
  toast,
  esc,
  icon,
  ib,
  button,
  game,
  mine,
  rollable,
  roadNote,
  colors,
  isSmallScreen,
} from './ui.js'
import {
  viewpoint,
  orbitDrag,
  playbackRate,
  anchoredPan,
  badgePosition,
  duration,
  stepProgress,
  pathPoint,
  animationTime,
  heading,
} from './camera.js'
import { W, H, pt, xy, withProjection } from './town.js'
import {
  road,
  turns,
  marks,
  sites,
  symbolName,
  updatePlan,
  coordinates,
  nextStop,
  miniPlayers,
} from './plan-data.js'
import { graphics, patchGraphics, streetIcon } from './avenues.js'
import { aimChoices, aimLabel, directTool, stopText, pathChoices } from './targeting.js'
import { startNotice, finishNotice, clearNotice, diceLine } from './movement-notice.js'
import { mapHint, lotChanges, preview, placeTooltip } from './map-info.js'
import { branches } from './facilities.js'
import { actor, portrait, actorLighting, rig } from './people.js'

import { shareGesture } from './client.js'
import { boardView, panAfterOrbit, units, homeTurn, homePitch, wrap } from './table-view.js'

let table = null,
  loading = false,
  generation = 0,
  spinning = 0,
  unavailable = false
let preferDepth = get('depth', '1') !== '0'
const reduce = () => !S.movement || matchMedia('(prefers-reduced-motion: reduce)').matches
const maxZoom = () => (table || loading ? (isSmallScreen() ? 18 : 14) : isSmallScreen() ? 5 : 3)
let flipHome = null
const ramp = (x) => {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
function beginFlip(start) {
  flipHome = start
  map.classList.add('flipping')
  table.closeMenu()
  inspect(null)
  if (motion) motion.follow = false
}
function stopSpin() {
  cancelAnimationFrame(spinning)
  spinning = 0
  map?.classList.remove('flipping')
  if (flipHome) {
    const restore = flipHome
    flipHome = null
    delete map.dataset.flip
    angle = painted = restore.angle
    magnify = restore.magnify
    fx = restore.fx
    fy = restore.fy
    if (map.isConnected) update()
  }
}
function cameraJump(next, k, x, y) {
  angle = painted = next
  magnify = k
  fx = x
  fy = y
  update()
}
function portraitView(id, point, turn, size) {
  if (!table) return
  const goal = boardView(turn, 27)
  const k = Math.min(
    maxZoom(),
    Math.max(
      2,
      Math.min(map.clientWidth * 0.497, map.clientHeight * 0.431) /
        (goal.fit(map.clientWidth, map.clientHeight, S.rules) * units * size),
    ),
  )
  const previous = { angle, magnify, fx, fy }
  const start = performance.now()
  const tick = (now) => {
    const t = reduce() ? 1 : Math.min(1, Math.max(0, (now - start) / 588))
    const f = t * t * (3 - 2 * t)
    const slide = (x, y) => x + f * (y - x)
    const next = boardView(
      wrap(previous.angle.turn + f * wrap(goal.turn - previous.angle.turn)),
      slide(previous.angle.tilt, goal.tilt),
    )
    const zoom = slide(previous.magnify, k)
    const px = next.fit(map.clientWidth, map.clientHeight, S.rules) * units * zoom
    const [u, v] = next.project(point.x, point.z, point.y + 0.626 * size)
    cameraJump(next, zoom, slide(previous.fx, -u * px), slide(previous.fy, -v * px - map.clientHeight * 0.04))
    if (t < 1) spinning = requestAnimationFrame(tick)
    else spinning = 0
  }
  stopSpin()
  spinning = requestAnimationFrame(tick)
}
export function flipBoard() {
  if (!table || spinning || drag || flipHome) return
  const start = { angle, fx, fy, magnify }
  if (reduce()) {
    inspect(null)
    table.closeMenu()
    orbitTo(boardView(wrap(angle.turn + 180), angle.tilt))
    update()
    return
  }
  const at = performance.now()
  beginFlip(start)
  // Pitch through a full turn. A mid-flight hold presents the underside;
  // zoom out first so that a close-up never turns into a blank viewport.
  function tick(now) {
    const t = Math.max(0, (now - at) / 1650)
    if (t >= 1 || document.hidden) {
      stopSpin()
      return
    }
    const w = ramp(t / 0.195) * ramp((1 - t) / 0.195)
    const low = (start.angle.tilt + 72) / 360
    const f = t < 0.455 ? low * ramp((t - 0.085) / 0.37) : low + (1 - low) * ramp((t - 0.526) / 0.4)
    const next = boardView(start.angle.turn, start.angle.tilt - 360 * f)
    cameraJump(next, start.magnify * (1 - w) + 0.834 * w, start.fx * (1 - w), start.fy * (1 - w))
    spinning = requestAnimationFrame(tick)
  }
  spinning = requestAnimationFrame(tick)
}
// Pull past the shallowest playable pitch to lift the board by hand.
// Keep the saved camera separate from the temporary presentation so a
// tab change, cancellation or screenshot cover can never trap it upside down.
function dragTable(turn, dy) {
  const height = Math.min(1, Math.max(0.46, map.clientHeight / 520))
  const pitch = drag.angle.tilt - (dy * 0.252) / height
  const pull = ((12 - pitch) * height) / 0.252 - 21
  if (reduce() || pull <= 0) {
    if (flipHome) stopSpin()
    drag.lift = null
    orbitTo(boardView(turn, Math.min(89.6, Math.max(12, pitch))))
    return
  }
  if (!drag.lift) {
    orbitTo(boardView(turn, 12))
    drag.lift = { fx, fy }
    beginFlip({ angle: drag.angle, magnify: drag.magnify, fx: drag.fx, fy: drag.fy })
  }
  const u = Math.min(1, pull / Math.min(236, Math.max(92, map.clientHeight * 0.26)))
  drag.lift.u = u
  const w = ramp(u * 1.65)
  angle = painted = boardView(turn, 12 - 94 * u)
  magnify = drag.magnify * (1 - w) + 0.834 * w
  fx = drag.lift.fx * (1 - w)
  fy = drag.lift.fy * (1 - w)
  map.dataset.flip =
    u >= 0.44 ? '松开翻面' : drag.near ? '继续上拖翻面 · 松开还原' : '继续下拖翻面 · 松开还原'
}
function settleFlip(complete) {
  const from = { angle, fx, fy, magnify }
  const goal = flipHome
  delete map.dataset.flip
  const start = performance.now()
  const length = complete ? 1030 : 514
  function tick(now) {
    if (!flipHome) return
    const t = Math.max(0, (now - start) / length)
    if (t >= 1 || document.hidden || reduce()) return stopSpin()
    const k = ramp(t)
    const tilt =
      from.angle.tilt +
      (goal.angle.tilt - (complete ? 360 : 0) - from.angle.tilt) * ramp(t / (complete ? 0.87 : 1))
    const turn = wrap(from.angle.turn + wrap(goal.angle.turn - from.angle.turn) * k)
    const v = complete ? ramp((t - 0.705) / 0.295) : k
    const h = complete ? 1 - ramp(t / 0.205) : 1 - v
    cameraJump(
      boardView(turn, tilt),
      from.magnify * h + goal.magnify * v + 0.834 * (1 - v - h),
      from.fx * h + goal.fx * v,
      from.fy * h + goal.fy * v,
    )
    spinning = requestAnimationFrame(tick)
  }
  spinning = requestAnimationFrame(tick)
}
let evening = get('night') === '1'
export function displayModes() {
  if (!map?.isConnected) return
  const toggle = map.querySelector('.night-mode')
  if (!toggle) return
  toggle.setAttribute('aria-pressed', String(evening))
  toggle.innerHTML = icon(evening ? 'sun' : 'moon', 15) + (evening ? '白天' : '夜景')
  toggle.title = evening ? '切回白天' : '点亮路灯，切换夜景'
  map.classList.toggle('at-night', evening)
  table?.setNight?.(evening)
  const speed = map.querySelector('.speed-mode')
  speed.textContent = S.motionSpeed + '×'
  speed.setAttribute('aria-label', '播放速度 ' + S.motionSpeed + ' 倍，点击切换')
}
export function toggleNight() {
  evening = !evening
  setNightMusic(evening)
  put('night', evening ? '1' : '0')
  displayModes()
}
function modeLabel() {
  map.classList.toggle('three-board', !!table)
  map.classList.toggle('board-loading', loading)
  const switcher = map.querySelector('.depth-mode')
  switcher.textContent = table ? '轻量' : '立体'
  switcher.title = table ? '切换为轻量平面图' : '切换为立体棋盘'
  switcher.disabled = loading
  map.querySelector('.flip-board').hidden = !table
  displayModes()
}
// A replay can be requested from the ledger before the first lazy import
// finishes. Hold both the start position and the clock until a map is visible.
function resumeMap() {
  if (queuedLocation) {
    const { pos, doZoom, stops } = queuedLocation
    queuedLocation = null
    locate(pos, doZoom, stops)
  }
  if (motion?.pending) {
    const pending = motion
    motion = null
    pending.pending = false
    travel(game(), pending)
  }
}
function fallback(message) {
  cancelDrag()
  generation++
  loading = false
  stopSpin()
  table?.dispose()
  table = null
  modeLabel()
  angle = painted = viewpoint()
  magnify = Math.min(maxZoom(), magnify)
  fx = fy = 0
  redraw(game())
  resumeMap()
  if (message) toast(message)
}
async function enableTable(saved) {
  const stamp = ++generation
  const root = map
  loading = true
  modeLabel()
  try {
    const { createTable } = await import('./table-renderer.js')
    if (stamp !== generation || !root.isConnected || S.report) return
    const canvas = document.createElement('canvas')
    canvas.className = 'board-surface'
    canvas.setAttribute('aria-label', '立体棋盘。拖动平移，右键旋转，点自己的人物互动。')
    root.querySelector('.board-surface').replaceWith(canvas)
    const attrs = { alpha: true, antialias: true, powerPreference: 'high-performance' }
    if (!canvas.getContext('webgl2', attrs) && !canvas.getContext('webgl', attrs))
      throw new Error('WebGL unavailable')
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        if (generation !== stamp || !table || !map?.isConnected) return
        unavailable = true
        fallback('图形设备暂不可用，已切换到轻量视图。')
      },
      { once: true },
    )
    const model = createTable(root, { info: openSite, focus: portraitView, share: shareGesture })
    table = model
    loading = false
    modeLabel()
    angle = painted = saved?.angle?.table ? saved.angle : boardView()
    if (!saved?.angle?.table) {
      fx = 0
      fy = 0
    }
    hoverTarget = null
    $('#map-tip').hidden = true
    $('#design').replaceChildren()
    $('#plan-team').replaceChildren()
    $('#preview').replaceChildren()
    $('#guides').replaceChildren()
    table.sync()
    figures(game(), motion?.move.who)
    showGuides()
    update()
    if (!saved && S.room?.game && map.clientWidth < 640 && map.clientWidth < map.clientHeight)
      locate(game().players[S.room.you].pos)
    resumeMap()
  } catch (error) {
    if (stamp !== generation || !root.isConnected || S.report) return
    console.warn('3D 棋盘暂不可用', error)
    unavailable = true
    fallback('当前浏览器无法启用立体棋盘，已使用轻量视图。')
  }
}
export function receiveGesture(id, kind) {
  if (table && !motion && !flipHome && !S.dialog && !S.aim && !reduce()) table.react(id, kind)
}
export function switchDepth() {
  if (!map?.isConnected || loading) return
  if (motion) return toast('抵达后可以切换视图')
  inspect(null)
  setOrbit(false)
  preferDepth = !table
  put('depth', preferDepth ? '1' : '0')
  if (!preferDepth) fallback()
  else {
    unavailable = false
    void enableTable()
  }
}

let map, scene, cast, mini, view, observer, queuedLocation
let scale = 1,
  fx = 0,
  fy = 0,
  magnify = 1,
  camera = null
let drag = null,
  slid = false,
  contacts = new Map(),
  pinch = null
let lastSerial = 0,
  motion,
  openSite,
  cancelTarget,
  angle = viewpoint(),
  painted = angle,
  rotating = false,
  hoverTarget,
  lastLots
const screen = (pos) => angle.place(coordinates(pos))
const project = (x, y, z) => angle.place(xy(x, y), z)
const bounds = [...turns, ...branches.flatMap((b) => [b.center, ...b.steps])].map(([x, y]) => xy(x, y))
let fitted, cameraSize
function baseScale() {
  if (angle.table) return angle.fit(map.clientWidth, map.clientHeight, S.rules)
  if (fitted?.camera !== angle) {
    const points = bounds.map((p) => angle.place(p))
    const w = Math.max(W, ...points.map(([x]) => Math.abs(2 * x - W) + 155))
    const h = Math.max(H, ...points.map(([, y]) => Math.abs(2 * y - H) + 216))
    fitted = { camera: angle, w, h }
  }
  return Math.min(map.clientWidth / fitted.w, map.clientHeight / fitted.h)
}
const ring = (x, y, r, c, w, attrs = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.69}" stroke="${c}" stroke-width="${w}" fill="none" ${attrs}/>`
const legend = (id) =>
  `<span data-symbol="${id}"><svg width="21" height="21" viewBox="-32 -32 64 64">${streetIcon(id)}</svg>${symbolName[id]}</span>`
const layoutKey = () => [S.rules.hospital, S.rules.jail, S.rules.lottery].join()
let layout,
  switchingGame = false
function start() {
  switchingGame = false
  layout = layoutKey()
  const track = branches
    .filter((b) => S.rules[b.type])
    .map(
      (b) =>
        `<path d="M${[b.center, ...b.steps].map(pt).join('L')}" stroke="${b.color}" fill="none" stroke-width="26" opacity=".75"/>`,
    )
    .join('')
  $('#grid').innerHTML =
    `<div class="plan-canvas" aria-label="园区平面图。左键平移，右键拖动旋转与俯仰，滚轮缩放，按 0 复位">
    <svg id="city" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
       <g id="design"></g><g id="preview" pointer-events="none"></g><g id="guides" pointer-events="none"></g>
    </svg>
    <svg id="cast" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
       ${actorLighting()}<g id="plan-team"></g><g id="traveler" pointer-events="none"></g>
    </svg>
    <canvas class="board-surface"></canvas><div class="board-labels"></div>
    <div class="board-loading-message">正在布置棋盘…</div>
    <div class="piece-controls" hidden aria-label="人物互动"></div>
    <div class="map-nav concept-nav">
      <svg id="mini" viewBox="-100 -65 2664 1620" aria-label="小地图，点按定位">
        ${track}<path d="M${turns.map(pt).join('L')}Z" stroke="#c3d0ca" stroke-width="42" fill="#f1f6f3" stroke-linejoin="round"/>
        <polygon id="viewbox" fill="#1a8a66" fill-opacity=".035" stroke="#198a69" stroke-width="18" stroke-linejoin="round"/>
        <g id="mini-targets" pointer-events="none"></g><g id="mini-team"></g><circle id="mini-move" r="72" stroke="white" stroke-width="23" visibility="hidden"/>
      </svg>
      <div>${ib('out', 'minus', '缩小', 14)}<span class="scale">100%</span>${ib('in', 'plus', '放大', 14)}
      <i></i>${ib('locate', 'pin', '定位到我', 15)}${ib('reset', 'focus', '重置视角（0）', 15)}</div>
    </div>
    <div class="orbit-tools">
      ${button('orbit', icon('cycle', 15) + '<span>旋转</span>', 'orbit-mode', 'aria-pressed="false" title="按住右键直接拖转，长按看背面。也可点击切换模式或按 Shift 加左键。上下调俯仰，左右旋转。立体模式下从上沿往下拖或从下沿往上拖可翻面"')}
      ${button('flipBoard', icon('redo', 15) + '<span>翻转</span>', 'orbit-mode flip-board', 'hidden title="翻转棋盘，再回到当前视角"')}
      ${button('depth', '', 'orbit-mode depth-mode')}
      ${button('night', '', 'orbit-mode night-mode')}
      ${button('speed', S.motionSpeed + '×', 'orbit-mode speed-mode', 'title="切换动画速度，房主可在房间明细设置人机速度"')}
      <output class="orbit-angle" hidden></output>
    </div>
    <div id="move-notice" hidden></div>
    <div id="aim-bar" role="group" aria-label="选择道具目标" hidden></div>
    <div id="map-action"></div>
    <div id="map-tip" role="tooltip" hidden></div>
    <div class="legend-card" data-a="roadInfo">
      <div class="legend-title">路面图例 <span>120 格 · 14 个街区</span></div>
      <div class="legend-items">${['chance', ...(S.rules.lottery ? ['lottery'] : []), 'shop', 'gift', 'cash', 'supply', 'turn', ...(S.rules.hospital ? ['hospital'] : []), ...(S.rules.jail ? ['jail'] : [])].map(legend).join('')}</div>
    </div>
    <div class="zoom-help">${button('reset', icon('focus', 15) + '重置视角', 'reset-label')}</div>
  </div>`
  map = $('.plan-canvas')
  scene = $('#city')
  cast = $('#cast')
  mini = $('#mini')
  view = $('#viewbox')
  lastSerial = game().serial || 0
  angle = painted = camera?.angle && !camera.angle.table ? camera.angle : viewpoint()
  rotating = false
  hoverTarget = null
  lastLots = null
  fx = camera?.fx || 0
  fy = camera?.fy || 0
  magnify = S.zoom / 100
  bind()
  observer?.disconnect()
  observer = new ResizeObserver(update)
  observer.observe(map)
  if (preferDepth && !unavailable) void enableTable(camera)
  else modeLabel()
  update()
  if (!loading && !camera && S.room?.game && map.clientWidth <= 640 && map.clientWidth < map.clientHeight)
    locate(game().players[S.room.you].pos)
}
function facing(pos, dir, ride) {
  const [x, y] = screen(pos),
    [u, v] = screen(nextStop(pos, dir))
  // Stationary pedestrians face the viewer so their avatar is identifiable.
  return ride === 'walk' ? { flip: u < x, bearing: 1.08 } : heading(u - x, v - y, ride)
}
function figures(g, who = -1) {
  const positions = g.players.map((p, i) =>
    p.out || i === who ? -1 : motion?.next?.move.who === i ? motion.next.move.from : p.pos,
  )
  if (table) table.figures(g, positions, who)
  if (!table && !loading) {
    const pieces = []
    for (const pos of new Set(positions)) {
      if (pos < 0) continue
      const [x, y] = screen(pos),
        list = positions.flatMap((v, i) => (v === pos ? [i] : []))
      const crowded =
        list.length > 1 ||
        positions.some((other) => {
          if (other < 0 || other === pos) return false
          const [u, v] = screen(other)
          return Math.abs(u - x) < 133 && Math.abs(v - y) < 131
        })
      for (const i of list) {
        const c = colors[i],
          p = g.players[i],
          main = g.current === i && g.phase !== 'done',
          you = i === S.room?.you
        const name = esc([...p.name].slice(0, 5).join(''))
        const width = Math.max(69, 23 * Math.min(5, [...p.name].length) + (you ? 65 : 27))
        // Leave the active token on its true path. Other players waiting
        // at the same stop form a compact second row behind it.
        const lead = list.includes(g.current) ? g.current : list[0]
        const slot = list.filter((j) => j !== lead).indexOf(i)
        const offset = slot - (list.length - 2) / 2
        const px = slot < 0 ? x : x + offset * 58 - 6,
          py = slot < 0 ? y : y - 104 + offset * 6
        const top = list.length === 1 && ((pos > 0 && pos < 30) || pos >= 120) && y > 170
        const m = you && rollable() ? S.modeTravel : 'walk'
        const bg = main && mine() ? '#fffbe4' : '#ffffff'
        const dir = facing(pos, p.detour ? -1 : 1, m)
        const status = p.wait
          ? (p.status === 'hospital' ? '住院' : '服刑') + ' ' + p.wait
          : p.stay
            ? '停' + p.stay.left + '次'
            : p.detour
              ? '反向'
              : ''
        const badge = status
          ? `<g transform="translate(${width / 2 + 41} 0)"><rect x="-38" y="-16" width="76" height="33" rx="9" fill="${p.wait ? '#805b50' : '#935920'}" stroke="white" stroke-width="2.5"/>
        <text y="7" text-anchor="middle" font-size="20" fill="#fff">${status}</text></g>`
          : ''
        const nameplate = `<g transform="translate(${px} ${py + (top ? -121 : 45)})">
        <rect x="${-width / 2}" y="-16" width="${width}" height="33" rx="9" fill="${c}" stroke="${bg}" stroke-width="2.7"/>
        <text y="8" text-anchor="middle" fill="white" font-size="21" font-weight="600">${name}${you ? ' · 我' : ''}</text>${badge}
      </g>`
        const glyph =
          slot < 0
            ? actor(i, px, py + 11, m, dir.flip, dir.bearing)
            : `<g transform="translate(${px} ${py + 10}) scale(.82)">${actor(i, 0, 0, m, dir.flip, dir.bearing)}</g>`
        const content = `<g class="map-person" data-person="${i}" data-stop="${pos}" data-x="${x}" data-y="${y}"><title>${esc(p.name)} · ${pos >= 120 ? '回程支路' : '第 ' + (pos + 1) + ' 格'}</title>
        ${main ? ring(px, py + 6, 43, c, 4) : ''}${glyph}${p.stay ? `<text x="${px + 25}" y="${py - 88}" class="sleeping-letters">Z z</text>` : ''}${crowded && !main ? '<g class="nearby-name">' + nameplate + '</g>' : nameplate}</g>`
        if (main) pieces.push(content)
        else pieces.unshift(content)
      }
    }
    $('#plan-team').innerHTML = pieces.join('')
  }
  const miniatures = miniPlayers(positions)
  const lines = miniatures.map(
    ({ id, cx, cy, x, y }) => `<path d="M${x} ${y}L${cx} ${cy}" stroke="${colors[id]}" stroke-width="22"/>`,
  )
  const heads = miniatures.map(
    ({ id, cx, cy, pos }) =>
      `<g data-pin="${pos}" data-view-seat="${id}" transform="translate(${cx - 119} ${cy - 119})"><title>${esc(g.players[id].name)}</title>${portrait(id, 238)}</g>`,
  )
  $('#mini-team').innerHTML = lines.join('') + heads.join('')
}

function markTargets(els) {
  if (!S.aim && !map.classList.contains('aiming')) return
  const items = aimChoices()
  const bar = $('#aim-bar')
  map.classList.toggle('aiming', !!items.length)
  const direct = directTool(S.aim)
  map.dataset.aim = items.length ? S.aim : ''
  map.querySelectorAll('.possible').forEach((el) => el.classList.remove('possible'))
  $('#mini-targets').replaceChildren()
  bar.hidden = !items.length
  if (!items.length) {
    bar.replaceChildren()
    return
  }
  clearNotice()
  const active = items[S.aimIndex]
  const text = active
    ? aimLabel(active)
    : S.aim === 'plan'
      ? '点骰面或路格出发'
      : S.aim === 'wreck'
        ? '点楼即拆 · 右键取消'
        : items[0].offset
          ? '点路面放置 · 右键取消'
          : (S.aim === 'eventLot' ? '点对手的大地改建' : S.aim === 'build' ? '点楼升级' : '点楼降级') + ' · ' + items.length + ' 宗'
  const detail = active && S.aim === 'plan' ? stopText(active.pos) : ''
  const faces = S.aim === 'plan' ? '<div class="step-faces">' + Array.from({ length: 6 }, (_, i) => {
    const target = items[i]
    const label = (i + 1) + ' 点 · ' + (target
      ? aimLabel(target) + ' · ' + stopText(target.pos) : '前方有路障，不可到达')
    return button('aimStep:' + (i + 1), diceLine([i + 1]), active === target && target ? 'selected' : '',
      `aria-label="${esc(label)}" title="${esc(label)}" ${target ? '' : 'disabled'}`)
  }).join('') + '</div>' : ''
  const title = S.aim === 'eventLot' ? (game().choice === 'park' ? '公园改造' : '机器人改建队') : S.cat.tools[S.aim].name
  bar.innerHTML = `<b>${title}</b>${faces}
     ${ib('aimMove:-1', 'left', '上一个可选位置', 16)}
     ${active ? button('aimPick', esc(text) + (detail ? '<small>' + esc(detail) + '</small>' : ''), 'aim-pick', direct ? 'title="点击立即使用"' : 'title="查看目标并确认"') : '<span>' + esc(text) + '</span>'}
     ${ib('aimMove:1', 'right', '下一个可选位置', 16)}
     ${button('aimList', direct ? '详情' : '列表', 'aim-text')}
     ${button('aimOff', '取消', 'aim-text')}`
  const miniMarks = []
  for (const item of items) {
    const { pos } = item,
      lot = road[pos]?.plot
    const choice = active === item
    const [mx, my] = coordinates(pos)
    miniMarks.push(
      `<circle cx="${mx}" cy="${my}" r="${choice ? 62 : 33}" stroke="#fff" stroke-width="10" fill="${item.offset < 0 ? '#3667ae' : '#0d7556'}"/>`,
    )
    map
      .querySelectorAll(
        S.aim === 'wreck'
          ? `.plan-lot[data-plot="${lot?.id}"]`
          : item.offset
            ? `[data-road="${pos}"]`
            : `[data-road="${pos}"],.plan-lot[data-plot="${lot?.id}"]`,
      )
      .forEach((el) => el.classList.add('possible'))
    if (S.aim === 'plan') continue
    if (S.aim === 'wreck' && lot) {
      const [u, v] = project(lot.x, lot.y, 55)
      els.push(
        `<g data-plot="${pos}" transform="translate(${u} ${v})" pointer-events="visiblePainted"><circle r="24" fill="${choice ? '#efaf41' : '#12835d'}" stroke="white" stroke-width="4"/><image href="/cursor-wreck.svg" x="-18" y="-18" width="36" height="36"/></g>`,
      )
      continue
    }
    const [x, y] = screen(pos)
    if (item.offset) {
      els.push(`<g data-road="${pos}" transform="translate(${x} ${y})" pointer-events="visiblePainted">
        <circle r="${choice ? 31 : 25}" stroke="#fff" stroke-width="4" fill="${item.offset > 0 ? '#126f54' : '#3667ae'}"/>
        <text text-anchor="middle" y="8" font-size="23" font-weight="700" fill="#fff">${item.offset > 0 ? '前' : '后'}${Math.abs(item.offset)}</text></g>`)
      continue
    }
    els.push(`<g transform="translate(${x} ${y})">
      <circle r="${choice ? 31 : 23}" stroke="#fff" stroke-width="4" fill="#126f54"/>
      <path d="M-9 0 -3 7 11-8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`)
  }
  $('#mini-targets').innerHTML = miniMarks.join('')
}
export function showGuides(steps = 0) {
  if (!map?.isConnected) return
  if (S.aim) steps = S.aim === 'plan' ? 6 : 0
  const g = game(),
    target = g.players[g.current],
    last = g.last,
    els = []
  if (table || loading) {
    markTargets(els)
    if (table)
      table.guide(
        g,
        rollable() ? pathChoices(target, g.current, g.plots, steps, g.returnRoad) : [],
        S.aim ? aimChoices() : [],
      )
    return
  }
  if (last) {
    const [x, y] = screen(last.to)
    els.push(ring(x, y, 40, '#fff', 10), ring(x, y, 40, colors[last.who], 5))
  }
  if (g.phase !== 'done' && S.room?.game) {
    const [x, y] = screen(target.pos)
    els.push(ring(x, y, 51, colors[g.current], 6, 'stroke-dasharray="11 7"'))
    if (rollable()) {
      for (const { pos, arg: i } of pathChoices(target, g.current, g.plots, steps, g.returnRoad)) {
        const [u, v] = screen(pos)
        const [x, y] =
          marks[pos] || pos >= 120
            ? badgePosition(
                [u, v],
                screen(nextStop(pos, 1)),
                road[pos]?.corner ? screen(nextStop(pos, -1)) : null,
              )
            : [u, v - 3]
        const small = S.aim && isSmallScreen()
        const active = S.aim && i === S.aimIndex + 1
        if (active) els.push(ring(u, v - 3, 42, '#0c6655', 5))
        const badge = S.aim ? `data-road="${pos}" pointer-events="visiblePainted"` : ''
        const color =
          ['audit', 'pit'].includes((g.plots[pos] ?? g.returnRoad?.[pos])?.hazard)
            ? '#a45538'
            : colors[g.current]
        els.push(`<g ${badge} class="route-step">
          ${small ? `<rect x="${x - 32}" y="${y - 32}" width="64" height="64" rx="32" fill="transparent"/>` : ''}
          <circle cx="${x}" cy="${y}" r="${active ? 23 : small ? 21 : 18}" stroke="#fff" stroke-width="3" fill="${color}"/>
          <text pointer-events="none" font-size="${small ? 25 : 22}" font-family="Arial" fill="white" font-weight="bold" text-anchor="middle" x="${x}" y="${y + 7.5}">${i}</text></g>`)
      }
    }
  }
  for (const p of sites) {
    if (!p.due) continue
    const [x, y] = project(p.x, p.y, 48)
    els.push(
      `<circle cx="${x}" cy="${y}" r="18" fill="#bb5844" stroke="white" stroke-width="3"/><text x="${x}" y="${y + 7}" font-size="20" fill="white" text-anchor="middle">拆</text>`,
    )
  }
  markTargets(els)
  $('#guides').innerHTML = els.join('')
  $$('.plan-lot.active').forEach((el) => el.classList.remove('active'))
  const anchor = S.cat.sites[S.pos]?.anchor
  if (anchor != null) $('.plan-lot[data-plot="' + anchor + '"]')?.classList.add('active')
}
function redraw(g) {
  painted = angle
  inspect(null)
  $('#design').innerHTML = withProjection(angle, () => graphics(S.rules))
  showGuides()
  figures(g, motion?.move.who)
  update()
}
function clearMotion() {
  if (!motion) return
  motion.toss?.cancel()
  cancelAnimationFrame(motion.id)
  motion = null
  if (map?.isConnected) {
    $('#traveler').replaceChildren()
    $('#mini-move').setAttribute('visibility', 'hidden')
  }
}
export function onArrival(fn) {
  if (!motion) return fn()
  const active = motion.next || motion
  active.callbacks.push(fn)
}
function markerFrame() {
  if (!map?.isConnected) return
  const projectAt = (point, height) => {
    const [u, v] = angle.place(point, height)
    return [map.clientWidth / 2 + fx + (u - W / 2) * scale,
      map.clientHeight / 2 + fy + (v - H / 2) * scale]
  }
  positionMarkers(projectAt, scale)
  positionConstruction(projectAt, scale, !!table && (angle.tilt < 8 || angle.tilt > 93))
}
export function markResult(row, manual = false) {
  const g = game()
  const marked = showResult(map, g, row, manual)
  if (!manual && g.last?.serial === row.serial && row.turn && S.tab === 'map') {
    const m = g.last
    if (marked && !row.blocked && !(m.steps > 0 && m.path?.includes(0))) clearNotice()
    else finishNotice(g, m)
  }
  markerFrame()
}
export function markRoute(route, kind) {
  showRoute(map, game(), route, S.room.you, kind)
  markerFrame()
}
// A bot can finish a turn before a long drive has been painted. Compress
// the remaining segment and start the next one at its own origin, without
// slowing the room clock or making a real player wait for an animation.
export function replayMove() {
  const g = game(),
    m = g.last
  if (motion) return '正在移动，抵达后可回看'
  if (!m?.path?.length || S.report || !map?.isConnected) return '还没有可回看的路线'
  if (!S.movement || matchMedia('(prefers-reduced-motion: reduce)').matches) return '当前已关闭移动动画'
  locate(m.from)
  travel(g, { move: m, replay: true, callbacks: [], follow: true })
}

function queueMove(g, move) {
  const entry = { move, callbacks: [], follow: S.followPiece && move.who === S.room?.you && magnify > 1.12 }
  if (motion?.replay) clearMotion()
  if (!motion) return travel(g, entry)
  motion.next = entry
  motion.accelerateAt ??= performance.now()
  motion.toss?.hurry()
  figures(g, motion.move.who)
}
function travel(g, entry) {
  clearMarkers()
  if (loading) {
    entry.pending = true
    motion = entry
    return
  }
  if (spinning) stopSpin()
  if (flipHome || drag || pinch) entry.follow = false
  const m = entry.move
  figures(g, m.who)
  const ride = m.dice?.length === 2 ? 'bike' : m.dice?.length === 3 ? 'car' : 'walk'
  table?.closeMenu()
  const mover = $('#traveler'),
    dot = $('#mini-move')
  const path = [m.from, ...m.path].map((pos) => {
    if (table && (pos === 120 || pos === 125))
      return xy(branches[pos === 120 ? 0 : 1].center[0], branches[pos === 120 ? 0 : 1].center[1] + 0.505)
    return coordinates(pos)
  })
  const n = path.length - 1,
    ms = duration(
      n,
      ride,
      playbackRate(S.motionSpeed, entry.replay ? null : m.pace),
      entry.replay ? 0 : m.pace?.travelMs,
    )
  const color = colors[m.who]
  mover.innerHTML = `<g class="in-motion ${ride}"></g>`
  const doll = mover.firstElementChild
  let pose, bearing
  dot.setAttribute('visibility', 'visible')
  dot.setAttribute('fill', color)
  inspect(null)
  const run = (motion = entry)
  mover.setAttribute('visibility', 'hidden')
  dot.setAttribute('cx', path[0][0])
  dot.setAttribute('cy', path[0][1])
  const startX = fx,
    startY = fy
  clearNotice()
  let updateNotice
  let start
  function tick(now) {
    if (run !== motion) return
    if (!map?.isConnected || S.report) return clearMotion()
    start ??= performance.now()
    now = Math.max(start, now)
    const t = stepProgress(
      animationTime(now - start, ms, run.accelerateAt == null ? null : Math.max(0, run.accelerateAt - start)),
    )
    if (t >= 1 || document.hidden || !S.movement) {
      clearMotion()
      if (run.next && !document.hidden && S.movement) {
        travel(game(), run.next)
        return
      }
      figures(game())
      showGuides()
      if (run.follow) {
        const end = game().players[m.who].pos
        if (end !== m.path.at(-1)) locate(end, false)
        else {
          // A dropped frame can skip the final segment of the path.
          const [x, y] = angle.place(path[n])
          fx = (W / 2 - x) * scale
          fy = (H / 2 - y + 52) * scale
          update()
        }
      }
      finishNotice(game(), m)
      for (const callback of (run.next || run).callbacks) callback()
      return
    }
    mover.removeAttribute('visibility')
    updateNotice(t * n)
    const pt = pathPoint(path, t * n)
    const [x, y] = angle.place(pt)
    if (table) {
      table.step(
        m.who,
        ride,
        pt,
        pathPoint(path, t * n - 0.091),
        pathPoint(path, t * n + 0.091),
        t * n,
        Math.min(1, t * n * 5, (1 - t) * n * 5),
      )
    } else {
      const [a, b] = angle.place(pathPoint(path, t * n - 0.09))
      const [u, v] = angle.place(pathPoint(path, t * n + 0.09))
      const dir = heading(u - a, v - b, ride)
      if (bearing !== dir.bearing) {
        bearing = dir.bearing
        doll.innerHTML = actor(m.who, 0, 11, ride, false, bearing)
        pose = rig(doll, ride)
      }
      pose(t * n, Math.min(1, t * n * 5, (1 - t) * n * 5))
      mover.setAttribute('transform', `translate(${x} ${y})`)
      doll.setAttribute('transform', `scale(${dir.flip ? -1 : 1} 1)`)
    }
    dot.setAttribute('cx', pt[0])
    dot.setAttribute('cy', pt[1])
    if (run.follow && !drag && !pinch) {
      const k = Math.min(1, t * Math.max(1, n / 1.5))
      const ease = k * k * (3 - 2 * k)
      fx = startX * (1 - ease) + (W / 2 - x) * scale * ease
      fy = startY * (1 - ease) + (H / 2 - y + 52) * scale * ease
      update(true)
    }
    run.id = requestAnimationFrame(tick)
  }
  function leave() {
    if (run !== motion) return
    run.toss = null
    if (ride !== 'walk') effect(ride)
    updateNotice = startNotice(g, m, ride, entry.replay)
    run.id = requestAnimationFrame(tick)
  }
  run.toss = showDice(g, m, false, leave, entry.replay, table)
  if (!run.toss) leave()
}
function showDrops(indices) {
  const cells = []
  for (const pos of indices) {
    const kind = marks[pos]
    if (kind === 'cash' || kind === 'gift') cells.push({ pos, kind })
  }
  highlightDrops(map, cells)
  if (cells.length) markerFrame()
}
export function drawMap(onPick, onCancel) {
  openSite = onPick
  cancelTarget = onCancel
  if (!map?.isConnected) start()
  const g = game()
  const delta = updatePlan(g, S.cat)
  for (const [id, kind] of [['gift', 'bag'], ['cash', 'cash']]) {
    const legendItem = map.querySelector('[data-symbol="' + id + '"]')
    if (legendItem) legendItem.title = roadNote(kind, g)
  }
  $('#map-action').innerHTML = !S.room
    ? button('backups', icon('cycle', 15) + '示例棋盘 · 恢复对局', 'outline map-backup')
    : mine()
      ? button('side', icon('panels', 16) + (rollable() ? '轮到你 · 去掷骰' : '轮到你 · 查看操作'), 'primary')
      : ''
  const m = g.last,
    moved = m && m.serial !== lastSerial
  const animate = !S.resuming && S.movement && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!animate || (moved && !m.path?.length)) {
    clearMotion()
    clearNotice()
  }
  map.classList.toggle('minimal', !S.movement)
  if (S.aim) table?.closeMenu()
  if (switchingGame) highlightDrops()
  else if (lastLots && delta.icons && !S.resuming) showDrops(delta.fresh)
  if (!lastLots || delta.lots.length || delta.tiles.size) {
    const full = !lastLots
    const changes = switchingGame ? [] : lotChanges(lastLots, sites, g.activity?.at(-1)?.changes)
    lastLots = new Map(sites.map((p) => [p.id, { level: p.level, owner: p.owner }]))
    if (table || loading) {
      inspect(null)
      table?.sync(full ? null : delta, changes)
      showGuides()
    } else if (full) redraw(g)
    else {
      inspect(null)
      // Retain only the visual outline of the old building for the collapse.
      // The hit box and title on the parcel already represent the empty site.
      const falling = animate
        ? changes
            .filter((c) => c.effect === 'demolished')
            .map(({ id }) => [id, $('.plan-lot[data-plot="' + id + '"] .structure')])
        : []
      withProjection(painted, () => patchGraphics($('#design'), delta))
      for (const [id, old] of falling) {
        if (!old) continue
        old.classList.add('falling')
        $('.plan-lot[data-plot="' + id + '"] > g')?.append(old)
        setTimeout(() => old.remove(), constructionTime() + 50)
      }
      showGuides()
    }
    if (animate && changes.length) {
      map.style.setProperty('--build-time', constructionTime() + 'ms')
      startConstruction(map, changes)
      markerFrame()
      for (const { id, effect } of changes) $('.plan-lot[data-plot="' + id + '"]')?.classList.add(effect)
    }
  } else {
    table?.sync(delta, [])
    showGuides()
  }
  switchingGame = false
  if (moved && m.path?.length && animate) queueMove(g, m)
  else if (!motion) {
    figures(g)
    if (moved && S.followPiece && m.who === S.room?.you && magnify > 1.12) locate(g.players[m.who].pos, false)
  }
  lastSerial = g.serial || 0
}
function update(following = false) {
  if (!map?.isConnected) return
  const tracking = following === true && !!cameraSize
  const w = tracking ? cameraSize.w : map.clientWidth,
    h = tracking ? cameraSize.h : map.clientHeight
  if (!w || !h) return
  if (!tracking) cameraSize = { w, h }
  const base = tracking ? scale / magnify : baseScale()
  if (!tracking) scale = base * magnify
  const [sw, sh] = [W * scale, H * scale]
  const clamp = (n, m) => Math.max(-m, Math.min(m, n))
  if (table) {
    const [spanX, spanY] = angle.span.map((size) => size * scale * units)
    fx = clamp(fx, Math.max(0, spanX - w * 0.5) + w * 0.239)
    fy = clamp(fy, Math.max(0, spanY - h * 0.5) + h * 0.249)
  } else {
    fx = clamp(fx, Math.max(0, (sw - w) / 2) + w * 0.18)
    fy = clamp(fy, Math.max(0, (sh - h) / 2) + h * 0.2)
  }
  const x = (w - sw) / 2 + fx,
    y = (h - sh) / 2 + fy
  if (table) {
    table.updateFrame(
      angle,
      w,
      h,
      scale,
      fx,
      fy,
      magnify,
      following === true || (slid && !!drag) || map.classList.contains('flipping'),
    )
  } else {
    const preview = painted === angle ? '' : ` matrix(${angle.relative(painted).join(',')})`
    const pan = `translate(${x}px,${y}px) scale(${scale})`
    scene.style.transform = pan + preview
    cast.style.transform = pan
    if (angle !== painted) {
      for (const el of cast.querySelectorAll('[data-stop]')) {
        const [u, v] = screen(+el.dataset.stop)
        el.setAttribute('transform', `translate(${u - el.dataset.x} ${v - el.dataset.y})`)
      }
    }
    scene.classList.toggle('enlarged', magnify > 1.12)
  }
  markerFrame()
  const corners = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ]
  view.setAttribute(
    'points',
    corners.map(([u, v]) => angle.unplace([(u - x) / scale, (v - y) / scale]).join(',')).join(' '),
  )
  view.setAttribute('opacity', magnify <= 1 ? 0.25 : 1)
  if (following === true || flipHome) return
  S.zoom = S.mapZoom = Math.round(magnify * 100)
  $$('.scale').forEach((el) => {
    if (el.textContent !== S.zoom + '%') el.textContent = S.zoom + '%'
  })
  const zoom = $('[data-a="zoom"]')
  if (zoom.textContent.trim() !== S.zoom + '%') zoom.innerHTML = S.zoom + '% ' + icon('down', 12)
  $('#status input').max = maxZoom() * 100
  $('#status input').value = S.zoom
  const changed = table
    ? Math.abs(angle.turn - homeTurn) > 0.01 || Math.abs(angle.tilt - homePitch) > 0.01
    : angle.turn !== 2 || angle.tilt !== 0.9
  $('.zoom-help').hidden = !changed && magnify === 1 && fx === 0 && fy === 0
  const output = $('.orbit-angle')
  output.hidden = !rotating && !changed && !drag?.orbit
  const caption = table
    ? `方位 ${Math.round(wrap(angle.turn))}° · 俯角 ${Math.round(angle.tilt)}°`
    : `${Math.round(angle.turn - 2)}° · 俯角 ${Math.round((Math.asin(0.76 * angle.tilt) * 180) / Math.PI)}°`
  if (output.textContent !== caption) output.textContent = caption
  $('.legend-card').classList.toggle(
    'reduced',
    !!table || magnify > 1.12 || w < 1020 || changed || !$('.zoom-help').hidden,
  )
  const clearance = table ? h * 0.22 : (h - H * base) / 2 + base * 269
  const miniWidth = Math.min(194, Math.max(111, (clearance - 46) / 0.608), base * 339)
  map.style.setProperty(
    '--mini',
    (table ? Math.min(168, Math.max(114, Math.floor(w * 0.141))) : Math.max(110, Math.floor(miniWidth))) +
      'px',
  )
  map.classList.toggle('nav-compact', clearance < 122)
}
const clampZoom = (value) => Math.min(maxZoom(), Math.max(0.55, value))
export function zoomMap(percent, cx, cy) {
  if (map.classList.contains('flipping')) return
  if (spinning) stopSpin()
  const z = clampZoom(percent / 100)
  const k = z / magnify,
    b = map.getBoundingClientRect()
  const x = cx == null ? 0 : cx - b.left - b.width / 2,
    y = cy == null ? 0 : cy - b.top - b.height / 2
  fx = x - (x - fx) * k
  fy = y - (y - fy) * k
  magnify = z
  update()
}
export function locate(pos, doZoom = true, stops) {
  if (!map?.isConnected) return
  if (loading) {
    queuedLocation = { pos, doZoom, stops }
    return
  }
  stopSpin()
  inspect(null)
  if (doZoom) magnify = Math.max(magnify, isSmallScreen() ? 3.4 : 1.85)
  if (stops?.length && S.aim === 'plan') {
    // Frame the projected path, not its first stop. This also fits a route
    // around a corner or onto a return lane on a rotated phone-sized map.
    const points = [pos, ...stops].map(screen)
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y)
    const left = Math.min(...xs), right = Math.max(...xs)
    const top = Math.min(...ys), bottom = Math.max(...ys)
    const fit = Math.min((map.clientWidth - 52) / (right - left + 52),
      Math.max(100, map.clientHeight - 212) / (bottom - top + 76))
    const base = baseScale()
    magnify = clampZoom(Math.min(magnify, fit / base))
    fx = (W - left - right) * base * magnify / 2
    fy = (H - top - bottom) * base * magnify / 2 + 14
    update()
    return
  }
  const [x, y] = screen(pos)
  const k = baseScale() * magnify
  fx = (W / 2 - x) * k
  fy = (H / 2 - y + (table ? 47 : y < 320 ? -76 : 62)) * k
  if (map.clientWidth < 640 && map.clientHeight > map.clientWidth) {
    // Show more of the route and less empty space at the outer corners.
    fx += Math.max(-0.22, Math.min(0.22, x / W - 0.5)) * map.clientWidth
    fy += Math.max(-0.16, Math.min(0.16, y / H - 0.5)) * map.clientHeight
  }
  update()
}
export function resetMap() {
  queuedLocation = null
  stopSpin()
  cancelDrag()
  inspect(null)
  table?.closeMenu()
  magnify = 1
  fx = fy = 0
  if (motion) motion.follow = false
  setOrbit(false)
  if (table) cameraJump(boardView(), 1, 0, 0)
  else if (angle.turn !== 2 || angle.tilt !== 0.9) {
    angle = viewpoint()
    redraw(game())
  } else update()
}
// Keep the same WebGL context when the route hasn't changed. Each client can
// start a new game without rebuilding the city or recompiling its shaders.
export function reuseMap(newGame) {
  if (!map?.isConnected || !table || loading || layout !== layoutKey()) return false
  if (newGame) {
    clearMotion()
    clearNotice()
    lastSerial = game().serial || 0
    switchingGame = true
    clearConstruction()
    table.clearTurn()
    resetMap()
    if (S.room?.game && map.clientWidth < 640 && map.clientWidth < map.clientHeight)
      locate(game().players[S.room.you].pos)
  }
  return true
}
export function disposeMap(reset = false) {
  clearConstruction()
  clearMarkers()
  highlightDrops()
  queuedLocation = null
  focusSeat()
  generation++
  loading = false
  stopSpin()
  table?.dispose()
  table = null
  observer?.disconnect()
  clearNotice()
  camera = reset ? null : { fx, fy, angle }
  clearMotion()
  drag = null
  contacts.clear()
  pinch = null
}
function miniMove(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(mini.getScreenCTM().inverse())
  if (magnify < 1.35) magnify = isSmallScreen() ? 3 : 1.9
  const k = baseScale() * magnify
  const [x, y] = angle.place([p.x, p.y])
  fx = (W / 2 - x) * k
  fy = (H / 2 - y) * k
  update()
}
function setOrbit(on) {
  rotating = on
  $('.orbit-mode').setAttribute('aria-pressed', String(on))
  $('.orbit-mode span').textContent = on ? '旋转中' : '旋转'
  map.classList.toggle('orbit', on)
}
export function toggleOrbit() {
  if (!map?.isConnected) return
  setOrbit(!rotating)
  update()
}
function orbitTo(next, from, to) {
  const previous = angle
  angle = next
  const change = table ? panAfterOrbit : anchoredPan
  const offsets = change(previous, next, scale, baseScale() * magnify, [fx, fy], from, to)
  if (table) painted = angle
  fx = offsets[0]
  fy = offsets[1]
}
function inspect(target) {
  focusSeat(table ? target?.person : target?.dataset?.person)
  if (table) {
    table.inspect(target)
    return
  }
  if (hoverTarget === target) return
  hoverTarget?.removeAttribute('aria-describedby')
  if (hoverTarget) scene.querySelectorAll('.related').forEach((el) => el.classList.remove('related'))
  hoverTarget = target
  const tip = $('#map-tip'),
    ghost = $('#preview')
  ghost.replaceChildren()
  tip.hidden = !target
  if (!target) return
  const { plot, road: mark } = target.dataset
  const pos = +(plot ?? mark)
  const hint = mapHint(pos, plot != null, game(), S.cat, S.room?.you ?? 0)
  if (S.aim) hint.preview = null
  else if (road[pos]?.plot) {
    const selected = road[pos].plot
    if (selected.big) {
      scene.querySelector('.plan-lot[data-plot="' + selected.id + '"]')?.classList.add('related')
      for (let i = selected.id - 1; i <= selected.id + 1; i++)
        scene.querySelector('.road-tile[data-road="' + i + '"]')?.classList.add('related')
    } else {
      const owner = selected.owner >= 0 ? selected.owner : S.room?.you
      if (owner != null)
        for (const site of sites) {
          if (site.street !== selected.street || (site.owner !== owner && site !== selected)) continue
          scene.querySelector('.plan-lot[data-plot="' + site.id + '"]')?.classList.add('related')
        }
    }
  }
  if (hint.preview) ghost.innerHTML = withProjection(angle, () => preview(hint.preview))
  tip.innerHTML = `<strong>${esc(hint.name)}</strong><span>${esc(hint.detail)}</span><small>${esc(hint.foot)}</small>`
  const nativeTitle = target.querySelector('title')
  if (nativeTitle) {
    target.setAttribute('aria-label', nativeTitle.textContent)
    nativeTitle.remove()
  }
  target.setAttribute('aria-describedby', 'map-tip')
  const box = target.getBoundingClientRect()
  const area = { left: box.left, right: box.right, top: box.top, bottom: box.bottom }
  if (hint.preview) area.top = Math.min(area.top, ghost.getBoundingClientRect().top)
  const avoid = map.querySelectorAll(
    '.map-person, .map-nav, .legend-card, .orbit-tools, .reset-label, #move-notice, #map-action, #aim-bar',
  )
  const [left, top] = placeTooltip(
    area,
    tip.getBoundingClientRect(),
    map.getBoundingClientRect(),
    [...avoid].map((el) => el.getBoundingClientRect()).filter((o) => o.width && o.height),
  )
  tip.style.left = left + 'px'
  tip.style.top = top + 'px'
}
// A stationary right press lifts the board for a peek. Ordinary pointer
// motion takes over immediately, using the original edge for both axes.
function peekBack(press) {
  if (!table || reduce()) return
  setTimeout(() => {
    if (drag !== press || slid || !table || reduce() || document.hidden || S.report || S.dialog) return
    const start = performance.now()
    const height = Math.min(1, Math.max(0.46, map.clientHeight / 520))
    const distance =
      ((press.angle.tilt - 12) * height) / 0.252 + 21 + Math.min(236, Math.max(92, map.clientHeight * 0.26))
    const step = (now) => {
      if (drag !== press || press.manual || !table || document.hidden || reduce() || S.report || S.dialog)
        return
      const u = ramp((now - start) / 660)
      press.peek = distance * u
      slid = true
      dragTable(press.angle.turn, press.peek)
      update()
      if (u < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, 520)
}
function cancelDrag() {
  contacts.clear()
  drag = null
  pinch = null
  map?.classList.remove('dragging')
}
function bind() {
  function hit(e) {
    const node = e.target.closest('[data-plot],[data-road],[data-person]')
    return (
      node?.dataset ??
      (table && e.target.classList.contains('board-surface') ? table.pick(e.clientX, e.clientY) : null)
    )
  }
  map.oncontextmenu = (e) => e.preventDefault()
  // Capture before the minimap or the orbit controller can grab a right drag.
  map.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 2 || !S.aim) return
      e.preventDefault()
      e.stopPropagation()
      cancelTarget?.()
    },
    true,
  )
  map.onpointerleave = () => inspect(null)
  for (const id of ['gift', 'cash']) {
    map.querySelector('[data-symbol="' + id + '"]').onpointerenter = () => {
      showDrops(road.filter((r) => marks[r.id] === id).map((r) => r.id))
    }
  }
  mini.onpointerdown = (e) => {
    e.stopPropagation()
    if (map.classList.contains('flipping')) return
    if (spinning) stopSpin()
    if (motion) motion.follow = false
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
    if (!e.deltaY) return
    if (motion) motion.follow = false
    inspect(null)
    const dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 100 : 1)
    const speed = e.ctrlKey ? 5 : 1
    zoomMap(
      magnify * 100 * Math.pow(1.13, -Math.sign(dy) * Math.min(1, (Math.abs(dy) * speed) / 100)),
      e.clientX,
      e.clientY,
    )
  }
  let centerX, centerY
  function gesture() {
    const [a, b] = [...contacts.values()]
    return {
      theta: Math.atan2(b.y - a.y, b.x - a.x),
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      x: (a.x + b.x) / 2 - centerX,
      y: (a.y + b.y) / 2 - centerY,
    }
  }
  map.onpointerdown = (e) => {
    if (
      ![0, 2].includes(e.button) ||
      (e.button !== 2 && e.target.closest('button')) ||
      e.target.closest('.map-nav,.legend-card,.orbit-tools,#aim-bar,.piece-controls') ||
      loading ||
      map.classList.contains('flipping')
    )
      return
    if (motion) motion.follow = false
    inspect(null)
    if (contacts.size >= 2) return
    if (spinning) stopSpin()
    contacts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    map.setPointerCapture(e.pointerId)
    const rect = map.getBoundingClientRect()
    centerX = rect.left + rect.width / 2
    centerY = rect.top + rect.height / 2
    if (contacts.size === 2) {
      pinch = gesture()
      map.classList.add('dragging')
      slid = true
      drag = null
      return
    }
    if (e.button === 2) e.preventDefault()
    const element = hit(e)
    const orbit = rotating || e.button === 2 || e.shiftKey
    drag = {
      x: e.clientX,
      y: e.clientY,
      fx,
      fy,
      element: e.button === 2 || e.shiftKey ? null : element,
      orbit,
      near: e.clientY > centerY,
      angle,
      magnify,
    }
    slid = false
    if (e.button === 2) peekBack(drag)
  }
  map.onpointermove = (e) => {
    if (!contacts.has(e.pointerId)) {
      if (!drag && !motion && e.pointerType === 'mouse' && !spinning && !loading) {
        const avatar = e.target.closest('[data-view-seat],[data-person]')
        if (avatar) {
          const id = avatar.dataset.viewSeat ?? avatar.dataset.person
          if (table) inspect({ person: id })
          else {
            if (hoverTarget) inspect(null)
            focusSeat(id)
          }
        } else inspect(table ? hit(e) : e.target.closest('[data-plot],[data-road]'))
      }
      return
    }
    contacts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (contacts.size === 2 && pinch) {
      const now = gesture()
      const dt = now.theta - pinch.theta
      const diff = (Math.atan2(Math.sin(dt), Math.cos(dt)) * 180) / Math.PI
      const next =
        Math.abs(diff) > 0.08
          ? table
            ? boardView(wrap(angle.turn + diff), angle.tilt)
            : viewpoint(angle.turn + diff, angle.tilt)
          : angle
      magnify = clampZoom((magnify * now.dist) / pinch.dist)
      orbitTo(next, [pinch.x, pinch.y], [now.x, now.y])
      update()
      pinch = now
      return
    }
    if (!drag) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.manual && Math.hypot(dx, dy) < 4) return
    drag.manual = true
    slid = true
    if (drag.orbit) {
      const { turn, pull } = orbitDrag(drag, dx, dy, map.clientWidth)
      if (table) dragTable(wrap(turn), pull + (drag.peek || 0))
      else orbitTo(viewpoint(turn, drag.angle.tilt - pull * 0.0019))
    } else {
      fx = drag.fx + dx
      fy = drag.fy + dy
    }
    map.classList.add('dragging')
    update()
  }
  map.onpointerup =
    map.onpointercancel =
    map.onlostpointercapture =
      (e) => {
        if (!contacts.delete(e.pointerId)) return
        if (pinch && contacts.size === 1 && e.type === 'pointerup') {
          // Let a pinch flow directly into a pan, without a new tap or
          // a second reprojection before the last finger leaves.
          const [remaining] = contacts.values()
          drag = {
            ...remaining,
            fx,
            fy,
            angle,
            magnify,
            orbit: rotating,
            near: remaining.y > centerY,
            element: null,
          }
          pinch = null
          slid = true
          return
        }
        if (!slid && e.type === 'pointerup') {
          const d = drag?.element
          if (d?.person == null) table?.closeMenu()
          if (d?.person != null) {
            if (!table?.interact(+d.person)) openSite(game().players[+d.person].pos, +d.person)
          } else if (d?.sail) table?.inspect(d)
          else if (d) openSite(+(d.plot ?? d.road), null, d.plot != null)
        }
        if (flipHome && drag?.lift) settleFlip(e.type === 'pointerup' && drag.lift.u >= 0.44)
        map.classList.remove('dragging')
        drag = null
        pinch = null
        if (table) update()
        else if (painted !== angle) redraw(game())
      }
}
