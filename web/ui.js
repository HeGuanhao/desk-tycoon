import { icon } from './icons.js'
export { icon }
export const $ = (s) => document.querySelector(s)
export const $$ = (s) => [...document.querySelectorAll(s)]
export const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (s) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[s],
  )
export const pad = (n) => String(n).padStart(2, '0')
export const num = (n) => Number(n).toLocaleString('en-US')
export const signed = (n) => (n > 0 ? '+' : '') + num(n)
export const nameMark = (s) => esc(Array.from(s || '访')[0])
export const colors = ['#138369', '#4879bd', '#cb7834', '#8c66b1']
export const kindName = {
  road: '道路',
  detour: '改道',
  large: '大地',
  small: '小地',
  pay: '发薪',
  event: '随机',
  shop: '商店',
  supply: '补给',
  hospital: '医院',
  jail: '监狱',
  lottery: '彩票',
}
export const buildingName = { house: '住宅', hotel: '宾馆', park: '公园', gas: '加油站' }
export const roadNotes = {
  cash: '获得 800 奖金',
  bag: '随机获得一件工具',
  pit: '施工意外，住院两期',
  audit: '遇到稽查，入狱两期',
  ticket: '随机获得一注彩票',
  detour: '接下来两次移动反向，再次踩中恢复正常',
}
export const tabs = [
  ['ledger', '资产台账', 'grid'],
  ['map', '园区平面图', 'map'],
  ['stocks', '证券行情', 'chart'],
  ['logs', '经营流水', 'list'],
  ['report', '费用明细', 'file'],
]
export const button = (action, label, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-a="${action}" ${attrs}>${label}</button>`
export const ib = (action, key, title, size = 17, cls = '', attrs = '') =>
  button(
    action,
    icon(key, size),
    'icon-button ' + cls,
    `title="${esc(title)}" aria-label="${esc(title)}" ${attrs}`,
  )
export const get = (key, fallback = '') => {
  try {
    return localStorage.getItem('gw.' + key) ?? fallback
  } catch {
    return fallback
  }
}
export const put = (key, v) => {
  try {
    localStorage.setItem('gw.' + key, v)
  } catch {}
}
export const randomName = () =>
  [
    '林小满',
    '陈一凡',
    '周若宁',
    '小许',
    '许思远',
    '苏禾',
    '林晓',
    '顾晨',
    '夏小雨',
    '李青',
    '梁知夏',
    '张沐',
  ][Math.floor(Math.random() * 12)]
export const S = {
  cat: null,
  links: [],
  linkStatus: 'ready',
  room: null,
  demo: null,
  tab: 'ledger',
  side: true,
  mobileSide: false,
  name: get('name') || randomName(),
  limit: 4,
  rounds: 40,
  mode: 'new',
  code: '',
  comment: '',
  sub: 'events',
  selected: 'B4',
  pos: 4,
  zoom: 100,
  filter: 'all',
  focusedStock: 0,
  grid: true,
  connected: true,
  rules: null,
  setup: null,
  originSites: [],
  modeTravel: 'walk',
  mapZoom: 100,
  sheetZoom: 100,
  autoHide: get('autoHide', '0') === '1',
  favorite: get('favorite') === '1',
  shortcut: get('shortcut', 'F8'),
  waitFrom: 0,
  formats: {},
  undo: [],
  redo: [],
  dialog: null,
  actionBusy: false,
  movement: get('movement', '1') !== '0',
  report: false,
  pending: false,
}
export function game() {
  return S.room?.game || S.demo
}
export function me() {
  return S.room?.game?.players[S.room.you]
}
export function mine() {
  const r = S.room
  return !!(
    r?.game &&
    r.game.current === r.you &&
    r.game.phase !== 'done' &&
    !r.paused &&
    !r.members[r.you].auto
  )
}
export function rollable() {
  return mine() && game().phase === 'roll'
}
export const at = (site, p) =>
  p.owner >= 0 && !p.level
    ? '空地'
    : p.building
      ? buildingName[p.building] + ' ' + p.level + ' 级'
      : site.price
        ? '待开发'
        : kindName[site.kind]
export const instructions = (i) => {
  const site = S.cat.sites[i],
    b = game().plots[i]
  return b.hazard ? roadNotes[b.hazard] : b.meeting ? '下一名路过的对手必须在此停下' : site.note
}
export function badge(p, i) {
  return `<span class="initial" style="--ink:${colors[i]}" title="${esc(p.name)}">${nameMark(p.name)}</span>`
}
export function toast(msg, delay = 2800) {
  if (S.report) return
  const t = $('#toast')
  clearTimeout(t.timer)
  t.hidden = false
  t.textContent = msg
  t.timer = setTimeout(() => {
    t.hidden = true
  }, delay)
}

export const posName = (i) => (i >= 125 ? '监狱回程' : i >= 120 ? '医院回程' : S.cat.sites[i]?.name || '')
export const posCode = (i) => (i >= 120 ? '支路' : String(i + 1).padStart(3, '0'))
export function locationName(p) {
  return p.wait
    ? p.status === 'jail'
      ? '园区监狱'
      : '中心医院'
    : p.returnLeft
      ? posName(p.pos) + ' · 剩 ' + p.returnLeft + ' 格'
      : posName(p.pos)
}
export const isSmallScreen = () => matchMedia('(max-width:930px)').matches
export const host = () => S.room?.you === S.room?.host
export const settingsLabels = [
  ['hospital', '医院', '施工和意外可能让人住院'],
  ['jail', '监狱', '稽查或违规事件可能导致入狱'],
  ['stocks', '股票市场', '开放四支股票及交易'],
  ['lottery', '彩票', '每四期开奖，关闭时改为补给点'],
  ['damage', '建筑攻防', '允许拆楼、降层、申诉与加固'],
  ['streetEvents', '街区事件', '临时涨价，开启攻防时也会集体降层'],
]
export function setRules(r) {
  S.rules = { ...r }
  S.cat.sites = S.originSites.map((s) =>
    !r.lottery && s.kind === 'lottery'
      ? { ...s, name: '后勤补给', kind: 'supply', note: '三件工具中免费领取一件' }
      : s,
  )
  if (!r.stocks && S.tab === 'stocks') S.tab = 'ledger'
}
export function visibleTabs() {
  return S.report
    ? [
        ['report', '费用明细', 'file'],
        ['summary', '部门汇总', 'chart'],
      ]
    : tabs.filter((t) => t[0] !== 'stocks' || S.rules.stocks)
}
export function elapsed(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000)),
    days = Math.floor(sec / 86400)
  return (
    (days ? days + '天 ' : '') +
    [Math.floor(sec / 3600) % 24, Math.floor(sec / 60) % 60, sec % 60].map(pad).join(':')
  )
}
export const waitLabel = () => elapsed(Date.now() - S.waitFrom)
export function canRemind(i) {
  const r = S.room,
    g = r?.game
  return !!(
    g &&
    g.current === i &&
    i !== r.you &&
    !r.paused &&
    g.phase !== 'done' &&
    !r.members[i]?.bot &&
    !r.members[i]?.auto
  )
}
export const netFee = (n) => '¥ ' + num(n)
export const dieText = (d) => (d?.length ? d.join(' + ') : '指定')
export function indicator() {
  const g = S.room?.game
  return mine() && !S.report ? (g.phase === 'roll' ? '待推进' : '待处理') : ''
}
