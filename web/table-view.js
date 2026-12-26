// The board and the overview share one invertible coordinate transform.
// Grid +Z goes from the hospital to the prison, +X along Qinghe Road.
import { W, H, xy } from './town.js'
import { road } from './plan-data.js'
import { branches } from './facilities.js'
export const units = 80,
  focus = [13.5, 0.36, 8.99],
  distance = 78,
  deg = Math.PI / 180
export const homeTurn = 11,
  homePitch = 51
export const wrap = (n) => ((((n + 180) % 360) + 360) % 360) - 180
export function stopXZ(id) {
  if (id < 120) return road[id].pos
  const b = branches[id >= 125 ? 1 : 0]
  return id % 5 ? b.steps[(id % 5) - 1] : b.center
}
export function fromPlan([u, v]) {
  const x = u - 379,
    y = v - 33,
    k = 78 * 65 + 10.5 * 23
  return [(65 * x + 23 * y) / k, (-10.5 * x + 78 * y) / k]
}
export function outline(hospital = true, jail = true) {
  return [
    [0.377, 4.377],
    [5.377, 4.377],
    [5.377, 0.377],
    ...(hospital
      ? [
          [17.08, 0.377],
          [17.08, -1.98],
          [22.632, -1.98],
          [22.632, 0.377],
        ]
      : []),
    [26.623, 0.377],
    [26.623, 6.623],
    [25.84, 6.623],
    [25.84, 11.377],
    [26.623, 11.377],
    [26.623, 17.623],
    [9.377, 17.623],
    [9.377, 16.792],
    [5.623, 16.792],
    [5.623, 17.623],
    ...(jail
      ? [
          [5.623, 18.346],
          [10.162, 18.346],
          [10.162, 20.227],
          [4.377, 20.227],
          [4.377, 17.623],
        ]
      : []),
    [0.377, 17.623],
    [0.377, 15.623],
    [-0.623, 15.623],
    [-0.623, 10.377],
    [0.377, 10.377],
  ]
}
export function boardView(turn = homeTurn, tilt = homePitch) {
  const yaw = turn * deg,
    pitch = tilt * deg
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    s = Math.sin(pitch)
  const offset = [0, 0]
  function project(x, z, y = 0) {
    x -= focus[0]
    z -= focus[2]
    y -= focus[1]
    const depth = x * b + z * a
    const perspective = distance / (distance - c * depth - y * s)
    return [(x * a - z * b) * perspective - offset[0], (depth * s - y * c) * perspective - offset[1]]
  }
  function ground(u, v) {
    u += offset[0]
    v += offset[1]
    const scale = s * distance + v * c
    // During a flip the edge has no invertible view. Clip the minimap
    // polygon instead of projecting a nearly horizontal ray to infinity.
    const z = (distance * (v + focus[1] * -c) + v * focus[1] * s) / (Math.abs(scale) < 0.025 ? 0.025 : scale)
    const x = (u * (distance + focus[1] * s - c * z)) / distance
    return [x * a + z * b + focus[0], -x * b + z * a + focus[2]]
  }
  function place(p, height = 0) {
    const [x, z] = fromPlan(p)
    const [u, v] = project(x, z, height / units)
    return [W / 2 + u * units, H / 2 + v * units]
  }
  function unplace([u, v]) {
    return xy(...ground((u - W / 2) / units, (v - H / 2) / units))
  }
  function fit(width, height, flags = {}) {
    // Use the actual stepped outline so the board can be turned through
    // portrait orientation. Include the player heads, rim and wood underside.
    let maxX = 0,
      maxY = 0
    for (const [x, z] of outline(flags.hospital, flags.jail)) {
      for (const y of [-0.69, 1.12]) {
        const [u, v] = project(x, z, y)
        maxX = Math.max(maxX, Math.abs(u))
        maxY = Math.max(maxY, Math.abs(v))
      }
    }
    return Math.min(width / (2 * maxX + 0.92), height / (2 * maxY + 1.25)) / units
  }
  const limits = outline().flatMap(([x, z]) => [project(x, z, 1.12), project(x, z, -0.71)])
  const span = [0, 1].map((axis) => {
    const values = limits.map((v) => v[axis])
    const low = Math.min(...values),
      high = Math.max(...values)
    offset[axis] = (low + high) / 2
    return (high - low) / 2
  })
  return { turn, tilt, yaw, pitch, place, unplace, project, ground, fit, offset, span, table: true }
}

// Camera pan is in CSS pixels and is applied as a lens offset. An orbit
// at high zoom pivots around the ground under the centre of the viewport.
export function panAfterOrbit(prev, next, scale, k, offset, from = [0, 0], to = [0, 0]) {
  const [x, z] = prev.ground((from[0] - offset[0]) / (units * scale), (from[1] - offset[1]) / (units * scale))
  const [u, v] = next.project(x, z)
  return [to[0] - u * units * k, to[1] - v * units * k]
}
