import { $, S, colors, esc, icon, posName } from './ui.js'

const stops = {
  pay: '发薪',
  event: '随机事件',
  lottery: '彩票站',
  hospital: '急诊入口',
  jail: '稽查岗',
  shop: '道具商店',
  supply: '免费补给',
  detour: '方向改变',
}
const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
export function diceLine(values) {
  return values
    .map(
      (n) => `<svg viewBox="0 0 22 22" width="20" height="20" role="img" aria-label="${n} 点">
    <rect x="1" y="1" width="20" height="20" rx="5" fill="#f5f8f7" stroke="#b2c9c1"/>
    ${pips[n].map((i) => `<circle cx="${6 + 5 * (i % 3)}" cy="${6 + 5 * Math.floor(i / 3)}" r="1.85" fill="${n === 1 ? '#b15a47' : '#34564b'}"/>`).join('')}
    </svg>`,
    )
    .join('')
}
let timer
function hideLater(el) {
  clearTimeout(timer)
  timer = setTimeout(() => {
    el.hidden = true
  }, 3600)
}
export function startNotice(g, m, ride, replay = false) {
  const el = $('#move-notice'),
    player = g.players[m.who]
  if (!el) return () => {}
  clearTimeout(timer)
  const label = ride === 'car' ? '汽车' : ride === 'bike' ? '自行车' : '步行'
  const values = m.dice || []
  const planned = values.reduce((sum, n) => sum + n, 0) || m.path.length
  const prefix =
    (replay ? '<span>回看</span>' : '') +
    `<i style="background:${colors[m.who]}"></i><b>${esc(player.name)}</b>`
  el.hidden = false
  el.innerHTML =
    prefix +
    `<span>${m.steps < 0 ? '反向 · ' : ''}${values.length ? label : '指定步数'}</span>${diceLine(values)}<strong>0 / ${planned} 格</strong>`
  const count = el.querySelector('strong')
  let step = 0
  return (value) => {
    const k = Math.min(m.path.length, Math.round(value))
    if (k === step) return
    step = k
    count.textContent = step + ' / ' + planned + ' 格'
  }
}
export function salaryStep(m) {
  // Old saves only paid for forward travel. A new move carries the amount
  // actually credited, including a reverse crossing or an early stop.
  return m?.path && (m.salary > 0 || m.steps > 0) ? m.path.indexOf(0) + 1 : 0
}
export function salaryMessage(m) {
  if (!salaryStep(m)) return ''
  const action = m.to === 0 ? '停在' : m.steps < 0 ? '反向经过' : '正向经过'
  const pay = m.salary > 0 ? ' +' + m.salary / 10000 + ' 万' : '已发薪'
  return action + '财务中心' + pay + (m.steps > 0 ? ' · 道具点 +2' : '')
}
export function landingText(p, m, kind, name) {
  const path = m.path || []
  const total = (m.dice || []).reduce((sum, value) => sum + value, 0)
  const notes = []
  if (salaryStep(m)) notes.push(salaryMessage(m))
  if (m.blocked || total > path.length) notes.push('路障截停后已撤除 · 实走 ' + path.length + ' 格')
  const outcome = m.outcome || ''
  if (m.trap?.card === 'pit' && !outcome.includes('地雷已消耗')) notes.push('地雷已消耗')
  if (outcome) notes.push(outcome.startsWith(p.name + ' · ') ? outcome.slice(p.name.length + 3) : outcome)
  else if (p.pos !== m.to) notes.push(p.status === 'jail' ? '被送入监狱' : '被送往医院')
  else if (m.to >= 120) notes.push('距主路 ' + p.returnLeft + ' 步')
  else if (kind === 'pay' && !notes.length) notes.push('到达财务中心')
  return notes.join(' · ') || stops[kind] || '到达 ' + name
}
export function finishNotice(g, m) {
  const el = $('#move-notice')
  if (!el || document.hidden || S.report || !S.movement || g.serial !== m.serial) {
    if (el) el.hidden = true
    return
  }
  el.hidden = false
  const p = g.players[m.who]
  const kind = S.cat.sites[m.to]?.kind
  const message = landingText(p, m, kind, posName(m.to))
  el.innerHTML = `<i style="background:${colors[m.who]}"></i><b>${esc(p.name)}</b>${icon(kind === 'event' ? 'star' : 'pin', 15)}<span>${esc(message)}</span>`
  hideLater(el)
}
export function clearNotice() {
  clearTimeout(timer)
  const el = $('#move-notice')
  if (el) el.hidden = true
}
