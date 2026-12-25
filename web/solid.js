// All lengths are fractions of one stop. World +Y is up, +Z is the
// front of a model. Static details are merged per lot, not per building face.
import * as T from './vendor/three.module.min.js'
export { T }
export const PI = Math.PI,
  TAU = PI * 2,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const ink = ['#13ab91', '#397fee', '#f38535', '#a060dc']
export const brass = '#e6b564',
  ivory = '#fff9e9',
  white = '#fcfdff',
  pine = '#306857',
  graphite = '#364658'
export const mix = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString()
const pigments = new Map()
function pigment(x) {
  if (!pigments.has(x)) pigments.set(x, new T.Color(x))
  return pigments.get(x)
}
export const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent?.add(g)
  return g
}
const cache = new Map()
function shape(key, gen) {
  if (!cache.has(key)) cache.set(key, gen())
  return cache.get(key)
}
const cube = new T.BoxGeometry(1, 1, 1)
const bevel = new T.BoxGeometry(1, 1, 1, 3, 3, 3)
const yAxis = new T.Vector3(0, 1, 0)
const pt = new T.Vector3(),
  normal = new T.Vector3(),
  q = new T.Quaternion()
const v3 = (p) => new T.Vector3(...p)
const rotation = new T.Euler()
const vec = new T.Vector3()
const scale = new T.Vector3()
const matrix = new T.Matrix4()
const normalMatrix = new T.Matrix3()

// Keep world positions in full precision. Normals and linear colours
// are bounded, so 16-bit normalized attributes halve their GPU/CPU cost.
function componentBuffer(list, signed) {
  const data = signed ? new Int16Array(list.length) : new Uint16Array(list.length)
  const scale = signed ? 32767 : 65535
  for (let i = 0; i < list.length; i++) data[i] = Math.round(clamp(list[i], signed ? -1 : 0, 1) * scale)
  return new T.BufferAttribute(data, 3, true)
}

export class Batch {
  constructor() {
    this.pos = []
    this.normals = []
    this.colors = []
    this.faces = []
    this.transform = new T.Matrix4()
  }
  // Decorate several façades from one set of local coordinates.
  at(x, y, z, angle, draw, size = 1) {
    const prev = this.transform
    const r = typeof angle === 'number' ? new T.Euler(0, angle, 0) : new T.Euler(...angle)
    this.transform = prev
      .clone()
      .multiply(new T.Matrix4().compose(vec.set(x, y, z), q.setFromEuler(r), scale.setScalar(size)))
    draw(this)
    this.transform = prev
  }
  // Keep a single indexed mesh even for hundreds of small window details.
  add(geo, x, y, z, w, h, d, tint, orientation, radius = 0) {
    const { position: p, normal: n } = geo.attributes
    const count = p.count,
      offset = this.pos.length / 3
    const c = pigment(tint)
    if (!orientation) q.identity()
    else if (orientation.isQuaternion) q.copy(orientation)
    else q.setFromEuler(rotation.set(...orientation))
    matrix.compose(vec.set(x, y, z), q, radius ? scale.setScalar(1) : scale.set(w, h, d))
    matrix.premultiply(this.transform)
    normalMatrix.getNormalMatrix(matrix)
    const rad = Math.min(radius, w / 2, h / 2, d / 2)
    for (let i = 0; i < count; i++) {
      pt.fromBufferAttribute(p, i)
      if (rad) {
        // Map three intervals on each axis to bevel, flat, bevel. Preserve
        // split normals on the sharp version and share the curved edge normals.
        normal
          .set(
            Math.abs(pt.x) > 0.44 ? Math.sign(pt.x) : 0,
            Math.abs(pt.y) > 0.44 ? Math.sign(pt.y) : 0,
            Math.abs(pt.z) > 0.44 ? Math.sign(pt.z) : 0,
          )
          .normalize()
        pt.set(
          Math.sign(pt.x) * (w / 2 - rad),
          Math.sign(pt.y) * (h / 2 - rad),
          Math.sign(pt.z) * (d / 2 - rad),
        ).addScaledVector(normal, rad)
      } else normal.fromBufferAttribute(n, i)
      pt.applyMatrix4(matrix)
      normal.applyNormalMatrix(normalMatrix)
      this.pos.push(pt.x, pt.y, pt.z)
      this.normals.push(normal.x, normal.y, normal.z)
      this.colors.push(c.r, c.g, c.b)
    }
    if (geo.index) {
      const i = geo.index.array
      for (let k = 0; k < i.length; k++) this.faces.push(i[k] + offset)
    } else for (let j = 0; j < count; j++) this.faces.push(j + offset)
  }
  box(x, y, z, w, h, d, color, round = 0, angles) {
    this.add(round ? bevel : cube, x, y, z, w, h, d, color, angles, round)
  }
  ball(x, y, z, a, b, c, color, steps = 12, angles) {
    this.add(
      shape('b' + steps, () => new T.SphereGeometry(1, steps, Math.max(5, Math.ceil(steps * 0.65)))),
      x,
      y,
      z,
      a,
      b,
      c,
      color,
      angles,
    )
  }
  // Radii are measured at bottom and top. A zero top radius forms a cone.
  drum(x, y, z, r, h, color, segments = 12, top = r, angles) {
    const f = +(top / r).toFixed(4)
    this.add(
      shape('d' + segments + '-' + f, () => new T.CylinderGeometry(f, 1, 1, segments)),
      x,
      y,
      z,
      r,
      h,
      r,
      color,
      angles,
    )
  }
  rod(a, b, r, color, segments = 8, top = r) {
    const [x, y, z] = a,
      [u, v, w] = b
    const len = Math.hypot(u - x, v - y, w - z)
    if (len < 1e-6) return
    const align = q.setFromUnitVectors(yAxis, vec.set(u - x, v - y, w - z).normalize())
    this.drum((x + u) / 2, (y + v) / 2, (z + w) / 2, r, len, color, segments, top, align)
  }
  ring(x, y, z, r, t, color, angles = [PI / 2, 0, 0], segments = 20) {
    const k = +(t / r).toFixed(4)
    this.add(
      shape('r' + segments + '-' + k, () => new T.TorusGeometry(1, k, 7, segments)),
      x,
      y,
      z,
      r,
      r,
      r,
      color,
      angles,
    )
  }
  // A planar polygon, vertices ordered counter-clockwise when seen from outside.
  face(points, color) {
    const base = this.pos.length / 3,
      c = pigment(color)
    const [a, b, d] = points.map(v3)
    const n = b
      .sub(a)
      .cross(d.sub(a))
      .normalize()
      .applyNormalMatrix(normalMatrix.getNormalMatrix(this.transform))
    for (const p of points) {
      pt.fromArray(p).applyMatrix4(this.transform)
      this.pos.push(pt.x, pt.y, pt.z)
      this.normals.push(n.x, n.y, n.z)
      this.colors.push(c.r, c.g, c.b)
    }
    for (let i = 2; i < points.length; i++) this.faces.push(base, base + i - 1, base + i)
  }
  sweep(points, r, color, n = 9, radial = 6) {
    const geom = new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v3)), n, r, radial, false)
    this.add(geom, 0, 0, 0, 1, 1, 1, color)
    geom.dispose()
  }
  // Only the small subset of geometry with bulbs or glazing needs UVs.
  // A texel selects one evening colour for a whole piece of a model.
  // Save just the emitter positions for the optional night pass. A cloned
  // model can share the same anchors even when its owner or position differs.
  glow(x, y, z, size, color = 0xffac42) {
    this.bulbs ??= []
    this.bulbs.push({
      point: new T.Vector3(x, y, z).applyMatrix4(this.transform),
      size: size * this.transform.getMaxScaleOnAxis(),
      color,
    })
  }
  lit(tone, draw) {
    const first = this.pos.length / 3
    draw()
    this.lights ??= []
    this.lights.push([first, this.pos.length / 3, tone])
  }
  mesh(mat, cast = true) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    geo.setAttribute('normal', componentBuffer(this.normals, true))
    geo.setAttribute('color', componentBuffer(this.colors, false))
    if (this.bulbs) geo.userData.bulbs = this.bulbs
    if (this.lights) {
      const uv = new Uint8Array((this.pos.length / 3) * 2)
      for (const [from, to, tone] of this.lights) {
        for (let i = from; i < to; i++) uv[i * 2] = tone * 64 + 32
      }
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2, true))
      geo.userData.lights = true
    }
    geo.setIndex(this.faces)
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    const mesh = new T.Mesh(geo, mat)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    return mesh
  }
}

export function part(parent, mat, draw, cast = true) {
  const b = new Batch()
  draw(b)
  const obj = b.mesh(mat, cast)
  parent.add(obj)
  return obj
}
export function disposeGeo(node) {
  node.traverse((obj) => {
    if (obj.geometry && !obj.userData.shared) obj.geometry.dispose()
  })
  node.removeFromParent()
}
export function shadows(renderer) {
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
}

export function makeStudio(canvas, extent = 18, center = [13.5, 0, 9]) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    stencil: false,
    powerPreference: 'high-performance',
  })
  shadows(renderer)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.02, 160)
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.015 })
  const sky = new T.HemisphereLight(0xf1f8ff, 0xf2dfd5, 1.76)
  const sun = new T.DirectionalLight(0xfff2e3, 1.8)
  const focus = v3(center)
  sun.position.copy(focus).add(new T.Vector3(-0.54, 1, 0.41).multiplyScalar(extent * 2))
  sun.target.position.copy(focus)
  sun.castShadow = true
  const lens = sun.shadow.camera
  Object.assign(lens, {
    left: -extent,
    right: extent,
    bottom: -extent,
    top: extent,
    near: 0.1,
    far: extent * 5,
  })
  lens.updateProjectionMatrix()
  // One depth target, without the two extra floating-point blur passes.
  const small = (navigator.deviceMemory || 8) <= 4 || (canvas.clientWidth > 0 && canvas.clientWidth < 1060)
  const samples = Math.min(extent < 6 ? 1024 : small ? 1536 : 2048, renderer.capabilities.maxTextureSize)
  sun.shadow.mapSize.set(samples, samples)
  sun.shadow.bias = -0.00017
  sun.shadow.normalBias = extent * 0.00098
  const rim = new T.DirectionalLight(0xc4e4ff, 0.66)
  rim.position.set(5, 6, -8)
  scene.add(sky, sun, sun.target, rim)
  function dispose() {
    const geo = new Set(),
      mats = new Set([mat])
    scene.traverse((o) => {
      if (o.geometry) geo.add(o.geometry)
      if (o.material) mats.add(o.material)
    })
    geo.forEach((g) => g.dispose())
    mats.forEach((m) => {
      m.map?.dispose()
      m.dispose()
    })
    sun.shadow.dispose()
    renderer.dispose()
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
    canvas.width = canvas.height = 1
  }
  return { renderer, scene, camera, mat, dispose, sky, sun, rim }
}
