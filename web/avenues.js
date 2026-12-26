import { roleFor } from './roles.js'
import { blossomWalk, pavilion, flowerBeds, pocketTrees, stools, studs } from './gardens.js'
import { lampSites, curbLights } from './lamps.js'
import {
  material,
  withLighting,
  collectLighting,
  line,
  top,
  poly,
  side,
  front,
  xy,
  streetAngle,
  round,
  plane,
  rect,
  box,
  shade,
  trees,
  lamp,
  bench,
  sign,
} from './town.js'
import { outline } from './table-view.js'
import { lot } from './architecture.js'
import { facilities } from './facilities.js'
import { road, roadCells, turns, large, streets, sites, marks, tileMarks, symbolName } from './plan-data.js'
import { team } from './people.js'

const badgeColors = {
  pay: '#388b73',
  chance: '#9170b5',
  lottery: '#ce7569',
  shop: '#477d9f',
  turn: '#cf893c',
  hospital: '#cc6867',
  jail: '#647586',
  gift: '#daa043',
  cash: '#ef9265',
  supply: '#168874',
  pit: '#c86e41',
  meeting: '#587294',
}
export function streetIcon(type, x = 0, y = 0, scale = 1) {
  type = { pit: 'pit', ticket: 'lottery', audit: 'jail' }[type] || type
  const color = badgeColors[type] || '#69867c'
  const glyph = {
    pit: '<ellipse rx="17" ry="8" cy="6" fill="#ffe8c8"/><path d="M-13 5Q-10-14 0-10Q10-14 13 5Z" fill="#53494a"/><path d="M-6-10H6M-14-6l-3-4m17-4v-5M14-6l3-4" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>',
    meeting:
      '<path d="M-11 3v12M11 3v12" stroke="white" stroke-width="4"/><rect x="-18" y="-10" width="36" height="15" rx="3" fill="#fffbef"/><path d="M-15 3l8-11m3 11 8-11M7 3l8-11" stroke="#dc7e44" stroke-width="5"/>',
    supply:
      '<path d="M0-15V3M-8-3 0 5 8-3M-14 5v8h28V5" stroke="white" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    chance:
      '<text font-family="Arial" text-anchor="middle" y="14" font-size="39" font-weight="bold" fill="white">?</text>',
    lottery:
      '<g transform="rotate(-18)"><path d="M-18-11H18V-5Q10 0 18 5V11H-18V5Q-10 0-18-5Z" fill="#fff9eb"/><path d="M7-11V11" stroke="#c36853" stroke-width="2.5" stroke-dasharray="4 2"/><path d="M-4-8-2-3 4-3 0 1 1 6-4 4-9 6-8 1-12-3-6-3Z" fill="#d87458"/></g>',
    shop: '<path d="M-14-2h28v16h-28" fill="#f6fcff"/><path d="M-10 3h8v7h-8zm13 0h7v11H3Z" fill="#477a94"/><path d="M-18-3l4-12h28l4 12q-3 7-9 1-4 6-9 0-4 6-9 0-5 6-9-1" fill="#fdf9ec"/><path d="M-8-15h5l-1 13q-3 6-7 0zm11 0h5l3 13q-4 6-7 0z" fill="#f4b35c"/>',
    turn: '<path d="M-10 13V-4a10 10 0 0 1 20 0V5M2-2l8 9 8-9" fill="none" stroke="white" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
    pay: '<path d="M-11-13 0 0 11-13M0 0v16M-11 0h22M-11 7h22" stroke="white" stroke-width="4" fill="none" stroke-linecap="round"/>',
    hospital: '<path d="M0-15v30M-15 0h30" stroke="#fff" stroke-width="10"/>',
    jail: '<path d="M-9-2v-7a9 9 0 0 1 18 0v7" stroke="#fff" stroke-width="4" fill="none"/><rect x="-14" y="-4" width="28" height="20" rx="3" fill="white"/><path d="M0 2v7" stroke="#59697c" stroke-width="5" stroke-linecap="round"/>',
  }
  if (type === 'cash')
    return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cy="20" rx="20" ry="6" fill="#53342336"/>
    <g transform="rotate(-10)"><circle cx="3" cy="-15" r="11" fill="#ffcd53" stroke="#dc8c24" stroke-width="2.4"/>
    <rect x="0" y="-19" width="6" height="6" rx="1" fill="#c07b1e"/>
    <rect x="-19" y="-13" width="40" height="39" rx="5" fill="#9c2830"/>
    <rect x="-20" y="-14" width="39" height="36" rx="4" fill="#e43b32"/>
    <path d="M-19-10L0 3 18-10Q18-14 14-14H-15Q-19-14-19-10" fill="#ff5942"/>
    <path d="M-19-10 0 3 18-10M-6 17H6" stroke="#ffdc77" stroke-width="2" fill="none"/>
    <circle cy="3" r="6.6" fill="#ffcf54" stroke="#d38423" stroke-width="1.4"/>
    <path d="M0 0 3 3 0 6-3 3Z" fill="#c43127"/></g></g>`
  if (type === 'gift')
    return `<g transform="translate(${x} ${y}) scale(${scale})">
    <ellipse cy="14" rx="23" ry="9" fill="#45545144"/>
    <path d="M-17-9V11L7 17V-4Z" fill="#f4c45b" stroke="#ad742c" stroke-width="1.7"/>
    <path d="M7-4 20-13V7L7 17Z" fill="#d69633" stroke="#b97729" stroke-width="1.7"/>
    <path d="M-19-10-6-19 21-14 8-4Z" fill="#ffe49a" stroke="#b97729" stroke-width="1.7"/>
    <path d="M-5 14V-7L9-16M14 12V-9L-12-15" fill="none" stroke="#c25e46" stroke-width="5"/>
    <path d="M1-12C-23-16-4-32 1-12 3-33 22-19 1-12" stroke="#cf7054" stroke-width="4" fill="none"/>
    <path d="M20-31v13m-6-6.5h12M-19-29v8m-4-4h8" stroke="#fff8ce" stroke-width="3.5" stroke-linecap="round"/></g>`
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <circle r="24" cx="2" cy="5" fill="#48615e38"/><circle r="24" cy="2" fill="${shade(color, -0.19)}"/><circle cy="-1" r="23" fill="${material(color, 'tile')}" stroke="#fff" stroke-width="3"/>
    ${glyph[type] || ''}</g>`
}
function streetscape() {
  const points = turns.map((a) => a.join(',')).join(' ')
  const path = (size, color, offset) =>
    plane(
      `<polygon points="${points}" fill="none" stroke-width="${size}" stroke="${color}" stroke-linejoin="round"/>`,
      offset,
    )
  let out =
    path(1.16, '#526d6f1c', -12) +
    path(1.12, '#a3b6b2', -8) +
    path(1.12, '#d4dfda', -4) +
    path(1.08, '#fafcf9', 0) +
    path(0.91, '#91a3a6', 0) +
    path(0.87, '#aebdc0', 2)
  return out + road.map(roadTile).join('')
}

function roadTile({ pos: [x, y], id, sx, sy, corner, plot: p }) {
  const owner = p?.owner ?? -1
  const ink = team[roleFor(owner)]?.ink || '#91a59d'
  const special = tileMarks[id]
  const band = p?.big
  const a = corner ? 0.94 : sx ? 0.99 : 0.86,
    b = corner ? 0.94 : sy ? 0.99 : 0.86
  const tile = band
    ? shade(ink, 0.52)
    : special
      ? shade(badgeColors[special] || '#869fa4', 0.58)
      : '#bcc9cc'
  let out =
    `<g class="road-tile" data-road="${id}">` +
    plane(
      rect(
        x - a / 2,
        y - b / 2,
        a,
        b,
        material(tile, 'road'),
        corner ? 0.13 : 0.032,
        `stroke="${band ? shade(ink, 0.09) : '#e2ebea'}" stroke-width="${band ? 0.04 : 0.025}"`,
      ),
      2.5,
    )
  if (band) {
    out += plane(`<circle cx="${x}" cy="${y}" r=".115" stroke="white" stroke-width=".044" fill="${ink}"/>`, 4)
  } else if (!special) {
    const angle = sx < 0 ? 180 : sy === 1 ? 90 : sy === -1 ? -90 : 0
    const symbol =
      corner || id % 3 === 0
        ? '<path d="M-.10-.145 .07 0-.10.145" fill="none" stroke="#fafdfd" stroke-width=".08" stroke-linecap="round" stroke-linejoin="round"/>'
        : rect(-0.12, -0.022, 0.24, 0.044, '#f1f6f5', 0.02)
    out += plane(`<g transform="translate(${x} ${y}) rotate(${angle})">${symbol}</g>`, 4)
  }
  return out + '</g>'
}
function parkedCar(x, y, c) {
  const glass = material('#668692', 'glass')
  let out = top(x + 0.04, y + 0.04, 0.43, 0.88, 0, '#253c4850')
  for (const d of [0.095, 0.615]) out += box(x + 0.012, y + d, 0.385, 0.144, 8, '#394753')
  out += box(x, y, 0.38, 0.85, 11, c, 4)
  out += box(x + 0.03, y + 0.16, 0.32, 0.42, 9, '#68848e', 15, shade(c, 0.17))
  out += poly(
    [
      [x + 0.03, y + 0.58, 24],
      [x + 0.35, y + 0.58, 24],
      [x + 0.36, y + 0.72, 15],
      [x + 0.02, y + 0.72, 15],
    ],
    glass,
  )
  out += poly(
    [
      [x + 0.03, y + 0.16, 24],
      [x + 0.35, y + 0.16, 24],
      [x + 0.36, y + 0.09, 15],
      [x + 0.02, y + 0.09, 15],
    ],
    glass,
  )
  out += side(x + 0.351, y + 0.34, 0.025, 9, 15, c)
  out += front(x + 0.1, y + 0.85, 0.18, 4, 6, '#526577')
  for (const d of [0.025, 0.28]) out += front(x + d, y + 0.85, 0.078, 3.5, 10, '#fff6cf')
  return out
}
// Plank heights and handrails follow the same shallow arch in model space.
function footbridge() {
  const y = (i) => 6.26 + i * 0.178
  const rise = (i) => 4 + 15 * Math.sin((Math.PI * i) / 16)
  let span = top(8.58, 6.37, 0.54, 2.78, 0.1, '#416d7038')
  const rail = (x) => {
    const upper = Array.from({ length: 17 }, (_, i) => [x, y(i), rise(i) + 15])
    let out = ''
    for (const i of [0, 4, 8, 12, 16]) {
      out += box(x - 0.024, y(i) - 0.022, 0.048, 0.05, 19, '#927458', rise(i) - 3)
      out += box(x - 0.032, y(i) - 0.029, 0.065, 0.065, 3, '#e2c09a', rise(i) + 15)
    }
    return (
      out +
      line(upper, '#80644c', 3.7) +
      line(
        upper.map(([u, v, z]) => [u, v, z + 1.6]),
        '#d5b18a',
        1.8,
      )
    )
  }
  span += rail(8.46)
  for (let i = 0; i < 16; i++) {
    const k = rise(i + 0.5)
    span += box(8.46, y(i), 0.51, 0.174, k, i % 2 ? '#b79573' : '#caa985')
  }
  return span + rail(8.98)
}
function tennisNet() {
  const a = 15.24
  let net = poly(
    [
      [a, 12.92, 0],
      [a, 14.18, 0],
      [a + 0.135, 14.22, 0],
      [a + 0.135, 12.97, 0],
    ],
    '#36595826',
  )
  net += side(a, 12.95, 1.2, 12, 1, '#3157526b')
  for (const b of [12.91, 14.15]) net += box(a - 0.022, b, 0.044, 0.045, 16, '#56736a')
  return (
    net +
    line(
      [
        [a, 12.93, 14],
        [a, 13.55, 12],
        [a, 14.17, 14],
      ],
      '#fdfefb',
      2.7,
    )
  )
}
function scenery() {
  const base = '#e8eee8'
  let surface = '',
    out = ''
  const pad = (x, y, w, h, c = base) => rect(x, y, w, h, c, 0.17, 'stroke="#d8e3df" stroke-width=".026"')
  surface += pad(6.61, 1.61, 18.78, 3.78) + pad(1.6, 5.61, 10.78, 4.78) + pad(13.65, 6.64, 12.86, 4.73)
  surface += pad(1.64, 10.06, 2.75, 6.3) + pad(10.63, 12.62, 14.72, 3.74) + pad(5.65, 11.65, 3.74, 5.9)
  // Secondary paths, kept clear of the numbered road.
  for (const [x, y, w, h] of [
    [7.4, 3.32, 16.8, 0.36],
    [12.11, 1.6, 0.23, 3.8],
    [14.12, 2.66, 0.21, 2.62],
    [18.19, 1.6, 0.27, 3.78],
    [21.91, 2.65, 0.22, 1.72],
    [3.58, 6.82, 0.29, 9.51],
    [5.65, 5.64, 0.17, 4],
    [7.4, 7.45, 5, 0.2],
    [10.5, 9.86, 0.72, 1.7],
    [8.52, 13.7, 0.23, 3.55],
    [12.8, 13.42, 10.71, 0.37],
    [18.7, 12.74, 0.19, 3.55],
    [15.56, 8.75, 10.51, 0.25],
  ]) {
    surface += rect(x, y, w, h, '#dce4e1', 0.05, 'stroke="#f9fbf8" stroke-width=".04"')
  }
  surface += rect(3.94, 6.88, 7.45, 2.62, '#d2e4cc', 0.22)
  surface += `<path d="M6.21 5.69H10.9Q11.69 5.69 11.54 6.5L11.26 8.76Q11.16 9.55 10.75 9.66H9.2L5.79 8.23Z" fill="#d3e6cf"/>
    <path d="M4.5 8.04Q5.75 7.2 7.35 7.47T9.36 7Q10.55 5.55 11.86 6.67M7.26 9.65Q7.24 8.64 6.53 7.73T6.45 5.56" fill="none" stroke="#faf4df" stroke-width=".23"/>
    <g class="pond"><path d="M7 6.64Q8 6.02 8.85 6.41T10.15 7.77Q11.77 8.55 10.76 9.2T8.47 8.9Q7.86 8.14 6.86 7.97T7 6.64" fill="#87baba" stroke="#b6cfae" stroke-width=".15"/>
    <path d="M7 6.72Q8.05 6.14 8.82 6.51T10.12 7.86Q11.61 8.51 10.69 9.12T8.54 8.83Q7.92 8.04 6.91 7.89T7 6.72" fill="#aed8d5"/>
    <g class="pond-boat"><path d="M9.29 8.47l.46.02-.12.096h-.21Z" fill="#759e9d"/><path d="M9.32 8.43l.47.005-.13.097h-.24Z" fill="#fffbeb"/><path d="M9.41 8.35l.154-.27v.304Z" fill="#fffcf4"/><path d="M9.59 8.11l.115.27h-.115Z" fill="#daaa7e"/></g>
    <path class="ripples" d="M7.43 7.1h.6m-.19.25h.54m1.14 1.05h.8m-.15.3h.39" stroke="#eaf8f6" stroke-width=".047" stroke-linecap="round"/></g>`
  surface += rect(16.39, 6.68, 9.79, 2.59, '#d7e8cf', 0.22)
  surface += `<path d="M16.28 7.57H18Q18.85 7.59 19.32 8.31T20.63 8.9H22.9Q24.35 8.86 24.93 7.8L25.58 6.69" stroke="#fffbe9" stroke-width=".33" fill="none"/>
    <path d="M16.28 7.57H18Q18.85 7.59 19.32 8.31T20.63 8.9H22.9Q24.35 8.86 24.93 7.8L25.58 6.69" stroke="#b9caa9" stroke-width=".045" stroke-dasharray=".15 .15" fill="none"/>`
  // Parking and a small sports court in the negative space between blocks.
  surface += rect(19.65, 13.06, 3.84, 1.25, '#c9d6d5', 0.08)
  for (let j = 0; j < 7; j++) surface += rect(19.8 + j * 0.58, 13.18, 0.025, 1.03, 'white')
  surface +=
    rect(13.65, 12.86, 3.18, 1.38, '#93c4aa', 0.1) +
    rect(13.77, 12.96, 2.94, 1.18, 'none', 0, 'stroke="white" stroke-width=".023"')
  surface +=
    '<path d="M15.24 12.96V14.14M13.77 13.23H16.71M13.77 13.87H16.71" stroke="white" stroke-width=".024"/>'
  surface += rect(12.95, 14.604, 10.744, 0.357, '#f6e8d0', 0.06)
  surface += `<polyline points="${blossomWalk.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#fff6e2" stroke-width=".269" stroke-linejoin="round"/>`
  for (const [x, y, width, a] of flowerBeds) {
    surface += `<g transform="translate(${x} ${y}) rotate(${(-a * 180) / Math.PI})">${rect(-width / 2, -0.103, width, 0.206, '#79af7e', 0.07)}${Array.from({ length: 7 }, (_, i) => `<circle cx="${((i - 3) * width) / 7.4}" cy="0" r=".068" fill="${i % 2 ? '#fff7dc' : '#ffb594'}"/>`).join('')}</g>`
  }
  surface +=
    '<circle cx="2.31" cy="11.84" r=".62" fill="#efe6c7" stroke="#abc894" stroke-width=".14"/><circle cx="2.31" cy="11.84" r=".258" fill="#829b93" stroke="#dacbaa" stroke-width=".056"/>'
  for (const [x, y, size] of stools)
    surface += `<circle cx="${x}" cy="${y}" r="${0.655 * size}" fill="#eedebf"/>`
  for (const [x, y] of studs)
    surface += `<circle cx="${x}" cy="${y}" r=".073" fill="#fff8bf" stroke="#958355" stroke-width=".025"/>`
  out += plane(surface)
  out += trees(pocketTrees)
  for (const [x, y, s] of stools) {
    out += box(x - 0.03, y - 0.03, 0.06, 0.06, 38, '#8a7552')
    const [u, v] = xy(x, y, 39)
    for (let i = 0; i < 10; i++) {
      const edge = (j) =>
        [u + Math.cos((j * Math.PI) / 5) * 30 * s, v + Math.sin((j * Math.PI) / 5) * 20 * s].join(',')
      out += `<polygon points="${u},${v - 6} ${edge(i)} ${edge(i + 1)}" fill="${i % 2 ? '#fff9eb' : x > 11.5 ? '#ef8e63' : '#55b9aa'}"/>`
    }
  }
  for (const side of [-1, 1])
    out += box(pavilion[0] + 0.39 * side, pavilion[1] - 0.24, 0.059, 0.49, 39, '#ba8558')
  for (let j = -3; j <= 3; j++)
    out += box(pavilion[0] + j * 0.16, pavilion[1] - 0.32, 0.112, 0.64, 5, j % 2 ? '#9cc074' : '#d39b74', 40)
  for (const [x, c] of [
    [19.89, '#e2e7e8'],
    [20.47, '#90aebe'],
    [21.63, '#faf8ec'],
    [22.79, '#7e9b9d'],
  ]) {
    out += parkedCar(x, 13.23, c)
  }
  out += footbridge() + tennisNet()
  out += trees([
    [4.28, 7.7, 0.84],
    [4.46, 8.2, 0.62],
    [5.01, 7.35, 0.94],
    [5.54, 8.91, 0.99],
    [5.12, 8.76, 0.8],
    [6.1, 8.55, 0.89],
    [6.8, 6.21, 0.74],
    [7.19, 6.06, 0.8],
    [9.7, 6.43, 0.7],
    [10.16, 6.81, 0.95],
    [10.85, 7.71, 0.84],
    [10.52, 7.44, 0.6],
    [10.78, 10.21, 0.83],
    [10.38, 9.97, 0.64],
    [3.93, 9.74, 0.68],
    [3.29, 11.27, 0.82],
    [3.18, 11.74, 0.74],
    [9.58, 4.61, 0.88],
    [8.93, 4.43, 0.82],
    [8.25, 4.7, 0.63],
    [10.66, 4.84, 0.82],
    [11.31, 4.2, 0.68],
    [12.82, 4.73, 0.77],
    [13.42, 4.75, 0.84],
    [14.88, 2.15, 0.71],
    [17.83, 4.86, 0.75],
    [23.64, 3.37, 0.61],
    [23.29, 3.27, 0.72],
    [14.12, 9.08, 1],
    [14.62, 8.99, 0.87],
    [16.08, 7.08, 0.8],
    [16.59, 7.04, 0.7],
    [16.92, 8.42, 0.95],
    [18.42, 8.6, 0.82],
    [18.74, 8.73, 0.73],
    [19.24, 7.12, 0.9],
    [19.61, 7.37, 1.12],
    [20, 7.49, 0.77],
    [21.57, 7.3, 0.72],
    [22, 7.54, 0.86],
    [22.36, 7.37, 1.03],
    [22.67, 7.28, 0.62],
    [23.5, 8.11, 1.15],
    [24.86, 8.74, 0.96],
    [25.39, 8.34, 0.69],
    [24.64, 10.8, 1],
    [25.22, 10.57, 0.75],
    [25.33, 10.25, 0.62],
    [23.61, 10.73, 0.81],
    [24.48, 15.82, 0.86],
    [24.78, 15.29, 0.68],
    [24.19, 15.43, 0.73],
    [18.1, 13.16, 0.78],
    [17.66, 13.33, 0.66],
    [13.22, 13.55, 0.93],
    [13.09, 14.1, 0.77],
    [8.95, 15.35, 0.83],
    [8.67, 15.86, 0.73],
    [8.19, 15.07, 0.76],
    [3.93, 15.49, 0.81],
    [3.99, 16.05, 0.69],
    [3.23, 14.99, 0.72],
  ])
  for (const [x, y] of [
    [4.64, 8.52],
    [7, 8.73],
    [10.23, 4.21],
    [11.86, 4.12],
    [20.52, 7.83],
    [22.61, 8.24],
    [16.04, 8.34],
    [7.44, 15.92],
  ])
    out += bench(x, y)
  for (const [x, y] of lampSites) out += lamp(x, y)
  return out
}
function streetSigns() {
  return streets
    .map((s) => {
      const [x, y] = s.label,
        [u, v] = xy(x, y, 1)
      const len = s.lots.length * 33
      return `<g transform="translate(${u} ${v}) rotate(${streetAngle(s.vertical)})">
      <path d="M-${len}-5v5H-48M48 0H${len}v-5" stroke="#97afa1" stroke-width="1.7" fill="none"/>
      <text text-anchor="middle" y="6.8" font-size="20.5" letter-spacing="2.3" fill="#3d5e56" stroke="#eef4ee" stroke-width="5.5" paint-order="stroke" font-weight="600">${s.name}</text></g>`
    })
    .join('')
}
export function graphics(rules) {
  return withLighting(() => drawTown(rules))
}
function drawTown(rules) {
  const pieces = sites.slice().sort((a, b) => xy(a.x, a.y)[1] - xy(b.x, b.y)[1])
  const edge = outline(rules.hospital, rules.jail)
    .map((p) => p.join(','))
    .join(' ')
  const base =
    plane(`<polygon points="${edge}" fill="#d3c4aa" stroke="#c2b395" stroke-width=".032"/>`, -11) +
    plane(`<polygon points="${edge}" fill="#edf3e9" stroke="#e3e7d8" stroke-width=".045"/>`, -1)
  let out = base + scenery() + facilities(rules) + streetscape() + pieces.map(lot).join('') + streetSigns()
  const studs = curbLights(road)
    .map(([x, z]) => {
      const [u, v] = xy(x, z, 1)
      return `<ellipse cx="${u}" cy="${v}" rx="4" ry="3.3"/>`
    })
    .join('')
  out += `<g class="curb-lights" pointer-events="none">${studs}</g>`
  return (
    out + large.map(parcelLabel).join('') + '<g class="road-items">' + roadCells.map(symbol).join('') + '</g>'
  )
}
function parcelLabel(p) {
  const ink = team[roleFor(p.owner)]?.ink || '#657970'
  return `<g class="parcel-label" data-plot="${p.id}">${sign(p.x + 0.04, p.y + 0.76, 1, p.type + (p.level ? ' ' + p.level + '级' : '') + ' · 3格', ink, 18, '#fffffff5', p.type.length === 3 ? 170 : 152)}</g>`
}
function symbol(p) {
  const type = marks[p.id]
  if (!type) return ''
  const base = tileMarks[p.id]
  const [x, y] = xy(...p.pos)
  const stack = base && base !== type
  const art = stack
    ? streetIcon(base, x, y, 0.93) + streetIcon(type, x + 17, y + 12, 0.62)
    : streetIcon(type, x, y, 0.93)
  return `<g class="road-icon" data-road="${p.id}"><title>${stack ? symbolName[base] + ' · ' : ''}${symbolName[type]} · ${p.id >= 120 ? '支路第 ' + (p.id % 5) : '第 ' + (p.id + 1) + ' 格'}</title>${art}</g>`
}

// Keep the terrain, scenery and unaffected parcels in the DOM. All changed
// pieces use the same renderers and layer order as a full camera repaint.
export function patchGraphics(root, { lots, tiles, icons }) {
  const { body, defs } = collectLighting(() => {
    const parts = []
    for (const p of lots) {
      parts.push(['.plan-lot[data-plot="' + p.id + '"]', lot(p)])
      if (p.big) parts.push(['.parcel-label[data-plot="' + p.id + '"]', parcelLabel(p)])
    }
    for (const id of tiles)
      if (id < road.length) parts.push(['.road-tile[data-road="' + id + '"]', roadTile(road[id])])
    return { parts, markers: icons ? roadCells.map(symbol).join('') : null }
  })
  const bank = root.querySelector('defs')
  const extra = [...defs]
    .filter(([id]) => !bank.querySelector('#' + id))
    .map(([, html]) => html)
    .join('')
  if (extra) bank.insertAdjacentHTML('beforeend', extra)
  for (const [key, markup] of body.parts) root.querySelector(key).outerHTML = markup
  if (body.markers != null) root.querySelector('.road-items').innerHTML = body.markers
}
