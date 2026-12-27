// The map coordinates and example layout are local. Server sites define the rules.
import { homeRent } from './tariffs.js'
import { xy } from './town.js'
import { branches } from './facilities.js'
export const turns = [
  [1, 5],
  [6, 5],
  [6, 1],
  [26, 1],
  [26, 6],
  [13, 6],
  [13, 12],
  [26, 12],
  [26, 17],
  [10, 17],
  [10, 11],
  [5, 11],
  [5, 17],
  [1, 17],
]
export const road = []
for (let j = 0; j < turns.length; j++) {
  const [x, y] = turns[j],
    [a, b] = turns[(j + 1) % turns.length]
  const n = Math.abs(a - x) + Math.abs(b - y)
  for (let i = 0; i < n; i++) {
    const sx = (a - x) / n,
      sy = (b - y) / n
    const pos = [x + i * sx, y + i * sy]
    road.push({ id: road.length, pos, screen: xy(...pos), sx, sy, corner: i === 0 })
  }
}
export const large = [
  [9, 1, 1, 0, 1, '宾馆', '梧桐广场'],
  [29, -1, 1, 1, 2, '公园', '云杉公园'],
  [34, -1, -1, 2, 1, '加油站', '金桥东站'],
  [47, 1, 1, 3, 3, '研究中心', '科创中心'],
  [66, -1, 1, 0, 1, '加油站', '湖畔驿站'],
  [87, 1, -1, 2, 2, '公园', '晴空广场'],
  [93, -1, 1, 1, 2, '加油站', '向阳西站'],
  [108, 1, -1, -1, 0, '待开发', '南园广场'],
].map(([id, a, b, owner, level, type, name]) => {
  const [x, y] = road[id].pos
  // Every large foundation touches the inside of its three-stop bend.
  const p = {
    id,
    x: x + a * 1.42,
    y: y + b * 1.42,
    owner,
    level,
    type,
    name,
    big: true,
  }
  for (let i = id - 1; i <= id + 1; i++) road[i].plot = p
  return p
})

// A row owns one lot per stop. Values describe example owners and elevations.
export const streets = [
  ['青禾路', 1, [0, 1], [0, 0, 1, -1], [1, 2, 1, 0], [3.5, 7.05]],
  ['梧桐里', 12, [0, 1], [0, 0, 0, 1, -1, 2], [1, 2, 2, 1, 0, 2], [11.5, 3.04]],
  ['云杉街', 19, [0, 1], [1, -1, 2, 2, 3, 3, 1], [2, 0, 1, 2, 1, 2, 1], [19, 3.05]],
  ['金桥路', 37, [0, -1], [2, 1, 1, 1, -1], [1, 2, 3, 1, 0], [21, 3.61]],
  ['新城街', 43, [0, -1], [0, -1, 3], [2, 0, 1], [16, 3.69]],
  ['科技路', 49, [-1, 0], [0, 1, 2], [2, 1, 1], [11.24, 9.03]],
  ['海棠街', 54, [0, -1], [0, 0, 0, 2, 2], [1, 2, 3, 4, 5], [15.84, 9.53]],
  ['湖心路', 60, [0, -1], [3, 3, -1, 0], [1, 3, 0, 2], [21.65, 9.5]],
  ['滨河街', 73, [0, -1], [0, 0, 3, 2, 3], [1, 2, 1, 1, 3], [22.2, 14.47]],
  ['星云路', 79, [0, -1], [3, 1, 0, 0, -1, 1], [2, 1, 3, 1, 0, 1], [15.75, 14.51]],
  ['向阳路', 95, [0, -1], [1, 0, 1], [2, 1, 2], [7, 8.89]],
  ['榆树巷', 99, [1, 0], [2, -1, 3, 3], [2, 0, 2, 1], [6.92, 14.02]],
  ['南园路', 110, [-1, 0], [1, 1, 2, -1, 0], [2, 1, 2, 0, 2], [2.18, 12.94]],
  ['春和里', 116, [1, 0], [3, 2, 0], [1, 2, 1], [3.12, 8.55]],
].map(([name, from, offset, owners, levels, label]) => {
  const lots = owners.map((owner, k) => {
    const id = from + k,
      [x, y] = road[id].pos
    // The first and last streets meet at a right angle. Keep their lots
    // on the cell centres so the two foundations share a gap at the bend.
    const setback = from === 1 || from === 116 || from === 110 ? 1 : 1.09
    const p = {
      id,
      street: name,
      name: name + ' ' + (k + 1) + ' 号',
      owner,
      level: levels[k],
      type: owner < 0 ? '待开发' : '住宅',
      big: false,
      x: x + offset[0] * setback,
      y: y + offset[1] * setback,
    }
    if (road[id].plot) throw Error('Duplicate stop ' + id)
    road[id].plot = p
    return p
  })
  return { name, from, label, vertical: !!offset[0], lots }
})
export const sites = [...large, ...streets.flatMap((s) => s.lots)]

export const lanes = branches.flatMap((branch, i) =>
  branch.steps.slice(0, 4).map((pos, k) => ({ id: 121 + i * 5 + k, pos })),
)
export const roadCells = [...road, ...lanes]
// A movable piece can share a square with a permanent facility.
export const marks = {}
export const tileMarks = {}
export const symbolName = {
  pay: '发薪',
  hospital: '急诊入口',
  jail: '稽查岗',
  chance: '随机',
  lottery: '彩票',
  shop: '商店',
  gift: '礼盒',
  supply: '补给',
  turn: '反向',
  pit: '地雷',
  audit: '稽查',
  cash: '红包',
  meeting: '路障',
  ticket: '赠票',
}

// Only used on the opening sheet. Live matches get all balances and ownership
// from the server. This demonstration never issues orders or joins a room.
export function example(c) {
  const plots = c.sites.map((s) => ({
    owner: -1,
    level: 0,
    building: '',
    value: 0,
    asking: s.price,
    upgradeCost: Math.floor(s.price * (s.kind === 'large' ? 0.7 : 0.6)),
    rent: s.base,
    hazard: '',
    bonus: 0,
  }))
  const order = ['林晓', '周宁', '陈一凡', '苏禾']
  const players = order.map((name, i) => ({
    name,
    pos: [14, 39, 61, 113][i],
    cash: [865000, 725000, 919000, 680000][i],
    worth: 0,
    realty: 0,
    cards: [4, 3, 2, 4][i],
    points: [5, 9, 7, 6][i],
    tickets: [[8, 36], [15, 63, 97], [19], [50, 79]][i],
    shares: [
      [30, 20, 0, 0],
      [0, 10, 0, 50],
      [0, 0, 60, 0],
      [0, 20, 10, 0],
    ][i],
    count: 0,
    detour: 0,
    rentEarned: 0,
  }))
  const dict = { 住宅: 'house', 宾馆: 'hotel', 公园: 'park', 加油站: 'gas', 研究中心: 'lab' }
  for (const site of sites) {
    const { owner, level, id, type } = site
    if (owner < 0) continue
    const s = c.sites[id],
      player = players[owner]
    const value = level ? s.price + (level - 1) * plots[id].upgradeCost : s.price / 2
    const bonus = s.street
      ? 20 * (sites.filter((q) => q.street === s.street && q.owner === owner).length - 1)
      : 0
    const parkBonus = s.street
      ? sites
          .filter((q) => q.type === '公园' && q.level && c.neighbors?.[q.id]?.includes(s.street))
          .reduce((n, q) => n + q.level * c.parkRate, 0)
      : 0
    const rent =
      type === '宾馆'
        ? c.hotelRates[level]
        : type === '公园' || type === '研究中心'
          ? 0
          : type === '加油站'
            ? c.fuelRates[level]
            : homeRent(c, s.price, level, bonus + parkBonus)
    Object.assign(plots[id], {
      owner,
      level,
      building: dict[type],
      value,
      invested: value,
      rent,
      bonus,
      parkBonus,
    })
    player.realty += value
    player.count++
  }
  for (const p of players)
    p.worth = p.cash + p.realty + p.shares.reduce((v, n, i) => v + n * c.history[i].at(-1), 0)
  for (const [i, s] of c.sites.entries()) {
    if (s.anchor !== i) plots[i] = plots[s.anchor]
    if (road[i].plot?.id !== s.anchor && s.price > 0) throw new Error('地块编号不一致 ' + i)
  }
  for (const i of [22, 40, 55, 75, 102, 112]) plots[i].hazard = 'bag'
  for (const i of [3, 77]) plots[i].hazard = 'cash'
  return {
    round: 7,
    rounds: 40,
    current: 0,
    players,
    plots,
    history: c.history,
    prices: c.history.map((a) => a.at(-1)),
    phase: 'roll',
    guarantee: c.jackpotBase,
    stakes: 13 * c.ticketPrice,
    pot: c.jackpotBase + 13 * c.ticketPrice,
    ranking: [0, 1, 2, 3].sort((a, b) => players[b].worth - players[a].worth),
    log: [
      { round: 6, who: 2, text: '正向经过财务中心，领取薪资及 2 道具点', delta: 80000 },
      { round: 6, who: 3, text: '购入滨河街 3 号，建成住宅', delta: -220000 },
      { round: 6, who: 1, text: '买入汇金商业 10 股', delta: -12000 },
      { round: 7, who: -1, text: '园区路况已更新', delta: 0 },
      { round: 7, who: 0, text: '梧桐里 3 号升至 2 级', delta: -50000 },
    ],
  }
}

const labels = { house: '住宅', hotel: '宾馆', park: '公园', gas: '加油站', lab: '研究中心' }
export function updatePlan(g, c) {
  const lots = [],
    fresh = [],
    tiles = new Set()
  let icons = false
  for (const p of sites) {
    const b = g.plots[p.id]
    const owner = b.level ? b.owner : -1
    const holder = (g.players[owner]?.name || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
    const type = b.level ? labels[b.building] || (p.big ? '大地建筑' : '住宅') : '待开发'
    if (p.owner !== owner || p.holder !== holder || p.type !== type || p.level !== b.level) {
      lots.push(p)
      // Each stop carries the owner's colour and one dash per building level.
      if (p.owner !== owner || p.level !== b.level) {
        const span = p.big ? 1 : 0
        for (let i = p.id - span; i <= p.id + span; i++) tiles.add(i)
      }
    }
    p.owner = owner
    p.holder = holder
    p.type = type
    p.level = b.level
    p.due = b.due
  }
  const fixed = {
    event: 'chance',
    hospital: 'hospital',
    jail: 'jail',
    shop: 'shop',
    lottery: 'lottery',
    detour: 'turn',
    pay: 'pay',
    supply: 'supply',
  }
  const drop = { bag: 'gift', cash: 'cash', ticket: 'ticket', pit: 'pit', audit: 'audit', detour: 'turn' }
  for (const p of roadCells) {
    const b = g.plots[p.id] ?? g.returnRoad?.[p.id]
    const item = b?.meeting ? 'meeting' : drop[b?.hazard]
    const base = fixed[c.sites[p.id]?.kind]
    const next = item || base
    const surface = ['cash', 'gift', 'pit', 'meeting'].includes(item) ? base : next
    if (next !== marks[p.id] || surface !== tileMarks[p.id]) {
      tileMarks[p.id] = surface
      if (next === 'gift' || next === 'cash') fresh.push(p.id)
      tiles.add(p.id)
      icons = true
      marks[p.id] = next
    }
  }
  return { lots, tiles, icons, fresh }
}

export function coordinates(id) {
  if (id < 120) return road[id].screen
  const { center, steps } = branches[id < 125 ? 0 : 1]
  const n = id % 5
  return xy(...(n ? steps[n - 1] : center))
}
// Minimap portraits need separation even on adjacent road cells. Keep the
// real location for click-to-focus and draw a leader when an icon is moved.
export function miniPlayers(positions) {
  const taken = []
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
  positions.forEach((pos, id) => {
    if (pos < 0) return
    const [x, y] = coordinates(pos)
    let cx = clamp(x, 45, 2410),
      cy = clamp(y, 75, 1415)
    const free = (a, b) => !taken.some((q) => Math.hypot(q.cx - a, q.cy - b) < 220)
    if (!free(cx, cy)) {
      outer: for (let radius = 112; radius < 900; radius += 56) {
        for (let n = 0; n < 16; n++) {
          const a = clamp(x + Math.cos((n * Math.PI) / 8) * radius, 45, 2410)
          const b = clamp(y + Math.sin((n * Math.PI) / 8) * radius, 75, 1415)
          if (free(a, b)) {
            cx = a
            cy = b
            break outer
          }
        }
      }
    }
    taken.push({ id, pos, cx, cy, x, y })
  })
  return taken
}
export function nextStop(pos, dir) {
  if (pos === 124) return 25
  if (pos === 129) return 104
  return pos > 119 ? pos + 1 : (pos + dir + 120) % 120
}
