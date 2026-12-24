// Original office avatars. Coordinates are relative to the soles, so movement
// can use the same map anchor on foot, by bike, or behind the wheel.
export const team = [
  { name: '林晓', ink: '#138369', coat: '#40a58a', skin: '#ffdbac', hair: '#31454c', edge: '#274d4b' },
  { name: '周宁', ink: '#4879bd', coat: '#6b9cda', skin: '#ffe0bf', hair: '#604438', edge: '#344c6a' },
  { name: '陈一凡', ink: '#cb7834', coat: '#e99a48', skin: '#f3bf8d', hair: '#66402d', edge: '#704833' },
  { name: '苏禾', ink: '#8c66b1', coat: '#ab86cd', skin: '#ffe1ca', hair: '#343045', edge: '#4b3f5e' },
]
function head(n) {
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
  <path d="M-24-10Q-21-30 2-28 23-26 24-5V7Q22 25 0 25-22 25-24 6Z" fill="${s}" stroke="${edge}" stroke-width="2"/>
  <path d="${hair}" fill="${h}" stroke="#2e333b" stroke-width="2" stroke-linejoin="round"/>
  <path d="M-15-24Q-7-30 6-28" fill="none" stroke="#fff" opacity=".17" stroke-width="4" stroke-linecap="round"/>
  <g fill="#253239"><ellipse cx="-8" cy="4" rx="2.55" ry="3.75"/><ellipse cx="12.5" cy="4" rx="2.55" ry="3.75"/></g>
  <path d="M-1 13q4 4 8-.5" stroke="#915247" stroke-width="2.2" stroke-linecap="round" fill="none"/>
  <g fill="#f39782" opacity=".55"><ellipse cx="-16" cy="11" rx="4.5" ry="2.4"/><ellipse cx="19" cy="10" rx="3.5" ry="2.3"/></g>
  ${n === 0 ? '<g fill="none" stroke="#34414a" stroke-width="2.5"><rect x="-18" y="-3" width="19" height="14" rx="5"/><rect x="4" y="-3" width="18" height="14" rx="5"/><path d="M1 1h4M-18 0l-5-3"/></g>' : ''}
  ${n === 1 ? '<path d="M13-24l6 7m-3-10 6 7" stroke="#f7c968" stroke-width="3.2" stroke-linecap="round"/>' : ''}
  ${n === 2 ? '<path d="M-27 2Q-32-35 1-35 31-33 28 2" stroke="#424e60" stroke-width="4" fill="none"/><g fill="#f3af56" stroke="#54443c" stroke-width="2"><rect x="-33" y="-5" width="10" height="18" rx="4"/><rect x="24" y="-5" width="9" height="18" rx="4"/></g>' : ''}
  ${n === 3 ? '<g fill="#e7b858"><circle cx="25" cy="12" r="3"/><circle cx="-25" cy="12" r="3"/></g>' : ''}</g>`
}
export function portrait(n, sz = 32) {
  return `<svg aria-hidden="true" width="${sz}" height="${sz}" viewBox="-42 -42 84 84">
    <circle r="40" fill="#fff" stroke="${team[n].ink}" stroke-width="4"/>
    <circle r="36" fill="${team[n].coat}" opacity=".17"/>
    <g transform="translate(0 -1) scale(.9)">${head(n)}</g>
    <path d="M-21 26Q-16 20-9 20Q0 25 9 20Q16 20 21 26Q0 42-21 26" fill="${team[n].ink}"/></svg>`
}
function torso(n, ride = false) {
  const { edge, coat, skin, ink } = team[n]
  return `<g stroke-linejoin="round" stroke="${edge}" stroke-width="2.6">
    <path d="M-12-47Q-23-46-24-30L-16-27-7-37M11-47Q22-46 25-34L18-29 8-37" fill="${coat}"/>
    <path d="M-13-44Q0-51 13-44L${n % 2 ? 18 : 15}-21H-17Z" fill="${coat}"/>
    <path d="M-15-22H15" fill="none" stroke="${ink}" stroke-width="4"/>
    ${
      n === 2
        ? '<path d="M-8-42V-34M6-42V-34" stroke="#ffedd8" fill="none"/>'
        : '<path d="M-10-45 0-32 10-45" stroke="#fefbf5" stroke-width="3.5" fill="#fefbf5"/><path d="M-5-44 0-36 5-44" fill="none"/><rect x="-3.5" y="-36" width="7" height="8" rx="1" fill="#fbf9f2" stroke-width="1.5"/>'
    }
    ${ride ? '' : `<circle cx="-21" cy="-27" r="5" fill="${skin}"/><circle cx="23" cy="-30" r="5" fill="${skin}"/>`}
    </g>`
}
function walking(n) {
  const bag =
    n === 0
      ? '<path d="M-26-22q2-9 8 0" stroke="#654d39" stroke-width="3" fill="none"/><rect x="-35" y="-22" width="23" height="16" rx="3" fill="#a27049" stroke="#604832" stroke-width="2.5"/><path d="M-33-16h19" stroke="#ffcc86" stroke-width="2"/>'
      : ''
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M-8-26-12-8M7-25 12-9" stroke="#354550" stroke-width="11"/>
    <path d="M-13-6h-5M10-6h9" stroke="#263746" stroke-width="9"/>
    <path d="M-20-3h10M8-3h13" stroke="white" stroke-width="2.5"/>
    ${torso(n)}${bag}<g transform="translate(0 -64)">${head(n)}</g>
  </g>`
}
function bicycle(n) {
  const t = team[n]
  return `<g stroke="#36495a" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M-36-35v-6h-14m5 0h17" stroke-width="5"/>
    <g stroke-width="5.3" fill="#f7fcfcbb"><circle cx="-35" cy="-20" r="19"/><circle cx="34" cy="-20" r="19"/></g>
    <path d="M-35-20 0-20 22-43H-14L-35-20M0-20-16-49H-25M34-20 20-54H13" stroke-width="5.5"/>
    <path d="M-35-20 0-20 22-43H-14L-35-20M0-20-16-49M34-20 21-51" stroke-width="3.8" stroke="${t.coat}"/>
    <path d="M-14-47 5-43 2-25" stroke-width="10"/>
    <path d="M-2-25h12" stroke="#425569" stroke-width="6"/>
    <g transform="translate(-9 -28) scale(.8)">
      <g stroke="none">${torso(n, true)}</g><path d="M10-40 20-32 32-32" stroke="${t.coat}" stroke-width="9"/>
      <circle cx="33" cy="-32" r="5" fill="${t.skin}" stroke-width="2"/>
      <g transform="translate(0 -63)">${head(n)}</g>
    </g></g>`
}
function auto(n) {
  const t = team[n]
  return `<g stroke-linejoin="round"><path d="M-59-33-49-47-28-50-16-69H21L38-45 62-38 66-13-56-14Z" stroke="#4b535b" stroke-width="3" fill="${t.coat}"/>
    <path d="M-35-43-15-68H20L37-43Z" fill="#d8ebef"/>
    <path d="M-35-44-15-66H-4V-44Z" fill="#658697"/>
    <g transform="translate(12 -58) scale(.68)">${head(n)}</g>
    <path d="M-57-41-6-42 33-42 61-36 66-15H-56Z" fill="${t.coat}" stroke="${t.edge}" stroke-width="2.5"/>
    <path d="M-58-18H64" stroke="${t.ink}" stroke-width="8"/>
    <path d="M-8-36h10M50-33h9" stroke="#fcf6d4" stroke-width="5" stroke-linecap="round"/>
    <g fill="#34414b" stroke="#233039" stroke-width="2"><circle cx="-34" cy="-13" r="12"/><circle cx="39" cy="-13" r="12"/></g>
    <g fill="#c6d0d4"><circle cx="-34" cy="-13" r="6"/><circle cx="39" cy="-13" r="6"/></g></g>`
}
export function actor(n, x, y, mode = 'walk', flip = false) {
  const t = team[n],
    moving = mode !== 'walk',
    w = mode === 'car' ? 60 : mode === 'bike' ? 48 : 33
  return `<g transform="translate(${x} ${y})">
    <ellipse rx="${w + 3}" ry="14" cy="2" fill="#3a4b4f" opacity=".24"/>
    <ellipse rx="${w}" ry="13" fill="${t.ink}" stroke="white" stroke-width="4"/>
    <g transform="scale(${flip ? -1 : 1} 1)">${moving ? (mode === 'car' ? auto(n) : bicycle(n)) : walking(n)}</g></g>`
}
