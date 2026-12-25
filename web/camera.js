import { W, H } from './town.js'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const cx = W / 2,
  cy = H / 2
// Keep the edge chosen on pointer-down for the whole gesture. Positive
// yaw drives the far edge right and the near edge left. Pitch has the
// same reversal. Crossing the centre must not change direction mid-drag.
export function orbitDrag(start, dx, dy, width) {
  const side = start.near ? -1 : 1
  const speed = start.angle.table ? (width < 640 ? 0.62 : 0.37) : 0.092
  return { turn: start.angle.turn + side * dx * speed, pull: side * dy }
}

// Ground points, upright props and roof vertices share a single oblique
// camera. Restrict yaw to the quadrant with both visible building faces.
export function viewpoint(turn = 2, tilt = 0.9) {
  turn = clamp(turn, -6, 21)
  tilt = clamp(tilt, 0.64, 1.06)
  const yaw = (turn * Math.PI) / 180
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  const a = cos,
    b = tilt * 0.8 * sin,
    c = -sin / 0.8,
    d = tilt * cos
  const height = Math.sqrt(1 - (0.76 * tilt) ** 2) / 0.65
  const place = ([x, y], z = 0) => [
    cx + a * (x - cx) + c * (y - cy),
    cy + b * (x - cx) + d * (y - cy) - z * height,
  ]
  const unplace = ([x, y]) => [
    cx + (d * (x - cx) - c * (y - cy)) / tilt,
    cy + (a * (y - cy) - b * (x - cx)) / tilt,
  ]
  // During orbit, composite the already painted board. On release every
  // roof, wall and prop is reprojected using its original height.
  function relative(other) {
    const m = (a * other.d - c * other.b) / other.tilt
    const n = (b * other.d - d * other.b) / other.tilt
    const p = (c * other.a - a * other.c) / other.tilt
    const q = (d * other.a - b * other.c) / other.tilt
    return [m, n, p, q, cx - m * cx - p * cy, cy - n * cx - q * cy]
  }
  return { turn, tilt, a, b, c, d, height, place, unplace, relative }
}

// Blend short arcs at corners and keep a constant pace on long straights.
export function pathPoint(path, t) {
  const end = path.length - 1
  if (t <= 0) return path[0]
  if (t >= end) return path[end]
  const corner = Math.round(t),
    r = 0.24
  const mix = (p, q, s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]
  if (corner > 0 && corner < end && Math.abs(t - corner) < r) {
    const mid = path[corner]
    const pre = mix(mid, path[corner - 1], r),
      post = mix(mid, path[corner + 1], r)
    const k = (t - corner + r) / (2 * r)
    return mix(mix(pre, mid, k), mix(mid, post, k), k)
  }
  const i = Math.floor(t)
  return mix(path[i], path[i + 1], t - i)
}
export function stepProgress(t) {
  const k = 0.14
  if (t <= 0 || t >= 1) return clamp(t, 0, 1)
  if (t < k) return (t * t) / (2 * k * (1 - k))
  if (t > 1 - k) return 1 - (1 - t) ** 2 / (2 * k * (1 - k))
  return (t - k / 2) / (1 - k)
}
export const playbackSpeeds = [0.75, 1, 1.5, 2]
export function playbackRate(speed, pace) {
  const rate = playbackSpeeds.includes(speed) ? speed : 1
  const bot = pace?.botSpeed / 100
  // Keep pace with a fast host. A local viewer may also opt for faster
  // playback, which never advances a human player's turn on the server.
  if (!playbackSpeeds.includes(bot) || bot === 1) return rate
  return rate === 1 ? bot : Math.max(bot, rate)
}
export function duration(steps, ride, speed = 1, travelMs = 0) {
  const rate = playbackRate(speed)
  if (Number.isFinite(travelMs) && travelMs > 0 && travelMs <= 2200) return travelMs / rate
  return Math.min(1840, 110 + steps * ({ walk: 210, bike: 144, car: 103 }[ride] || 210)) / rate
}

// Keep velocity continuous when a second movement arrives. Speed up over
// the next 200 ms only if more than that much animation was still pending.
export function animationTime(elapsed, length, queuedAt) {
  if (queuedAt == null || elapsed <= queuedAt) return elapsed / length
  const boost = Math.max(0, length - queuedAt - 200)
  const ramp = Math.min(1, (elapsed - queuedAt) / 200)
  return (elapsed + boost * ramp * ramp) / length
}

// Quantise the physical yaw in model space. Straight runs share the same
// mesh and only the short arcs at corners request new views.
export function heading(dx, dy, ride) {
  const back = dy < 0 && (ride !== 'walk' || Math.abs(dy) > Math.abs(dx) * 0.68)
  const depth = Math.atan2(Math.abs(dy), Math.max(0.01, Math.abs(dx)) * 0.54)
  const theta =
    ride === 'walk'
      ? clamp(Math.round(depth * 5) / 5, 0.24, 1.42)
      : clamp(Math.round(depth * 10) / 10, 0.28, 1.15)
  return { flip: dx < 0, bearing: back ? -theta : theta }
}

// Viewport positions are measured from its centre. Pinch, zoom and rotate
// in one transform so the ground point between the fingers stays put.
export function anchoredPan(previous, next, scale, nextScale, [fx, fy], [x, y] = [0, 0], [u, v] = [0, 0]) {
  const anchor = previous.unplace([cx + (x - fx) / scale, cy + (y - fy) / scale])
  const [a, b] = next.place(anchor)
  return [u + (cx - a) * nextScale, v + (cy - b) * nextScale]
}

// A numbered marker on a bend sits outside the turn, leaving both
// neighbouring stops and any road token visible.
export function badgePosition([u, v], [x, y], previous) {
  const dx = x - u,
    dy = y - v
  if (previous) {
    const incoming = Math.hypot(u - previous[0], v - previous[1]) || 1
    const outgoing = Math.hypot(dx, dy) || 1
    const a = (u - previous[0]) / incoming - dx / outgoing
    const b = (v - previous[1]) / incoming - dy / outgoing
    const r = 44 / (Math.hypot(a, b) || 1)
    return [u + r * a, v + r * b]
  }
  return Math.abs(dy) > Math.abs(dx) ? [u - 39, v - 9] : [u + 10, v - 39]
}
