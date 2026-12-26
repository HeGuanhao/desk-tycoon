import { roleFor } from './roles.js'
import { $, S, colors, esc } from './ui.js'
import { effect } from './sound.js'
import { playbackRate } from './camera.js'
import { diceLine } from './movement-notice.js'
import { throwTiming, releaseTime } from './throw-path.js'

let studio,
  loading,
  active,
  cleanup,
  denied = false
const canPlay = () =>
  !S.report && S.movement && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches

function dispose() {
  clearTimeout(cleanup)
  studio?.dispose()
  studio = null
}
function prepare() {
  if (S.tab === 'map' && document.querySelector('.three-board')) return
  if (studio?.lost()) dispose()
  if (studio || loading || denied || !canPlay()) return
  loading = import('./throw-stage.js')
    .then(({ buildThrowStage }) => {
      if (!canPlay()) return
      studio = buildThrowStage()
      if (!studio) denied = true
      cleanup = setTimeout(() => {
        if (!active) dispose()
      }, 28000)
    })
    .catch(() => {
      denied = true
    })
    .finally(() => {
      loading = null
    })
}
export function warmDice() {
  if (!studio) prepare()
}
export function stopDice(close = false) {
  active?.cancel()
  if (close) dispose()
}
export function afterDice(callback) {
  if (active) active.listeners.push(callback)
  else callback()
}

export function showDice(g, m, sheet = false, callback = null, replay = false, table = null) {
  const values = m?.dice
  const card = sheet ? $('#side') : $('.plan-canvas')
  if (!card || !canPlay() || !values?.length || !card.getClientRects().length) return null
  const actor = g.players[m.who]
  if (!actor) return null
  stopDice()
  const area = card.getBoundingClientRect()
  if (area.width < 100 || area.right < 0 || area.left > innerWidth) return null
  const board = sheet ? null : table?.toss(m)
  const speed = playbackRate(S.motionSpeed, replay ? null : m.pace)
  const local = replay || m.who === S.room?.you
  const member = S.room?.members?.[m.who]
  const automated = !replay && (member?.bot || member?.auto)
  // An observer staying in the ledger sees a small CSS throw. There is
  // no reason to allocate a 3D context for every move in a background sheet.
  const closeUp = !board && (!sheet || (local && !automated)) && !table
  const nominal = m.pace?.throwMs
  const duration =
    (!replay && nominal > 0 && nominal <= 2000 ? nominal : local ? 1980 : automated ? 1440 : 1810) / speed
  const total = values.reduce((a, b) => a + b, 0)
  effect('dice', Math.min(0.48, duration * 0.00021))
  const root = document.createElement('div')
  root.className = 'throw-card ' + (sheet ? 'ledger-throw' : 'map-throw')
  root.style.setProperty('--owner', colors[m.who])
  root.style.setProperty('--slot', (roleFor(m.who) * 100) / 3 + '%')
  if (sheet) {
    root.style.width = Math.min(275, area.width - 22) + 'px'
    root.style.left = area.left + area.width / 2 + 'px'
    root.style.bottom = Math.max(15, innerHeight - area.bottom + 15) + 'px'
  }
  const label = values.length === 3 ? '汽车' : values.length === 2 ? '自行车' : m.steps < 0 ? '反向' : '步行'
  root.innerHTML = board
    ? `<div class="center-result" role="status"><b>${esc(actor.name)}</b>${values.length > 1 ? '<span>' + values.join(' + ') + ' = </span>' : ''}<strong>${total}</strong> 点</div>`
    : `<div class="throw-top"><span><i></i><b>${esc(actor.name)}</b></span><small>${replay ? '回看 · ' : ''}${label} · ${values.length} 颗骰子</small></div>
 <div class="throw-scene" aria-hidden="true"><div class="dice-flat"><i class="holder-piece"></i>${diceLine(values)}</div></div>
 <div class="throw-count" role="status"><span>掷骰中</span><b>${values.join(' ＋ ')}${values.length > 1 ? ' ＝ ' + total : ''} 点</b></div>`
  if (board) {
    root.className = 'board-throw'
    card.classList.add('preparing-dice')
  }
  ;(sheet ? document.body : card).append(root)
  const view = root.querySelector('.throw-scene')
  const faces = view ? [...view.querySelectorAll('svg')] : []
  let start,
    frame = 0,
    useStage = false,
    rush,
    settled = false
  const job = {
    listeners: callback ? [callback] : [],
    cancel: () => finish(false),
    hurry: () => {
      rush ??= performance.now()
    },
  }
  active = job
  clearTimeout(cleanup)
  function finish(notify) {
    if (active !== job) return
    active = null
    cancelAnimationFrame(frame)
    board?.stop()
    card.classList.remove('preparing-dice', 'dice-in-air')
    root.remove()
    clearTimeout(cleanup)
    cleanup = setTimeout(dispose, 10000)
    if (notify) for (const next of job.listeners) next()
  }
  function tick(now) {
    if (active !== job) return
    if (!root.isConnected || !canPlay()) return finish(true)
    if (start == null) {
      if (closeUp && loading && !studio && performance.now() - created < 460) {
        frame = requestAnimationFrame(tick)
        return
      }
      if (closeUp && studio && !studio.lost()) {
        try {
          studio.prepare(roleFor(m.who), values)
          view.prepend(studio.canvas)
          root.classList.add('throw-live')
          useStage = true
        } catch {
          dispose()
        }
      }
      start = performance.now()
    }
    let clock = Math.min(1, Math.max(0, (now - start) / duration))
    if (rush != null) {
      const elapsed = Math.max(0, now - rush)
      clock = Math.min(1, Math.max(clock, 0.702 + elapsed / 900))
    }
    if (clock === 1) return finish(true)
    const t = Math.min(1, clock * 1.39)
    if (board) {
      const target = board.advance(t)
      if (target) {
        card.classList.add('dice-in-air')
        const result = root.firstElementChild
        const half = result.offsetWidth / 2 + 6
        const x = Math.max(half, Math.min(card.clientWidth - half, target.x))
        result.style.left = x + 'px'
        result.style.top = Math.min(card.clientHeight - result.offsetHeight - 6, target.y) + 'px'
      }
    }
    if (useStage && (!studio || studio.lost())) {
      useStage = false
      root.classList.remove('throw-live')
    }
    if (useStage) studio.frame(t)
    else if (!board) {
      // The worksheet dice overlay keeps the same release, arcs, totals and timing.
      for (const [i, face] of faces.entries()) {
        const { flight, jump, angle } = throwTiming(t, i)
        const k = i - (faces.length - 1) / 2
        const x = 27 + (23 + k * 23) * flight + 8 * k * (1 - flight)
        const y = 64 - flight * 13 - jump * 35
        const scale = 0.7 + 0.52 * flight
        face.style.cssText = `left:${x}%;top:${y}%;transform:translate(-50%,-50%) rotate(${angle * 360}deg) scale(${scale})`
      }
      view.querySelector('.dice-flat')?.classList.toggle('released', t >= releaseTime)
    }
    if (!settled && t >= 0.875) {
      settled = true
      root.classList.add('landed')
    }
    if (clock > 0.94) root.style.opacity = String((1 - clock) / 0.06)
    frame = requestAnimationFrame(tick)
  }
  const created = performance.now()
  if (closeUp) prepare()
  frame = requestAnimationFrame(tick)
  return job
}
