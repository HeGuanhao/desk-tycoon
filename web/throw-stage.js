import { T, PI, TAU, makeStudio, part } from './solid.js'
import { figurine } from './transport.js'
import { releaseTime, pipOrder, throwTiming } from './throw-path.js'

const edge = 0.145
const topView = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -PI / 2)
const up = new T.Vector3(0, 1, 0)
const angles = [
  [0, 0, 0],
  [0, PI / 2, 0],
  [-PI / 2, 0, 0],
  [PI / 2, 0, 0],
  [0, -PI / 2, 0],
  [0, PI, 0],
]

// A smooth, rounded solid with all six faces present throughout the throw.
// Axes follow an ordinary die. Opposing pairs always sum to seven.
export function die(scene) {
  const geo = new T.BoxGeometry(1, 1, 1, 14, 14, 14)
  const { position, normal } = geo.attributes
  const v = new T.Vector3(),
    core = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i)
    core.copy(v).clampScalar(edge - 0.5, 0.5 - edge)
    v.sub(core).normalize()
    normal.setXYZ(i, v.x, v.y, v.z)
    core.addScaledVector(v, edge)
    position.setXYZ(i, core.x, core.y, core.z)
  }
  const ivory = new T.MeshStandardMaterial({ color: 0xfff5de, roughness: 0.34, metalness: 0.028 })
  const shell = new T.Mesh(geo, ivory)
  const pigment = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.53 })
  // Flush painted faces avoid side pips peeking over the rim at the top-down stop.
  const pip = new T.CircleGeometry(1, 28)
  part(shell, pigment, (b) => {
    for (const [j, rot] of angles.entries()) {
      b.at(0, 0, 0, rot, () => {
        for (const dot of pipOrder[j + 1]) {
          const x = ((dot % 3) - 1) * 0.247,
            y = (1 - Math.floor(dot / 3)) * 0.247
          const r = j === 0 ? 0.14 : 0.084
          const red = j === 0 || j === 3
          b.add(pip, x, y, 0.5005, r + 0.012, r + 0.012, 1, '#decfb6')
          b.add(pip, x, y, 0.501, r, r, 1, red ? '#b7382c' : '#253f4c')
        }
      })
    }
  })
  pip.dispose()
  scene.add(shell)
  return shell
}

export function landingRotation(value, offset = 0) {
  // Undo the exact pip face transform, then lay it flat, normal +Y.
  // The overhead cameras look along -Y and use -Z as screen up.
  const face = new T.Quaternion().setFromEuler(new T.Euler(...angles[value - 1]))
  return new T.Quaternion().setFromAxisAngle(up, offset).multiply(topView).multiply(face.invert())
}

export function shadowMap() {
  const texture = document.createElement('canvas')
  texture.width = texture.height = 96
  const c = texture.getContext('2d')
  const gradient = c.createRadialGradient(48, 48, 3, 48, 48, 48)
  gradient.addColorStop(0, 'rgba(19,41,36,.52)')
  gradient.addColorStop(0.59, 'rgba(21,43,38,.19)')
  gradient.addColorStop(1, 'rgba(21,43,38,0)')
  c.fillStyle = gradient
  c.fillRect(0, 0, 96, 96)
  const map = new T.CanvasTexture(texture)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function buildThrowStage() {
  const canvas = document.createElement('canvas')
  const attrs = { antialias: true, alpha: true, powerPreference: 'low-power' }
  if (!canvas.getContext('webgl2', attrs) && !canvas.getContext('webgl', attrs)) return
  const studio = makeStudio(canvas, 2.6, [0, 0.55, 0])
  const { renderer, scene, camera, mat } = studio
  renderer.shadowMap.enabled = false
  renderer.setSize(621, 333, false)
  camera.position.set(0, 2.3, 8)
  camera.lookAt(0, 0.852, 0)
  const height = 2.066
  camera.top = height / 2
  camera.bottom = -camera.top
  camera.right = (camera.top * 828) / 444
  camera.left = -camera.right
  camera.updateProjectionMatrix()
  const texture = shadowMap()
  const shade = () => {
    const s = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    )
    s.rotation.x = -PI / 2
    scene.add(s)
    return s
  }
  const people = new Map(),
    contact = shade(),
    master = die(scene)
  master.removeFromParent()
  const pieces = [0, 1, 2].map((i) => {
    const shape = i ? master.clone() : master
    scene.add(shape)
    return { shape, shadow: shade(), axis: new T.Vector3(1, 0.41 - 0.45 * i, 0.42 * (i - 1)).normalize() }
  })
  let player, count, size, start, end
  function prepare(id, values) {
    if (player) player.root.visible = false
    if (!people.has(id)) people.set(id, figurine(scene, mat, id))
    player = people.get(id)
    player.root.visible = true
    count = values.length
    size = [0, 0.471, 0.342, 0.32][count]
    end = [0, 0.78, 0.681, 0.585][count]
    player.root.position.set(count === 3 ? -1.231 : count === 2 ? -1.033 : -0.873, 0.01, -0.12)
    const facing = count === 3 ? 0.806 : 0.55
    player.root.rotation.y = facing
    contact.position.set(player.root.position.x + 0.07, -0.007, -0.158)
    contact.scale.set(1.36, 0.935, 1)
    player.pose('walk', 0, 0, 'throw', releaseTime, 0.083, count)
    start = player.hands()
    for (let i = 0; i < 3; i++) {
      const d = pieces[i]
      d.shadow.visible = d.shape.visible = i < count
      if (i >= count) continue
      const k = i - (count - 1) / 2
      d.to = landingRotation(values[i])
      d.from = new T.Quaternion().setFromAxisAngle(up, facing)
      // Supporting two lower cubes and a third balanced above them.
      const col = count === 1 || (i === 1 && count === 3) ? 0 : i === 0 ? -0.5 : 0.5
      const row = count === 3 && i === 1 ? 1 : 0
      d.grip = new T.Vector3(
        col * (size + 0.012),
        0.012 - (count === 3 ? 0.113 : 0) + row * (size + 0.012),
        0.098 + row * 0.048,
      ).applyQuaternion(d.from)
      if (i) d.from.multiply(new T.Quaternion().setFromAxisAngle(up, i === 1 ? -PI / 2 : PI / 2))
      d.final = new T.Vector3(0.504 + k * (end + 0.113), end * 0.5, 0.199)
    }
    frame(0)
  }
  const rot = new T.Quaternion(),
    roll = new T.Quaternion(),
    matrix = new T.Matrix4()
  function frame(t) {
    if (!player) return
    player.pose('walk', 0, 0, 'throw', t, 0.083, count)
    const hands = t < releaseTime ? player.hands() : start
    const main = throwTiming(t, 0)
    const spread = Math.sin(main.impact * PI)
    const travel = 0.91 * main.impact + 0.064 * main.hop + 0.026 * main.skip
    for (let i = 0; i < count; i++) {
      const d = pieces[i],
        die = d.shape
      const { angle, jump, impact, hop, skip } = throwTiming(t, i)
      const span = size + (end - size) * impact ** 1.6
      die.scale.setScalar(span)
      const distance = 0.905 * impact + 0.069 * hop + 0.026 * skip
      die.position.copy(hands).add(d.grip)
      const initialY = die.position.y
      die.position.lerp(d.final, distance)
      // A fan at release keeps the dice apart during the airborne phase.
      const k = i - (count - 1) / 2
      const fromX = hands.x + d.grip.x
      die.position.x =
        fromX + (d.final.x - fromX) * travel + spread * (count === 1 ? 0.164 : 0.294 + k * 0.225)
      rot.copy(d.from).slerp(d.to, angle)
      roll.setFromAxisAngle(d.axis, (i === 1 ? -1 : 1) * TAU * angle)
      die.quaternion.multiplyQuaternions(roll, rot)
      // Project the rounded support box on the ground normal. The lowest
      // corner stays above the floor even on an oblique bounce.
      const m = matrix.makeRotationFromQuaternion(die.quaternion).elements
      const support = span * (edge + (0.5 - edge) * (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9])))
      die.position.y = initialY * (1 - impact) + support * impact + jump
      const space = Math.max(0, die.position.y - support)
      d.shadow.position.set(
        die.position.x + 0.036 + space * 0.12,
        -0.006,
        die.position.z - 0.04 - space * 0.1,
      )
      const width = span * (1.77 + space)
      d.shadow.scale.set(width, width * 0.95, 1)
      d.shadow.material.opacity = 0.98 / (1 + space * 2.5)
    }
    // Crane up after release. At rest the full face is parallel to the
    // image plane; no numbers on adjacent faces can be mistaken for it.
    const f = Math.min(1, Math.max(0, (t - 0.46) / 0.35))
    const k = f * f * (3 - 2 * f)
    const pitch = Math.atan2(2.3 - 0.852, 8) * (1 - k) + (PI / 2) * k
    camera.rotation.x = -pitch
    camera.position.set(
      0.504 * k,
      0.852 * (1 - k) + end * 0.5 * k + 8.13 * Math.sin(pitch),
      0.199 * k + 8.13 * Math.cos(pitch),
    )
    camera.zoom = 1 + k * ([0, 1.78, 1.67, 1.49][count] - 1)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  return {
    canvas,
    prepare,
    frame,
    dispose: studio.dispose,
    lost: () => renderer.getContext().isContextLost(),
  }
}
