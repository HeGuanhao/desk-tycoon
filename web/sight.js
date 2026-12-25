import { T, clamp } from './solid.js'

// The depth pass keeps only the nearest wall. Otherwise every window,
// roof tile and wall would add its own alpha on top of the same face.
export function sightLines(camera) {
  const depth = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true })
  const caster = new T.Raycaster()
  const dir = new T.Vector3(),
    sample = new T.Vector3(),
    head = new T.Vector3(),
    right = new T.Vector3()
  const faded = new Map(),
    hits = [],
    touched = new Set()
  function cover(obj) {
    let slot = faded.get(obj)
    if (slot) return slot
    const layer = obj.material.clone()
    layer.transparent = true
    layer.depthWrite = false
    const shell = new T.Mesh(obj.geometry, depth)
    shell.userData.shared = true
    shell.raycast = () => {}
    shell.renderOrder = 5
    obj.add(shell)
    slot = { layer, shell, original: obj.material, order: obj.renderOrder, time: 0 }
    obj.material = layer
    obj.renderOrder = 6
    faded.set(obj, slot)
    return slot
  }
  function restore(obj, slot) {
    obj.material = slot.original
    obj.renderOrder = slot.order
    slot.layer.dispose()
    slot.shell.removeFromParent()
    faded.delete(obj)
  }
  function trace(point, obstacles) {
    dir.subVectors(point, camera.position)
    caster.far = dir.length() - 0.018
    caster.set(camera.position, dir.normalize())
    for (const obj of obstacles) {
      if (touched.has(obj) || !obj.visible) continue
      const box = obj.userData.bounds
      if (box && !caster.ray.intersectsBox(box)) continue
      hits.length = 0
      obj.raycast(caster, hits)
      if (hits.length) touched.add(obj)
    }
  }
  function check(pieces, obstacles, frame, now, animated) {
    touched.clear()
    let holding = false
    // Skip the back of the board, fully offscreen pieces and hidden players.
    if (Math.sin(frame.angle.pitch) > 0.075) {
      right.setFromMatrixColumn(camera.matrixWorld, 0)
      for (const obj of obstacles) {
        obj.userData.bounds ??= new T.Box3()
        obj.userData.bounds.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld)
      }
      for (const p of pieces) {
        if (!p.root.visible) continue
        const base = p.root.position,
          k = p.root.scale.x
        head.setFromMatrixPosition(p.head.matrixWorld)
        sample.copy(head).lerp(base, 0.41).project(camera)
        if (
          (Math.abs(sample.x) - 1) * frame.w > frame.ppu * 2 * k ||
          (Math.abs(sample.y) - 1) * frame.h > frame.ppu * 2.6 * k
        )
          continue
        trace(head, obstacles)
        if (p.grip) {
          holding = true
          // The die is nearly as wide as the figure. Check its silhouette
          // too, so a low roof cannot hide the hands or the bottom pips.
          for (const held of p.grip) {
            trace(held.position, obstacles)
            for (const x of [-0.43, 0.43])
              for (const y of [-0.43, 0.43])
                for (const z of [-0.43, 0.43]) {
                  trace(sample.set(x, y, z).applyMatrix4(held.matrixWorld), obstacles)
                }
          }
        }
        trace(sample.copy(head).lerp(base, 0.432), obstacles)
        if (frame.zoom > 1.2 || frame.angle.tilt < 32) {
          trace(sample.copy(base).addScaledVector(T.Object3D.DEFAULT_UP, 0.122 * k), obstacles)
          for (const d of [-1, 1]) {
            trace(sample.copy(head).addScaledVector(right, 0.204 * k * d), obstacles)
            sample.copy(base).addScaledVector(right, (p.ride === 'walk' ? 0.148 : 0.221) * k * d)
            sample.y += 0.317 * k
            trace(sample, obstacles)
            sample
              .copy(head)
              .lerp(base, 0.4)
              .addScaledVector(right, 0.181 * k * d)
            trace(sample, obstacles)
          }
        }
      }
    }
    for (const obj of touched) cover(obj).shell.geometry = obj.geometry
    let again = false
    for (const [obj, slot] of faded) {
      const dim = touched.has(obj)
      const dest = dim ? (frame.zoom > 1.2 ? 0.133 : 0.216) : 1
      const delta = clamp(now - slot.time || 16, 1, 42)
      const step = animated && !(dim && holding) ? delta / (dim ? 102 : 176) : 1
      slot.time = now
      slot.layer.opacity += clamp(dest - slot.layer.opacity, -step, step)
      if (Math.abs(slot.layer.opacity - dest) > 0.001) again = true
      else if (!dim) restore(obj, slot)
    }
    return again
  }
  function clear() {
    for (const [obj, slot] of faded) restore(obj, slot)
    touched.clear()
  }
  return {
    check,
    hidden: (obj) => faded.has(obj),
    clear,
    dispose() {
      clear()
      depth.dispose()
    },
  }
}
