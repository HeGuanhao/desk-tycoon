// Normalized phase for the close-up. The server has already rolled, so
// simulation clock speed affects presentation only.
export const releaseTime = 0.29
const unit = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => ((x = unit(x)), x * x * (3 - 2 * x))
const fade = (t, a, b) => ease((t - a) / (b - a))

export function throwPose(time) {
  const wind = fade(time, 0.025, 0.155) * (1 - fade(time, 0.155, 0.31))
  const lift = fade(time, 0.142, 0.335) * (1 - fade(time, 0.38, 0.65))
  const ready = 1 - fade(time, 0.45, 0.7)
  const rebound = fade(time, 0.32, 0.45) * (1 - fade(time, 0.45, 0.65))
  return { wind, lift, ready, rebound }
}

// An elbow hinge connects two fixed-length arm segments. Reach is clamped
// just short of a straight elbow so the raised hands remain stable.
export function holdArm(distance, drop) {
  const a = 0.148,
    b = 0.153
  const len = Math.max(0.01, Math.min(a + b - 0.0001, Math.hypot(distance, drop)))
  const bend = Math.acos((len * len - a * a - b * b) / (2 * a * b))
  const shoulder = Math.atan2(distance, drop) - Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend))
  return [-shoulder, -bend]
}
export function throwTiming(t, i) {
  const start = releaseTime
  const land = 0.641 + 0.033 * i
  const impact = unit((t - start) / (land - start))
  const hop = unit((t - land) / 0.094)
  const skip = unit((t - land - 0.094) / 0.058)
  const flight = unit((t - start) / (land - start + 0.14))
  // Gravity is constant during the free arcs, with energy lost on contact.
  const jump =
    4 * (impact * (1 - impact) * (0.655 + 0.029 * i) + 0.14 * hop * (1 - hop) + 0.036 * skip * (1 - skip))
  return { impact, jump, hop, skip, flight, angle: 1 - (1 - flight) ** 1.55 }
}
export const faceNormals = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
]
export const pipOrder = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
