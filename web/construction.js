import { road } from './plan-data.js'
import { xy } from './town.js'
import { S } from './ui.js'

// The tools face the viewer while the dust follows the projected foundation.
// No render loop is needed when the camera is at rest.
const active = new Map()
export const constructionTime = () => 1280 / (S.motionSpeed || 1)

const artwork = `<svg viewBox="0 0 120 110" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">
  <g class="puffs" fill="#f9fdfd" stroke="#d4e3e5" stroke-width="1.2">
    <path d="M31 87a18 18 0 0 1-6-35 24 24 0 0 1 37-20 20 20 0 0 1 34 13 21 21 0 0 1-2 41 18 18 0 0 1-23 6 23 23 0 0 1-27-3z"/>
    <circle cx="21" cy="42" r="9"/><circle cx="99" cy="58" r="12"/><circle cx="53" cy="30" r="13"/>
    <path d="M21 78q13 17 25 6 10 14 24 3 14 8 26-4" stroke="#e0eaef" stroke-width="5"/>
  </g>
  <g class="sparks" stroke-width="3.7" stroke="#edaf31">
    <path d="M19 23l6 6M39 12l2 9M86 15l-3 8M103 31l-8 4"/>
    <circle cx="12" cy="63" r="2"/><circle cx="106" cy="77" r="2"/>
  </g>
  <g class="spanner" stroke="#345669" stroke-width="2.7">
    <path d="M43 47a14 14 0 0 1 9-23l-5 10 5 6 8-4 2-9a14 14 0 0 1-8 24L43 83a6 6 0 1 1-11-4Z" fill="#a6c9d8"/>
    <path d="M46 54l-7 20" stroke="#e6f3fa" stroke-width="3.6"/><circle cx="38" cy="80" r="1.7"/>
  </g>
  <g class="pliers" stroke="#405d6c" stroke-width="3">
    <path d="M75 27l-2 12 4 9-8 16-5 15M88 28l-3 13-8 7 6 14 3 16" stroke-width="8"/>
    <path d="M75 27l-2 12 4 9M88 28l-3 13-8 7" stroke="#b4ccd4" stroke-width="4"/>
    <path d="M71 59l-7 20M82 59l4 19" stroke="#e8813d" stroke-width="9"/>
    <circle cx="77" cy="48" r="6" fill="#ffb853"/><circle cx="77" cy="48" r="1" fill="#fff"/>
  </g>
</svg>`

function remove(id) {
  const site = active.get(id)
  if (!site) return
  clearTimeout(site.end)
  site.node.remove()
  active.delete(id)
}

export function clearConstruction() {
  for (const id of active.keys()) remove(id)
}

export function startConstruction(host, changes) {
  for (const { id, effect } of changes) {
    remove(id)
    if (effect !== 'built') continue
    const lot = road[id].plot
    const node = document.createElement('div')
    node.className = 'worksite'
    node.dataset.site = id
    node.setAttribute('aria-hidden', 'true')
    node.style.setProperty('--build-time', constructionTime() + 'ms')
    node.innerHTML = artwork
    host.append(node)
    const end = setTimeout(() => remove(id), constructionTime() + 100)
    active.set(id, { node, end, point: xy(lot.x, lot.y), big: lot.big })
  }
}

export function positionConstruction(project, scale, hidden) {
  for (const { node, point, big } of active.values()) {
    node.hidden = hidden
    const [x, y] = project(point, big ? 53 : 43)
    const width = Math.max(78, Math.min(232, scale * (big ? 210 : 148)))
    node.style.width = width + 'px'
    node.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`
  }
}
