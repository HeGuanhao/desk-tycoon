// Two recovery routes outside the 120-stop circuit. Their last coordinates
// touch the main road so the branch arrows can be read in either zoom level.
import { xy, box, front, side, top, plane, rect, shade, sign, tree } from './town.js'

export const branches = [
  {
    type: 'hospital',
    title: '中心医院',
    color: '#c45e58',
    center: [18.32, -0.91],
    steps: [
      [20, -1],
      [21, -1],
      [22, -1],
      [22, 0],
      [22, 1],
    ],
  },
  {
    type: 'jail',
    title: '园区监狱',
    color: '#657584',
    center: [8.98, 19.16],
    steps: [
      [7, 19],
      [6, 19],
      [5, 19],
      [5, 18],
      [5, 17],
    ],
  },
]

function hospital(x, y, c) {
  const wall = (a, b, w, d, f) => {
    let out = box(a, b, w, d, f * 13 + 6, '#fcfdf8', 2)
    for (let j = 0; j < f; j++) {
      for (let k = 0; k < 4; k++) {
        out += front(a + 0.048 + (k * (w - 0.046)) / 4, b + d, w / 4 - 0.074, 8.5, 6 + j * 13, '#82aabc')
      }
      out += side(a + w, b + 0.07, d - 0.14, 8, 6 + j * 13, '#597e91')
    }
    return out + box(a - 0.023, b - 0.019, w + 0.046, d + 0.038, 4, '#7eafb5', f * 13 + 8, '#dde8e6')
  }
  let out = wall(x - 0.81, y - 0.56, 0.856, 0.718, 4)
  out += wall(x + 0.025, y - 0.44, 0.812, 0.674, 2)
  out += box(x - 0.448, y - 0.445, 0.319, 0.206, 9, '#a7b9c1', 64, '#f6f9f7')
  out += box(x - 0.615, y + 0.052, 0.478, 0.147, 34, '#ffffff', 40)
  out += front(x - 0.42, y + 0.201, 0.093, 26, 44, c) + front(x - 0.536, y + 0.201, 0.326, 7.4, 53.3, c)
  out += box(x - 0.31, y + 0.11, 0.675, 0.295, 19, '#edf2eb', 2)
  out += front(x - 0.207, y + 0.408, 0.435, 15, 3, '#547b8d')
  out += front(x - 0.017, y + 0.411, 0.028, 15, 3, '#e6f5f6')
  out += box(x - 0.365, y + 0.111, 0.793, 0.442, 4.8, c, 20, '#f2f7f5')
  out += tree(x - 0.768, y + 0.38, 0.715, 0) + tree(x + 0.772, y + 0.43, 0.606, 2)
  return out
}

function jail(x, y) {
  let out = box(x - 0.919, y - 0.605, 1.834, 0.844, 41, '#bfced0', 2, '#dce2df')
  for (let k = 0; k < 8; k++) {
    out += front(x - 0.833 + k * 0.216, y + 0.243, 0.139, 13, 27, '#526878')
    out += front(x - 0.774 + k * 0.216, y + 0.244, 0.024, 13, 27, '#d3dbd9')
  }
  out += box(x - 0.63, y - 0.54, 1.232, 0.439, 17, '#8da5af', 43, '#b4c5c6')
  out += box(x - 0.864, y + 0.24, 1.74, 0.143, 21, '#99aeb4', 1)
  out += front(x - 0.304, y + 0.384, 0.608, 20, 1, '#40515c')
  for (let i = 0; i < 7; i++) out += front(x - 0.267 + i * 0.082, y + 0.386, 0.02, 20, 1, '#c6d4d8')
  for (const dx of [-0.906, 0.505]) {
    out += box(x + dx, y + 0.04, 0.4, 0.418, 43, '#c8d2d3', 1)
    out += front(x + dx + 0.098, y + 0.459, 0.212, 10, 22, '#6a8087')
    out += box(x + dx - 0.024, y + 0.016, 0.448, 0.466, 12, '#506d7f', 44)
    out += box(x + dx - 0.071, y - 0.027, 0.542, 0.547, 5, '#657685', 56, '#879aa7')
    for (let j = 0; j < 3; j++)
      out += front(x + dx + 0.044 + j * 0.117, y + 0.483, 0.027, 12, 44, '#ced6d6')
  }
  const [u, v] = xy(x, y + 0.434, 41)
  return (
    out +
    `<g transform="translate(${u} ${v})"><rect x="-16" y="-17" width="32" height="30" rx="4" fill="#576a7e"/>
   <path d="M-6-3v-5a6 6 0 0 1 12 0v5" stroke="white" stroke-width="3" fill="none"/>
   <rect x="-9" y="-4" width="18" height="13" rx="2" fill="white"/><path d="M0 0v5" stroke="#576a7e" stroke-width="3"/></g>`
  )
}

export function facilities(rules) {
  let out = ''
  for (const {
    center: [cx, cy],
    color: c,
    type,
    title,
    steps,
  } of branches) {
    if (!rules[type]) continue
    const medical = type === 'hospital'
    const start = medical ? 120 : 125
    const ax = cx + (medical ? 1.13 : -1.13),
      s = steps.map((p) => p.join(',')).join(' ')
    out += plane(
      `<polyline points="${ax},${cy} ${s}" fill="none" stroke="white" stroke-width=".786" stroke-linejoin="round"/><polyline points="${ax},${cy} ${s}" fill="none" stroke="${shade(c, 0.66)}" stroke-width=".7" stroke-linejoin="round"/>`,
    )
    for (let j = 0; j < steps.length - 1; j++) {
      const [x, y] = steps[j],
        [a, b] = steps[j + 1]
      const angle = a > x ? 0 : a < x ? 180 : b > y ? 90 : -90
      out +=
        `<g data-road="${start + j + 1}">` +
        plane(
          rect(
            x - 0.4,
            y - 0.36,
            0.8,
            0.72,
            shade(c, 0.8),
            0.073,
            `stroke="${shade(c, 0.31)}" stroke-width=".025"`,
          ) +
            `<g transform="translate(${x} ${y}) rotate(${angle})"><path d="M-.108-.15 .09 0-.108.15" stroke="${c}" fill="none" stroke-width=".068" stroke-linecap="round" stroke-linejoin="round"/></g>`,
        ) +
        '</g>'
    }
    out += `<g data-road="${start}"><title>${title}</title>`
    out += box(cx - 1.085, cy - 0.78, 2.17, 1.53, 6, shade(c, 0.37), -5, shade(c, 0.855))
    out += top(
      cx - 1.04,
      cy - 0.73,
      2.08,
      1.42,
      2,
      shade(c, 0.9),
      `stroke="${shade(c, 0.37)}" stroke-width="2"`,
    )
    out += medical ? hospital(cx, cy, c) : jail(cx, cy)
    out += sign(cx, cy + 0.785, 1, title, c, 20, '#fffffffa', 114) + '</g>'
  }
  return out
}
