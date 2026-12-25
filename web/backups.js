import { S, get, put, esc, icon, button } from './ui.js'

// A recent seat is a pointer to the live match. Browser storage is never
// authoritative for cash, ownership, turn order or any other game state.
const key = 'recentSeats'
export const validSeat = (seat) =>
  typeof seat?.code === 'string' &&
  /^\d{6}$/.test(seat.code) &&
  typeof seat?.token === 'string' &&
  /^[0-9a-f]{48}$/.test(seat.token)

export function recentSeats() {
  try {
    const saved = JSON.parse(get(key, '[]'))
    return Array.isArray(saved) ? saved.filter(validSeat).slice(0, 16) : []
  } catch {
    return []
  }
}

export function forgetSeat(seat) {
  if (seat) put(key, JSON.stringify(recentSeats().filter((s) => s.token !== seat.token)))
}

export function recordSeat(seat, room) {
  if (!validSeat(seat)) return
  const g = room.game
  if (!g || g.phase === 'done') return forgetSeat(seat)
  const next = {
    code: seat.code,
    token: seat.token,
    updated: Date.now(),
    name: room.members[room.you].name,
    round: g.round,
    rounds: g.rounds,
    players: room.members.length,
    humans: room.members.filter((m) => !m.bot).length,
    saved: room.saving && !room.saveFailed,
    paused: room.paused,
    turn: room.members[g.current].name,
    phase: g.phase,
  }
  const saved = recentSeats().filter(
    (s) => s.token !== seat.token && (s.code !== seat.code || s.name !== next.name),
  )
  put(key, JSON.stringify([next, ...saved].slice(0, 16)))
}

// Keep credentials out of UI state, DOM attributes and error messages.
// An existing credential always takes precedence over reissuing a key.
export function mergeSeats(recent, local) {
  const rows = recent.map(
    ({ code, name, round, rounds, players, humans, saved, updated, turn, phase, paused }) => ({
      code,
      name,
      round,
      rounds,
      players,
      humans,
      saved,
      updated,
      turn,
      phase,
      paused,
      known: true,
    }),
  )
  for (const item of local) {
    const index = rows.findIndex((r) => r.code === item.code && (!r.name || r.name === item.name))
    const row = { ...item, known: index >= 0, local: true }
    if (index >= 0) rows[index] = row
    else rows.push(row)
  }
  return rows.sort((a, b) => (b.updated || 0) - (a.updated || 0))
}

function timeText(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  return Number.isFinite(d.getTime())
    ? d.toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : ''
}
function backupRow(r, index) {
  const mode = r.humans === 1 ? '人机' : r.humans ? '联机' : '最近房间'
  const blocked = !r.known && r.online
  const action = r.known ? 'resumeSeat' : 'confirmRestore'
  const progress = r.round ? `第 ${Number(r.round)} / ${Number(r.rounds)} 期` : '上次访问'
  const status = r.paused
    ? '已暂停'
    : r.turn
      ? esc(r.turn) + (r.phase === 'roll' ? ' · 待掷骰' : ' · 待操作')
      : ''
  const source = r.saved === false ? '仅在线进度' : r.local ? '本机存档' : '上次记录'
  return `<article class="save-row">
    <div class="save-heading"><span>${mode}</span><b>${esc(r.name || '我的席位')}</b><small>#${esc(r.code)}</small></div>
    <div class="save-info">${progress}${status ? '　' + status : ''}</div>
    <small>${source}　${timeText(r.updated)}${blocked ? ' · 席位在线' : ''}</small>
    ${button(
      action + ':' + index,
      blocked ? '在线中' : r.known ? '继续对局' : '恢复席位',
      blocked ? 'outline' : 'primary',
      blocked ? 'disabled' : '',
    )}
  </article>`
}

export function backupPage() {
  const { rows = [], loading, error } = S.backups || {}
  const hint = S.localRecovery
    ? '可恢复这台电脑创建的对局。若原页面已关闭但仍显示在线，请等约 35 秒后刷新。'
    : '可用此浏览器保存的席位返回原房间。请使用上次的服务器地址，并保持房主服务运行。'
  return [
    '从备份恢复对局',
    `<section class="backup-list">
      <div class="backup-intro">${icon('cycle', 18)}<span>从服务器的最新进度继续，不会回退其他人的操作。</span></div>
      ${error ? `<p class="backup-error">${esc(error)}</p>` : ''}
      ${
        loading
          ? '<p class="save-empty">正在读取进行中的对局…</p>'
          : rows.length
            ? rows.map(backupRow).join('')
            : '<p class="save-empty">当前没有可以恢复的对局。<br>已结算或主动退出的席位不会保留。</p>'
      }
      <p class="caption">${hint}</p>
      <div class="save-actions">${button('backups', icon('cycle', 15) + '刷新备份', 'outline', loading ? 'disabled' : '')}
      ${button('dismiss', '关闭', 'outline')}</div></section>`,
  ]
}
