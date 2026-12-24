// All units are local to the plan. The ground is an
// oblique projection and building heights remain vertical in screen space.
export const W = 2464,
  H = 1490
export const round = (v) => Math.round(v * 10) / 10
export const xy = (x, y, z = 0) => [round(379 + 78 * x - 23 * y), round(33 + 10.5 * x + 65 * y - z)]
export const pt = ([x, y, z]) => xy(x, y, z).join(',')
export const plane = (s, z = 0) => `<g transform="matrix(78 10.5 -23 65 379 ${33 - z})">${s}</g>`
export const rect = (x, y, w, h, fill, rad = 0, extra = '') =>
  `<rect x="${round(x * 100) / 100}" y="${round(y * 100) / 100}" width="${w}" height="${h}" rx="${rad}" fill="${fill}" ${extra}/>`
export const oval = (x, y, rx, ry, c, more = '') =>
  `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${rx}" ry="${ry}" fill="${c}" ${more}/>`
export const line = (points, c, w, extra = '') =>
  `<polyline points="${points.map(pt).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
export const poly = (points, color, extra = '') =>
  `<polygon points="${points.map(pt).join(' ')}" fill="${color}" ${extra}/>`
export const top = (x, y, w, d, z, c, extra = '') =>
  poly(
    [
      [x, y, z],
      [x + w, y, z],
      [x + w, y + d, z],
      [x, y + d, z],
    ],
    c,
    extra,
  )
export const front = (x, y, w, h, z, c) =>
  poly(
    [
      [x, y, z],
      [x + w, y, z],
      [x + w, y, z + h],
      [x, y, z + h],
    ],
    c,
  )
export const side = (x, y, d, h, z, c) =>
  poly(
    [
      [x, y, z],
      [x, y + d, z],
      [x, y + d, z + h],
      [x, y, z + h],
    ],
    c,
  )
export function shade(c, f) {
  const limit = f > 0 ? 255 : 0
  return (
    '#' +
    [1, 3, 5]
      .map((i) => {
        const val = parseInt(c.slice(i, i + 2), 16)
        return Math.round(val + (limit - val) * Math.abs(f))
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  )
}
export function box(x, y, w, d, h, c, z = 0, roof = null) {
  return (
    front(x, y + d, w, h, z, c) +
    side(x + w, y, d, h, z, shade(c, -0.17)) +
    top(x, y, w, d, z + h, roof || shade(c, 0.3))
  )
}
export function sign(x, y, z, label, ink = '#4e6765', sz = 19, bg = '#ffffffed', width = null) {
  const [u, v] = xy(x, y, z)
  const w = width || sz * (Array.from(label).length + 0.95)
  return `<g transform="translate(${u} ${v})">
    <rect x="${-w / 2}" y="${-sz * 0.8 + 2}" width="${w}" height="${sz * 1.56}" rx="7" fill="#2e5755" opacity=".11"/>
    <rect x="${-w / 2}" y="${-sz * 0.8}" width="${w}" height="${sz * 1.56}" rx="7" fill="${bg}" stroke="${ink}44" stroke-width="1.2"/>
    <text y="${sz * 0.34}" text-anchor="middle" font-weight="600" font-size="${sz}" fill="${ink}">${label}</text></g>`
}
export function tree(x, y, s = 1, n = 0) {
  const [u, v] = xy(x, y)
  const c = ['#80ae8a', '#9bbb83', '#6a9c85', '#93b7a1', '#a9bf81', '#7fab92'][Math.abs(n) % 6]
  const tall = n % 3 === 2
  return `<g transform="translate(${u} ${v}) scale(${s})">
   <ellipse cx="7" cy="0" rx="21" ry="9" transform="rotate(-8)" fill="#7c917e" opacity=".24"/>
   <path d="M0 -23V-2" stroke="#846d51" stroke-width="5.5" stroke-linecap="round"/>
   ${
     tall
       ? `<path d="M0-64 18-19Q0-8-18-19Z" fill="${shade(c, -0.14)}"/><path d="M0-64 -3-15-18-19Z" fill="${c}"/>
    <path d="M0-64 14-31Q0-23-14-31Z" fill="${c}"/><path d="M0-64 -3-28-14-31Z" fill="${shade(c, 0.2)}"/>`
       : `<path d="M-19-28Q-16-52 0-52T20-28Q20-10 0-10T-19-28" fill="${shade(c, -0.12)}"/>
     <ellipse cx="-3" cy="-33" rx="16" ry="18" fill="${c}"/><ellipse cx="-7" cy="-39" rx="9" ry="9.5" fill="${shade(c, 0.17)}"/>`
   }
    </g>`
}
export function trees(points) {
  return points.map(([x, y, s = 1], i) => tree(x, y, s, i)).join('')
}
export function bench(x, y, n = 0) {
  const c = n ? '#bc9670' : '#b19575'
  return (
    box(x, y, 0.05, 0.16, 9, '#7c8b88') +
    box(x + 0.43, y, 0.05, 0.16, 9, '#7c8b88') +
    box(x - 0.04, y - 0.03, 0.56, 0.22, 3, c, 9) +
    box(x - 0.04, y - 0.04, 0.56, 0.04, 11, c, 11)
  )
}
export function lamp(x, y) {
  const [a, b] = xy(x, y)
  return `<g transform="translate(${a} ${b})"><ellipse rx="8" ry="3" fill="#58717244"/><path d="M0-2V-37" stroke="#789290" stroke-width="3"/><path d="M-5-37H5L7-49H-7Z" fill="#fff6d8" stroke="#78928e" stroke-width="2.4"/><path d="M-9-49L0-55 9-49Z" fill="#668884"/></g>`
}
