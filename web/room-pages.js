import { S, button, colors, esc, host, icon, mine, netFee, rollable } from './ui.js'
import { portrait, rolePortrait, team } from './people.js'
import { invitationBlock } from './invite.js'
import { playbackSpeeds } from './camera.js'
import { itemSummary, itemSymbol, storeCards } from './commerce.js'
import { aimChoices, landingCardReady, movementCard } from './targeting.js'

const close = () => button('dismiss', '关闭', 'outline')
const footer = (html) => `<div class="dialog-end">${html}</div>`

// Always use the local inventory for actions. Other seats are read-only snapshots.
function inventory(i) {
  const r = S.room
  return (i === r.you ? r.hand : r.bags?.[i]) || []
}

function seat(i) {
  const r = S.room,
    g = r.game,
    m = r.members[i]
  if (!m)
    return `<div class="room-seat empty"><i>${icon('plus', 18)}</i>
    <div><b>空位 ${i + 1}</b><small>开局时人机补位</small></div></div>`
  const p = g?.players[i],
    current = g?.current === i && g.phase !== 'done'
  const role = [
    i === r.host ? '房主' : m.bot ? '人机' : '成员',
    i === r.you ? '我' : '',
    m.auto && !m.bot ? '托管中' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const state = p?.out
    ? '已破产'
    : current
      ? r.paused
        ? '暂停中'
        : '当前回合'
      : m.bot
        ? '自动'
        : m.online
          ? '在线'
          : '离线'
  const label = `${rolePortrait(m.role ?? i, 39)}<span><b>${esc(m.name)}</b><small>${role}</small></span><em>${state}</em>`
  const intro = p
    ? button('person:' + i, label, 'seat-intro', `aria-label="查看${esc(m.name)}的资产"`)
    : `<div class="seat-intro">${label}</div>`
  return `<div class="room-seat ${current ? 'current' : ''} ${!m.bot && !m.online ? 'offline' : ''}" style="--seat:${team[m.role ?? i].ink}">
    ${intro}${
      p
        ? `<div class="seat-summary"><span>现金 <b>${netFee(p.cash)}</b></span>
    ${button('hand:' + i, icon('case', 14) + ' 道具 ' + inventory(i).length + icon('right', 13), 'seat-items', `aria-label="查看${esc(m.name)}的道具"`)}</div>`
        : ''
    }
    </div>`
}

function roomPace(r) {
  const rate = r.botSpeed || 100
  const controls = playbackSpeeds
    .map((s) =>
      button(
        'botSpeed:' + s * 100,
        s + '×',
        '',
        `aria-pressed="${rate === s * 100}" ${host() ? '' : 'disabled'}`,
      ),
    )
    .join('')
  return `<section class="room-pace"><div><b>人机行动速度</b><small>${host() ? '同步全房间，真人回合不限时' : '房主可调整，真人回合不限时'}</small></div>
    <div role="group" aria-label="人机行动速度">${controls}</div></section>`
}

export function roomPage() {
  const r = S.room
  if (!r) return ['房间明细', '请先创建或加入房间。']
  const g = r.game,
    done = g?.phase === 'done',
    vacant = r.limit - r.members.length
  const phase = !g ? '等待开局' : done ? '已结算' : r.paused ? '已暂停' : '进行中'
  const start =
    host() && !g ? button('start', vacant ? '开始 · 补齐 ' + vacant + ' 位人机' : '开始经营', 'primary') : ''
  const pause = host() && g && !done ? button('pause', r.paused ? '继续对局' : '暂停对局', 'primary') : ''
  return [
    '房间明细 · ' + r.code,
    `<section class="room-page">
      <div class="room-meta"><div><strong>${phase}</strong>${g ? `第 ${g.round} / ${g.rounds} 期` : `${r.rounds} 期`} · ${r.members.length} / ${r.limit} 席</div>
        ${button('copyCode', icon('copy', 14) + '复制房间号', 'copy-code')}</div>
      ${g ? '' : invitationBlock(r)}
      <h4>当前席位 <small>${g ? '点头像查看资产，点道具查看卡包' : '成员加入后自动更新'}</small></h4>
      <div class="seat-grid">${Array.from({ length: r.limit }, (_, i) => seat(i)).join('')}</div>
      ${!done ? roomPace(r) : ''}
      <p class="room-note">${r.rules?.wealthGoal ? '总资产先达 ' + r.rules.wealthGoal / 10000 + ' 万即胜。' : '期满按总资产排名。'}${g ? '已开局，仅原成员可重连。' + (r.saving ? (r.saveFailed ? '[DT-D201] 存档异常，请联系房主。' : '进度自动保存在房主电脑上。') : '当前为临时对局。') : host() ? '可直接开始，空位将由人机补齐。' : '等待房主开始，也可以先查看玩法设置。'}</p>
      ${footer(button('leave', '退出房间', 'leave-room') + (!g ? button('rules', '玩法设置', 'outline') : '') + close() + start + pause)}
    </section>`,
  ]
}

function timing(id) {
  if (id === 'steal') return '掷骰前或补款'
  if (id === 'bail') return '停留时选择'
  const target = S.cat.tools[id].target
  return target === 'passive'
    ? '自动生效'
    : target === 'landing'
      ? '停下时用'
      : target === 'upgrade'
        ? '自己回合'
        : id === 'plan'
          ? '代替掷骰'
          : '掷骰前用'
}

function readiness(id, p) {
  const g = S.room.game,
    t = S.cat.tools[id]
  if (p.out || g.phase === 'done') return '已结束'
  if (id === 'bail' && g.phase === 'bail' && mine()) return '可使用'
  if (t.target === 'passive') return timing(id)
  if (g.phase === 'debt' || g.phase === 'bail') return '等待结算'
  if (id === 'steal' && mine() && g.theft)
    return g.theft.amount ? '可使用' : '对手暂无现金'
  if (id === 'build') {
    if (!mine()) return '等待自己回合'
    if (g.upgradeUsed) return '本回合已升级'
    return aimChoices(id).length ? '可使用' : '查看可升级地产'
  }
  if (!movementCard(id) && mine() && g.used) return '本期已用卡'
  if (t.target === 'landing') return landingCardReady(id) ? '可使用' : timing(id)
  if (!rollable()) return '等待掷骰阶段'
  if (t.target && t.target !== 'player' && !aimChoices(id).length) return '暂无目标'
  return '可使用'
}

function bagTile(i, id, p) {
  const count = inventory(i).filter((k) => k === id).length
  const owned = i === S.room.you && count > 0
  const state = owned ? readiness(id, p) : count ? timing(id) : '未持有'
  const mapHint = {
    plan: '选骰面或点路格',
    build: '点自己的建筑升级',
    lower: '点对手建筑降级',
    wreck: '地图选楼 · 点击即拆',
    pit: '在地图上放置',
    meet: '在地图上放置',
  }[id]
  const direct = owned && mapHint && aimChoices(id).length > 0
  return button(
    owned && id === 'bail' && state === '可使用' ? 'bail' : direct ? 'aim:' + id : owned ? 'tool:' + id : 'inspectItem:' + i + ':' + id,
    `${itemSymbol(id)}<span><b>${S.cat.tools[id].name}</b><small>${itemSummary(id)}</small><em class="${state === '可使用' ? 'available' : ''}">${direct ? mapHint : state}</em></span>
    <strong>×${count}</strong>`,
    'bag-tile' + (count ? '' : ' missing'),
  )
}

export function bagPage(i) {
  const r = S.room,
    g = r?.game,
    p = g?.players[i]
  if (!p) return ['道具包', '开局后可查看道具。']
  const own = i === r.you,
    cards = inventory(i),
    name = esc(p.name)
  const held = [...new Set(cards)]
  const rest = storeCards(S.rules).filter((k) => !held.includes(k))
  const tabs = g.players
    .map((q, n) =>
      button(
        'hand:' + n,
        `${portrait(n, 26)}<b>${esc(q.name)}${n === r.you ? ' · 我' : ''}</b><span>${inventory(n).length}</span>`,
        'bag-owner',
        `aria-pressed="${i === n}" style="--seat:${colors[n]}"`,
      ),
    )
    .join('')
  const tiles = (list) => `<div class="bag-grid">${list.map((id) => bagTile(i, id, p)).join('')}</div>`
  const note = own
    ? g.used && mine()
      ? '已用主动道具，仍可用车卡、指定步数或指定升级。'
      : '掷骰前可用一件主动道具。车卡和指定步数用于移动，指定升级独立计次。'
    : '仅供查看，不能使用或丢弃其他人的道具。'
  const more =
    own && !p.out && g.phase !== 'done'
      ? button(
          'store',
          (g.phase === 'shop' && mine() ? '返回商店' : '道具价目表') + ' · 道具点 ' + p.points,
          'outline',
        )
      : button('person:' + i, '查看资产', 'outline')
  return [
    name + '的道具包',
    `<section class="bag-page">
      <div class="bag-owners" role="group" aria-label="查看玩家道具">${tabs}</div>
      <div class="bag-summary"><b>已持有 ${cards.length} / ${S.cat.handLimit}</b><small>${note}</small></div>
      ${p.garage?.length ? `<p class="callout">车库暂存 ${p.garage.length} / 2 · ${p.garage.map((c) => S.cat.tools[c]?.name).join('、')}，背包腾出空位自动补入。</p>` : ''}
      ${held.length ? tiles(held) : '<p class="empty-bag">暂时没有道具。路面礼盒、商店和发薪点都能补给。</p>'}
      <details class="bag-index"><summary>未持有的道具 · ${rest.length} 种</summary>${tiles(rest)}</details>
      ${footer(button('roadInfo', '路面图例', 'outline') + close() + more)}
    </section>`,
  ]
}

export function itemInfo(id) {
  const item = S.cat.tools[id]
  return `<div class="card-intro">${itemSymbol(id)}<div><b>${timing(id)}</b><p>${esc(item.help)}</p></div></div>`
}

export function inspectItem(i, id) {
  const p = S.room?.game?.players[i]
  if (!p || !S.cat.tools[id]) return ['道具详情', '道具不存在。']
  const count = inventory(i).filter((k) => k === id).length
  return [
    S.cat.tools[id].name,
    itemInfo(id) +
      `<p class="room-note">${esc(p.name)} · 持有 ${count} 件${i === S.room.you ? '' : ' · 仅供查看'}</p>` +
      footer(button('hand:' + i, '返回道具包', 'outline') + close()),
  ]
}
