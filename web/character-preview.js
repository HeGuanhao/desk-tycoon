import { S, ib, button, icon, esc } from './ui.js'
import { team, rolePortrait } from './people.js'
import { previewVoice, stopVoicePreview, voiceLabel } from './sound.js'

let cleanup, refresh
export function releasePreview() {
  cleanup?.()
  cleanup = refresh = null
}
export function refreshPreview() {
  refresh?.()
}

// An optional close-up of the actual board piece. This view has no simulation
// clock and stops drawing as soon as a gesture or a drag ends.
export function mountPreview(parent) {
  const room = S.room
  let id = room?.members[room.you]?.role ?? S.role
  let studio, sculpt, frame, current, dragging, yaw = -0.18, gesture, started
  const figures = []
  parent.innerHTML = `<section class="dialog role-preview" role="dialog" aria-label="角色预览" aria-modal="true">
    <div class="dialog-title between"><h3>角色预览</h3>${ib('dismiss', 'close', '关闭', 18)}</div>
    <div class="dialog-content">
      <div class="role-stage">
        <canvas tabindex="0" aria-label="拖动或按左右键旋转人物"></canvas>
        <span>左右拖动可旋转</span>
        <button class="outline" data-preview="voice"></button>
      </div>
      <div class="role-reactions">
        <button data-preview="wave">挥手</button><button data-preview="cheer">欢呼</button><button data-preview="bow">鞠躬</button>
      </div>
      <div class="role-list" role="group" aria-label="预览角色">${team.map((t, index) =>
        `<button data-figure="${index}">${rolePortrait(index, 29)}${t.name}</button>`).join('')}</div>
      <div class="role-choose"></div>
    </div></section>`
  const view = parent.firstElementChild
  const canvas = view.querySelector('canvas')
  const hint = view.querySelector('.role-stage span')
  const voice = view.querySelector('[data-preview="voice"]')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const active = () => view.isConnected && !S.report
  const unavailable = () => {
    canvas.hidden = true
    view.querySelector('.role-reactions').hidden = true
    hint.textContent = '[DT-W501] 请启用浏览器硬件加速后再预览模型。'
  }
  function paint(now = performance.now()) {
    cancelAnimationFrame(frame)
    if (!studio || !current || !active() || canvas.hidden) return
    const t = Math.min(1, Math.max(0, (now - started) / 1200)) || 0
    current.root.rotation.y = yaw
    current.act('walk', 0, 0, gesture, t, 0.19)
    studio.renderer.shadowMap.needsUpdate = true
    studio.renderer.render(studio.scene, studio.camera)
    if (gesture && t < 1 && !motion.matches && !document.hidden) frame = requestAnimationFrame(paint)
    else gesture = null
  }
  function show(index) {
    id = index
    const theme = team[id]
    view.style.setProperty('--accent', theme.ink)
    for (const el of view.querySelectorAll('[data-figure]'))
      el.setAttribute('aria-pressed', String(+el.dataset.figure === id))
    voice.innerHTML = icon('speaker', 14) + voiceLabel()
    if (studio) {
      if (current) current.root.visible = false
      current = figures[id] ??= sculpt(studio.scene, studio.mat, id)
      current.root.visible = true
      gesture = null
      paint()
    }
    refresh()
  }
  refresh = () => {
    const taken = S.room?.members.find((m, j) => j !== S.room.you && (m.role ?? j) === id)
    view.querySelector('.role-choose').innerHTML = button('role:' + id,
      team[id].name + (taken ? ' · ' + esc(taken.name || '玩家') + '已选' : ' · 选这个角色'), 'primary', taken ? 'disabled' : '')
  }
  const resize = () => {
    if (!studio || !active() || !canvas.clientHeight) return
    const { camera, renderer } = studio
    const { clientWidth: w, clientHeight: h } = canvas
    const half = Math.max(0.92, 0.63 * h / w)
    Object.assign(camera, { left: -half * w / h, right: half * w / h, top: half, bottom: -half })
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    paint()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  cleanup = () => {
    stopVoicePreview()
    observer.disconnect()
    cancelAnimationFrame(frame)
    studio?.dispose()
    studio = null
  }
  view.onclick = (e) => {
    const el = e.target.closest('button')
    if (!el) return
    const { figure, preview } = el.dataset
    if (figure != null) {
      stopVoicePreview()
      show(+figure)
    }
    if (preview === 'voice') {
      previewVoice(id)
      voice.innerHTML = icon('speaker', 14) + voiceLabel()
    } else if (preview) {
      gesture = preview
      started = performance.now() - (motion.matches ? 470 : 0)
      paint()
    }
  }
  canvas.addEventListener('webglcontextlost', () => { if (active()) unavailable() })
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || dragging) return
    canvas.setPointerCapture(e.pointerId)
    dragging = { x: e.clientX, yaw, id: e.pointerId }
  }
  canvas.onpointermove = (e) => {
    if (dragging?.id !== e.pointerId) return
    yaw = dragging.yaw + (e.clientX - dragging.x) * 0.023
    paint()
  }
  canvas.onlostpointercapture = () => { dragging = null }
  canvas.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    yaw += e.key === 'ArrowLeft' ? -0.3 : 0.3
    paint()
  }
  show(id)
  Promise.all([import('./solid.js'), import('./tokens.js')]).then(([kit, tokens]) => {
    if (!active()) return
    sculpt = tokens.sculpt
    studio = kit.makeStudio(canvas, 1.6, [0, 0.73, 0])
    studio.sun.shadow.mapSize.set(512, 512)
    studio.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    studio.camera.position.set(0, 1.96, 5)
    studio.camera.lookAt(0, 0.73, 0)
    kit.part(studio.scene, studio.mat, (b) => {
      b.drum(0, -0.039, 0, 0.366, 0.066, '#afd1c2', 64)
      b.drum(0, -0.01, 0, 0.369, 0.018, '#fafffc', 64)
    })
    resize()
    show(id)
  }).catch(unavailable)
}
