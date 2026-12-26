import { roleFor } from './roles.js'
import { blossomWalk, pavilion, flowerBeds, pocketTrees, stools, studs } from './gardens.js'
import { lampSites } from './lamps.js'
import { T, PI, TAU, Batch, part, group, ink, mix, brass, graphite, white, ivory } from './solid.js'
import { tree, bench, lamp, parked, blooms } from './little-city.js'
import { marks, tileMarks, road, roadCells, streets, sites } from './plan-data.js'
import { outline, stopXZ } from './table-view.js'
import { branches } from './facilities.js'

const sides = [-1, 1],
  walk = '#fbf3d9',
  concrete = '#d3dede'
const bezel = '#fffdfa',
  deep = '#365865'
function rim(b, coords, r, y, depth, color, round = 0.025) {
  const shape = new T.Shape()
  const get = (i) => coords[(i + coords.length) % coords.length]
  coords.forEach(([x, z], i) => {
    const [u, v] = get(i - 1),
      [a, h] = get(i + 1)
    const r0 = Math.min(r, 0.45 * Math.hypot(u - x, v - z), 0.45 * Math.hypot(a - x, h - z))
    const point = [x + r0 * Math.sign(u - x), -z - r0 * Math.sign(v - z)]
    if (i === 0) shape.moveTo(...point)
    else shape.lineTo(...point)
    shape.quadraticCurveTo(x, -z, x + r0 * Math.sign(a - x), -z - r0 * Math.sign(h - z))
  })
  shape.closePath()
  const geo = new T.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 4,
    bevelSegments: 3,
    bevelEnabled: true,
    bevelSize: round,
    bevelThickness: round,
  })
  b.add(geo, 0, y - depth - round, 0, 1, 1, 1, color, [-PI / 2, 0, 0])
  geo.dispose()
}
function textSeal(s, parent) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 264
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#78502e'
  ctx.font = '600 112px "Microsoft YaHei",sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('工 位 大 亨', 512, 136)
  ctx.font = 'bold 43px "Segoe UI", sans-serif'
  ctx.fillText('D E S K    T Y C O O N', 512, 222)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshBasicMaterial({ transparent: true, map, depthWrite: false })
  const mesh = new T.Mesh(new T.PlaneGeometry(9, 2.33), mat)
  mesh.rotation.x = PI / 2
  mesh.position.set(13.5, -0.663, 9)
  parent.add(mesh)
  return mesh
}
function table(b, rules) {
  const shape = outline(rules.hospital, rules.jail)
  rim(b, shape, 0.17, -0.494, 0.101, '#bf8c5e', 0.025)
  rim(b, shape, 0.17, -0.433, 0.039, '#e7bf7c', 0.012)
  rim(b, shape, 0.17, -0.127, 0.272, '#e0b780', 0.022)
  rim(b, shape, 0.17, -0.051, 0.036, '#f5dfb9', 0.024)
  rim(b, shape, 0.17, 0, 0.04, '#dfead8', 0.014)
  // Brass registration pins and cork feet on the underside.
  for (const [x, z] of [
    [1.22, 5.71],
    [6.37, 1.38],
    [25.51, 1.47],
    [1.4, 16.56],
    [25.46, 16.47],
    [10.84, 16.46],
  ]) {
    b.drum(x, -0.681, z, 0.312, 0.08, '#754f3a', 24)
    b.drum(x, -0.729, z, 0.234, 0.027, '#50615c', 24)
    b.ring(x, -0.721, z, 0.273, 0.022, brass)
  }
  b.box(13.5, -0.648, 9, 10, 0.016, 2.78, '#f6daab')
  for (const d of sides) {
    b.box(13.5, -0.658, 9 + d * 1.237, 9.77, 0.013, 0.03, '#bc8855')
    b.box(13.5 + d * 4.873, -0.658, 9, 0.03, 0.013, 2.474, '#bc8855')
  }
}
function walkingPath(b, pts, width, color, y = 0.014) {
  const path = new T.CatmullRomCurve3(pts.map(([x, z]) => new T.Vector3(x, y, z)))
  const steps = pts.length * 9
  let last
  for (let i = 0; i <= steps; i++) {
    const p = path.getPoint(i / steps),
      d = path.getTangent(i / steps)
    const a = [p.x - (d.z * width) / 2, y, p.z + (d.x * width) / 2],
      c = [p.x + (d.z * width) / 2, y, p.z - (d.x * width) / 2]
    if (last) b.face([last.a, a, c, last.c], color)
    last = { a, c }
  }
}
function lake(b) {
  // Irregular waterline with three shallow banks. No alpha sorting needed.
  const coast = [
    [4.1, 7.94],
    [4.59, 7.08],
    [6.12, 6.92],
    [7.87, 6.54],
    [9.38, 7.19],
    [9.23, 8.05],
    [8.27, 8.77],
    [6.84, 8.55],
    [5.74, 8.63],
    [4.83, 8.46],
  ]
  const curve = new T.CatmullRomCurve3(
    coast.map(([x, z]) => new T.Vector3(x, 0, z)),
    true,
  )
  const contour = curve.getPoints(77)
  const bed = (w, h, c) => {
    const shape = new T.Shape(contour.map((p) => new T.Vector2((p.x - 6.7) * w, -(p.z - 7.58) * w)))
    const geo = new T.ShapeGeometry(shape)
    b.add(geo, 6.7, h, 7.58, 1, 1, 1, c, [-PI / 2, 0, 0])
    geo.dispose()
  }
  bed(1.14, 0.013, '#aed79c')
  bed(1.065, 0.022, '#f1e4c4')
  bed(1, 0.03, '#8bddd4')
  bed(0.857, 0.037, '#65c5d0')
  for (let n = 0; n < 10; n++) {
    const x = 5.62 + Math.sin(n * 19.4) * 0.789 + (n % 2 ? 2.41 : 0),
      z = 7.71 + Math.cos(n * 23) * 0.42
    b.box(x, 0.042, z, 0.086 + 0.16 * ((n + 2) % 3), 0.006, 0.018, '#bef1ea')
  }
  for (let i = 0; i < 8; i++) {
    const x = 5 + Math.cos(2.5 * i) * 0.421 + (i >= 4 ? 3.19 : 0),
      z = 7.79 + 0.284 * Math.sin(i * 3.93)
    b.drum(x, 0.048, z, 0.097, 0.018, '#6ab582', 12)
    if (i % 2 === 0) b.ball(x, 0.077, z, 0.049, 0.041, 0.045, i === 4 ? '#ffc29b' : '#fffada', 7)
  }
  // Arch bridge with individual deck planks, piers and curved handrails.
  b.at(6.846, 0, 7.597, -0.262, () => {
    const height = (z) => 0.13 + 0.239 * Math.cos(((z / 1.57) * PI) / 2)
    for (let i = -10; i <= 10; i++) {
      const z = i * 0.15
      b.box(0, height(z), z, 0.698, 0.057, 0.145, i % 2 ? '#dc9b64' : '#e9af71', 0.007, [
        0.239 * Math.sin(z),
        0,
        0,
      ])
    }
    for (const k of sides) {
      const points = []
      for (let i = -5; i <= 5; i++) {
        const z = i * 0.3,
          h = height(z)
        points.push([k * 0.321, h + 0.242, z])
        b.box(k * 0.321, h + 0.119, z, 0.042, 0.27, 0.053, '#a5633f')
        if (i % 2) b.drum(k * 0.293, h / 2, z, 0.061, h, '#855743', 8)
      }
      for (const delta of [0, -0.128])
        b.sweep(
          points.map(([x, y, z]) => [x, y + delta, z]),
          0.024,
          '#af6b3d',
          24,
        )
    }
  })
}
function sail(b) {
  b.box(0, 0.047, 0, 0.396, 0.106, 0.18, '#df824b', 0.046)
  b.box(0, 0.1, 0, 0.423, 0.036, 0.193, ivory, 0.017)
  b.drum(0, 0.278, 0, 0.011, 0.391, brass, 8)
  for (const d of sides) {
    const pts = [
      [0.02 * d, 0.141, 0],
      [0.02 * d, 0.434 - 0.07 * (d + 1), 0],
      [0.169 * d, 0.141, 0],
    ]
    const c = d === 1 ? '#fffefa' : '#ffdb82'
    b.face(pts, c)
    b.face([...pts].reverse(), c)
  }
}
function sports(b) {
  b.at(15.871, 0.014, 13.628, 0, () => {
    b.box(0, 0, 0, 3.503, 0.041, 1.719, '#629eaf', 0.018)
    b.box(0, 0.022, 0, 3.238, 0.011, 1.434, '#75bdb8')
    for (const d of sides) {
      for (const z of [0.694, 0.493]) b.box(0, 0.031, z * d, 3.166, 0.011, 0.023, white)
      for (const x of [1.582, 0.994]) b.box(x * d, 0.031, 0, 0.026, 0.011, x > 1 ? 1.421 : 0.985, white)
      b.drum(0, 0.22, d * 0.68, 0.033, 0.381, deep, 10)
      b.ball(-d * 1.281, 0.096, 0.361 * d, 0.061, 0.061, 0.061, '#d6eb72', 8)
    }
    b.box(0, 0.03, 0, 1.961, 0.011, 0.025, white)
    for (let i = -12; i <= 12; i++) b.box(0, 0.214, i * 0.054, 0.009, 0.28, 0.009, '#467b7c')
    for (let i = 0; i <= 6; i++) b.box(0, 0.07 + i * 0.045, 0, 0.011, 0.011, 1.365, graphite)
    b.box(0, 0.359, 0, 0.039, 0.034, 1.387, white)
  })
  b.at(21.46, 0.02, 13.63, 0, () => {
    b.box(0, 0.009, 0, 3.91, 0.051, 1.55, '#c2cfd0', 0.022)
    for (let j = -3; j <= 3; j++) b.box(j * 0.608, 0.042, 0, 0.026, 0.012, 1.19, white)
    for (let j = 0; j < 6; j++) b.box((j - 2.5) * 0.608, 0.064, -0.442, 0.273, 0.049, 0.081, ivory)
    const cars = ['#306a93', '#f3f6f6', '#dc594b', '#6da08a']
    for (const [i, n] of [0, 1, 3, 5].entries())
      parked(b, (n - 2.5) * 0.608, 0.041, 0.042, cars[i], i % 2 ? PI : 0, 1.18)
  })
}

// All small details share the terrain draw call. Only the canopy and tall
// objects get separate depth-aware meshes so a nearby pawn can reveal itself.
export function gardenFloor(b) {
  const sand = '#f7edcf',
    moss = '#91c487',
    edge = '#d6d1bc',
    earth = '#689c72'
  // West pocket garden with stepping stones, raked gravel and a rock island.
  const x = 2.313,
    z = 11.841
  for (const [r, y, color] of [
    [0.736, 0.014, moss],
    [0.64, 0.025, edge],
    [0.592, 0.036, sand],
    [0.459, 0.043, edge],
    [0.433, 0.048, sand],
    [0.32, 0.055, edge],
    [0.299, 0.06, sand],
    [0.218, 0.07, earth],
  ]) {
    b.drum(x, y, z, r, 0.012, color, 27)
  }
  for (const [dx, dz, h, tint] of [
    [-0.101, 0.042, 0.148, '#9aa09e'],
    [0.018, -0.057, 0.28, '#667f83'],
    [0.134, 0.071, 0.101, '#bbad94'],
  ]) {
    b.ball(x + dx, h * 0.75 + 0.066, z + dz, 0.112, h, 0.105, tint, 7)
  }
  for (let j = 0; j < 12; j++) {
    const q = j / 11
    b.drum(
      2.166 + 0.858 * Math.sin(q * PI),
      0.028,
      10.042 + q * 3.404,
      0.112,
      0.044,
      j % 2 ? '#f7f3e3' : '#e8d9bb',
      7,
    )
  }
  for (const [a, d] of [
    [2.108, 10.633],
    [2.245, 13.097],
    [11.08, 11.181],
    [11.925, 14.202],
  ]) {
    b.drum(a, 0.027, d, 0.386, 0.044, earth, 13)
    for (let j = 0; j < 4; j++) {
      const l = j * 1.692
      b.ball(
        a + Math.cos(l) * 0.267,
        0.122,
        d + Math.sin(l) * 0.257,
        0.13,
        0.143,
        0.124,
        j % 2 ? moss : '#75ac78',
        7,
      )
    }
  }
  // Café terrace with an inlaid stone border, stepping path and two tables.
  walkingPath(
    b,
    [
      [11.798, 10.65],
      [11.721, 11.67],
      [11.481, 12.857],
      [11.376, 13.753],
      [11.521, 14.558],
    ],
    0.293,
    sand,
  )
  for (const [a, d, size] of stools) {
    b.drum(a, 0.025, d, 0.661 * size, 0.047, edge, 16)
    b.drum(a, 0.054, d, 0.617 * size, 0.018, '#eedebf', 16)
    b.drum(a, 0.07, d, 0.472 * size, 0.014, '#e5c79d', 16)
  }
  // East garden path and the shady promenade by the tennis court.
  walkingPath(b, blossomWalk, 0.533, '#c4deaf')
  walkingPath(b, blossomWalk, 0.247, sand, 0.023)
  b.box(18.333, 0.01, 14.791, 10.847, 0.021, 0.393, edge)
  b.box(18.333, 0.023, 14.791, 10.854, 0.008, 0.296, sand)
  for (let i = 0; i < 31; i++) b.box(13.079 + i * 0.35, 0.029, 14.791, 0.016, 0.004, 0.313, '#e5ddc5')
  for (const a of [13.821, 17.94, 19.022, 23.572]) b.box(a, 0.019, 14.403, 0.239, 0.022, 0.488, sand)
  const petals = ['#fff4d3', '#ffad83', '#e6a9d1', '#ffcf65', '#b0c5fb']
  flowerBeds.forEach(([a, d, w, theta], i) =>
    b.at(a, 0, d, theta, () => {
      b.box(0, 0.056, 0, w, 0.109, 0.218, '#e5d8be', 0.023)
      b.box(0, 0.126, 0, w - 0.062, 0.091, 0.188, earth, 0.034)
      const n = Math.floor(w * 7)
      for (let j = 0; j < n; j++) {
        const u = ((j + 0.5) / n - 0.5) * (w - 0.082)
        b.ball(u, 0.161, 0, 0.096, 0.084, 0.096, j % 2 ? moss : '#84bb73', 6)
        b.ball(
          u,
          0.222 + (j % 3) * 0.008,
          j % 2 ? 0.028 : -0.028,
          0.068,
          0.055,
          0.072,
          petals[(i + (j % 3 === 0 ? 1 : 0)) % petals.length],
          6,
        )
      }
    }),
  )
  for (const [u, v] of studs) {
    b.drum(u, 0.086, v, 0.047, 0.171, graphite, 8)
    b.lit(3, () => b.drum(u, 0.181, v, 0.051, 0.071, '#fff0b5', 8))
    b.drum(u, 0.225, v, 0.052, 0.023, brass, 8)
    b.glow(u, 0.171, v, 0.544, 0xffbe69)
  }
}
function cafe(b, x, z, s, color) {
  b.at(
    x,
    0.067,
    z,
    0,
    () => {
      for (let j = 0; j < 4; j++) {
        b.at(0, 0, 0, ((j + 0.5) * PI) / 2, () => {
          b.drum(0, 0.094, 0.377, 0.045, 0.17, graphite, 7)
          b.box(0, 0.186, 0.377, 0.171, 0.042, 0.153, '#cc874a', 0.018)
          b.box(0, 0.271, 0.448, 0.179, 0.171, 0.035, color, 0.014)
        })
      }
      b.drum(0, 0.135, 0, 0.042, 0.271, graphite, 8)
      b.drum(0, 0.284, 0, 0.238, 0.047, ivory, 16)
      b.drum(0, 0.576, 0, 0.019, 0.652, brass, 7)
      b.drum(0.12, 0.354, 0, 0.031, 0.092, '#fc8c64', 8)
      const point = (i, y) => [Math.cos((i * PI) / 5) * 0.443, y, Math.sin((i * PI) / 5) * 0.443]
      for (let j = 0; j < 10; j++) {
        const c = j % 2 ? ivory : color,
          a = point(j, 0.764),
          d = point(j + 1, 0.764)
        b.face([d, a, [0, 0.931, 0]], c)
        b.face([a, d, point(j + 1, 0.707), point(j, 0.707)], c)
      }
      b.ball(0, 0.943, 0, 0.047, 0.042, 0.047, brass, 7)
      b.glow(0, 0.508, 0, 0.67, 0xffb965)
    },
    s,
  )
}
export function gardenPieces(add) {
  for (const [x, z, size, k] of pocketTrees) add((b) => tree(b, x, 0.021, z, size, k))
  stools.forEach((p, i) => add((b) => cafe(b, ...p, i ? '#3fae9e' : '#f4915e')))
  add((b) =>
    b.at(pavilion[0], 0, pavilion[1], 0, () => {
      for (const side of [-1, 1]) {
        for (const d of [-1, 1]) {
          b.box(0.423 * side, 0.381, d * 0.32, 0.052, 0.763, 0.056, '#ab7654')
          b.drum(0.423 * side, 0.106, 0.32 * d, 0.111, 0.174, '#e6bf8d', 9)
          b.ball(0.423 * side, 0.243, 0.32 * d, 0.14, 0.147, 0.126, '#7ba66c', 7)
        }
        b.box(0, 0.772, 0.32 * side, 1.174, 0.069, 0.069, '#925833')
      }
      for (let j = -3; j <= 3; j++) {
        b.box(j * 0.158, 0.841, 0, 0.067, 0.077, 0.936, '#c99766')
        const v = 0.119 * Math.sin(j * 1.32)
        b.ball(j * 0.158, 0.886, v - 0.157, 0.142, 0.086, 0.207, '#87b26c', 7)
        b.ball(j * 0.158, 0.859, v + 0.02, 0.101, 0.102, 0.119, j % 2 ? '#bd9ed6' : '#f6e7ff', 7)
      }
      for (const k of [-1, 1]) b.glow(k * 0.317, 0.643, 0.318, 0.59, 0xffaf54)
    }),
  )
}
function landscape(b) {
  gardenFloor(b)
  walkingPath(
    b,
    [
      [15.48, 7.08],
      [16.855, 7.4],
      [17.64, 8.512],
      [19.86, 8.369],
      [21, 7.802],
      [23.4, 8.624],
      [25.07, 8.579],
    ],
    0.986,
    '#c9e6ac',
  )
  walkingPath(
    b,
    [
      [15.45, 7.08],
      [16.855, 7.4],
      [17.64, 8.512],
      [19.86, 8.369],
      [21, 7.802],
      [23.4, 8.624],
      [25.07, 8.579],
    ],
    0.31,
    walk,
    0.021,
  )
  walkingPath(
    b,
    [
      [6.63, 4.84],
      [8.7, 4.28],
      [11.8, 4.9],
      [14.356, 3.58],
      [17.2, 3.61],
      [22.98, 3.59],
    ],
    0.217,
    walk,
    0.021,
  )
  walkingPath(
    b,
    [
      [4.22, 13.98],
      [3.71, 11.63],
      [3.432, 8.71],
      [4.7, 6.823],
      [6.73, 5.524],
      [10.181, 6.53],
      [10.683, 8.32],
      [9.91, 10.182],
    ],
    0.224,
    walk,
    0.015,
  )
  walkingPath(
    b,
    [
      [6.87, 11.75],
      [7.14, 13.47],
      [8.827, 14.51],
      [8.65, 16.23],
    ],
    0.238,
    walk,
    0.014,
  )
  for (let i = 0; i < 12; i++)
    b.at(16.83 + i * 0.672, 0.068, 8.07 + 0.72 * Math.sin(i * 0.768), 0, () => {
      b.drum(0, 0.051, 0, 0.008, 0.174, '#718e61', 6)
      b.ball(0, 0.12, 0, 0.061, 0.063, 0.058, ['#f3cc65', '#f6a996', white][i % 3], 7)
    })
  for (const [x, z, a] of [
    [4.61, 9.156, -0.52],
    [7.68, 8.943, PI],
    [11.451, 4.377, 0.073],
    [9.04, 4.073, 0],
    [20.384, 7.35, 0.29],
    [22.785, 8.98, -2.85],
    [16.014, 8.14, 2.7],
    [7.377, 15.982, 0.51],
    [4.113, 14.788, -1.11],
  ])
    bench(b, x, 0.01, z, a)
  lake(b)
  sports(b)
}
function greenbelt(s, world) {
  const add = (draw) => (part(world, s.mat, draw).userData.obstacle = true)
  gardenPieces(add)
  for (const [x, z] of lampSites) add((b) => lamp(b, x, 0.008, z, 0.901))
  const trees = [
    [3.968, 7.37],
    [4.467, 7.037, 0.797],
    [5.28, 6.828, 0.8],
    [5.52, 8.983, 1.18],
    [5.187, 8.886, 0.725],
    [6.266, 8.875, 0.747],
    [6.618, 6.261, 0.751],
    [7.218, 6.07, 0.82],
    [9.85, 6.293],
    [10.215, 6.77, 1.134],
    [10.876, 7.697, 0.842],
    [10.594, 7.415, 0.641],
    [10.872, 10.224],
    [10.458, 10.036, 0.89],
    [3.918, 9.76, 0.877],
    [3.36, 11.315, 1.003],
    [3.288, 11.72, 0.78],
    [9.745, 4.52, 1.07],
    [8.287, 4.595, 0.925],
    [10.278, 4.174, 0.852],
    [12.723, 4.273, 0.838],
    [13.094, 4.36, 1.094],
    [14.988, 2.14, 0.85],
    [17.923, 4.774, 0.91],
    [23.537, 3.488, 0.697],
    [23.162, 3.273, 0.623],
    [14.058, 8.655],
    [14.61, 8.716, 0.798],
    [16.745, 6.94, 0.895],
    [17.065, 7.039, 0.74],
    [18.244, 7.611],
    [18.487, 7.947, 0.8],
    [19.89, 7.355, 0.837],
    [21.957, 7.383],
    [22.313, 7.26, 0.782],
    [23.515, 7.693],
    [24.832, 8.759, 0.977],
    [25.339, 8.35, 0.823],
    [24.551, 10.761, 1.149],
    [25.138, 10.359, 0.839],
    [25.251, 9.922, 0.676],
    [24.831, 15.666, 0.987],
    [25.116, 15.344, 0.711],
    [18.261, 13.159, 0.788],
    [17.747, 13.179, 1.12],
    [13.208, 13.568, 0.971],
    [12.921, 14.087, 0.846],
    [8.87, 15.384, 0.831],
    [7.962, 15.61, 0.75],
    [7.457, 15.446, 0.76],
    [4.292, 14.413, 0.697],
    [3.677, 14.101, 1.12],
    [2.35, 14.05, 0.87],
  ]
  trees.forEach(([x, z, s = 1], i) => add((b) => tree(b, x, 0, z, s, [1, 0, 2, 3, 0, 1, 2][i % 7])))
}
function civic(b, type) {
  const med = type === 'hospital'
  const c = med ? '#3ba5b0' : '#566777',
    accent = med ? '#e75951' : '#788a90'
  // Leave the front courtyard free for players who are recovering.
  b.box(0, 0.036, 0, 1.966, 0.086, 1.751, med ? '#f8d6c7' : '#b1becc', 0.034)
  b.box(0, 0.084, 0, 1.889, 0.03, 1.688, ivory, 0.012)
  b.at(0, 0.101, -0.311, 0, () => {
    const coreH = med ? 1.15 : 0.865
    b.box(0, coreH / 2, 0, 0.81, coreH, 0.827, milkWhite, 0.021)
    b.box(0, coreH + 0.018, 0, 0.883, 0.091, 0.883, c, 0.022)
    for (const d of sides) {
      b.box(d * 0.613, 0.349, 0, 0.48, 0.698, 0.731, med ? '#e3ece5' : '#bec9cc', 0.018)
      b.box(d * 0.621, 0.713, 0, 0.535, 0.069, 0.812, c, 0.013)
      if (!med) {
        b.drum(d * 0.642, 0.85, 0, 0.263, 0.257, stoneColor, 8)
        b.drum(d * 0.642, 1.057, 0, 0.326, 0.214, c, 8, 0.033)
        b.drum(d * 0.642, 1.193, 0, 0.025, 0.111, graphite, 8)
      }
      for (let j = 0; j < 2; j++)
        for (let n = 0; n < 2; n++) {
          const y = 0.197 + j * 0.285,
            x = d * (0.52 + n * 0.182)
          for (const side of sides)
            b.lit(med ? 2 : 1, () => b.box(x, y, 0.367 * side, 0.122, 0.172, 0.019, deep))
          b.lit(med ? 2 : 1, () => b.box(0.859 * d, y, 0.159 * (2 * n - 1), 0.018, 0.171, 0.211, deep))
        }
      for (let j = 0; j < 3; j++) {
        b.box(0.203 * d, 0.213 + j * 0.279, -0.415, 0.316, 0.131, 0.018, deep)
        if (med) b.box(0.307 * d, 0.375 + j * 0.285, 0.415, 0.107, 0.148, 0.03, deep)
      }
    }
    b.box(0, 0.25, 0.421, 0.463, 0.502, 0.038, deep)
    if (med) {
      for (const d of sides) b.box(d * 0.113, 0.23, 0.462, 0.188, 0.413, 0.056, '#85c4cc')
      b.box(0, 0.513, 0.481, 0.599, 0.051, 0.382, c, 0.012)
      for (let i = 0; i < 2; i++) {
        b.box(0, 0.856, 0.456, i ? 0.412 : 0.13, i ? 0.13 : 0.41, 0.083, accent, 0.021)
        b.box(0, 1.237, 0, i ? 0.487 : 0.153, 0.053, i ? 0.153 : 0.487, accent, 0.012)
      }
    } else {
      for (let j = -2; j <= 2; j++) b.box(j * 0.08, 0.25, 0.454, 0.029, 0.521, 0.035, stoneColor)
      b.ring(0, 0.676, 0.448, 0.104, 0.024, brass, [0, 0, 0], 20)
      b.box(0, 0.585, 0.47, 0.285, 0.177, 0.071, brass, 0.017)
      b.box(0, 0.584, 0.506, 0.032, 0.073, 0.013, graphite)
    }
  })
  for (const d of sides) {
    tree(b, d * 0.749, 0.109, 0.418, 0.574, med ? 0 : 1)
    blooms(b, d * 0.739, 0.106, 0.668, 0.313, 0.85)
  }
}
const stoneColor = '#a2adb3',
  milkWhite = '#fff9ef'
function facility(b, branch) {
  const [x, z] = branch.center
  b.at(x, 0, z, 0, () => civic(b, branch.type))
  const bg = mix(branch.color, white, 0.548)
  branch.steps.slice(0, 4).forEach(([x, z], i) => {
    b.box(x, 0.033, z, 0.969, 0.069, 0.969, bg, 0.021)
    const [a, h] = branch.steps[i + 1]
    b.at(x, 0.08, z, Math.atan2(a - x, h - z), () => {
      for (const d of sides)
        b.box(0.114 * d, 0, 0, 0.352, 0.016, 0.072, branch.color, 0.007, [0, 0.627 * d, 0])
    })
  })
}
export function makeLand(s, rules) {
  const world = group(s.scene)
  const board = part(world, s.mat, (b) => table(b, rules))
  board.name = 'table'
  const scenery = part(world, s.mat, landscape)
  scenery.name = 'landscape'
  greenbelt(s, world)
  const vessel = group(world, 7.94, 0.05, 7.5)
  vessel.rotation.y = 0.47
  part(vessel, s.mat, sail, false)
  for (let i = 0; i < branches.length; i++) {
    const branch = branches[i]
    if (!rules[branch.type]) continue
    part(world, s.mat, (b) => facility(b, branch)).userData.facility = 120 + i * 5
  }
  const stamp = textSeal(s, world)
  const plane = new T.Mesh(
    new T.PlaneGeometry(110, 110),
    new T.ShadowMaterial({ opacity: 0.19, color: 0x344353 }),
  )
  plane.rotation.x = -PI / 2
  plane.position.set(13.5, -0.759, 9.1)
  plane.receiveShadow = true
  world.add(plane)
  return { world, plane, vessel, stamp }
}

const markColors = {
  hospital: '#d65864',
  jail: '#3e5368',
  chance: '#9d51de',
  lottery: '#e85860',
  shop: '#377cde',
  pay: '#eda723',
  turn: '#e99734',
  ticket: '#e98274',
  cash: '#e96a44',
  audit: '#40567b',
  gift: '#e6a634',
  supply: '#168874',
  pit: '#bc6649',
  meeting: '#d87344',
}
// Tilt the packet toward the reader. The folded flap, gold seal and
// protruding coin are part of the road mesh, including when rotated.
function redPacket(b) {
  const ruby = '#c11f27', scarlet = '#eb342d', gilt = '#ffcd59', edge = '#ea932c'
  const face = [PI / 2, 0, 0]
  b.at(0, 0.271, 0, [-0.65, -0.16, 0.08], () => {
    b.box(0, 0, 0, 0.443, 0.535, 0.088, ruby, 0.026)
    b.drum(0.042, 0.262, 0, 0.14, 0.045, edge, 24, 0.14, face)
    for (const side of sides) {
      b.at(0, 0, 0, side > 0 ? 0 : PI, () => {
        b.drum(0.042 * side, 0.262, 0.024, 0.125, 0.012, gilt, 24, 0.125, face)
        b.box(0.042 * side, 0.293, 0.031, 0.063, 0.063, 0.01, '#b96b1b', 0.003)
        b.box(0, -0.006, 0.042, 0.429, 0.497, 0.022, scarlet, 0.011)
        b.face([[-0.21, 0.2, 0.055], [0, 0.035, 0.055], [0.21, 0.2, 0.055], [0.21, 0.244, 0.055], [-0.21, 0.244, 0.055]], '#ff5941')
        for (const d of sides) {
          b.rod([0.205 * d, 0.2, 0.057], [0, 0.037, 0.057], 0.009, gilt)
          b.rod([0.192 * d, -0.226, 0.054], [0.08 * d, -0.13, 0.054], 0.005, ruby)
        }
        b.drum(0, 0.022, 0.064, 0.086, 0.026, edge, 20, 0.086, face)
        b.drum(0, 0.022, 0.08, 0.072, 0.014, gilt, 20, 0.072, face)
        b.box(0, 0.022, 0.09, 0.055, 0.055, 0.008, ruby, 0, [0, 0, PI / 4])
        b.box(0, -0.194, 0.055, 0.136, 0.013, 0.008, gilt)
      })
    }
  })
}

function badge(b, type) {
  if (type === 'cash') return redPacket(b)
  const color = markColors[type]
  if (type === 'gift') {
    b.box(0, 0.152, 0, 0.36, 0.291, 0.335, '#ffc346', 0.014)
    b.box(0, 0.298, 0, 0.391, 0.085, 0.364, '#ffdd72', 0.015)
    for (let i = 0; i < 2; i++) {
      b.box(0, 0.177, 0, i ? 0.092 : 0.403, 0.358, i ? 0.378 : 0.088, '#f3634f', 0.008)
      b.ring((i - 0.5) * 0.128, 0.386, 0, 0.061, 0.021, '#f26951', [0.17, 0, 0], 14)
    }
    return
  }
  if (type === 'meeting') {
    for (const d of sides) {
      b.box(0.224 * d, 0.138, 0, 0.044, 0.276, 0.043, graphite)
      b.box(0.224 * d, 0.034, 0, 0.117, 0.066, 0.314, graphite, 0.013)
      b.drum(0.222 * d, 0.354, 0, 0.044, 0.071, '#fb7256')
    }
    b.box(0, 0.24, 0, 0.689, 0.153, 0.067, ivory, 0.014)
    for (let i = -2; i <= 2; i++) b.box(0.127 * i, 0.24, 0, 0.075, 0.144, 0.075, '#f37835', 0, [0, 0, 0.337])
    return
  }
  if (type === 'pit') {
    b.drum(0, 0.048, 0, 0.216, 0.089, graphite, 20)
    b.drum(0, 0.115, 0, 0.176, 0.082, '#c25341', 20, 0.132)
    b.drum(0, 0.16, 0, 0.083, 0.036, brass, 16)
    for (let i = 0; i < 7; i++)
      b.at(0, 0, 0, (TAU * i) / 7, () => b.box(0.159, 0.116, 0, 0.061, 0.035, 0.032, ivory))
    return
  }
  b.drum(0, 0.012, 0, 0.322, 0.034, ivory, 28)
  b.drum(0, 0.033, 0, 0.282, 0.026, color, 28)
  const line = (u, v, x, z, r = 0.019) => b.rod([u, 0.054, v], [x, 0.054, z], r, white, 8)
  const bar = (x, z, w, d) => b.box(x, 0.055, z, w, 0.019, d, white)
  switch (type) {
    case 'supply':
      line(0, -0.158, 0, 0.028, 0.025)
      for (const side of sides) {
        line(0.085 * side, -0.036, 0, 0.048, 0.022)
        bar(side * 0.154, 0.094, 0.038, 0.11)
      }
      bar(0, 0.135, 0.33, 0.037)
      break
    case 'chance':
      b.sweep(
        [
          [-0.103, 0.054, -0.08],
          [-0.055, 0.054, -0.158],
          [0.062, 0.054, -0.159],
          [0.093, 0.054, -0.06],
          [0.017, 0.054, 0.005],
          [0, 0.054, 0.077],
        ],
        0.028,
        white,
      )
      b.drum(0, 0.064, 0.146, 0.036, 0.024, white, 10)
      break
    case 'lottery':
    case 'ticket':
      b.at(0, 0, 0, 0.32, () => {
        bar(0, 0, 0.342, 0.216)
        for (const d of sides) b.drum(d * 0.173, 0.072, 0, 0.038, 0.018, color, 12)
        for (let j = -1; j <= 1; j++) b.box(0.059, 0.068, j * 0.071, 0.018, 0.019, 0.04, color)
        b.box(-0.048, 0.071, 0, 0.094, 0.018, 0.094, color, 0, [0, 0.766, 0])
      })
      break
    case 'pay':
      line(-0.121, -0.136, 0, -0.014, 0.023)
      line(0, -0.014, 0.121, -0.136, 0.023)
      bar(0, 0.06, 0.051, 0.218)
      bar(0, 0.003, 0.223, 0.04)
      bar(0, 0.081, 0.197, 0.032)
      break
    case 'shop':
      bar(0, 0.027, 0.267, 0.201)
      b.box(0, 0.069, 0.038, 0.185, 0.014, 0.119, color)
      for (let j = -2; j <= 2; j++) {
        bar(j * 0.065, -0.092, 0.05, 0.112)
        b.drum(j * 0.065, 0.068, -0.041, 0.031, 0.024, white, 9)
      }
      break
    case 'turn':
      b.sweep(
        [
          [-0.121, 0.059, 0.12],
          [-0.12, 0.059, -0.072],
          [0, 0.059, -0.164],
          [0.108, 0.059, -0.088],
          [0.107, 0.059, 0.099],
        ],
        0.026,
        white,
      )
      line(0.107, 0.115, 0.027, 0.044, 0.025)
      line(0.107, 0.115, 0.185, 0.048, 0.025)
      break
    case 'hospital':
      bar(0, 0, 0.33, 0.102)
      bar(0, 0, 0.102, 0.33)
      break
    case 'jail':
      b.sweep(
        [
          [-0.09, 0.06, 0],
          [-0.09, 0.06, -0.097],
          [-0.05, 0.06, -0.147],
          [0.05, 0.06, -0.147],
          [0.09, 0.06, -0.097],
          [0.09, 0.06, 0],
        ],
        0.024,
        white,
      )
      bar(0, 0.064, 0.274, 0.193)
      b.drum(0, 0.071, 0.052, 0.032, 0.015, color, 12)
      b.box(0, 0.071, 0.093, 0.026, 0.017, 0.068, color)
      break
    case 'audit':
      bar(0, -0.054, 0.047, 0.169)
      b.drum(0, 0.064, 0.117, 0.039, 0.022, white, 10)
  }
}

export function makeRoad(s) {
  const parent = group(s.scene)
  const base = part(parent, s.mat, (b) => {
    for (const {
      pos: [x, z],
    } of road) {
      b.box(x, 0.034, z, 0.976, 0.083, 0.976, '#f8f7f3', 0.018)
    }
  })
  base.name = 'track'
  const tiles = new Map()
  for (const p of road) {
    const tile = part(parent, s.mat, (b) => {
      b.box(0, 0.071, 0, 0.938, 0.049, 0.938, '#8f9fad', 0.015)
    })
    tile.position.set(p.pos[0], 0, p.pos[1])
    tile.userData.pick = { road: p.id }
    tiles.set(p.id, tile)
  }
  function sync(ids) {
    for (const id of ids) {
      const tile = tiles.get(id)
      if (id >= road.length) {
        if (tile) {
          tile.geometry.dispose()
          parent.remove(tile)
          tiles.delete(id)
        }
        const mark = marks[id]
        if (mark) {
          const sign = part(parent, s.mat, (b) => b.at(0, 0.138, 0, 0, () => badge(b, mark)))
          const [x, z] = stopXZ(id)
          sign.position.set(x, 0, z)
          sign.userData.pick = { road: id }
          tiles.set(id, sign)
        }
        continue
      }
      const { plot, sx, sy, corner, pos } = road[id],
        type = tileMarks[id]
      const tone = type ? mix(markColors[type], white, 0.23) : '#95a5b2'
      const b = new Batch()
      b.box(0, 0.071, 0, 0.948, 0.049, 0.948, tone, 0.014)
      if (type) b.at(0, 0.104, 0, 0, () => badge(b, type))
      else
        b.at(0, 0.102, 0, Math.atan2(sx, sy), () => {
          if (corner) {
            for (const dir of sides)
              b.box(dir * 0.108, 0, 0, 0.293, 0.011, 0.057, '#e4edf0', 0, [0, dir * 0.695, 0])
          } else {
            b.box(0, 0, 0, 0.05, 0.011, 0.335, '#dbe3e7')
            for (const k of sides) b.box(0.365 * k, 0, 0, 0.011, 0.01, 0.714, '#aebfca')
          }
        })
      // Leave the facility badge and lane paint intact under movable objects.
      const item = marks[id]
      if (item && item !== type) {
        if (type) b.at(0.21, 0.17, 0.24, 0, () => badge(b, item), 0.74)
        else b.at(0, 0.11, 0, 0, () => badge(b, item))
      }
      if (plot) {
        const dx = plot.x - pos[0],
          dz = plot.y - pos[1]
        const alongZ = Math.abs(dz) >= Math.abs(dx)
        const tint = ink[roleFor(plot.owner)] || '#d7dfde'
        b.at(
          alongZ ? 0 : Math.sign(dx) * 0.408,
          0.114,
          alongZ ? Math.sign(dz) * 0.408 : 0,
          alongZ ? 0 : PI / 2,
          () => {
            b.box(0, 0, 0, 0.733, 0.021, 0.084, tint, 0.009)
            if (plot.level)
              for (let i = 0; i < plot.level; i++)
                b.box((i - (plot.level - 1) / 2) * 0.104, 0.014, 0, 0.056, 0.011, 0.043, white)
          },
        )
      }
      tile.geometry.dispose()
      tile.geometry = b.mesh(s.mat).geometry
    }
  }
  sync(roadCells.map((p) => p.id))
  return { parent, sync }
}
