import { roleFor } from './roles.js'
// Architectural details are built in unit-cell coordinates. All models use a
// common ground plane, with their height and silhouette specific to each tier.
import { team } from './people.js'
import {
  material,
  xy,
  pt,
  round,
  poly,
  top,
  front,
  side,
  line,
  oval,
  box,
  shade,
  tree,
  bench,
} from './town.js'

export const tiers = {
  住宅: ['独栋平房', '露台小楼', '阳台公寓', '退台写字楼', '塔冠大厦'],
  宾馆: ['庭院旅店', '商务宾馆', '云顶酒店'],
  公园: ['街心花园', '喷泉公园', '湖景公园'],
  加油站: ['单泵油站', '双泵油站', '综合服务站'],
  研究中心: ['天穹实验室', '双塔研究院', '量子观测中心'],
}
const cream = '#fdfaf0',
  white = '#f7fafa',
  stone = '#e3e7e4',
  shadow = '#39566a26',
  steel = '#81979c'
const glass = '#6998aa',
  dark = '#456575',
  slate = '#536974'
function pane(x, y, w, h, z, c = glass) {
  return (
    front(x, y, w, h, z, dark) +
    front(x + 0.012, y, w - 0.024, h - 1.5, z + 0.4, material(c, 'glass')) +
    front(x + 0.016, y, w - 0.032, 1.4, z + h - 2.3, shade(c, 0.35))
  )
}
function row(x, y, w, count, h, z, c = glass) {
  let out = ''
  for (let i = 0; i < count; i++)
    out += pane(x + (i * w) / count, y, w / count - 0.027, h, z, i % 3 === 1 ? shade(c, -0.09) : c)
  return out
}
function sideRow(x, y, d, n, h, z) {
  let out = ''
  for (let i = 0; i < n; i++) out += side(x, y + (d / n) * i, d / n - 0.047, h, z, '#597887')
  return out
}
function ledge(x, y, w, depth, z, c = cream) {
  return box(x, y, w, depth, 2.4, shade(c, -0.12), z, c)
}
function rail(x, y, w, z, ink = '#63787b') {
  let out = front(x, y, w, 4, z, '#c5e0dea8')
  const n = Math.max(2, Math.floor(w * 15))
  for (let i = 0; i <= n; i++) out += front(x + (i * w) / n, y, 0.012, 5, z, ink)
  return out + front(x, y, w, 1, z + 4.8, ink)
}
function trim(x, y, w, d, z, c) {
  return box(x - 0.016, y - 0.016, w + 0.032, d + 0.032, 3.6, c, z, shade(c, 0.25))
}
function shrub(x, y, w, d, z, c = '#78a579') {
  return (
    box(x, y, w, d, 4, '#dec8a9', z, '#aa9574') +
    box(x - 0.009, y - 0.007, w + 0.017, d + 0.01, 5.4, shade(c, -0.06), z + 3.6, shade(c, 0.18))
  )
}
function flower(x, y, w, z = 1) {
  let out = shrub(x, y, w, 0.09, z)
  for (let i = 0; i < Math.round(w * 27); i++) {
    const [u, v] = xy(x + 0.025 + i * 0.036, y + 0.02 + (i % 2) * 0.045, z + 9)
    out += oval(u, v, 1.4, 1.2, ['#ffd295', '#f78b79', '#fff8d8'][i % 3])
  }
  return out
}
function stair(x, y, w, z = 1) {
  return (
    box(x - 0.02, y, w + 0.04, 0.13, 1.5, '#bbbdb4', z, stone) +
    box(x, y, w, 0.075, 1.7, '#c2c8c7', z + 1.4, '#f2f5f3')
  )
}
function ac(x, y, z, w = 0.14) {
  return (
    box(x, y, w, 0.103, 5, '#b0bebf', z, '#f8f9f4') +
    top(x + 0.016, y + 0.015, w - 0.032, 0.07, z + 5, '#98aaae')
  )
}
function pitched(x, y, w, d, z, h, c) {
  const a = x + w,
    b = y + d,
    m = x + w * 0.5
  let out = poly(
    [
      [x, b, z],
      [m, b, z + h],
      [a, b, z],
    ],
    cream,
  )
  out += poly(
    [
      [x, y, z],
      [m, y, z + h],
      [m, b, z + h],
      [x, b, z],
    ],
    material(shade(c, 0.21), 'tile'),
  )
  out += poly(
    [
      [m, y, z + h],
      [a, y, z],
      [a, b, z],
      [m, b, z + h],
    ],
    material(shade(c, -0.04), 'tile'),
  )
  for (let i = 1; i < 6; i++) {
    const t = i / 6
    out += line(
      [
        [x + w * 0.5 * t, y, z + h * t],
        [x + w * 0.5 * t, b, z + h * t],
      ],
      shade(c, 0.06),
      0.65,
    )
    out += line(
      [
        [a - w * 0.5 * t, y, z + h * t],
        [a - w * 0.5 * t, b, z + h * t],
      ],
      shade(c, -0.19),
      0.62,
    )
  }
  out += side(a, y, d, 2.4, z - 2.25, shade(c, -0.31))
  out += front(x + 0.021, b - 0.018, w - 0.042, 2.4, z - 2.3, '#4d575a35')
  out += line(
    [
      [x, b, z],
      [m, b, z + h],
      [a, b, z],
    ],
    shade(c, -0.22),
    2.6,
  )
  return (
    out +
    line(
      [
        [m, y, z + h],
        [m, b, z + h],
      ],
      shade(c, 0.36),
      2.2,
    )
  )
}
function floorShadow(x, y, w, d) {
  return top(x + 0.07, y + 0.025, w, d, 2, shadow)
}
function cottage(c) {
  let out = floorShadow(-0.31, -0.28, 0.68, 0.6)
  out += box(-0.32, -0.28, 0.63, 0.53, 23, cream, 1)
  out += front(-0.32, 0.25, 0.63, 3, 1, '#b9ae91') + side(0.31, -0.28, 0.53, 3, 1, '#9b9683')
  out += sideRow(0.31, -0.2, 0.42, 2, 11, 7)
  out += row(-0.275, 0.251, 0.225, 2, 10, 8) + ledge(-0.288, 0.25, 0.225, 0.036, 6.5, white)
  out += front(0.016, 0.251, 0.13, 18, 2, '#956042') + front(0.033, 0.251, 0.095, 12, 6, '#bc895e')
  out += pane(0.182, 0.251, 0.087, 10, 8)
  out += stair(-0.012, 0.251, 0.19) + top(-0.025, 0.37, 0.22, 0.12, 2, '#e8ded0')
  out += pitched(-0.36, -0.315, 0.72, 0.615, 23.4, 16, c)
  out +=
    box(-0.23, -0.23, 0.083, 0.086, 15, '#ae7861', 29, '#d89b76') +
    trim(-0.23, -0.23, 0.083, 0.086, 43, '#d1b79d')
  out += pane(-0.042, 0.301, 0.084, 6, 26, '#83a7ac')
  out += flower(-0.303, 0.32, 0.205) + tree(0.339, 0.31, 0.36, 1)
  return out
}
function terrace(c) {
  let out = floorShadow(-0.34, -0.32, 0.68, 0.63)
  out += box(-0.33, -0.31, 0.645, 0.58, 20, cream, 1)
  out += row(-0.278, 0.27, 0.375, 3, 13, 5) + sideRow(0.315, -0.23, 0.46, 3, 11, 6)
  out += pane(0.135, 0.27, 0.135, 17, 2, dark) + stair(0.105, 0.272, 0.19)
  out += trim(-0.33, -0.31, 0.645, 0.58, 20, c)
  out += top(-0.31, -0.285, 0.6, 0.526, 23.75, '#d4c5ae')
  out += box(-0.18, -0.29, 0.485, 0.413, 18, white, 24)
  out += row(-0.132, 0.125, 0.426, 3, 12, 27) + sideRow(0.305, -0.23, 0.31, 2, 10, 28)
  out += pitched(-0.218, -0.312, 0.555, 0.456, 42, 12, c)
  out += rail(-0.32, 0.264, 0.635, 23.8) + flower(-0.283, 0.153, 0.19, 24)
  out += line(
    [
      [-0.318, -0.246, 29],
      [-0.318, 0.27, 29],
    ],
    slate,
    1.2,
  )
  return out + shrub(-0.332, 0.309, 0.26, 0.084, 1) + tree(0.361, 0.2, 0.37, 2)
}
function apartment(c) {
  let out = floorShadow(-0.32, -0.28, 0.65, 0.58) + box(-0.304, -0.28, 0.612, 0.483, 52, '#f5ebdd', 1)
  out += front(-0.305, 0.204, 0.105, 50, 2, shade(c, 0.16))
  for (let j = 0; j < 3; j++) {
    const h = 3 + j * 16.5
    out += sideRow(0.308, -0.223, 0.375, 2, 10, h + 2) + row(-0.16, 0.204, 0.44, 3, 12, h + 2)
    if (j) out += ledge(-0.187, 0.2, 0.474, 0.125, h - 1, cream) + rail(-0.17, 0.325, 0.446, h + 1.4)
    if (j === 1) out += flower(0.13, 0.236, 0.125, h + 1)
    if (j === 0) out += pane(-0.133, 0.205, 0.13, 16, 2, dark) + stair(-0.153, 0.207, 0.17)
    out += pane(-0.276, 0.205, 0.056, 8, h + 4, '#e6e4cc')
  }
  out += trim(-0.304, -0.28, 0.612, 0.496, 52, c) + top(-0.278, -0.254, 0.561, 0.43, 56, '#d8e3e0')
  out +=
    box(-0.236, -0.22, 0.245, 0.19, 8, '#e8eeea', 56) +
    trim(-0.236, -0.22, 0.245, 0.19, 64, c) +
    ac(0.065, -0.136, 56, 0.171)
  return out + tree(-0.331, 0.34, 0.38, 1) + shrub(0.097, 0.332, 0.173, 0.088, 1)
}
function office(c) {
  let out = floorShadow(-0.338, -0.29, 0.666, 0.63)
  for (let i = 0; i < 4; i++) {
    const step = i < 2 ? 0 : i === 2 ? 0.109 : 0.223
    const x = -0.323 + step,
      w = 0.646 - step,
      y = -0.312,
      d = 0.581 - step * 0.54,
      z = 2 + 17 * i
    out += box(x, y, w, d, 15, white, z)
    out += pane(x + 0.042, y + d, w - 0.084, 11, z + 2, glass)
    out += side(x + w, y + 0.037, d - 0.078, 11, z + 2, '#537b90')
    for (let j = 1; j < 4; j++) out += front(x + (j * w) / 4, y + d, 0.013, 11, z + 2, '#c6d7de')
    out += trim(x, y, w, d, z + 14, i === 3 || i === 1 ? c : '#e0ebe7')
    if (i >= 2) out += shrub(x - 0.086, y + d - 0.148, 0.077, 0.156, z, shade(c, 0.12))
  }
  out += ac(-0.028, -0.23, 71, 0.19) + top(-0.049, -0.057, 0.304, 0.17, 71, '#5f8191')
  out += front(-0.107, 0.27, 0.204, 14, 2, '#405e71') + ledge(-0.155, 0.27, 0.312, 0.101, 15, c)
  return out + stair(-0.097, 0.27, 0.19) + shrub(-0.32, 0.31, 0.134, 0.083, 1)
}
function tower(c) {
  let out = floorShadow(-0.31, -0.29, 0.66, 0.61)
  out +=
    box(-0.315, -0.315, 0.618, 0.581, 17, white, 2) +
    row(-0.27, 0.267, 0.564, 4, 14, 3, dark) +
    trim(-0.315, -0.315, 0.618, 0.581, 18, c)
  out += box(-0.222, -0.272, 0.45, 0.448, 65, '#6898a9', 21, '#dce9e6')
  for (let j = 0; j < 4; j++) {
    out += front(-0.22, 0.177, 0.447, 2.4, 22 + j * 15.9, '#446978')
    out += side(0.229, -0.272, 0.448, 2.4, 22 + j * 15.9, '#3b6371')
  }
  for (let j = 0; j < 5; j++) out += front(-0.224 + j * 0.105, 0.18, 0.024, 66, 21, white)
  for (let j = 0; j < 4; j++) out += side(0.23, -0.257 + j * 0.11, 0.024, 65, 21, '#bad0d1')
  out += front(-0.253, 0.18, 0.055, 72, 21, shade(c, 0.12)) + front(0.199, 0.18, 0.045, 72, 21, c)
  out += trim(-0.222, -0.272, 0.45, 0.448, 85, c)
  out += box(-0.161, -0.199, 0.314, 0.294, 10, '#f4fbfb', 89)
  out += box(-0.105, -0.155, 0.197, 0.207, 10, c, 99) + box(-0.021, -0.047, 0.028, 0.03, 13, steel, 109)
  out += top(-0.21, 0.197, 0.411, 0.103, 22, stone) + ledge(-0.165, 0.26, 0.326, 0.127, 16, c)
  return out + stair(-0.13, 0.266, 0.26) + tree(-0.33, 0.297, 0.4, 2) + tree(0.32, 0.32, 0.41, 4)
}

function hotel(c, n) {
  const h = [0, 36, 68, 96][n]
  const body = (x, y, w, d, floors, base = 1) => {
    let out = box(x, y, w, d, floors * 16 + 2, cream, base)
    for (let j = 0; j < floors; j++) {
      const z = base + 4 + 16 * j
      out +=
        row(x + 0.05, y + d, w - 0.061, Math.round(w * 7), 10, z, '#73a0b0') +
        sideRow(x + w, y + 0.04, d - 0.04, Math.round(d * 6), 10, z)
      out += front(x, y + d, w, 1.75, z - 3, shade(c, 0.59))
    }
    return out + trim(x, y, w, d, base + 2 + floors * 16, c)
  }
  let out = floorShadow(-0.685, -0.655, 1.41, 1.14)
  out += top(-0.227, 0.08, 0.48, 0.72, 2, '#f4eadb')
  if (n === 1) {
    out += body(-0.63, -0.49, 1.22, 0.606, 2)
    out += pitched(-0.655, -0.524, 1.274, 0.652, 37, 19, c)
  } else {
    out += body(-0.54, -0.635, 0.955, 0.709, n === 2 ? 4 : 6)
    out += top(-0.485, -0.575, 0.847, 0.592, h + 4, '#dde5e3')
    out +=
      front(-0.54, 0.075, 0.08, h - 2, 3, shade(c, 0.03)) +
      front(0.342, 0.075, 0.073, h - 2, 3, shade(c, 0.06))
    out += body(0.292, -0.35, 0.37, 0.811, n === 2 ? 2 : 3)
    if (n === 3) {
      out += body(-0.708, -0.301, 0.37, 0.75, 3)
      out +=
        box(-0.353, -0.521, 0.63, 0.41, 13, '#c7dcd9', h + 6) + trim(-0.353, -0.521, 0.63, 0.41, h + 19, c)
      out += front(-0.326, -0.11, 0.558, 8, h + 9, glass)
      out += top(-0.251, -0.482, 0.43, 0.238, h + 23, '#7db7c9')
      out += line(
        [
          [-0.421, -0.511, h + 4],
          [-0.421, -0.511, h + 44],
        ],
        steel,
        2,
      )
      out += front(-0.42, -0.51, 0.15, 10, h + 34, c)
    } else out += ac(0.096, -0.557, h + 4, 0.214)
  }
  const z = n === 1 ? 50 : h + (n === 3 ? 16 : 5)
  out += box(-0.227, -0.171, 0.323, 0.098, 26, c, z, shade(c, 0.45))
  const [u, v] = xy(-0.066, -0.072, z + 3.3)
  out += `<text x="${u}" y="${v}" font-size="21" font-weight="bold" text-anchor="middle" fill="white" font-family="Arial">H</text>`
  out += box(-0.252, 0.064, 0.454, 0.161, 20, '#f7f4ea', 1)
  out += row(-0.209, 0.225, 0.395, 3, 17, 2, dark) + stair(-0.228, 0.231, 0.398)
  out += box(-0.295, 0.079, 0.55, 0.375, 5, shade(c, -0.12), 21, c)
  out += front(-0.296, 0.455, 0.553, 1.6, 22, '#edd79b')
  for (const a of [-0.259, 0.204]) out += box(a, 0.375, 0.034, 0.034, 21, '#e6d8c3')
  if (n === 1) out += flower(-0.613, 0.211, 0.293) + flower(0.321, 0.211, 0.233)
  return (
    out + tree(-0.624, 0.481, 0.69, 1) + tree(0.548, 0.599, 0.589, 3) + shrub(-0.525, 0.576, 0.29, 0.102, 1)
  )
}

function fountain(x, y, s) {
  const [u, v] = xy(x, y, 2)
  return `<g transform="translate(${u} ${v}) scale(${s})">
    <ellipse rx="41" ry="26" fill="#8dab9d"/><ellipse rx="41" ry="26" cy="-5" fill="#fff8ea"/>
    <ellipse rx="36" ry="22" cy="-5" fill="#6bb5c8"/><ellipse rx="34" ry="20" cy="-3" fill="#93d0d9"/>
    <ellipse cy="-6" rx="27" ry="14" fill="none" stroke="#c4ede6" stroke-width="2"/>
    <path d="M-6-5L-4-21H4L6-5" fill="#e7dfca"/><ellipse cy="-23" rx="15" ry="8" fill="#fffff2"/>
    <ellipse cy="-24" rx="12" ry="5" fill="#8fd3df"/><g class="water-jet"><path d="M-23-11Q-7-50 0-25 8-50 22-11M0-25V-47" fill="none" stroke="#fcffff" stroke-width="3.4" stroke-linecap="round"/>
    <circle r="4" cx="-1" cy="-51" fill="#b5e3ec"/><circle r="2.1" cx="5" cy="-43" fill="white"/></g>
  </g>`
}
function gazebo(x, y, c) {
  let out = box(x - 0.3, y - 0.28, 0.6, 0.56, 5, '#bea984', 2, '#f8f1dc')
  for (const dx of [-0.215, 0.17])
    for (const dy of [-0.2, 0.16]) out += box(x + dx, y + dy, 0.047, 0.04, 26, '#ae8760', 7)
  out += trim(x - 0.35, y - 0.32, 0.7, 0.64, 31, '#f3e5ba')
  const roof = [
    [x - 0.37, y - 0.35, 35],
    [x + 0.37, y - 0.35, 35],
    [x + 0.37, y + 0.35, 35],
    [x - 0.37, y + 0.35, 35],
  ]
  for (let i = 0; i < 4; i++)
    out += poly([roof[i], roof[(i + 1) % 4], [x, y, 62]], shade(c, [0.08, -0.15, 0.07, 0.22][i]))
  return (
    out +
    line(
      [
        [x, y, 61],
        [x, y, 69],
      ],
      '#b28843',
      3.5,
    )
  )
}
function park(c, n) {
  let out = top(-0.794, -0.791, 1.588, 1.582, 2, '#bcdaac')
  if (n === 1) {
    out += top(-0.76, -0.17, 1.52, 0.32, 3, '#f6f0da') + top(-0.11, -0.78, 0.22, 1.55, 3, '#f9f0d8')
    out +=
      tree(-0.51, -0.39, 1.11, 1) +
      tree(0.27, -0.39, 0.78, 2) +
      tree(0.49, -0.34, 0.93, 0) +
      flower(-0.72, -0.22, 0.5) +
      bench(-0.58, 0.193) +
      flower(0.197, 0.356, 0.42) +
      shrub(-0.63, 0.552, 0.47, 0.102, 2)
  } else if (n === 2) {
    out += top(-0.79, -0.11, 1.58, 0.22, 3, '#f9f2dc') + top(-0.12, -0.77, 0.24, 1.54, 3, '#f8efdb')
    out +=
      tree(-0.63, -0.4, 0.98, 0) +
      tree(-0.331, -0.58, 1.05, 2) +
      tree(0.265, -0.592, 0.92, 4) +
      tree(0.561, -0.346, 0.98, 1) +
      fountain(0, -0.009, 0.955)
    out += flower(-0.701, 0.415, 0.4) + flower(0.257, 0.415, 0.4)
    out += tree(0.66, 0.29, 0.65, 3) + tree(-0.661, 0.22, 0.65, 2)
  } else {
    out += tree(-0.661, -0.431, 1.16, 2) + tree(-0.43, -0.594, 1.31, 0) + tree(-0.13, -0.578, 0.88, 4)
    out += top(-0.749, -0.104, 1.491, 0.236, 2, '#fcf2d6') + top(0.216, -0.23, 0.235, 0.99, 2, '#fcf2d6')
    out += gazebo(0.373, -0.444, c)
    out += fountain(-0.239, 0.157, 0.89) + tree(0.67, 0.18, 0.873, 2) + tree(-0.6, -0.05, 0.75, 1)
    out += bench(0.24, 0.228) + flower(0.194, 0.537, 0.448) + flower(-0.72, 0.555, 0.344)
  }
  return out
}

function pump(x, y, c) {
  return (
    box(x, y, 0.188, 0.142, 23, white, 2) +
    front(x, y + 0.143, 0.188, 8, 3, c) +
    pane(x + 0.022, y + 0.144, 0.145, 7, 14, dark) +
    line(
      [
        [x + 0.196, y + 0.126, 20],
        [x + 0.242, y + 0.135, 15],
        [x + 0.242, y + 0.135, 6],
        [x + 0.205, y + 0.142, 10],
      ],
      slate,
      1.7,
    )
  )
}
function gas(c, n) {
  let out = top(-0.773, -0.767, 1.544, 1.534, 2, '#dbe1dd')
  const w = [0, 0.636, 1.129, 1.32][n],
    count = n,
    h = n === 1 ? 34 : 42
  out += top(-0.74, 0.373, 1.48, 0.043, 2, '#f7f7ed')
  if (n === 1) {
    out += tree(-0.5, -0.367, 0.814, 0) + tree(0.451, -0.461, 0.659, 1) + shrub(-0.29, -0.66, 0.584, 0.083, 2)
  } else {
    out += box(-0.666, -0.713, 1.266, 0.36, 23, cream, 2) + row(-0.6, -0.352, 1.18, 6, 16, 6, '#81a5ab')
    out += trim(-0.666, -0.713, 1.266, 0.36, 25, c)
    if (n === 3) {
      out += box(-0.65, -0.683, 1.23, 0.336, 16, white, 29) + row(-0.59, -0.345, 1.157, 5, 9, 32, glass)
      out += trim(-0.65, -0.683, 1.23, 0.336, 45, c) + top(-0.55, -0.65, 1.03, 0.242, 49, '#5a7c8d')
      for (let j = 1; j < 6; j++) out += top(-0.55 + j * 0.172, -0.65, 0.011, 0.242, 50, '#bfd0d8')
    }
  }
  for (let j = 0; j < count; j++) {
    const x = ((j + 0.5) * w) / count - w / 2 - 0.064
    out +=
      box(x - 0.042, -0.206, 0.28, 0.43, 2, '#b8c9c5', 2) +
      box(x + 0.035, -0.12, 0.065, 0.084, h, steel, 2) +
      pump(x, 0.016, c)
  }
  out +=
    box(-w * 0.5, -0.19, w, 0.464, 8, c, h, '#fcf9ee') +
    front(-w * 0.5, 0.275, w, 1.9, h + 2, '#ffe1aa') +
    top(-w * 0.5 + 0.033, -0.166, w - 0.066, 0.404, h + 8.4, shade(c, 0.73))
  if (n === 3) {
    for (let j = 0; j < 3; j++) out += top(-0.58 + 0.394 * j, -0.139, 0.359, 0.338, h + 9, '#587c92')
    out +=
      box(0.042, 0.396, 0.623, 0.257, 9, '#d78060', 2, '#f6c39c') +
      box(0.149, 0.423, 0.335, 0.212, 9, '#548298', 11, '#f4f3e5')
    for (const x of [0.148, 0.563]) {
      const [u, v] = xy(x, 0.66, 3)
      out += oval(u, v, 4.2, 4.2, '#364550') + oval(u, v, 1.8, 1.8, white)
    }
  } else out += top(-0.114, 0.49, 0.25, 0.153, 3, '#f5f5ec')
  const x = n === 1 ? -0.594 : -0.633
  out += box(x, 0.32, 0.049, 0.063, 41, steel) + box(x - 0.117, 0.291, 0.28, 0.094, 24, c, 31)
  const [u, v] = xy(x + 0.023, 0.39, 35)
  return (
    out +
    `<text x="${u}" y="${v}" font-size="18" font-family="Arial" font-weight="bold" fill="white" text-anchor="middle">G</text>`
  )
}

function laboratory(c, n) {
  let out = top(-0.77, -0.77, 1.54, 1.54, 1, '#cfdee1')
  const x = n === 1 ? 0 : -0.169
  if (n >= 2) {
    const h = n === 2 ? 33 : 54
    out += box(0.34, -0.6, 0.39, 0.92, h, white, 1) + trim(0.33, -0.603, 0.414, 0.928, h, c)
    out += row(0.369, 0.322, 0.356, 3, h - 10, 5, glass)
    out += sideRow(0.731, -0.551, 0.841, 5, h - 10, 5)
    for (let i = 0; i < 3; i++) out += top(0.38, -0.52 + i * 0.247, 0.3, 0.231, h + 4, '#41688e')
  }
  for (let j = 0; j < n; j++) {
    const z = 3 + j * 22
    out += box(x - 0.467, -0.61, 0.934, 1.011, 20, stone, z)
    out +=
      row(x - 0.446, 0.405, 0.91, 6, 14, z + 3, '#6aa8bc') + sideRow(x + 0.471, -0.56, 0.93, 5, 14, z + 3)
    out += trim(x - 0.482, -0.63, 0.966, 1.06, z + 17, c) + ledge(x - 0.49, -0.64, 0.98, 1.09, z + 20, white)
  }
  out += box(x - 0.119, 0.41, 0.238, 0.149, 17, dark, 2) + top(x - 0.192, 0.4, 0.384, 0.229, 21, c)
  for (const d of [-1, 1]) out += shrub(d * 0.493 - 0.145, 0.58, 0.29, 0.131, 3)
  const [u, v] = xy(x, -0.119, 6 + n * 22)
  out += oval(u, v, 32, 15, steel) + oval(u, v - 2, 29, 13, '#7ddce2')
  if (n < 3)
    return (
      out +
      oval(u, v - 9, 23, 16, '#53a5be') +
      oval(u - 5, v - 14, 13, 8, '#bce7eb') +
      oval(u, v - 24, 7, 3, c)
    )
  out += oval(u, v - 26, 12, 12, '#54bfd3') + oval(u - 4, v - 31, 4, 4, white)
  for (const a of [-59, 0, 59]) {
    out += `<g transform="rotate(${a} ${u} ${v - 26})">${oval(u, v - 26, 31, 12, 'none', `stroke="${a === 0 ? c : '#437996'}" stroke-width="2.8"`)}${oval(u + 31, v - 26, 4, 4, a === 0 ? '#ffab45' : c)}</g>`
  }
  return out
}
export function structure(type, n, c) {
  if (!n) return ''
  if (type === '住宅') return [cottage, terrace, apartment, office, tower][n - 1](c)
  if (type === '宾馆') return hotel(c, n)
  if (type === '公园') return park(c, n)
  if (type === '加油站') return gas(c, n)
  if (type === '研究中心') return laboratory(c, n)
  return ''
}
function vacant(big) {
  const d = big ? 0.63 : 0.317
  const [a, b] = xy(0, 0, 4)
  return (
    top(-d, -d, d * 2, d * 2, 3, '#ffffff66', 'stroke="#90aba0" stroke-width="1.8" stroke-dasharray="6 4"') +
    `<path d="M${a - 9} ${b}h18m-9-9v18" fill="none" stroke="#9ab2a7" stroke-width="2.6" stroke-linecap="round"/>`
  )
}

export function parcel(type, level, ink, big = type !== '住宅') {
  const size = big ? 1.695 : 0.978,
    d = size / 2,
    w = big ? 3.7 : 2.5
  const color = level || ink !== '#93a59a' ? shade(ink, 0.745) : '#edf2e9'
  let out =
    top(-d + 0.05, -d + 0.06, size, size, -4, '#526c6922') +
    box(-d, -d, size, size, big ? 11 : 8, shade(ink, 0.22), big ? -10 : -7, color)
  out += top(
    -d + 0.012,
    -d + 0.012,
    size - 0.024,
    size - 0.024,
    1,
    color,
    `class="lot-outline" stroke="${level ? shade(ink, 0.07) : '#b9cbc2'}" stroke-width="${w}" stroke-linejoin="round"`,
  )
  if (level) {
    // Cast the silhouette away from the key light, in ground coordinates.
    const width = big ? 0.66 : 0.35
    const reach = (type === '公园' ? 0.045 : big ? 0.13 : 0.065) + level * 0.042
    const shadow = (r, c) =>
      poly(
        [
          [-width, -width, 1.1],
          [width, -width, 1.1],
          [width + r, -width + r * 0.5, 1.1],
          [width + r, width + r * 0.5, 1.1],
          [-width + r, width + r * 0.5, 1.1],
          [-width, width, 1.1],
        ],
        c,
      )
    out += shadow(reach, '#3b536e1f') + shadow(reach * 0.58, '#354c6726')
    out += `<g class="structure">${structure(type, level, ink)}</g>`
  } else out += vacant(big)
  if (!big && level) {
    const [u, v] = xy(0.367, 0.367, 1)
    out += `<g class="level-mark" transform="translate(${u} ${v})"><rect x="-9" y="-10" height="19" width="18" rx="4" fill="${ink}" stroke="#fff" stroke-width="1.45"/>
      <text text-anchor="middle" fill="white" y="5.5" font-family="Arial" font-weight="700" font-size="15">${level}</text></g>`
  }
  return out
}

export function lot(p) {
  const { x, y, owner, id, street, name, level, type, big } = p,
    ink = (level && team[roleFor(owner)]?.ink) || '#93a59a'
  const [u, v] = xy(x, y),
    [ox, oy] = xy(0, 0),
    d = big ? 0.8475 : 0.489
  const label = level ? (tiers[type]?.[level - 1] || type) + ' ' + level + ' 级' : '无主待售'
  const detail = owner < 0 || !level ? '无主待售' : p.holder + ' · ' + label
  return `<g class="plan-lot" data-plot="${id}"><title>${name} · ${big ? '大地 3 格' : '小地 1 格'} · ${detail}</title>
    <g transform="translate(${round(u - ox)} ${round(v - oy)})">${parcel(type, level, ink, big)}</g>
    <polygon class="boundary" points="${[
      [x - d, y - d],
      [x + d, y - d],
      [x + d, y + d],
      [x - d, y + d],
    ]
      .map(pt)
      .join(' ')}" fill="transparent"/></g>`
}
