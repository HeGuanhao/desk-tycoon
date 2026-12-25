import { T, PI, TAU, clamp } from './solid.js'
import { releaseTime, throwTiming } from './throw-path.js'
import { die, landingRotation, shadowMap } from './throw-stage.js'

const smooth = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t))
const v = new T.Vector3()
const lens = new T.Quaternion()
const twist = new T.Quaternion()

// The dice first live in the same depth buffer as the hands and houses.
// At release, carry the camera-relative rotation, screen position and
// projected diameter into a second pass of the very same WebGL context.
export function boardDice(scene, renderer, camera) {
  const overlay = new T.Scene()
  const view = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2500)
  // The presentation camera is independent of the board. Keep the world
  // floor horizontal, even if players orbit the board while the dice fly.
  view.position.y = 1250
  view.rotation.x = -PI / 2
  const sun = new T.DirectionalLight(0xfff4e1, 1.95)
  sun.position.set(-0.56, 1, 0.58)
  const rim = new T.DirectionalLight(0xc4ddff, 0.7)
  rim.position.set(4, 5, -8)
  overlay.add(new T.HemisphereLight(0xf1f9ff, 0xf6e0ca, 1.83), sun, rim)
  const plane = new T.PlaneGeometry(1, 1)
  const veil = new T.Mesh(
    plane,
    new T.MeshBasicMaterial({ color: 0x152e2b, depthWrite: false, transparent: true, opacity: 0 }),
  )
  veil.position.y = -600
  veil.rotation.x = -PI / 2
  veil.renderOrder = -2
  overlay.add(veil)
  const mask = shadowMap()
  const master = die(scene)
  const cubes = [0, 1, 2].map((i) => {
    const cube = i ? master.clone() : master
    cube.visible = false
    scene.add(cube)
    cube.traverse((obj) => {
      obj.castShadow = obj.receiveShadow = false
    })
    const shadow = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ map: mask, transparent: true, depthWrite: false }),
    )
    shadow.rotation.x = -PI / 2
    shadow.renderOrder = -1
    shadow.visible = false
    overlay.add(shadow)
    return {
      cube,
      shadow,
      axis: new T.Vector3(1 - i * 0.08, 0.57 - i * 0.36, (i - 1) * 0.55).normalize(),
      grip: new T.Vector3(),
      origin: new T.Vector3(),
      from: new T.Quaternion(),
    }
  })
  let flying = false,
    count = 0,
    rate,
    actor
  function setup(f, values) {
    stop()
    actor = f
    count = values.length
    rate = [0, 0.489, 0.346, 0.323][count]
    for (let i = 0; i < count; i++) {
      const d = cubes[i]
      d.cube.visible = true
      const col = count === 1 || (i === 1 && count === 3) ? 0 : i === 0 ? -0.5 : 0.5
      const row = count === 3 && i === 1 ? 1 : 0
      d.grip.set(
        col * (rate + 0.011),
        0.012 - (count === 3 ? 0.113 : 0) + row * (rate + 0.012),
        0.098 + row * 0.048,
      )
      d.to = landingRotation(values[i])
    }
    actor.grip = cubes.slice(0, count).map((d) => d.cube)
  }
  function position(t, frame, origin) {
    if (!count) return
    if (!flying) {
      const palms = actor.hands()
      const player = actor.root
      for (let i = 0; i < count; i++) {
        const d = cubes[i]
        d.cube.position
          .copy(d.grip)
          .multiplyScalar(player.scale.x)
          .applyQuaternion(player.quaternion)
          .add(palms)
        d.cube.scale.setScalar(rate * player.scale.x)
        d.cube.quaternion.copy(player.quaternion)
        if (i) d.cube.rotateY(i === 1 ? -PI / 2 : PI / 2)
      }
      if (t < releaseTime) return
      flying = true
      actor.grip = null
      lens.copy(camera.quaternion).invert()
      for (let i = 0; i < count; i++) {
        const d = cubes[i]
        d.origin.copy(d.cube.position).project(camera)
        const depth = -v.copy(d.cube.position).applyMatrix4(camera.matrixWorldInverse).z
        d.unit = (d.cube.scale.x * frame.h * camera.projectionMatrix.elements[5]) / (2 * depth)
        d.from.multiplyQuaternions(lens, d.cube.quaternion).premultiply(view.quaternion)
        overlay.add(d.cube)
        d.shadow.visible = true
      }
    }
    const { w, h } = frame
    const endSize =
      Math.min(152, h * 0.229, w / (count * 1.42 + 0.56)) * (count === 3 ? 0.87 : count === 2 ? 0.935 : 1)
    const extent = Math.min(w / 2, endSize * (0.671 + (count - 1) * 0.675) + 6)
    const centerX = clamp(innerWidth / 2 - origin.left, extent, w - extent) - w / 2
    const centerY = h / 2 - clamp(innerHeight / 2 - origin.top, h * 0.35, h * 0.65) + Math.min(26, h * 0.08)
    const main = throwTiming(t, 0)
    const up = Math.sin(main.impact * PI)
    const approach = 0.95 * smooth(main.impact) + 0.05 * main.hop
    const swell = smooth((t - releaseTime) / 0.35)
    const fade = smooth((t - releaseTime) / 0.192)
    const bounce = 1 + 0.045 * Math.sin(main.hop * PI)
    view.left = -w / 2
    view.right = w / 2
    view.top = h / 2
    view.bottom = -h / 2
    view.updateProjectionMatrix()
    veil.scale.set(w, h, 1)
    veil.material.opacity = 0.225 * fade
    for (let i = 0; i < count; i++) {
      const d = cubes[i]
      const k = i - (count - 1) / 2
      const { jump, angle, hop, skip } = throwTiming(t, i)
      const finish = endSize * bounce
      const span = (1 - swell) * d.unit + swell * finish
      const distance = 1.345 * endSize
      const x =
        ((d.origin.x * w) / 2) * (1 - approach) + centerX * approach + k * distance * (approach + up * 0.33)
      const startY = (d.origin.y * h) / 2
      const rise = Math.min(h * 0.268, Math.max(0, h * 0.5 - startY - endSize * 0.48))
      const y =
        startY * (1 - approach) +
        centerY * approach +
        jump * rise +
        endSize * 0.08 * (Math.sin(hop * PI) + 0.22 * Math.sin(skip * PI))
      d.cube.position.set(x, span * 0.5 + jump * rise, -y)
      d.cube.scale.setScalar(span)
      d.cube.quaternion.copy(d.from).slerp(d.to, angle)
      twist.setFromAxisAngle(d.axis, TAU * angle * (i === 1 ? -1 : 1))
      d.cube.quaternion.premultiply(twist)
      d.shadow.position.set(x + 3, -300, -centerY + endSize * 0.114)
      d.shadow.scale.set(endSize * 1.85, endSize * 1.87, 1)
      d.shadow.material.opacity = fade * (0.92 - 0.54 * up)
    }
    return { x: centerX + w / 2, y: h / 2 - centerY + endSize * 0.72, fade }
  }
  function paint() {
    if (!flying) return
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(overlay, view)
    renderer.autoClear = auto
  }
  function stop() {
    if (actor) actor.grip = null
    for (const d of cubes) {
      if (d.cube.parent !== scene) scene.add(d.cube)
      d.cube.visible = d.shadow.visible = false
    }
    actor = null
    count = 0
    flying = false
  }
  function dispose() {
    stop()
    mask.dispose()
    plane.dispose()
    veil.material.dispose()
    for (const d of cubes) d.shadow.material.dispose()
  }
  return { setup, position, paint, stop, dispose }
}
