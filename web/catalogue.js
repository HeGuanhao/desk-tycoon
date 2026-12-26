import { tiers, parcel } from './architecture.js'
import { team } from './people.js'
import { icon, ib, esc, num, buildingName, get as setting } from './ui.js'
import { viewpoint } from './camera.js'
import { xy, withProjection, withLighting } from './town.js'

const kinds = Object.keys(tiers)
const details = {
  住宅: '同一街区每多一宗自己的小地，租金增加 20%。',
  宾馆: '转动转盘入住 1–3 天，按天支付房费，每天停一次行动。',
  公园: '建成即生效，落脚无效果。两侧最近住宅街每级加租 15%，每笔分成合计最多 2,000。',
  加油站: '停下转盘抽 1–6 点，油费和载具禁用天数均看点数。',
}
const footprint = (type) => (type === '住宅' ? '小地 · 1 格' : '大地 · 3 格')
const renderModel = (type, level, ink, id) =>
  withLighting(() => parcel(type, level, ink)).replaceAll('surface-', id + '-')
// Use the same rent rates as the room. The reference quote deliberately
// excludes street ownership, district modifiers and temporary exemptions.
export function tierRent(catalog, type, level, price) {
  if (type === '公园') return 0
  if (type === '宾馆') return catalog.hotelRates[level]
  if (type === '加油站') return catalog.fuelRates[level]
  return Math.round((Math.floor(price / 4) * catalog.rentRates[level]) / 100)
}
function overview(ink, solid) {
  return kinds
    .map((type, r) => {
      const labels = tiers[type]
      const view = r === 1 ? '266 -159 226 274' : r ? '260 -116 238 235' : '303 -104 152 185'
      return `<section class="model-row row-${r}">
     <div class="model-kind"><span>${footprint(type)}</span><h3>${type}</h3><p>${details[type]}</p></div>
     <div class="model-levels" style="--count:${labels.length}">${labels
       .map(
         (
           label,
           i,
         ) => `<button type="button" class="model-level" data-model="${r}-${i + 1}" aria-label="放大${type} ${i + 1}级 ${label}">
        ${solid ? '<canvas></canvas>' : `<svg viewBox="${view}" aria-hidden="true">${renderModel(type, i + 1, ink, `model-${r}-${i}`)}</svg>`}
        <span class="model-name"><span>${i + 1} 级</span>${label}</span></button>`,
       )
       .join('')}</div>
    </section>`
    })
    .join('')
}

// Centre at the selected parcel, independent of the main board's camera.
// All tiers share a scale per footprint so height comparisons stay accurate.
export function enlarged(type, level, ink, camera) {
  return withProjection(camera, () => {
    const [x, y] = xy(0, 0)
    const house = type === '住宅',
      hotel = type === '宾馆'
    const w = house ? 167 : 257,
      h = house ? 236 : hotel ? 324 : 241
    const bottom = house ? 59 + (5 - level) * 12 : hotel ? 92 + (3 - level) * 21 : 94
    const view = [x - w / 2, y - h + bottom, w, h].join(' ')
    return `<svg viewBox="${view}" role="img" aria-label="${type} ${level} 级 · ${tiers[type][level - 1]}">${renderModel(type, level, ink, 'viewer')}</svg>`
  })
}

function comparison(catalog, type, level, site) {
  const isSmall = type === '住宅'
  const example = site?.price && (site.kind === 'small') === isSmall ? site : null
  const price = example?.price || (isSmall ? 200000 : 300000)
  const data = tiers[type]
    .map((label, i) => {
      const n = i + 1
      return `<button type="button" data-tier="${n}" aria-pressed="${n === level}"><span>${n} 级</span>${label}<b>${type === '公园' ? '+' + n * catalog.parkRate + '%' : num(tierRent(catalog, type, n, price))}</b></button>`
    })
    .join('')
  return `<div class="viewer-caption"><h3>${tiers[type][level - 1]}</h3><span>${footprint(type)}</span></div>
 <p>${details[type]}</p>
 <div class="tier-head"><span>${example ? esc(example.name) : '示例'} · 地价 ${num(price)}</span><span>${type === '公园' ? '邻街加租' : type === '宾馆' ? '每日房费' : isSmall ? '基础租金' : '每点油费'}</span></div>
 <div class="tier-list">${data}</div>
 <div class="tier-extra">${type === '公园' ? '公园分成' : type === '加油站' ? '转到 6 点时油费' : isSmall ? '同街多持一宗加租' : '住满 3 天总房费'}<strong>${type === '公园' ? '加租部分的 10%' : isSmall ? '+20%' : num(tierRent(catalog, type, level, price) * (type === '加油站' ? 6 : 3))}</strong></div>
 <p class="viewer-note">${type === '公园' && example ? '影响 ' + catalog.neighbors[example.anchor].join('、') + '。' : isSmall ? '未计同街、热点、公园与临时减免。' : '仅落在对手的营业地块时结算。'}切换等级仅供预览。</p>`
}

let release
export function releaseCatalogue() {
  release?.()
  release = null
}
export function mountCatalogue(root, catalog, site, plot) {
  let owner = team[plot?.owner] ? plot.owner : 0
  let type = buildingName[plot?.building] || (site?.kind === 'large' ? '宾馆' : '住宅')
  let level = plot?.level || 1
  let kit,
    closed = false
  const home = () => (kit ? { turn: -28, tilt: 30 } : viewpoint(11, 0.87))
  let camera = home()
  root.innerHTML = `<div class="gallery" role="dialog" aria-modal="true" aria-label="建筑等级对照">
  <div class="catalogue-head">
   <h2>${icon('build', 24)}建筑等级对照</h2>
   <button type="button" class="viewer-back" hidden>${icon('left', 16)}全部等级</button>
   <span class="catalogue-hint">选择建筑，放大查看各级租金</span>
   <div class="owner-choice"><span>业主色</span>${team.map((t, i) => `<button type="button" class="owner-sample" data-owner="${i}" style="--c:${t.ink}" aria-label="业主色 ${i + 1}"></button>`).join('')}</div>
   ${ib('dismiss', 'close', '关闭', 21)}
  </div>
  <div class="model-scroll"><div class="catalogue-grid"></div></div>
  <div class="model-viewer" hidden><div class="viewer-layout">
    <section class="viewer-drawing">
      <div class="viewer-tools"><span>${icon('cycle', 16)} 拖动旋转 · 上下调整俯角</span><button type="button" data-home>${icon('focus', 16)}复位</button></div>
      <div class="viewer-stage" tabindex="0" aria-label="旋转建筑模型，方向键调整，按 0 复位"></div>
    </section>
    <div class="viewer-side"><div class="viewer-kinds">${kinds.map((name, i) => `<button type="button" data-kind="${i}">${name}</button>`).join('')}</div><div class="viewer-info"></div></div>
  </div></div>
 </div>`
  const get = (sel) => root.querySelector(sel)
  const gallery = get('.gallery'),
    back = get('.viewer-back'),
    grid = get('.catalogue-grid')
  const viewer = get('.model-viewer'),
    overviewPane = get('.model-scroll'),
    stage = get('.viewer-stage')
  let painting = 0,
    drag,
    gridOwner,
    last
  function paint() {
    painting = 0
    if (viewer.hidden || !stage.isConnected) return
    if (kit) {
      kit.draw(stage, type, level, owner, camera)
      return
    }
    stage.innerHTML = enlarged(type, level, team[owner].ink, camera)
  }
  function move(turn, tilt) {
    camera = kit
      ? { turn: (((turn % 360) + 540) % 360) - 180, tilt: Math.max(7, Math.min(89.5, tilt)) }
      : viewpoint(turn, tilt)
    if (!painting) painting = requestAnimationFrame(paint)
  }
  function refresh(detail) {
    const ink = team[owner].ink
    gallery.style.setProperty('--ink-color', ink)
    gallery
      .querySelectorAll('[data-owner]')
      .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.owner === owner))
    viewer.hidden = back.hidden = !detail
    overviewPane.hidden = get('.catalogue-hint').hidden = detail
    if (!detail) {
      if (gridOwner !== owner) {
        grid.innerHTML = overview(ink, !!kit)
        kit?.sheets(grid, kinds, owner)
        gridOwner = owner
      }
      return
    }
    gallery
      .querySelectorAll('[data-kind]')
      .forEach((b) => b.setAttribute('aria-pressed', kinds[+b.dataset.kind] === type))
    get('.viewer-info').innerHTML = comparison(catalog, type, level, site)
    if (painting) cancelAnimationFrame(painting)
    paint()
  }
  gallery.onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const d = b.dataset
    if ('model' in d) {
      last = d.model
      const [r, n] = last.split('-').map(Number)
      type = kinds[r]
      level = n
      refresh(true)
      back.focus({ preventScroll: true })
    } else if (b === back) {
      refresh(false)
      get(`[data-model="${last || '0-1'}"]`)?.focus({ preventScroll: true })
    } else if ('owner' in d) {
      owner = +d.owner
      refresh(!viewer.hidden)
    } else if ('kind' in d) {
      type = kinds[+d.kind]
      level = Math.min(level, tiers[type].length)
      refresh(true)
    } else if ('tier' in d) {
      level = +d.tier
      refresh(true)
      get(`[data-tier="${level}"]`).focus({ preventScroll: true })
    } else if ('home' in d) move(home().turn, home().tilt)
  }
  stage.onkeydown = (e) => {
    if (e.key === '0') move(home().turn, home().tilt)
    else if (e.key === 'ArrowLeft') move(camera.turn - (kit ? 12 : 3), camera.tilt)
    else if (e.key === 'ArrowRight') move(camera.turn + (kit ? 12 : 3), camera.tilt)
    else if (e.key === 'ArrowUp') move(camera.turn, camera.tilt + (kit ? 5 : -0.05))
    else if (e.key === 'ArrowDown') move(camera.turn, camera.tilt - (kit ? 5 : -0.05))
    else return
    e.preventDefault()
  }
  stage.onpointerdown = (e) => {
    if (drag || e.button !== 0) return
    stage.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  stage.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    move(
      camera.turn + (e.clientX - drag.x) * (kit ? -0.61 : 0.14),
      camera.tilt + (e.clientY - drag.y) * (kit ? -0.319 : 0.0026),
    )
    drag.x = e.clientX
    drag.y = e.clientY
  }
  stage.onlostpointercapture = () => {
    drag = null
  }
  const resize = new ResizeObserver(() => {
    if (kit && !viewer.hidden && !painting) painting = requestAnimationFrame(paint)
  })
  resize.observe(stage)
  release = () => {
    closed = true
    resize.disconnect()
    if (painting) cancelAnimationFrame(painting)
    kit?.dispose()
  }
  function switchKit(next) {
    if (closed || !stage.isConnected) return
    kit?.dispose()
    kit = next
    camera = home()
    gridOwner = null
    gallery.classList.toggle('solid-gallery', !!kit)
    refresh(!viewer.hidden)
  }
  refresh(!!site?.price)
  if (setting('depth', '1') !== '0')
    import('./specimens.js')
      .then(({ specimens }) => {
        if (closed || !stage.isConnected) return
        const visual = specimens(() => switchKit(null))
        if (visual) switchKit(visual)
      })
      .catch(() => switchKit(null))
}
