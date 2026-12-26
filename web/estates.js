import { ink, PI, mix, graphite, brass, ivory, white } from './solid.js'
import { tree, bench, fountain, blooms, parked } from './little-city.js'

const glass = '#5686a0',
  night = '#34566c',
  paving = '#eae2ce',
  milk = '#fff9ec',
  stone = '#cad6d5'
const mirror = [-1, 1]
const topColor = (c) => mix(c, white, 0.12)
// Two-tone sky reflected in the panes, with a narrow diagonal highlight.
function pane(b, x, y, z, w, h) {
  const cool = Math.abs(Math.floor(x * 11 + y * 29 + z * 17)) % 4 === 0
  b.lit(cool ? 2 : 1, () => {
    b.box(x, y, z, w, h, 0.009, glass)
    const f = z + 0.0051
    const a = x - w * 0.5,
      d = x + w * 0.5,
      base = y - h * 0.5,
      top = y + h * 0.5
    b.face(
      [
        [a, y + 0.1 * h, f],
        [d, y + 0.277 * h, f],
        [d, top, f],
        [a, top, f],
      ],
      '#89b7cc',
    )
    b.face(
      [
        [a + 0.16 * w, base, f + 0.0007],
        [a + 0.242 * w, base, f + 0.0007],
        [a + 0.566 * w, top, f + 0.0007],
        [a + 0.484 * w, top, f + 0.0007],
      ],
      '#a9d0d9',
    )
  })
}
function sconce(b, x, y, z) {
  b.box(x, y, z, 0.032, 0.115, 0.024, graphite, 0.007)
  b.lit(3, () => b.drum(x, y, z + 0.019, 0.023, 0.068, '#ffe5a3', 8))
  b.glow(x, y, z + 0.052, 0.405)
  for (const d of mirror) b.drum(x, y + 0.036 * d, z + 0.019, 0.028, 0.014, brass, 8, 0.026)
}
function windowAt(b, x, y, z, w, h, wide = false, frame = milk) {
  b.box(x, y, z, w, h, 0.021, frame)
  pane(b, x, y, z + 0.011, w - 0.023, h - 0.026)
  b.box(x, y - h / 2 + 0.006, z + 0.004, w + 0.016, 0.021, 0.047, white)
  if (wide) b.box(x, y, z + 0.018, 0.015, h - 0.014, 0.009, frame)
}
function door(b, x, z, tint, h = 0.247, w = 0.147) {
  b.box(x, h / 2, z, w + 0.034, h + 0.018, 0.033, milk)
  b.box(x, h / 2, z + 0.02, w, h, 0.019, night)
  for (const k of mirror) {
    pane(b, x + k * w * 0.244, h * 0.546, z + 0.031, w * 0.416, h * 0.818)
    b.box(x + k * 0.016, h * 0.44, z + 0.047, 0.009, 0.051, 0.011, brass)
  }
  b.box(x, h + 0.04, z + 0.025, w + 0.103, 0.027, 0.122, tint, 0.006)
  b.lit(1, () => b.box(x, h + 0.022, z + 0.066, w + 0.102, 0.012, 0.026, ivory))
  b.box(x, 0.017, z + 0.061, w + 0.048, 0.033, 0.061, stone, 0.005)
}
function gable(b, w, d, y, height, c) {
  const a = w / 2,
    f = d / 2
  const edge = mix(c, graphite, 0.26),
    angle = Math.atan2(height, a)
  for (const side of mirror) {
    const p = side > 0
    const face = [
      [-a + 0.017, y - 0.015, f * side],
      [a - 0.017, y - 0.015, f * side],
      [0, y + height - 0.018, f * side],
    ]
    b.face(p ? face : face.reverse(), milk)
    const len = Math.hypot(a, height)
    b.box((side * a) / 2, y + height / 2, 0, len + 0.031, 0.037, d + 0.068, c, 0.008, [0, 0, -side * angle])
    for (let i = -3; i <= 3; i++) {
      b.box((side * a) / 2, y + height / 2 + 0.021, (i * d) / 7, len + 0.015, 0.011, 0.014, topColor(c), 0, [
        0,
        0,
        -side * angle,
      ])
    }
    b.box(side * (a + 0.005), y - 0.016, 0, 0.023, 0.046, d + 0.052, edge)
    for (const slope of mirror)
      b.box((slope * a) / 2, y + height / 2 - 0.01, side * (f + 0.032), len + 0.036, 0.029, 0.018, ivory, 0, [
        0,
        0,
        -slope * angle,
      ])
  }
  b.box(0, y + height + 0.016, 0, 0.052, 0.033, d + 0.083, topColor(c), 0.009)
}
function hip(b, w, d, base, peak, c, summit = 0.26) {
  const x = w / 2,
    z = d / 2,
    a = x * summit,
    h = z * summit
  const level = base + peak
  const corners = [
    [-x, base, z],
    [x, base, z],
    [x, base, -z],
    [-x, base, -z],
  ]
  const ridge = [
    [-a, level, h],
    [a, level, h],
    [a, level, -h],
    [-a, level, -h],
  ]
  b.box(0, base - 0.011, 0, w, 0.042, d, mix(c, graphite, 0.12), 0.01)
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4
    b.face([corners[i], corners[next], ridge[next], ridge[i]], i % 2 ? mix(c, '#29445b', 0.11) : c)
    b.rod(corners[i], ridge[i], 0.012, topColor(c), 6)
    // Raised seams run down the pitched roofs to the gutter.
    for (let j = 1; j < 6; j++) {
      const pt = (pts) => pts[i].map((v, n) => v + ((pts[next][n] - v) * j) / 6)
      b.rod(pt(corners), pt(ridge), 0.0055, topColor(c), 5)
    }
  }
  b.face(ridge, topColor(c))
  b.box(0, level + 0.007, 0, a * 2 + 0.019, 0.021, h * 2 + 0.023, topColor(c), 0.005)
}
function terrace(b, x, y, z, w, c) {
  b.box(x, y, z, w, 0.044, 0.153, ivory, 0.009)
  for (let i = 0; i <= 4; i++)
    b.box(x + w * (i / 4 - 0.5) * 0.9, y + 0.07, z + 0.059, 0.013, 0.093, 0.012, graphite)
  b.box(x, y + 0.121, z + 0.057, w, 0.021, 0.023, c, 0.006)
}
function cottage(b, level, c) {
  const tall = level === 2,
    h = tall ? 0.594 : 0.334
  b.at(0, 0, -0.052, 0, () => {
    b.box(0, 0.026, 0, 0.742, 0.052, 0.663, '#d9d7c5', 0.012)
    b.box(0, h / 2 + 0.014, 0, 0.687, h, 0.571, milk, 0.014)
    b.box(0, 0.065, 0, 0.693, 0.065, 0.581, paving)
    for (const i of mirror)
      b.at(0, 0, 0, (i * PI) / 2, () => {
        for (const j of mirror) windowAt(b, 0.128 * j, 0.193, 0.347, 0.141, 0.161)
        if (tall) windowAt(b, 0, 0.454, 0.347, 0.307, 0.135, true)
      })
    b.at(0, 0, 0, PI, () => {
      for (const i of mirror) windowAt(b, i * 0.176, 0.188, 0.29, 0.183, 0.154, true)
      if (tall) for (const i of mirror) windowAt(b, i * 0.176, 0.459, 0.29, 0.198, 0.152, true)
      b.box(0.246, 0.142, 0.316, 0.085, 0.18, 0.053, '#c7d5d0', 0.008)
      for (let j = 0; j < 3; j++) b.box(0.246, 0.18 - 0.028 * j, 0.344, 0.059, 0.009, 0.004, graphite)
    })
    windowAt(b, -0.136, 0.198, 0.295, 0.237, 0.165, true)
    door(b, 0.163, 0.289, c)
    sconce(b, 0.301, 0.214, 0.295)
    b.box(-0.139, 0.296, 0.318, 0.302, 0.019, 0.092, c, 0.008, [0.187, 0, 0])
    for (let j = -2; j <= 2; j++) b.box(-0.139 + j * 0.057, 0.29, 0.365, 0.026, 0.017, 0.014, ivory)
    for (const d of mirror) {
      b.box(d * 0.334, h / 2, 0.282, 0.024, h, 0.024, ivory)
      b.box(d * 0.335, 0.078, 0.287, 0.04, 0.043, 0.031, stone)
    }
    b.box(0.165, 0.032, 0.368, 0.222, 0.054, 0.134, '#eee9df', 0.012)
    gable(b, 0.77, 0.637, h + 0.034, 0.214, c)
    windowAt(b, 0, h + 0.091, 0.331, 0.119, 0.09, true)
    b.box(-0.193, h + 0.128, -0.166, 0.112, 0.262, 0.114, '#dc946a', 0.009)
    b.box(-0.193, h + 0.257, -0.166, 0.138, 0.047, 0.141, ivory, 0.009)
    b.box(-0.193, h + 0.282, -0.166, 0.079, 0.008, 0.085, graphite)
    blooms(b, -0.144, 0.087, 0.354, 0.269, 0.87)
    if (tall) {
      b.box(0, 0.326, 0, 0.711, 0.047, 0.594, topColor(c))
      for (const i of mirror) windowAt(b, i * 0.158, 0.471, 0.296, 0.204, 0.177, true)
      terrace(b, 0, 0.35, 0.342, 0.6, c)
      blooms(b, 0.138, 0.374, 0.36, 0.219, 0.86)
      b.box(-0.23, 0.237, 0.291, 0.019, 0.035, 0.02, brass)
    }
  })
  tree(b, 0.363, 0, 0.329, 0.293, 1)
  b.box(-0.081, 0.01, 0.4, 0.629, 0.018, 0.079, '#94bc74', 0.012)
  b.box(0.169, 0.024, 0.407, 0.193, 0.028, 0.1, paving)
  // A tiny kerbside mailbox and planted strip.
  b.box(-0.309, 0.055, 0.365, 0.021, 0.102, 0.023, graphite)
  b.box(-0.309, 0.127, 0.365, 0.083, 0.062, 0.056, c, 0.012)
  b.box(-0.309, 0.131, 0.394, 0.055, 0.009, 0.004, graphite)
  b.box(-0.309, 0.149, 0.364, 0.095, 0.018, 0.066, topColor(c), 0.006)
  for (let i = 0; i < 4; i++) b.box(-0.205 + 0.056 * i, 0.027, 0.419, 0.033, 0.019, 0.03, '#cedfa1', 0.004)
}
function cityFloor(b, w, d, y, h, c, n = 3) {
  b.box(0, y + h / 2, 0, w, h, d, milk, 0.012)
  for (let i = 0; i < 4; i++)
    b.at(0, 0, 0, (i * PI) / 2, () => {
      const width = i % 2 ? d : w,
        depth = (i % 2 ? w : d) / 2
      const count = i % 2 ? Math.max(2, n - 1) : n
      const step = (width - 0.058) / count
      b.box(0, y + h * 0.51, depth + 0.003, width - 0.042, h * 0.72, 0.009, night)
      for (let j = 0; j < count; j++) {
        const x = (j - (count - 1) / 2) * step
        pane(b, x, y + h * 0.504, depth + 0.011, step - 0.019, h * 0.65)
        b.box(x + step * 0.45, y + h * 0.5, depth + 0.019, 0.016, h * 0.758, 0.013, i % 2 ? stone : milk)
      }
    })
  b.box(0, y + h, 0, w + 0.062, 0.039, d + 0.062, c, 0.01)
}
function highrise(b, level, c) {
  const tower = level === 5,
    office = level === 4
  const h = 0.244
  b.box(0, 0.14, 0, 0.705, 0.282, 0.62, '#eee7d8', 0.01)
  door(b, 0, 0.31, c, 0.23, 0.192)
  for (const k of mirror) {
    windowAt(b, k * 0.232, 0.151, 0.314, 0.164, 0.156)
    sconce(b, k * 0.128, 0.163, 0.32)
    b.at(0, 0, 0, (k * PI) / 2, () => windowAt(b, 0, 0.16, 0.355, 0.404, 0.157, true))
  }
  b.at(0, 0, 0, PI, () => windowAt(b, 0, 0.168, 0.315, 0.498, 0.142, true))
  b.box(0, 0.281, 0, 0.771, 0.052, 0.667, c, 0.014)
  for (let n = 1; n < level; n++) {
    const step = office ? (n - 1) * 0.096 : tower ? 0.135 : 0
    const w = 0.676 - step,
      d = 0.56 - step * 0.57
    const y = 0.308 + (n - 1) * h
    cityFloor(b, w, d, y, h, tower ? ivory : n === level - 1 ? c : topColor(c), tower ? 4 : 3)
    if (!tower) {
      terrace(b, 0, y, d / 2 + 0.064, w - 0.045, c)
      if (n === 1 || n === 3) blooms(b, -0.128, y + 0.015, d / 2 + 0.076, 0.205, 0.67)
    }
  }
  const roofY = 0.309 + (level - 1) * h
  if (tower) {
    for (const i of mirror)
      for (const j of mirror) b.box(i * 0.269, 0.799, j * 0.231, 0.054, 1.009, 0.048, c, 0.01)
    b.box(0, roofY, 0, 0.629, 0.071, 0.558, c, 0.015)
    b.box(0, roofY + 0.078, 0, 0.415, 0.109, 0.343, night, 0.014)
    b.box(0, roofY + 0.131, 0, 0.438, 0.034, 0.36, ivory, 0.01)
    b.box(0, roofY + 0.211, 0, 0.243, 0.131, 0.218, c, 0.014)
    for (let j = 0; j < 4; j++)
      b.at(0, 0, 0, (j * PI) / 2, () => {
        for (let i = -1; i <= 1; i++) b.box(0.058 * i, roofY + 0.209, 0.11, 0.032, 0.068, 0.009, glass)
      })
    b.box(0, roofY + 0.279, 0, 0.252, 0.017, 0.251, brass, 0.004)
    b.drum(0, roofY + 0.401, 0, 0.018, 0.28, graphite, 8, 0.009)
    b.ball(0, roofY + 0.537, 0, 0.022, 0.023, 0.022, '#ff8064', 8)
  } else {
    b.box(-0.075, roofY + 0.076, -0.06, 0.249, 0.14, 0.232, ivory, 0.018)
    b.box(-0.075, roofY + 0.154, -0.06, 0.275, 0.024, 0.259, c, 0.005)
    b.box(0.146, roofY + 0.066, 0.101, 0.137, 0.106, 0.157, stone, 0.016)
    b.drum(0.146, roofY + 0.121, 0.101, 0.051, 0.017, graphite, 12)
    b.drum(0.146, roofY + 0.134, 0.101, 0.01, 0.012, stone, 9)
    for (let i = 0; i < 4; i++)
      b.at(0.146, roofY + 0.132, 0.101, (i * PI) / 2, () => b.box(0.022, 0, 0, 0.029, 0.003, 0.012, stone))
    for (let j = 0; j < 3; j++) b.box(-0.074, roofY + 0.053 + j * 0.024, 0.058, 0.156, 0.008, 0.005, glass)
  }
  for (const k of mirror) tree(b, k * 0.35, 0.009, 0.344, 0.28, k < 0 ? 0 : 1)
  b.box(0, 0.022, 0.392, 0.212, 0.045, 0.16, ivory, 0.011)
}

function hotel(b, level, c) {
  const h = 0.47 + level * 0.275
  const large = level > 1
  const w = large ? 0.738 : 1.21,
    d = large ? 0.754 : 0.888
  b.box(0, 0.033, 0, 1.51, 0.066, 1.5, paving, 0.026)
  b.at(0, 0.058, -0.104, 0, () => {
    b.box(0, h / 2, 0, w, h, d, milk, 0.027)
    for (let i = 0; i < 4; i++)
      b.at(0, 0, 0, (i * PI) / 2, () => {
        const width = i % 2 ? d : w,
          z = (i % 2 ? w : d) / 2
        const count = large ? 3 : i % 2 ? 3 : 5
        for (let n = 0; n < level + 1; n++) {
          const gap = (h - 0.048) / (level + 1)
          const y = (n + 0.5) * gap
          for (let j = 0; j < count; j++) {
            if (n === 0 && i === 0 && Math.abs(j - (count - 1) / 2) < (large ? 2 : 1)) continue
            const span = (width - 0.057) / count
            const x = (j - (count - 1) / 2) * span
            windowAt(b, x, y, z + 0.008, span * 0.764, gap * 0.61, true, ivory)
            if (i === 0 && n > 0) b.box(x, y - gap * 0.292, z + 0.048, span * 0.78, 0.028, 0.064, c)
          }
        }
        b.box(0, h - 0.046, z, width, 0.053, 0.063, c)
      })
    if (large) {
      for (const k of mirror)
        b.at(k * 0.506, 0, 0.095, 0, () => {
          for (let j = 0; j < level; j++)
            cityFloor(b, 0.374, 0.751, 0.306 * j, 0.306, j + 1 === level ? c : ivory, 2)
          hip(b, 0.444, 0.82, 0.306 * level + 0.021, 0.118, c)
          if (level === 3) terrace(b, 0, 0.32, 0.435, 0.326, c)
        })
      b.box(0, h + 0.01, 0, w + 0.104, 0.076, d + 0.076, c, 0.022)
      b.box(0, h + 0.097, 0, w - 0.057, 0.104, d - 0.076, stone, 0.014)
      if (level === 3) {
        cityFloor(b, 0.513, 0.474, h + 0.136, 0.245, c, 3)
        hip(b, 0.613, 0.55, h + 0.4, 0.125, c)
        b.drum(0, h + 0.673, 0, 0.014, 0.341, brass)
        b.ball(0, h + 0.853, 0, 0.023, 0.024, 0.023, brass, 10)
        for (let i = 0; i < 9; i++) {
          const u = (i / 9) * PI * 2
          b.box(
            0.027 + i * 0.023,
            h + 0.766 + 0.013 * Math.sin(u),
            0.031 * Math.sin(u),
            0.026,
            0.125,
            0.018,
            i === 0 || i === 8 ? brass : c,
            0.003,
            [0, -0.71 * Math.cos(u), 0.09 * Math.cos(u)],
          )
        }
      } else hip(b, w - 0.02, d - 0.03, h + 0.172, 0.13, c)
    } else hip(b, w + 0.114, d + 0.109, h, 0.234, c)
    const sign = h + 0.022
    b.box(0, sign, d / 2 + 0.058, 0.353, 0.302, 0.07, c, 0.028)
    b.glow(0, sign, d / 2 + 0.142, 0.56, 0xffca79)
    b.lit(3, () => {
      for (const k of mirror) b.box(k * 0.068, sign, d / 2 + 0.103, 0.037, 0.185, 0.032, white, 0.005)
      b.box(0, sign, d / 2 + 0.106, 0.143, 0.036, 0.032, white, 0.006)
    })
    door(b, 0, d / 2 + 0.009, c, 0.314, 0.315)
    b.box(0, 0.032, d / 2 + 0.173, 0.523, 0.067, 0.331, ivory, 0.017)
    b.box(0, 0.344, d / 2 + 0.177, 0.57, 0.053, 0.378, c, 0.012)
    b.lit(1, () => b.box(0, 0.308, d / 2 + 0.337, 0.573, 0.032, 0.051, brass))
    b.box(0, 0.074, d / 2 + 0.237, 0.467, 0.014, 0.28, '#cc6953')
    for (const k of mirror) b.box(0.206 * k, 0.083, d / 2 + 0.238, 0.012, 0.009, 0.267, brass)
    for (let j = 0; j < level; j++)
      b.drum((j - (level - 1) * 0.5) * 0.072, 0.308, d / 2 + 0.366, 0.016, 0.013, '#fff9c8', 6, 0.016, [
        PI / 2,
        0,
        0,
      ])
    for (let j = -3; j <= 3; j++) b.box(0.071 * j, 0.373, d / 2 + 0.18, 0.032, 0.012, 0.322, topColor(c))
    for (const k of mirror) {
      sconce(b, 0.273 * k, 0.215, d / 2 + 0.014)
      b.drum(0.233 * k, 0.193, d / 2 + 0.306, 0.022, 0.279, milk, 10)
      b.drum(0.233 * k, 0.067, d / 2 + 0.306, 0.038, 0.08, brass, 10)
      b.drum(0.233 * k, 0.294, d / 2 + 0.306, 0.031, 0.044, brass)
    }
  })
  for (const k of mirror) {
    tree(b, k * 0.612, 0.063, 0.542, 0.538, k > 0 ? 0 : 2)
    blooms(b, k * 0.495, 0.073, 0.699, 0.391, 0.827)
    b.box(k * 0.33, 0.083, 0.506, 0.071, 0.042, 0.241, stone, 0.009)
    b.drum(k * 0.355, 0.149, 0.625, 0.034, 0.176, brass, 8, 0.023)
    b.lit(3, () => b.ball(k * 0.355, 0.255, 0.625, 0.046, 0.054, 0.046, '#fff6c9', 9))
    b.glow(k * 0.355, 0.266, 0.636, 0.61)
  }
}
function park(b, level, c) {
  b.box(0, 0.02, 0, 1.541, 0.06, 1.541, '#afd782', 0.039)
  b.box(0, 0.055, 0, 0.231, 0.021, 1.56, paving)
  b.box(0, 0.058, 0, 1.55, 0.022, 0.207, paving)
  for (const k of mirror) {
    tree(b, k * 0.555, 0.051, -0.556, 0.932, k < 0 ? 1 : 0)
    tree(b, k * 0.65, 0.056, -0.236, 0.538, k < 0 ? 4 : 1)
    if (level === 1) tree(b, k * 0.311, 0.049, -0.417, 0.512, 2)
    bench(b, k * 0.468, 0.051, 0.362, PI, 0.705)
    for (const end of mirror) {
      const x = k * 0.177,
        z = end * 0.617
      b.drum(x, 0.126, z, 0.025, 0.151, brass, 8)
      b.lit(3, () => b.ball(x, 0.204, z, 0.042, 0.05, 0.042, '#fff4be', 8))
      b.glow(x, 0.207, z, 0.57, 0xffb547)
    }
    blooms(b, k * 0.441, 0.053, 0.625, 0.49, 0.98)
  }
  if (level > 1) fountain(b, 0, 0.062, level === 3 ? 0.173 : 0, 0.932)
  else {
    b.drum(0, 0.114, 0, 0.235, 0.091, ivory, 20)
    for (let i = 0; i < 10; i++)
      b.at(0, 0, 0, (PI * i) / 5, () => {
        b.ball(0.15, 0.18, 0, 0.061, 0.079, 0.062, i % 2 ? '#ef8d66' : '#ffce51', 7)
      })
    tree(b, 0, 0.158, 0, 0.72, 3)
  }
  if (level === 3)
    b.at(0, 0.058, -0.466, 0, () => {
      b.drum(0, 0.049, 0, 0.286, 0.1, ivory, 8)
      for (let i = 0; i < 6; i++)
        b.at(0, 0, 0, (PI * i) / 3, () => b.drum(0.205, 0.28, 0, 0.021, 0.404, ivory, 9))
      b.lit(1, () => b.drum(0, 0.493, 0, 0.339, 0.056, brass, 8))
      b.glow(0, 0.341, 0, 0.92)
      b.drum(0, 0.648, 0, 0.374, 0.281, c, 8, 0.049)
      b.ball(0, 0.813, 0, 0.045, 0.053, 0.045, brass, 9)
    })
  b.box(-0.625, 0.196, 0.158, 0.019, 0.3, 0.018, graphite)
  b.box(-0.625, 0.316, 0.161, 0.261, 0.129, 0.04, c, 0.016)
  b.box(-0.625, 0.323, 0.183, 0.171, 0.016, 0.013, ivory)
}
function station(b, level, c) {
  const joint = level > 1
  b.box(0, 0.03, 0, 1.56, 0.06, 1.56, '#dee2df', 0.027)
  if (joint) {
    b.box(0, 0.283, -0.513, 1.249, 0.44, 0.416, milk, 0.021)
    windowAt(b, -0.232, 0.277, -0.299, 0.591, 0.237, true)
    b.at(0, 0, 0, PI, () => {
      windowAt(b, -0.239, 0.326, 0.725, 0.464, 0.152, true)
      b.box(0.368, 0.246, 0.731, 0.195, 0.351, 0.032, graphite)
      b.box(0.368, 0.25, 0.752, 0.161, 0.312, 0.014, stone)
      b.box(0.413, 0.253, 0.766, 0.027, 0.027, 0.02, graphite)
      b.box(0, 0.49, 0.733, 1.23, 0.042, 0.029, c)
    })
    b.at(0.287, 0.066, -0.297, 0, () => door(b, 0, 0, c, 0.312, 0.212))
    b.box(0, 0.532, -0.521, 1.31, 0.067, 0.487, c, 0.018)
    if (level === 3)
      for (let i = -2; i <= 2; i++) {
        b.box(0.213 * i, 0.644, -0.531, 0.199, 0.038, 0.39, '#365379', 0.009, [0.31, 0, 0])
        b.box(0.213 * i, 0.662, -0.524, 0.207, 0.007, 0.015, '#95b6c8', 0, [0.31, 0, 0])
      }
  } else {
    for (const k of mirror) tree(b, 0.532 * k, 0.052, -0.456, 0.844, k > 0 ? 1 : 0)
    b.box(0, 0.122, -0.559, 0.633, 0.139, 0.182, '#a6cd7b', 0.055)
  }
  const width = joint ? 1.242 : 0.981
  for (const dx of joint ? [-0.292, 0.292] : [0]) {
    b.at(dx, 0.063, 0.112, 0, () => {
      b.box(0, 0.044, 0, 0.207, 0.079, 0.435, white, 0.021)
      b.box(0, 0.337, -0.086, 0.082, 0.608, 0.068, graphite, 0.011)
      b.box(0, 0.189, 0.071, 0.142, 0.287, 0.125, c, 0.022)
      b.box(0, 0.271, 0.073, 0.165, 0.146, 0.139, ivory, 0.019)
      b.lit(2, () => b.box(0, 0.293, 0.148, 0.111, 0.062, 0.007, night))
      b.box(0, 0.241, 0.147, 0.069, 0.012, 0.009, brass)
      b.sweep(
        [
          [0.076, 0.266, 0.083],
          [0.145, 0.268, 0.082],
          [0.152, 0.123, 0.084],
          [0.102, 0.099, 0.101],
          [0.071, 0.179, 0.135],
        ],
        0.011,
        graphite,
      )
    })
  }
  b.box(0, 0.688, 0.123, width, 0.139, 0.706, c, 0.028)
  for (const x of mirror) {
    b.box(width * 0.39 * x, 0.692, 0.47, 0.132, 0.041, 0.024, white, 0.007)
    b.box(width * 0.39 * x, 0.692, -0.23, 0.132, 0.041, 0.024, white, 0.007)
  }
  b.lit(2, () => b.box(0, 0.635, 0.122, width + 0.018, 0.035, 0.715, ivory, 0.012))
  for (const dx of mirror) b.glow(width * 0.36 * dx, 0.626, 0.483, 0.58, 0x74d9ff)
  b.box(0, 0.765, 0.123, width - 0.061, 0.046, 0.66, milk, 0.011)
  if (level === 3) {
    parked(b, -0.323, 0.066, 0.561, '#ffaf55', PI / 2, 0.761)
    for (let i = -2; i <= 2; i++) {
      b.box(i * 0.207, 0.801, 0.108, 0.195, 0.027, 0.517, '#48749a', 0.006)
      for (let j = -1; j <= 1; j++) b.box(i * 0.207, 0.816, 0.108 + j * 0.121, 0.182, 0.005, 0.011, '#8cabc0')
    }
  }
  b.drum(0.647, 0.434, 0.544, 0.028, 0.747, graphite, 8)
  b.box(0.647, 0.752, 0.552, 0.264, 0.277, 0.071, c, 0.021)
  b.lit(3, () => b.box(0.633, 0.751, 0.595, 0.09, 0.155, 0.019, milk))
  b.box(0.633, 0.777, 0.606, 0.054, 0.046, 0.009, night)
  b.box(0.633, 0.689, 0.598, 0.136, 0.029, 0.014, milk)
  b.sweep(
    [
      [0.663, 0.797, 0.603],
      [0.725, 0.779, 0.603],
      [0.718, 0.718, 0.603],
      [0.67, 0.732, 0.603],
    ],
    0.009,
    ivory,
    8,
  )
}
// A terraced glass laboratory. The round observatory, its lens and the
// orbital array are actual geometry and remain readable from behind.
function laboratory(b, level, c) {
  const teal = '#6cd6de',
    frame = '#e5f3f4',
    steel = '#346283',
    panels = '#3866a0'
  b.box(0, 0.027, 0, 1.55, 0.058, 1.55, '#c9d9db', 0.022)
  for (let k = -1; k <= 1; k++) b.box(k * 0.18, 0.068, 0.564, 0.164, 0.02, 0.376, white)
  const wing = level > 1
  const cx = wing ? -0.167 : 0
  for (const side of mirror) {
    b.box(0.55 * side, 0.104, 0.62, 0.35, 0.08, 0.171, white, 0.018)
    blooms(b, side * 0.556, 0.146, 0.62, 0.29, 0.74)
    b.lit(2, () => b.box(side * 0.298, 0.079, 0.598, 0.025, 0.022, 0.302, teal))
  }
  b.at(cx, 0, -0.127, 0, () => {
    const top = 0.11 + level * 0.294
    for (let j = 0; j < level; j++) {
      const y = 0.101 + j * 0.294
      b.drum(0, y, 0, 0.575, 0.067, frame, 20)
      b.lit(2, () => b.drum(0, y + 0.159, 0, 0.501, 0.252, '#518aa6', 20))
      b.drum(0, y + 0.234, 0, 0.514, 0.025, steel, 20)
      for (let k = 0; k < 16; k++) {
        b.at(0, y, 0, (k * PI) / 8, () => {
          b.box(0, 0.156, 0.497, 0.023, 0.267, 0.037, k % 4 ? frame : c)
          if (k % 3 === 1) b.lit(2, () => b.box(0.07, 0.158, 0.49, 0.059, 0.172, 0.019, teal))
        })
      }
      b.drum(0, y + 0.26, 0, 0.552, 0.06, c, 20)
    }
    b.drum(0, top, 0, 0.575, 0.07, white, 20)
    b.drum(0, top + 0.055, 0, 0.446, 0.052, steel, 20)
    b.lit(2, () => b.drum(0, top + 0.09, 0, 0.418, 0.026, teal, 20))
    if (level < 3) {
      // Faceted skylight with a narrow metallic equator and a beacon.
      b.ball(0, top + 0.087, 0, 0.346, 0.271, 0.346, '#83c8dd', 14)
      b.drum(0, top + 0.179, 0, 0.335, 0.031, white, 20)
      b.drum(0, top + 0.35, 0, 0.106, 0.043, c, 16)
      b.lit(2, () => b.ball(0, top + 0.391, 0, 0.057, 0.057, 0.057, teal, 8))
    } else {
      const y = top + 0.387
      b.drum(0, top + 0.151, 0, 0.201, 0.119, c, 12, 0.09)
      b.lit(2, () => b.ball(0, y, 0, 0.148, 0.148, 0.148, '#51c1d0', 14))
      // Three inclined electron orbits cross above the lens.
      for (let i = 0; i < 3; i++) {
        b.at(0, y, 0, (i * PI) / 3, () => {
          const pt = (t) => [0.453 * Math.cos(t), 0.281 * Math.cos(t), 0.19 * Math.sin(t)]
          for (let k = 0; k < 20; k++)
            b.rod(pt((k * PI) / 10), pt(((k + 1) * PI) / 10), 0.015, i === 1 ? c : white, 5)
          b.ball(...pt(((i + 1) * PI) / 2), 0.054, 0.054, 0.054, i === 1 ? '#ffad4b' : teal, 8)
        })
      }
    }
    b.glow(0, top + 0.318, 0, 0.71, 0x65eaff)
    b.at(0, 0.078, 0.523, 0, () => door(b, 0, 0, c, 0.224, 0.224))
    b.box(0, 0.326, 0.553, 0.426, 0.049, 0.251, white, 0.019)
    b.lit(3, () => b.box(0, 0.315, 0.681, 0.267, 0.016, 0.013, teal))
  })
  if (wing) {
    const top = level === 2 ? 0.456 : 0.755
    b.box(0.53, 0.071 + top / 2, -0.061, 0.395, top, 0.926, frame, 0.034)
    for (let j = 0; j < level - 1; j++) {
      for (const d of mirror) windowAt(b, 0.532, 0.273 + 0.303 * j, -0.061 + d * 0.466, 0.297, 0.164, true)
      b.lit(2, () => b.box(0.73, 0.273 + 0.303 * j, -0.061, 0.015, 0.167, 0.761, glass))
    }
    b.box(0.53, top + 0.072, -0.061, 0.428, 0.073, 0.965, c, 0.026)
    for (let n = -1; n <= 1; n++) {
      b.box(0.53, top + 0.158, -0.06 + n * 0.26, 0.321, 0.033, 0.236, panels, 0, [0.29, 0, 0])
      b.box(0.53, top + 0.18, -0.054 + n * 0.26, 0.014, 0.012, 0.231, teal, 0, [0.29, 0, 0])
    }
    b.drum(0.58, top + 0.302, -0.494, 0.013, 0.389, steel, 7)
    b.lit(3, () => b.ball(0.58, top + 0.504, -0.494, 0.036, 0.036, 0.036, '#ff8258', 7))
  }
}
export function estate(b, type, level, owner, big = type !== '住宅') {
  const color = ink[owner] || '#bdc7bb',
    w = big ? 1.689 : 0.954
  b.box(0, 0.04, 0, w, 0.087, w, owner < 0 ? '#e2e4da' : color, 0.025)
  b.box(0, 0.086, 0, w - 0.061, 0.039, w - 0.061, owner < 0 ? '#f6f4e9' : big ? ivory : '#e7efda', 0.011)
  b.at(0, 0.106, 0, 0, () => {
    if (!level) {
      for (let i = 0; i < 2; i++) {
        b.box(0, 0.005, 0, i ? 0.037 : 0.222, 0.011, i ? 0.222 : 0.037, owner < 0 ? '#c4cfc5' : color)
        for (const dir of mirror) {
          const near = (w - 0.146) / 2
          for (let j = 0; j < (big ? 10 : 6); j++) {
            const p = (near * (2 * j + 1)) / (big ? 10 : 6) - near
            b.box(
              i ? p : dir * near,
              0.004,
              i ? dir * near : p,
              i ? 0.079 : 0.017,
              0.01,
              i ? 0.017 : 0.079,
              '#d9dfd4',
            )
          }
        }
      }
    } else if (!big) {
      if (level < 3) cottage(b, level, color)
      else highrise(b, level, color)
    } else if (type === '宾馆') hotel(b, level, color)
    else if (type === '公园') park(b, level, color)
    else if (type === '研究中心') laboratory(b, level, color)
    else station(b, level, color)
  })
}
