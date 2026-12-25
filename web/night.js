import { T, PI } from './solid.js'
import { lampSites, curbLights } from './lamps.js'
import { road } from './plan-data.js'

// A shared falloff for the warm paving, the tiny curb studs and window glows.
// All light pools share a single draw and all halos share another. These
// decorations never enter the picking list or create additional shadows.
function glowMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  const fill = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, a] of [
    [0, 1],
    [0.13, 0.91],
    [0.28, 0.58],
    [0.5, 0.26],
    [0.75, 0.062],
    [1, 0],
  ])
    fill.addColorStop(t, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}

function nightResources(studio) {
  const palette = new T.DataTexture(
    new Uint8Array([0, 0, 0, 255, 255, 161, 46, 255, 72, 173, 234, 255, 255, 225, 139, 255]),
    4,
    1,
  )
  palette.needsUpdate = true
  const windows = studio.mat.clone()
  windows.emissive.setHex(0xffffff)
  windows.emissiveMap = palette
  const map = glowMap()
  const glow = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const lightGroup = new T.Group()
  const plane = new T.PlaneGeometry(1, 1)
  const m = new T.Object3D(),
    color = new T.Color()
  const studs = curbLights(road)
  const poolCount = lampSites.length + 2 * studs.length
  const ground = new T.InstancedMesh(plane, glow, poolCount)
  m.rotation.x = -PI / 2
  let n = 0
  function pool(x, z, y, size, ink, energy) {
    m.position.set(x, y, z)
    m.scale.setScalar(size)
    m.updateMatrix()
    ground.setMatrixAt(n, m.matrix)
    ground.setColorAt(n++, color.setHex(ink).multiplyScalar(energy))
  }
  for (const [x, z] of lampSites) pool(x, z, 0.057, 2.12, 0xffb84f, 0.39)
  for (const [x, z] of studs) {
    pool(x, z, 0.105, 0.59, 0xffab39, 0.24)
    pool(x, z, 0.106, 0.184, 0xffefb4, 1.5)
  }
  lightGroup.add(ground)
  studio.scene.add(lightGroup)
  let halos,
    anchors = []
  function attach(emitters) {
    anchors = emitters
    if (!halos || halos.instanceMatrix.count < anchors.length) {
      if (halos) {
        halos.removeFromParent()
        halos.dispose()
      }
      halos = new T.InstancedMesh(plane, glow, Math.max(128, anchors.length * 2))
      halos.instanceMatrix.setUsage(T.DynamicDrawUsage)
      halos.frustumCulled = false
      lightGroup.add(halos)
    }
    for (const [i, { bulb }] of anchors.entries()) {
      halos.setColorAt(i, color.setHex(bulb.color).multiplyScalar(0.34))
    }
    if (halos.instanceColor) halos.instanceColor.needsUpdate = true
    halos.count = anchors.length
  }
  // The point is stored in model space. Window glows follow their actual
  // building while it rises or tilts, and vanish with an occluding facade.
  function face(camera, hidden) {
    m.quaternion.copy(camera.quaternion)
    for (const [i, { node, bulb }] of anchors.entries()) {
      m.position.copy(bulb.point).applyMatrix4(node.matrixWorld)
      m.scale.setScalar(hidden(node) || !node.visible ? 0 : bulb.size)
      m.updateMatrix()
      halos.setMatrixAt(i, m.matrix)
    }
    halos.instanceMatrix.needsUpdate = true
  }
  function dispose() {
    lightGroup.removeFromParent()
    ground.dispose()
    halos?.dispose()
    for (const res of [windows, palette, map, glow, plane]) res.dispose()
  }
  return { windows, lightGroup, attach, face, dispose }
}

export function nightLighting(studio) {
  const { scene, sky, sun, rim, mat } = studio
  const day = [sky, sun, rim].map((l) => [l.color.clone(), l.intensity])
  const ground = sky.groundColor.clone()
  let active = false,
    resources
  function refresh() {
    if (!resources) return
    resources.lightGroup.visible = active
    const emitters = []
    scene.traverse((o) => {
      if (o.material !== mat && o.material !== resources.windows) return
      o.material = active && o.geometry.userData.lights ? resources.windows : mat
      if (active) for (const bulb of o.geometry.userData.bulbs || []) emitters.push({ node: o, bulb })
    })
    resources.attach(emitters)
  }
  function set(on) {
    if (on === active) return false
    active = on
    if (active) {
      resources ??= nightResources(studio)
      sky.color.setHex(0x98b4e4)
      sky.groundColor.setHex(0xa3a8bf)
      sky.intensity = 1.18
      sun.color.setHex(0xb4d0ff)
      sun.intensity = 0.81
      rim.color.setHex(0xa9ceff)
      rim.intensity = 0.93
    } else {
      sky.groundColor.copy(ground)
      for (const [i, light] of [sky, sun, rim].entries()) {
        light.color.copy(day[i][0])
        light.intensity = day[i][1]
      }
    }
    refresh()
    return true
  }
  return {
    set,
    refresh,
    face(camera, hidden) {
      if (active) resources.face(camera, hidden)
    },
    dispose() {
      resources?.dispose()
    },
  }
}
