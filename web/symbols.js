import { roleFor } from './roles.js'
import { parcel, tiers } from './architecture.js'
import { streetIcon } from './avenues.js'
import { team } from './people.js'
import { buildingName } from './ui.js'

export const displayLevel = (b) =>
  b.level ? tiers[buildingName[b.building]]?.[b.level - 1] || buildingName[b.building] || '建筑' : '无主待售'
const glyphs = {
  pay: 'pay',
  hospital: 'hospital',
  jail: 'jail',
  shop: 'shop',
  event: 'chance',
  detour: 'turn',
  lottery: 'lottery',
  supply: 'gift',
}
const cache = new Map()
export function miniature(kind, b = {}, i = 0) {
  if (!['small', 'large'].includes(kind))
    return glyphs[kind]
      ? `<svg class="model small-glyph" viewBox="-39 -39 78 78">${streetIcon(glyphs[kind])}</svg>`
      : '<svg class="model" viewBox="0 0 44 44"><path d="M9 31 16 13h20l-7 18Z" fill="#c9d5d6"/><path d="M22 28l4-12" stroke="white" stroke-dasharray="4 3" stroke-width="2"/></svg>'
  const key = [kind, b.building, b.level, roleFor(b.owner)].join('/')
  if (cache.has(key)) return cache.get(key)
  const size =
    kind === 'large'
      ? b.level === 3 && (b.building === 'hotel' || b.building === 'lab')
        ? '256 -161 246 275'
        : '260 -113 238 226'
      : b.level > 3
        ? '300 -105 158 185'
        : '312 -56 134 138'
  const face = parcel(
    buildingName[b.building] || '',
    b.level || 0,
    team[roleFor(b.owner)]?.ink || '#93a59a',
    kind === 'large',
  )
  const html = `<svg class="model" aria-hidden="true" viewBox="${size}">${face}</svg>`
  cache.set(key, html)
  return html
}
// The ledger uses one local image per building style, level and owner. Only
// the map needs interactive SVG geometry. The bounded cache lasts one page.
const images = new Map()
export function thumbnail(kind, b) {
  const key = [kind, b.building, b.level, roleFor(b.owner)].join('/')
  if (!images.has(key)) {
    const svg = miniature(kind, b).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    const source = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const cls = glyphs[kind] ? 'model small-glyph' : 'model'
    images.set(
      key,
      `<img class="${cls}" alt="" src="${source}" decoding="async" loading="lazy" draggable="false">`,
    )
  }
  return images.get(key)
}
