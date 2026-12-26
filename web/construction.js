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

const impact = (tool) => `<svg viewBox="0 0 120 110" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
  ${tool}
  <g class="scatter" stroke="#d38f41" stroke-width="3">
    <path d="m41 57-20-15m9 23-15-4m54-4 18-12m-2 23 19-6m-44-23 4-13"/>
    <path d="m20 48 7-7 6 5-7 8zM86 41l12 5-3 7-12-5zM38 28l7-3 3 8-7 3z" fill="#db8255" stroke="#fff7dc" stroke-width="1.6"/>
  </g>
  <g class="collapse-dust" fill="#f9efda" stroke="#d6c7aa" stroke-width="1.5">
    <path d="M22 89a12 12 0 0 1-1-24 15 15 0 0 1 22-13 22 22 0 0 1 37-2 18 18 0 0 1 21 17 11 11 0 0 1-1 22c-22 4-53 5-78 0Z"/>
    <path d="M29 76q7-13 19-4 8-16 23-4 11-5 14 6" stroke="#fffef6" stroke-width="5"/>
    <circle cx="17" cy="52" r="5"/><circle cx="95" cy="43" r="6"/><circle cx="55" cy="28" r="4"/>
  </g>
</svg>`

const demolition = impact(`
  <g class="sledge">
    <path d="M95 25 58 47" stroke="#624531" stroke-width="9"/>
    <path d="M95 25 58 47" stroke="#eda746" stroke-width="6"/>
    <path d="M96 24 86 30" stroke="#754637" stroke-width="8"/>
    <path d="m39 33 19-11 20 35-20 11Z" fill="#506778" stroke="#263c4c" stroke-width="2"/>
    <path d="m43 35 13-8 5 9-13 8Z" fill="#a7c4d4"/>
    <path d="m54 61 20-12 5 9-20 12Z" fill="#859ea8" stroke="#2c4858" stroke-width="2"/>
    <path d="m53 52 2-10 8 5 2-10" stroke="#ffcb72" stroke-width="3"/>
  </g>`)

const downgrade = impact(`
  <g class="falling-floor" stroke="#fff1da" stroke-width="2.5">
    <path d="M51 9h18v18h13L60 48 38 27h13Z" fill="#d96c36"/>
  </g>`)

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
  for (const { id, effect, before, level } of changes) {
    remove(id)
    if (effect === 'transferred') continue
    const lot = road[id].plot
    const node = document.createElement('div')
    node.className = 'worksite ' + effect
    node.dataset.site = id
    node.setAttribute('aria-hidden', 'true')
    node.style.setProperty('--build-time', constructionTime() + 'ms')
    node.innerHTML = effect === 'demolished' ? demolition : effect === 'damaged' ? downgrade : artwork
    if (effect === 'damaged') {
      const label = document.createElement('b')
      label.textContent = before + ' → ' + level + ' 级'
      node.append(label)
    }
    host.append(node)
    const end = setTimeout(() => remove(id), constructionTime() + 100)
    active.set(id, { node, end, point: xy(lot.x, lot.y), big: lot.big, multiple: changes.length > 1 })
  }
}

export function positionConstruction(project, scale, hidden) {
  for (const { node, point, big, multiple } of active.values()) {
    node.hidden = hidden
    const [x, y] = project(point, big ? 53 : 43)
    const width = Math.max(78, Math.min(232, scale * (big ? 210 : 148)))
    node.classList.toggle('compact-impact', multiple && width < 103)
    node.style.width = width + 'px'
    node.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`
  }
}
