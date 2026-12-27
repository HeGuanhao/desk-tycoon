import { clearConstruction, startConstruction, positionConstruction, constructionTime } from './construction.js'
import { showDice } from './toss.js'
import { effect, setNightMusic } from './sound.js'
import { showRoute, showResult, showTitle, positionMarkers, clearMarkers, locatingProperty, highlightDrops } from './markers.js'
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
  orbitDrag,
  playbackRate,
  duration,
  stepProgress,
  pathPoint,
  animationTime,
} from './camera.js'
import { W, H, pt, xy } from './town.js'
import {
  road,
  turns,
  marks,
  sites,
  symbolName,
  updatePlan,
  coordinates,
  miniPlayers,
} from './plan-data.js'
import { streetIcon } from './avenues.js'
import { aimChoices, aimLabel, directTool, stopText, pathChoices } from './targeting.js'
import { startNotice, finishNotice, clearNotice, diceLine, salaryStep } from './movement-notice.js'
import { lotChanges } from './map-info.js'
import { branches } from './facilities.js'
import { portrait } from './people.js'

import { shareGesture } from './client.js'
import { boardView, panAfterOrbit, units, homeTurn, homePitch, wrap } from './table-view.js'

let table = null,
  loading = false,
  generation = 0,
  spinning = 0
const reduce = () => !S.movement || matchMedia('(prefers-reduced-motion: reduce)').matches
const maxZoom = () => isSmallScreen() ? 18 : 14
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
    angle = restore.angle
    magnify = restore.magnify
    fx = restore.fx
    fy = restore.fy
    if (map.isConnected) update()
  }
}
function cameraJump(next, k, x, y) {
  angle = next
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
  angle = boardView(turn, 12 - 94 * u)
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
  displayModes()
}
// A replay can be requested from the ledger before the first lazy import
// finishes. Hold both the start position and the clock until a map is visible.
function resumeMap() {
  if (queuedLocation) {
    const { pos, doZoom, stops, title } = queuedLocation
    queuedLocation = null
    if (title) markProperty(pos)
    else locate(pos, doZoom, stops)
  }
  if (motion?.pending) {
    const pending = motion
    motion = null
    pending.pending = false
    travel(game(), pending)
  }
}
function boardError(message) {
  cancelDrag()
  generation++
  loading = false
  stopSpin()
  const callbacks = (motion?.next || motion)?.callbacks || []
  clearMotion()
  table?.dispose()
  table = null
  modeLabel()
  const error = map.querySelector('.board-error')
  error.hidden = false
  error.innerHTML = '<b>' + esc('[DT-W501] ' + message) + '</b><span>请检查浏览器硬件加速设置后重试。</span>' +
    button('retryBoard', '重新加载立体棋盘', 'primary')
  callbacks.forEach((fn) => fn())
}
async function enableTable(saved) {
  map.querySelector('.board-error').hidden = true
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
        boardError('图形设备连接中断。')
      },
      { once: true },
    )
    const model = createTable(root, { info: openSite, focus: portraitView, share: shareGesture })
    table = model
    loading = false
    modeLabel()
    angle = saved?.angle?.table ? saved.angle : boardView()
    if (!saved?.angle?.table) {
      fx = 0
      fy = 0
    }
    $('#map-tip').hidden = true
    table.sync()
    figures(game(), motion?.move.who)
    showGuides()
    update()
    if (!saved && S.aim !== 'build' && S.room?.game && map.clientWidth < 640 && map.clientWidth < map.clientHeight)
      locate(game().players[S.room.you].pos)
    resumeMap()
  } catch (error) {
    if (stamp !== generation || !root.isConnected || S.report) return
    console.warn('3D 棋盘暂不可用', error)
    boardError('当前浏览器无法启用 WebGL。')
  }
}
export function receiveGesture(id, kind) {
  if (table && !motion && !flipHome && !S.dialog && !S.aim && !reduce()) table.react(id, kind)
}
export function retryBoard() {
  if (map?.isConnected && !table && !loading) void enableTable({ angle })
}

let map, mini, view, observer, queuedLocation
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
  angle = boardView(),
  rotating = false,
  lastLots
const screen = (pos) => angle.place(coordinates(pos))
let cameraSize
const baseScale = () => angle.fit(map.clientWidth, map.clientHeight, S.rules)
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
    `<div class="plan-canvas" aria-label="园区立体棋盘。左键平移，右键拖动旋转与俯仰，滚轮缩放，按 0 复位">
    <div class="board-error" role="alert" hidden></div>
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
      ${button('orbit', icon('cycle', 15) + '<span>旋转</span>', 'orbit-mode', 'aria-pressed="false" title="按住右键直接拖转，长按看背面。也可点击切换模式或按 Shift 加左键。上下调俯仰，左右旋转。从上沿往下拖或从下沿往上拖可翻面"')}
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
  mini = $('#mini')
  view = $('#viewbox')
  lastSerial = game().serial || 0
  angle = camera?.angle || boardView()
  rotating = false
  lastLots = null
  fx = camera?.fx || 0
  fy = camera?.fy || 0
  magnify = S.zoom / 100
  bind()
  observer?.disconnect()
  observer = new ResizeObserver(update)
  observer.observe(map)
  void enableTable(camera)
  update()
}
function figures(g, who = -1) {
  const positions = g.players.map((p, i) =>
    p.out || i === who ? -1 : motion?.next?.move.who === i ? motion.next.move.from : p.pos,
  )
  if (table) table.figures(g, positions, who)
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

function markTargets() {
  if (!S.aim && !map.classList.contains('aiming')) return
  if (S.aim === 'build' && map.dataset.aim !== 'build') {
    // A last roll can still be animating when the upgrade picker opens.
    if (motion) motion.follow = false
    if (motion?.next) motion.next.follow = false
    if (loading) queuedLocation = null
  }
  const items = aimChoices()
  const bar = $('#aim-bar')
  map.classList.toggle('aiming', !!items.length)
  const direct = directTool(S.aim)
  map.dataset.aim = items.length ? S.aim : ''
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
    const { pos } = item
    const choice = active === item
    const [mx, my] = coordinates(pos)
    miniMarks.push(
      `<circle cx="${mx}" cy="${my}" r="${choice ? 62 : 33}" stroke="#fff" stroke-width="10" fill="${item.offset < 0 ? '#3667ae' : '#0d7556'}"/>`,
    )
  }
  $('#mini-targets').innerHTML = miniMarks.join('')
}
export function showGuides(steps = 0) {
  if (!map?.isConnected) return
  if (S.aim) steps = S.aim === 'plan' ? 6 : 0
  const g = game()
  markTargets()
  table?.guide(
    g,
    rollable() ? pathChoices(g.players[g.current], g.plots, steps, g.returnRoad) : [],
    S.aim ? aimChoices() : [],
  )
}
function clearMotion() {
  if (!motion) return
  motion.toss?.cancel()
  cancelAnimationFrame(motion.id)
  motion = null
  if (map?.isConnected) {
    $('#mini-move').setAttribute('visibility', 'hidden')
  }
}
export function onArrival(fn) {
  if (!motion) return fn()
  const active = motion.next || motion
  active.callbacks.push(fn)
}
export function onPayday(m, notify) {
  const active = motion?.next || motion
  if (!active || active.move.serial !== m.serial || active.replay) return notify()
  active.payday = notify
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
export function markProperty(pos) {
  const lot = road[pos]?.plot
  if (!lot || !map?.isConnected) return
  if (loading) {
    queuedLocation = { pos, title: true }
    return
  }
  stopSpin()
  inspect(null)
  if (motion) motion.follow = false
  magnify = clampZoom(Math.max(magnify, isSmallScreen() ? 3.4 : 1.85))
  const [x, y] = angle.place(xy(lot.x, lot.y))
  const k = baseScale() * magnify
  fx = (W / 2 - x) * k
  fy = (H / 2 - y + 47) * k
  showTitle(map, game(), pos)
  update()
  markerFrame()
}

export function markResult(row, manual = false) {
  const g = game()
  const marked = showResult(map, g, row, manual)
  if (!manual && g.last?.serial === row.serial && row.turn && S.tab === 'map') {
    const m = g.last
    if (marked && !row.blocked && !salaryStep(m)) clearNotice()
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
  if (!table && !loading) return '请先重新加载立体棋盘'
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
  if (motion.next) finishSignals(motion.next)
  motion.next = entry
  motion.accelerateAt ??= performance.now()
  motion.toss?.hurry()
  figures(g, motion.move.who)
}
function finishSignals(entry) {
  if (entry.payday) {
    entry.payday()
    entry.payday = null
  }
  for (const callback of entry.callbacks.splice(0)) callback()
}
function travel(g, entry) {
  if (locatingProperty() && !entry.replay) entry.follow = false
  else clearMarkers()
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
  const dot = $('#mini-move')
  const path = [m.from, ...m.path].map((pos) => {
    if (table && (pos === 120 || pos === 125))
      return xy(branches[pos === 120 ? 0 : 1].center[0], branches[pos === 120 ? 0 : 1].center[1] + 0.505)
    return coordinates(pos)
  })
  const payday = salaryStep(m)
  const n = path.length - 1,
    ms = duration(
      n,
      ride,
      playbackRate(S.motionSpeed, entry.replay ? null : m.pace),
      entry.replay ? 0 : m.pace?.travelMs,
    )
  const color = colors[m.who]
  dot.setAttribute('visibility', 'visible')
  dot.setAttribute('fill', color)
  inspect(null)
  const run = (motion = entry)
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
    if (run.payday && (t * n >= payday - 0.15 || !S.movement)) {
      run.payday()
      run.payday = null
    }
    if (t >= 1 || document.hidden || !S.movement) {
      clearMotion()
      if (run.next && !document.hidden && S.movement) {
        finishSignals(run)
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
      finishSignals(run)
      if (run.next) finishSignals(run.next)
      return
    }
    updateNotice(t * n)
    const pt = pathPoint(path, t * n)
    const [x, y] = angle.place(pt)
    table.step(
      m.who, ride, pt,
      pathPoint(path, t * n - 0.091),
      pathPoint(path, t * n + 0.091),
      t * n, Math.min(1, t * n * 5, (1 - t) * n * 5),
    )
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
// Leave the old models in place during travel and the event card. Each lot
// has at most one pending effect. A newer change always supersedes it.
const deferredDamage = new Map()
function syncLots(delta, changes) {
  table?.sync(delta, changes)
  if (table && changes.length) {
    startConstruction(map, changes)
    markerFrame()
  }
}
export function revealDamage(serial, cancelled = false) {
  const changes = []
  for (const [id, pending] of deferredDamage) {
    if (pending.serial !== serial) continue
    deferredDamage.delete(id)
    changes.push(pending.change)
  }
  if (!changes.length || !table || !map?.isConnected) return
  const lots = changes.map(({ id }) => road[id].plot)
  const animate = !cancelled && !S.resuming && !document.hidden && !reduce() && !S.report
  if (animate) clearNotice()
  if (animate && !drag && !pinch && !motion && !locatingProperty()) {
    const [x, y] = angle.place(xy(lots[0].x, lots[0].y))
    const dx = (x - W / 2) * scale, dy = (y - H / 2) * scale
    if (Math.abs(dx + fx) > map.clientWidth / 2 - 36 || Math.abs(dy + fy) > map.clientHeight / 2 - 64) {
      stopSpin()
      fx = -dx
      fy = 47 * scale - dy
      update()
    }
  }
  syncLots({ lots, tiles: new Set() }, animate ? changes : [])
  return animate ? constructionTime() : 0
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
  const animate = (table || loading) && !S.resuming && !document.hidden && !reduce()
  if (!animate || (moved && !m.path?.length)) {
    clearMotion()
    clearNotice()
  }
  map.classList.toggle('minimal', !S.movement)
  if (S.aim) table?.closeMenu()
  if (switchingGame) highlightDrops()
  else if (lastLots && delta.icons && !S.resuming) showDrops(delta.fresh)
  if (!lastLots || delta.lots.length || delta.tiles.size) {
    const full = !lastLots || switchingGame
    const receipt = g.activity?.at(-1)
    let changes = full || !animate ? [] : lotChanges(lastLots, sites, receipt?.changes)
    for (const p of delta.lots) deferredDamage.delete(p.id)
    if (table && changes.length && receipt?.kind === 'event' && receipt.serial > lastSerial &&
        g.events?.at(-1)?.serial === receipt.serial && S.cat.events?.some((e) => e.id === receipt.event)) {
      for (const change of changes) {
        if (change.effect === 'demolished' || change.effect === 'damaged')
          deferredDamage.set(change.id, { serial: receipt.serial, change })
      }
      delta.lots = delta.lots.filter((p) => !deferredDamage.has(p.id))
      changes = changes.filter((c) => !deferredDamage.has(c.id))
    }
    lastLots = new Map(sites.map((p) => [p.id, { level: p.level, owner: p.owner }]))
    inspect(null)
    // Reusing the preview also replaces the road markings and physical items.
    syncLots(full ? { ...delta, lots: sites } : delta, changes)
    showGuides()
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
  const [spanX, spanY] = angle.span.map((size) => size * scale * units)
  fx = clamp(fx, Math.max(0, spanX - w * 0.5) + w * 0.239)
  fy = clamp(fy, Math.max(0, spanY - h * 0.5) + h * 0.249)
  const x = (w - sw) / 2 + fx,
    y = (h - sh) / 2 + fy
  table?.updateFrame(
    angle, w, h, scale, fx, fy, magnify,
    following === true || (slid && !!drag) || map.classList.contains('flipping'),
  )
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
  const changed = Math.abs(angle.turn - homeTurn) > 0.01 || Math.abs(angle.tilt - homePitch) > 0.01
  $('.zoom-help').hidden = !changed && magnify === 1 && fx === 0 && fy === 0
  const output = $('.orbit-angle')
  output.hidden = !rotating && !changed && !drag?.orbit
  const caption = `方位 ${Math.round(wrap(angle.turn))}° · 俯角 ${Math.round(angle.tilt)}°`
  if (output.textContent !== caption) output.textContent = caption
  $('.legend-card').classList.add('reduced')
  map.style.setProperty('--mini', Math.min(168, Math.max(114, Math.floor(w * 0.141))) + 'px')
  map.classList.toggle('nav-compact', h * 0.22 < 122)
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
  fy = (H / 2 - y + 47) * k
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
  cameraJump(boardView(), 1, 0, 0)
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
    deferredDamage.clear()
    clearConstruction()
    clearMarkers()
    table.clearTurn()
    resetMap()
    if (S.room?.game && map.clientWidth < 640 && map.clientWidth < map.clientHeight)
      locate(game().players[S.room.you].pos)
  }
  return true
}
export function disposeMap(reset = false) {
  deferredDamage.clear()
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
  const offsets = panAfterOrbit(previous, next, scale, baseScale() * magnify, [fx, fy], from, to)
  fx = offsets[0]
  fy = offsets[1]
}
function inspect(target) {
  focusSeat(target?.person)
  table?.inspect(target)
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
          inspect({ person: id })
        } else inspect(hit(e))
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
          ? boardView(wrap(angle.turn + diff), angle.tilt)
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
      }
}
