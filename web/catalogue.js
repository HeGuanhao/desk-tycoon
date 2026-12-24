import { tiers, parcel } from './architecture.js'
import { team } from './people.js'
import { icon, button, ib } from './ui.js'

export function catalogue(owner = 0) {
  const ink = team[owner].ink
  const desc = {
    住宅: '街区内的小地，每多持有一宗同街区小地，租金增加 20%。',
    宾馆: '高租金型 · 停留租金提高 35%',
    公园: '稳定型 · 每期收入 150 × 等级',
    加油站: '通行型 · 路过收取 120 × 等级',
  }
  const rows = Object.entries(tiers)
    .map(([type, labels], r) => {
      const big = r > 0
      const view = r === 1 ? '266 -159 226 274' : big ? '260 -116 238 235' : '303 -104 152 185'
      return `<section class="model-row row-${r}">
      <div class="model-kind"><span>${big ? '大地　3 格' : '小地　1 格'}</span><h3>${type}</h3><p>${desc[type]}</p></div>
      <div class="model-levels" style="--count:${labels.length}">
        ${labels
          .map(
            (label, i) => `<div class="model-level">
        <svg viewBox="${view}" aria-label="${type} ${i + 1} 级">${parcel(type, i + 1, ink)}</svg>
        <div><span>${i + 1} 级</span>${label}</div></div>`,
          )
          .join('')}
      </div></section>`
    })
    .join('')
  return `<div class="gallery" role="dialog" aria-label="建筑等级对照" style="--ink-color:${ink}">
    <div class="catalogue-head">
      <h2>${icon('build', 24)}建筑等级对照</h2>
      <div class="owner-choice"><span>业主色</span>${team.map((t, i) => button('gallery:' + i, '', 'owner-sample ' + (i === owner ? 'selected-owner' : ''), `style="--c:${t.ink}" aria-label="业主色 ${i + 1}"`)).join('')}</div>
      ${ib('dismiss', 'close', '关闭', 21)}
    </div><div class="model-scroll"><div class="catalogue-grid">${rows}</div></div>
  </div>`
}
