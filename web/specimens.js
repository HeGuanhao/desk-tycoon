// The catalogue uses one small WebGL context for every thumbnail and for
// the rotating exhibit. The snapshots have no event loops of their own.
import { T, PI, makeStudio, part } from './solid.js'
import { estate } from './estates.js'

export function specimens(onLost) {
  const canvas = document.createElement('canvas')
  const attrs = { alpha: true, antialias: true, powerPreference: 'high-performance' }
  if (!canvas.getContext('webgl2', attrs) && !canvas.getContext('webgl', attrs)) return
  const studio = makeStudio(canvas, 2.15, [0, 0.42, 0])
  const { camera, renderer, scene, mat } = studio
  canvas.addEventListener('webglcontextlost', onLost, { once: true })
  const shadow = new T.Mesh(
    new T.PlaneGeometry(9, 9),
    new T.ShadowMaterial({ opacity: 0.168, color: 0x284234 }),
  )
  shadow.rotation.x = -PI / 2
  shadow.position.y = -0.007
  shadow.receiveShadow = true
  scene.add(shadow)
  const models = new Map()
  let owner = -1,
    displayed = null
  function get(type, level, who) {
    if (who !== owner) {
      for (const obj of models.values()) {
        obj.removeFromParent()
        obj.geometry.dispose()
      }
      models.clear()
      displayed = null
      owner = who
    }
    const key = type + level
    if (!models.has(key)) {
      const house = part(scene, mat, (b) => estate(b, type, level, who))
      house.visible = false
      models.set(key, house)
    }
    return models.get(key)
  }
  function show(model, angle, tilt, w, h, roomHeight, radius) {
    if (displayed !== model) {
      if (displayed) displayed.visible = false
      displayed = model
      model.visible = true
      renderer.shadowMap.needsUpdate = true
    }
    const pitch = (tilt * PI) / 180
    const diameter = radius * 2
    const vertical = roomHeight * Math.cos(pitch) + diameter * Math.sin(pitch)
    const unit = Math.max(diameter / w, vertical / h) * 1.113
    camera.rotation.set(-pitch, (angle * PI) / 180, 0, 'YXZ')
    camera.position.set(0, 0, 8).applyQuaternion(camera.quaternion)
    camera.position.y += roomHeight * 0.492
    camera.left = (-w * unit) / 2
    camera.right = -camera.left
    camera.top = (h * unit) / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false)
    renderer.render(scene, camera)
  }
  function draw(stage, type, level, who, pose) {
    if (!stage.clientWidth || !stage.clientHeight) return
    const model = get(type, level, who)
    const ratio = Math.min(
      2,
      Math.max(devicePixelRatio, 1.5),
      Math.sqrt(1580000 / (stage.clientWidth * stage.clientHeight)),
    )
    const w = Math.ceil(stage.clientWidth * ratio),
      h = Math.ceil(stage.clientHeight * ratio)
    if (canvas.parentElement !== stage) stage.replaceChildren(canvas)
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', type + ' ' + level + ' 级立体模型')
    show(model, pose.turn, pose.tilt, w, h, model.geometry.boundingBox.max.y, type === '住宅' ? 0.672 : 1.18)
  }
  function sheets(root, kinds, who) {
    if (canvas.isConnected) canvas.remove()
    for (const [idx, row] of Array.from(root.querySelectorAll('.model-row')).entries()) {
      const type = kinds[idx]
      const buttons = [...row.querySelectorAll('[data-model]')]
      const samples = buttons.map((node, i) => get(type, i + 1, who))
      const height = Math.max(...samples.map((m) => m.geometry.boundingBox.max.y))
      const radius = idx === 0 ? 0.659 : 1.155
      const w = idx === 0 ? 362 : 516
      const h = Math.ceil((w * (height * 0.866 + radius)) / (radius * 2))
      for (const [k, node] of buttons.entries()) {
        show(samples[k], -28, 30, w, h, height, radius)
        const photo = document.createElement('canvas')
        photo.setAttribute('aria-hidden', 'true')
        photo.width = w
        photo.height = h
        photo.getContext('2d').drawImage(canvas, 0, 0)
        node.firstElementChild.replaceWith(photo)
      }
    }
  }
  function dispose() {
    canvas.removeEventListener('webglcontextlost', onLost)
    studio.dispose()
    canvas.remove()
    models.clear()
  }
  return { draw, sheets, dispose }
}
