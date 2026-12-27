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
import { colors } from './roles.js'
export { colors }
export const kindName = {
  road: '道路',
  detour: '反向',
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
export const buildingName = { house: '住宅', hotel: '宾馆', park: '公园', gas: '加油站', lab: '研究中心' }
export const roadNotes = {
  cash: '获得 8 万奖金',
  bag: '随机获得一件道具',
  pit: '地雷 · 停下才触发，包括放置者，住院 3 天',
  audit: '遇到稽查，入狱 3 天',
  ticket: '随机获得一注彩票',
  detour: '切换行进方向，保持至下次反向',
}
export const tabs = [
  ['ledger', '资产台账', 'grid'],
  ['map', '园区平面图', 'map'],
  ['stocks', '证券行情', 'chart'],
  ['logs', '经营流水', 'list'],
  ['report', '费用明细', 'file'],
  ['assets', '我的资产', 'wallet'],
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
import { readPreference, writePreference } from './preferences.js'
export const get = (key, fallback = '') => readPreference(key, fallback)
export const put = writePreference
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
  exampleGame: null,
  tab: 'ledger',
  side: true,
  mobileSide: false,
  name: get('name') || randomName(),
  role: /^[0-3]$/.test(get('role')) ? Number(get('role')) : 0,
  limit: 4,
  rounds: 120,
  mode: 'new',
  code: '',
  comment: '',
  sub: 'events',
  feedOpen: false,
  feedPlayer: -1,
  feedType: 'all',
  feedRound: 0,
  feedLimit: 60,
  selected: 'B4',
  pos: 4,
  zoom: 100,
  filter: 'all',
  ownerFilter: null,
  focusedStock: 0,
  grid: true,
  connected: true,
  rules: null,
  setup: null,
  originSites: [],
  aim: null,
  aimIndex: -1,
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
  followPiece: get('followPiece', '1') !== '0',
  motionSpeed: Number(get('motionSpeed', '1')),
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
    ? '无主待售'
    : p.level
      ? (buildingName[p.building] || (site.kind === 'large' ? '大地建筑' : '住宅')) + ' ' + p.level + ' 级'
      : site.price
        ? '待开发'
        : kindName[site.kind]
export function roadNote(hazard, g) {
  if (hazard !== 'bag' && hazard !== 'cash') return roadNotes[hazard]
  const interval = hazard === 'bag' ? 5 : 3
  const next = Math.ceil(g.round / interval) * interval + 1
  const label = hazard === 'bag' ? '礼盒' : '红包'
  return label + ' · ' + roadNotes[hazard] + (next <= g.rounds ? ' · 第 ' + next + ' 期刷新' : ' · 本局最后一批')
}
export const instructions = (i) => {
  const site = S.cat.sites[i],
    b = game().plots[i] ?? game().returnRoad?.[i]
  if (b?.hazard) return roadNote(b.hazard, game())
  if (b?.meeting) return '路障 · 拦停第一个经过的人，包括放置者，随即撤除'
  return site?.note || '单向回程'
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
    ? (p.status === 'jail' ? '园区监狱' : '中心医院') + ' · 剩 ' + p.wait + ' 天'
    : p.stay
      ? posName(p.pos) + ' · 住店剩 ' + p.stay.left + ' 天'
      : p.returnLeft
        ? posName(p.pos) + ' · 剩 ' + p.returnLeft + ' 格'
        : posName(p.pos)
}
export const isSmallScreen = () => matchMedia('(max-width:930px)').matches
export const host = () => S.room?.you === S.room?.host
export const roundChoices = [20, 30, 40, 45, 60, 80, 120, 150]
export const victoryLabel = (rules) =>
  rules?.wealthGoal ? '总资产先达 ' + num(rules.wealthGoal / 10000) + ' 万' : '期满按总资产排名'
export const achieved = (g) =>
  !!g.rules?.wealthGoal && !g.players[g.ranking[0]].out && g.players[g.ranking[0]].worth >= g.rules.wealthGoal
export const settingsLabels = [
  ['hospital', '医院', '急诊格、地雷和事件可住院 3 天'],
  ['jail', '监狱', '稽查岗和事件可入狱 3 天'],
  ['stocks', '股票市场', '常规 ±3%，消息最高 ±8%，总仓位限 15%'],
  ['lottery', '彩票', '到站购买，每 15 期开奖，关闭时改为补给点'],
  ['damage', '建筑攻防', '允许即时拆楼、降层与防拆盾'],
  ['streetEvents', '街区事件', '临时涨价，开启攻防时也会集体降级'],
  ['cityNews', '园区新闻', '固定每 7 期末，全员收到同一条随机新闻'],
  ['drawFirst', '每期抽先手', '第 2 期起随机换先手，优先选择其他可行动玩家，之后依座次轮流'],
]
export function setRules(r) {
  S.rules = { ...r }
  // Previewing the lobby with one of the optional markets switched off
  // must remove its sample holdings as well as its buttons and markers.
  if (!S.room?.game && S.exampleGame) {
    const base = S.exampleGame
    const players = base.players.map((p) => ({
      ...p,
      shares: r.stocks ? p.shares : p.shares.map(() => 0),
      tickets: r.lottery ? p.tickets : [],
      worth: r.stocks ? p.worth : p.cash + p.realty,
    }))
    S.demo = {
      ...base,
      players,
      rounds: S.room?.rounds || S.rounds,
      ranking: base.ranking.slice().sort((a, b) => players[b].worth - players[a].worth),
    }
  }
  S.cat.sites = S.originSites.map((s) =>
    (s.kind === 'hospital' && !r.hospital) || (s.kind === 'jail' && !r.jail)
      ? {
          ...s,
          kind: 'road',
          name: '园区支路 ' + String(s.anchor + 1).padStart(3, '0'),
          note: '普通路面，停留无需付费',
        }
      : !r.lottery && s.kind === 'lottery'
        ? { ...s, name: '后勤补给', kind: 'supply', note: '三件道具中免费领取一件' }
        : S.room?.game?.plots?.[s.anchor]?.basePrice
          ? { ...s, price: S.room.game.plots[s.anchor].basePrice, base: S.room.game.plots[s.anchor].basePrice / (s.kind === 'small' ? 10 : 4) }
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
