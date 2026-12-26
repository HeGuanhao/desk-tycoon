import { roleFor, palette } from './roles.js'
import { shade, round } from './town.js'
import { bicycle, roadster, pedalPose } from './vehicles.js'

// Original office avatars. Coordinates are relative to the soles, so movement
// can use the same map anchor on foot, by bike, or behind the wheel.
export const team = [
  { name: '林晓', ink: palette[0], coat: '#40a58a', skin: '#ffdbac', hair: '#31454c', edge: '#274d4b' },
  { name: '周宁', ink: palette[1], coat: '#6b9cda', skin: '#ffe0bf', hair: '#604438', edge: '#344c6a' },
  { name: '陈一凡', ink: palette[2], coat: '#e99a48', skin: '#f3bf8d', hair: '#66402d', edge: '#704833' },
  { name: '苏禾', ink: palette[3], coat: '#ab86cd', skin: '#ffe1ca', hair: '#343045', edge: '#4b3f5e' },
]
export function actorLighting() {
  const diffuse = (id, c, warm) => `<radialGradient id="${id}" cx="32%" cy="25%" r="78%">
    <stop stop-color="${shade(c, warm)}"/><stop offset=".54" stop-color="${c}"/>
    <stop offset=".87" stop-color="${shade(c, -0.115)}"/><stop offset="1" stop-color="${shade(c, -0.26)}"/>
  </radialGradient>`
  return `<defs>${team
    .map(
      (t, n) =>
        diffuse('face' + n, t.skin, 0.4) +
        diffuse('hair' + n, t.hair, 0.26) +
        diffuse('coat' + n, t.coat, 0.36),
    )
    .join('')}
    <radialGradient id="contact"><stop stop-color="#233844" stop-opacity=".48"/><stop offset=".68" stop-color="#2c3e4c" stop-opacity=".26"/><stop offset="1" stop-color="#314344" stop-opacity="0"/></radialGradient>
    </defs>`
}
function head(n, model = false, yaw = 0) {
  const turn = model ? Math.min(1, Math.max(0, Math.abs(Math.cos(yaw)))) : 0
  const { hair: h, skin: s, edge } = team[n]
  const hair = [
    'M-27-4Q-32-28-14-30L-18-36Q-7-35-4-32 16-39 26-23L31-25 28-17Q31-9 25 2L21 4 18-12Q8-7 1-10L5-16Q-8-9-19-9L-21 3Z',
    'M-24 8Q-34-26-12-32 13-40 24-25 34-4 24 9L22 8 18-7Q5-11 2-20-7-7-20-8L-21 8Z',
    'M-23 5Q-35 2-30-11-37-28-22-29-18-39-7-34 3-44 13-34 28-38 29-22 38-16 30-7 30 3 22 5L19-10Q10-6 6-13-1-6-9-12-16-8-19-11Z',
    'M-23 4Q-34-10-24-25-15-39 5-34 23-33 26-17 31-8 25 4L22 2 19-10Q9-10 2-19-5-10-20-7L-20 4Z',
  ][n]
  const back =
    n === 1
      ? `<path d="M-28-12Q-30 16-33 20-21 29-12 20H19Q28 25 33 17L29-12" fill="${h}" stroke="#453733" stroke-width="2"/>`
      : n === 3
        ? `<path d="M-18-15Q-39-24-42-6-44 9-50 11-29 22-24 1L-13-7" fill="${h}" stroke="#383144" stroke-width="2"/><circle cx="-26" cy="-11" r="6" fill="#b27bc0"/>`
        : ''
  return `<g>${back}<path d="M-23 1Q-34-3-29 9L-21 13M22 0Q33-3 29 9L21 13" fill="${s}" stroke="${edge}" stroke-width="1.8"/>
  <path d="M-24-10Q-21-30 2-28 23-26 24-5V7Q22 25 0 25-22 25-24 6Z" fill="${model ? `url(#face${n})` : s}" stroke="${edge}" stroke-width="2"/>
  ${model ? `<path d="${hair}" transform="translate(0 3)" fill="#62382635"/>` : ''}
  <path d="${hair}" fill="${model ? `url(#hair${n})` : h}" stroke="#2e333b" stroke-width="2" stroke-linejoin="round"/>
  <path d="M-15-24Q-7-30 6-28" fill="none" stroke="#fff" opacity=".17" stroke-width="4" stroke-linecap="round"/>
  <g transform="translate(${round(turn * 5.5)} 0) scale(${1 - 0.17 * turn} 1)">
  <g fill="#253239"><ellipse cx="-8" cy="4" rx="2.55" ry="3.75"/><ellipse cx="12.5" cy="4" rx="2.55" ry="3.75"/></g>
  ${model ? '<g fill="white"><circle cx="-8.5" cy="2.5" r="1.2"/><circle cx="12" cy="2.5" r="1.2"/></g><path d="M2 6q2 3 4 1" stroke="#a361404a" stroke-width="1.7" fill="none"/>' : ''}
  <path d="M-1 13q4 4 8-.5" stroke="#915247" stroke-width="2.2" stroke-linecap="round" fill="none"/>
  <g fill="#f39782" opacity=".55"><ellipse cx="-16" cy="11" rx="4.5" ry="2.4"/><ellipse cx="19" cy="10" rx="3.5" ry="2.3"/></g>
  ${n === 0 ? '<g fill="none" stroke="#34414a" stroke-width="2.5"><rect x="-18" y="-3" width="19" height="14" rx="5"/><rect x="4" y="-3" width="18" height="14" rx="5"/><path d="M1 1h4M-18 0l-5-3"/></g>' : ''}
  </g>
  ${n === 1 ? '<path d="M13-24l6 7m-3-10 6 7" stroke="#f7c968" stroke-width="3.2" stroke-linecap="round"/>' : ''}
  ${n === 2 ? '<path d="M-27 2Q-32-35 1-35 31-33 28 2" stroke="#424e60" stroke-width="4" fill="none"/><g fill="#f3af56" stroke="#54443c" stroke-width="2"><rect x="-33" y="-5" width="10" height="18" rx="4"/><rect x="24" y="-5" width="9" height="18" rx="4"/></g>' : ''}
  ${n === 3 ? '<g fill="#e7b858"><circle cx="25" cy="12" r="3"/><circle cx="-25" cy="12" r="3"/></g>' : ''}</g>`
}
export const portrait = (seat, size) => rolePortrait(roleFor(seat), size)
export function rolePortrait(n, sz = 32) {
  return `<svg aria-hidden="true" width="${sz}" height="${sz}" viewBox="-42 -42 84 84">
    <circle r="40" fill="#fff" stroke="${team[n].ink}" stroke-width="4"/>
    <circle r="36" fill="${team[n].coat}" opacity=".17"/>
    <g transform="translate(0 -1) scale(.9)">${head(n)}</g>
    <path d="M-21 26Q-16 20-9 20Q0 25 9 20Q16 20 21 26Q0 42-21 26" fill="${team[n].ink}"/></svg>`
}
function torso(n, rear = false) {
  const { edge, ink } = team[n]
  return `<g stroke-linejoin="round" stroke="${edge}" stroke-width="2.5">
    <path d="M-14-46Q0-54 14-46L17-23Q0-18-17-23Z" fill="url(#coat${n})"/>
    <path d="M-15-24Q0-21 15-24" fill="none" stroke="${ink}" stroke-width="3.6"/>
    ${
      rear
        ? '<path d="M-12-42Q-16-36-10-27L11-28Q15-34 11-43Z" fill="#415966"/><path d="M-8-34H8" stroke="#bcced6"/>'
        : n === 2
          ? '<path d="M-8-42V-34M6-42V-34" stroke="#ffedd8" fill="none"/>'
          : '<path d="M-10-45 0-32 10-45" stroke="#fefbf5" stroke-width="3.5" fill="#fefbf5"/><path d="M-5-44 0-36 5-44" fill="none"/><rect x="-3.5" y="-36" width="8" height="8" rx="1" fill="#fbf9f2" stroke-width="1.5"/>'
    }
  </g>`
}
function leg(near) {
  const foot = near ? [-11, -6] : [11, -6]
  const x = near ? -7 : 7,
    y = -24
  return `<g class="leg">
    <path d="M${x} ${y} L${x} ${(y + foot[1]) / 2} L${foot.join(' ')}" fill="none" stroke="${near ? '#3c5367' : '#2d4153'}" stroke-width="10.5"/>
    <g transform="translate(${foot.join(' ')})">
      <path d="M-3-1Q2-3 8 0L9 3H-4Z" fill="#243644" stroke="#243644" stroke-width="3"/>
      <path d="M-4 3H9" stroke="white" stroke-width="2.4"/>
    </g>
  </g>`
}
// Rear silhouettes preserve each haircut, hair clip or headphones.
function backHead(n, yaw) {
  const t = team[n]
  return `<g stroke="${t.edge}" stroke-width="2">
    ${n === 3 ? `<path d="M-15-17Q-42-25-40-5L-48 8Q-29 17-24 5Z" fill="${t.hair}"/>` : ''}
    <ellipse cx="1" cy="2" rx="26" ry="24" fill="${t.skin}"/>
    <path d="M-27 5Q-35-30-10-32${n === 0 ? 'L-14-37-2-33' : 'L-2-34'}Q35-37 28 4L${n === 1 ? '30 21Q0 31-30 20' : '21 14Q0 25-21 15'}Z" fill="url(#hair${n})"/>
    <path d="M-17-20Q-8-29 4-27" fill="none" stroke="#fff" stroke-opacity=".23" stroke-width="4"/>
    ${n !== 1 && n !== 2 && Math.cos(yaw) > 0.62 ? `<path d="M23 3q7-4 5 5l-6 3" fill="${t.skin}"/>` : ''}
    ${n === 1 ? '<path d="M18-19l5 7m-8-3 5 7" stroke="#e7b259" stroke-width="3"/>' : ''}
    ${n === 2 ? '<path d="M-29 2Q-33-34 1-35Q28-34 28 1" stroke="#34424e" fill="none" stroke-width="5"/><path d="M-29-2V9M28-3V8" stroke-width="9" stroke="#efae60"/>' : ''}
    ${n === 3 ? '<circle cx="-24" cy="-12" r="6" fill="#b78acc"/>' : ''}
    </g>`
}
function headView(n, bearing) {
  return bearing < 0 ? backHead(n, bearing) : head(n, true, bearing)
}
function walking(n, bearing) {
  const rear = bearing < 0
  const t = team[n]
  const bag =
    n === 0
      ? '<path d="M-26-22q2-9 8 0" stroke="#654d39" stroke-width="3" fill="none"/><path d="M-38-21-33-24-13-22-10-18V-5L-16-3-38-6Z" fill="#755136" stroke="#533c2b" stroke-width="2"/><path d="M-38-21-15-19V-3L-38-6Z" fill="#ad7950"/><path d="M-36-15l20 2" stroke="#ffcf9d" stroke-width="2"/>'
      : ''
  const arm = (side) => `<g class="arm">
    <path d="M${side * 13}-44 Q${side * 20}-40 ${side * 21}-30" fill="none" stroke="${t.edge}" stroke-width="12"/>
    <path d="M${side * 13}-44 Q${side * 19}-40 ${side * 21}-30" fill="none" stroke="${side < 0 ? t.coat : t.ink}" stroke-width="8"/>
    ${side < 0 ? bag : ''}
    <circle cx="${side * 21}" cy="-27" r="5.3" fill="url(#face${n})" stroke="${t.edge}" stroke-width="1.8"/>
    </g>`
  return `<g data-bearing="${bearing}">${leg(false)}${leg(true)}
    <g class="waist">${arm(1)}${torso(n, rear)}${arm(-1)}
    <g class="walker-head" transform="translate(1 -65)">${headView(n, bearing)}</g></g></g>`
}
export function actor(n, x, y, mode = 'walk', flip = false, bearing = 0.52) {
  const t = team[n],
    w = mode === 'car' ? 65 : mode === 'bike' ? 49 : 32
  const rear = bearing < 0
  const cyclist =
    mode === 'bike' &&
    `<g class="waist"><g transform="scale(.81)">
     ${torso(n, rear)}<g transform="translate(5 -65)">${headView(n, bearing)}</g></g></g>`
  const driver =
    mode === 'car' &&
    `<path d="M-21 34Q-16 12 2 14Q22 14 24 32L24 47H-18Z" fill="url(#coat${n})" stroke="${t.edge}" stroke-width="3"/>
      <path d="M9 42q16-22 29-2" stroke="#2f4854" stroke-width="4" fill="none"/>
      <path d="M-7 30l14 7 10-1" stroke="${t.coat}" stroke-width="9" fill="none"/>
      <circle cx="17" cy="35" r="5" fill="${t.skin}" stroke="${t.edge}" stroke-width="1.5"/>
      ${headView(n, bearing)}`
  const figure =
    mode === 'walk'
      ? walking(n, bearing)
      : mode === 'bike'
        ? bicycle(t, cyclist, bearing)
        : roadster(t, driver, bearing)
  const a = Math.cos(bearing),
    b = Math.sin(bearing)
  const base =
    mode === 'walk'
      ? 'translate(0 0)'
      : `matrix(${a} ${0.54 * b} ${-b} ${0.54 * a} 0 ${mode === 'car' ? -14 : -9})`
  const radius = mode === 'car' ? 36 : mode === 'bike' ? 20 : 12
  return `<g transform="translate(${x} ${y})" stroke-linecap="round" stroke-linejoin="round">
    <g transform="scale(${flip ? -1 : 1} 1)">
      <g transform="${base}">
        <ellipse rx="${w + 15}" ry="${radius + 7}" cy="2" cx="5" fill="url(#contact)"/>
        <ellipse rx="${w}" ry="${radius}" cy="3" fill="${t.edge}" stroke="#fff" stroke-width="3"/>
        <ellipse rx="${w}" ry="${radius}" fill="${t.ink}" stroke="${shade(t.coat, 0.6)}" stroke-width="2.4"/>
      </g>${figure}
    </g></g>`
}

// The ground component follows the current street. The ankle moves back
// as the weight transfers onto it and rises only on the return stroke.
export function stridePose(bearing, phase, near, strength = 1) {
  const sign = near ? -1 : 1
  const side = Math.cos(bearing),
    depth = Math.sin(bearing)
  const ahead = sign * Math.sin(phase) * strength
  const lift = Math.max(0, sign * Math.cos(phase)) * strength
  const hipX = sign * 7,
    hipY = -24 - 4 * Math.abs(ahead)
  const x = sign * (11 - 5 * side * strength) + ahead * side * 16
  const y = -6 + ahead * depth * 8.5 - lift * 9
  const kneeX = (hipX + x) / 2 + lift * side * 7
  const kneeY = (hipY + y) / 2 + lift * (depth * 3 - 1)
  const shoeAngle = -14 * lift * side
  return {
    path: `M${hipX} ${round(hipY)}L${round(kneeX)} ${round(kneeY)}L${round(x)} ${round(y)}`,
    boot: `translate(${round(x)} ${round(y)}) rotate(${round(shoeAngle)})`,
    x,
    y,
    lift,
  }
}

// Cache the joints once per move. The contact patch stays anchored while
// feet alternate between a planted stride and the airborne return stroke.
export function rig(root, mode) {
  const rims = [...root.querySelectorAll('.rim')]
  const waist = root.querySelector('.waist')
  const head = root.querySelector('.walker-head')
  const arms = [...root.querySelectorAll('.arm')]
  const legs = [...root.querySelectorAll('.leg')]
  const pedaling = [...root.querySelectorAll('.pedal-leg')]
  const bearing = Number(root.querySelector('[data-bearing]')?.dataset.bearing)
  const transform = (el, value) => el.setAttribute('transform', value)
  return (cells, strength) => {
    const bike = mode === 'bike'
    const phase = cells * Math.PI * (bike ? 0.85 : 1.25)
    const stride = Math.sin(phase) * strength
    const bounce = (bike ? 1.6 : 4.2) * Math.abs(stride)
    for (const wheel of rims) transform(wheel, `rotate(${cells * (bike ? 211 : 317)})`)
    if (waist) transform(waist, `translate(0 ${-bounce}) rotate(${stride * 3} 0 -34)`)
    if (head) transform(head, `translate(${1 + stride * 1.2} ${-65 + bounce * 0.28}) rotate(${-stride * 4})`)
    arms.forEach((arm, i) => {
      const swing = stride * (i ? -1 : 1)
      transform(
        arm,
        `translate(0 ${-swing * Math.sin(bearing) * 4}) rotate(${swing * (12 + 17 * Math.cos(bearing))} ${i ? -13 : 13} -44)`,
      )
    })
    pedaling.forEach((leg, i) => {
      const frame = pedalPose(bearing, phase + 0.65, i === 1)
      leg.children[0].setAttribute('d', frame.pedal)
      leg.children[1].setAttribute('d', frame.leg)
      transform(leg.children[2], frame.boot)
    })
    legs.forEach((leg, i) => {
      const frame = stridePose(bearing, phase, i === 1, strength)
      leg.firstElementChild.setAttribute('d', frame.path)
      transform(leg.lastElementChild, frame.boot)
    })
  }
}
