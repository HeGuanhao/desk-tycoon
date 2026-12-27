// JSON long polling: one request per idle tab, woken by a room revision.
// Session tokens live in request bodies and are never included in invitations.
import { S, put, get, setRules, toast } from './ui.js'
import { setRoles } from './roles.js'
import { validSeat, recentSeats, recordSeat, forgetSeat, mergeSeats } from './backups.js'
import { changedVersion } from './updates.js'
import { example } from './plan-data.js'
import { localHost } from './invite.js'
let credentials = null,
  connection = 0,
  controller = null
let animatePeer = () => {},
  gesturesEnabled = false
let refresh = () => {},
  onLost = () => {}
const storageKey = 'gw.seat'
const pause = (n) => new Promise((resolve) => setTimeout(resolve, n))
export function stored(key, fallback = '') {
  try {
    return sessionStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}
export function remember(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {}
}
function parseLogin(txt) {
  try {
    const data = JSON.parse(txt)
    if (validSeat(data)) return { code: data.code, token: data.token }
  } catch {}
  return null
}
async function rpc(path, body, c = new AbortController()) {
  const timer = setTimeout(() => c.abort(), path === 'watch' ? 24500 : 10000)
  try {
    const r = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      signal: c.signal,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    })
    if (changedVersion(r.headers?.get?.('X-Desk-Tycoon-Version'))) throw new Error('正在重新连接新版服务。')
    if (r.status === 204) return null
    const data = await r.json()
    if (!r.ok) throw Object.assign(new Error(data.error || '请求未成功'), { status: r.status })
    return data
  } catch (e) {
    if (e.status) throw e
    throw new Error('[DT-N401] 暂时无法连接，请确认局域网服务仍在运行')
  } finally {
    clearTimeout(timer)
  }
}
function setOnline(online) {
  if (S.connected !== online) {
    S.connected = online
    refresh('network')
  }
}
function reset(reason = '') {
  const prior = credentials
  if (!reason) forgetSeat(prior)
  credentials = null
  connection++
  controller?.abort()
  remember(storageKey, null)
  if (prior?.token === parseLogin(get('lastSeat'))?.token) put('lastSeat', '')
  S.recover = parseLogin(get('lastSeat'))
  S.room = null
  setRoles()
  S.comment = ''
  S.code = ''
  S.mode = 'new'
  S.sub = 'events'
  S.feedOpen = false
  S.feedPlayer = -1
  S.feedType = 'all'
  S.filter = 'all'
  S.ownerFilter = null
  setRules(S.setup)
  onLost(reason)
}
function receive(s, force = false) {
  if (!s || credentials?.code !== s.code) return
  if (S.room && s.version <= S.room.version && !force) return
  const old = S.room
  S.room = s
  setRoles(s.game ? s.members : [])
  S.waitFrom = Date.now() - (s.elapsed || 0)
  S.name = s.members[s.you].name
  recordSeat(credentials, s)
  S.rules = s.rules
  if (
    !old ||
    old.game?.landVersion !== s.game?.landVersion ||
    JSON.stringify(old.rules) !== JSON.stringify(s.rules)
  )
    setRules(s.rules)
  // A rendering problem in one worksheet must not break room subscriptions.
  try {
    refresh('update', old)
  } catch (error) {
    console.error(error)
    if (!S.report) toast('[DT-W502] 工作表更新遇到问题，请刷新页面。当前席位仍然保留。')
  }
}
async function watch(seq) {
  let failures = 0,
    pulse = 0
  while (seq === connection && credentials) {
    controller = new AbortController()
    let snap
    try {
      snap = await rpc(
        'watch',
        { ...credentials, version: S.room?.version || 0, ...(gesturesEnabled ? { pulse } : {}) },
        controller,
      )
    } catch (e) {
      if (seq !== connection) return
      if (e.status === 401 || e.status === 404) {
        reset(e.message)
        return
      }
      setOnline(false)
      await pause(Math.min(6000, 800 * 2 ** Math.min(failures++, 3)))
      continue
    }
    if (seq !== connection) return
    if (failures) S.resuming = true
    setOnline(true)
    failures = 0
    if (Array.isArray(snap?.gestures)) {
      pulse = snap.pulse
      if (S.tab === 'map' && !S.report && !document.hidden && S.movement) {
        for (const { who, kind } of snap.gestures) {
          try {
            animatePeer(who, kind)
          } catch (error) {
            console.warn('未能播放人物动作', error)
          }
        }
      }
      continue
    }
    receive(snap)
    S.resuming = false
  }
}
// Network addresses belong to the server. Attach the current room number only
// when rendering an invitation, including after a leave/recreate cycle.
let linkEndpoint = '/api/links'
let readingLinks = false
export async function refreshInvites() {
  if (!S.room || S.room.game || !localHost(location.hostname) || readingLinks) return
  readingLinks = true
  if (!S.links.length) S.linkStatus = 'loading'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  const previous = S.links
  try {
    const response = await fetch(linkEndpoint, { cache: 'no-store', signal: controller.signal })
    if (!response.ok) throw new Error('Cannot read LAN addresses')
    const hosts = await response.json()
    if (!Array.isArray(hosts)) throw new Error('Invalid LAN addresses')
    S.links = hosts
    S.linkStatus = 'ready'
  } catch {
    // A transient request failure should not discard previously usable links.
    S.linkStatus = 'error'
  } finally {
    clearTimeout(timer)
    readingLinks = false
    if (!S.links.length || JSON.stringify(previous) !== JSON.stringify(S.links)) refresh('links')
  }
}
function login(s, seat) {
  const seq = ++connection
  controller?.abort()
  credentials = { code: s.code, token: seat?.token || s.token }
  delete s.token
  const value = JSON.stringify(credentials)
  remember(storageKey, value)
  put('lastSeat', value)
  put('name', s.members[s.you].name)
  if (location.hash) history.replaceState(null, '', location.pathname)
  S.connected = true
  S.recover = null
  S.backups = null
  receive(s, true)
  if (!s.game) void refreshInvites()
  void watch(seq)
}
async function resume(seat) {
  if (!seat) return
  const snap = await rpc('watch', { code: seat.code, token: seat.token, version: 0 })
  login(snap, seat)
}
export async function boot(render, onLeave, onGesture = () => {}) {
  animatePeer = onGesture
  refresh = render
  onLost = onLeave
  const { catalog, links, gestures, version, localUpdates, localRecovery } = await rpc('config')
  S.version = version || 'dev'
  S.localUpdates = !!localUpdates
  S.localRecovery = !!localRecovery
  gesturesEnabled = !!gestures
  S.cat = catalog
  // The live preview uses a separate LAN listener. Its optional origin list
  // is local to this machine and is never embedded in distribution builds.
  linkEndpoint = links == null ? '/_local/links.js' : '/api/links'
  S.links = Array.isArray(links) ? links : []
  S.originSites = catalog.sites
  S.setup = { ...catalog.rules }
  S.exampleGame = example(catalog)
  setRules(S.setup)
  const incoming = location.hash.match(/^#join=(\d{6})$/)?.[1]
  const seat = parseLogin(stored(storageKey))
  S.recover = parseLogin(get('lastSeat'))
  if (incoming) {
    S.code = incoming
    S.mode = 'join'
    S.mobileSide = true
  }
  if (seat && (!incoming || incoming === seat.code)) {
    try {
      await resume(seat)
      return
    } catch (e) {
      if (e.status === 401 || e.status === 404) {
        if (e.status === 401) forgetSeat(seat)
        remember(storageKey, null)
        if (S.recover?.token === seat.token) {
          put('lastSeat', '')
          S.recover = null
        }
      } else toast(e.message)
    }
  }
  refresh('boot')
}

function browserSeats() {
  const rows = recentSeats()
  if (S.recover && !rows.some((s) => s.token === S.recover.token)) rows.unshift(S.recover)
  return rows
}

// Selection is by index into a redacted view. Never serialize credentials
// into an action attribute, or send cached progress back to the game.
export async function listBackups(dialog, error = '') {
  if (credentials || S.pending) return
  const view = (S.backups = { loading: true, error, rows: [] })
  dialog('backups')
  let local = []
  if (S.localRecovery) {
    try {
      local = await rpc('backups', {})
    } catch (e) {
      view.error = '未能读取本机存档。' + e.message
    }
  }
  if (S.backups !== view || credentials) return
  view.rows = mergeSeats(browserSeats(), local)
  view.loading = false
  if (S.dialog === 'backups') dialog('backups')
}

export async function restoreMatch(index, reissue, dialog) {
  const row = S.backups?.rows?.[index]
  if (!row || credentials || S.pending || row.known === reissue) return false
  if (reissue && (!row.local || row.online || !S.localRecovery)) return false
  const recent = browserSeats()
  const seat =
    recent.find((s) => s.code === row.code && s.name === row.name) ||
    recent.find((s) => s.code === row.code && !s.name)
  S.pending = true
  let error
  try {
    if (reissue) login(await rpc('recover', { code: row.code, version: row.version }))
    else {
      if (!seat) throw new Error('本浏览器的席位记录有变动，请刷新后重试。')
      await resume(seat)
    }
    return true
  } catch (e) {
    error = e.message
    if (!reissue && (e.status === 401 || e.status === 404)) {
      forgetSeat(seat)
      if (seat.token === S.recover?.token) {
        S.recover = null
        if (seat.token === parseLogin(get('lastSeat'))?.token) put('lastSeat', '')
        refresh('boot')
      }
      if (row.local) error = '原凭据已失效。关闭原页面后，可在这里恢复本机席位。'
    }
  } finally {
    S.pending = false
  }
  if (!S.report) await listBackups(dialog, error)
  return false
}

export async function openRoom(kind) {
  if (S.pending || credentials) return
  if (kind !== 'recover' && !S.name.trim()) {
    toast('先写一个署名')
    return
  }
  if (kind === 'join' && !/^\d{6}$/.test(S.code)) {
    toast('协作编号是 6 位数字')
    return
  }
  S.pending = true
  try {
    if (kind === 'recover') {
      await resume(S.recover)
      return
    }
    const join = kind === 'join'
    const data = join
      ? { name: S.name.trim(), code: S.code }
      : { name: S.name.trim(), role: S.role, rules: S.setup, limit: S.limit, rounds: S.rounds, quick: kind === 'quick' }
    const s = await rpc(join ? 'join' : 'create', data)
    login(s)
  } catch (e) {
    if (kind === 'recover' && (e.status === 401 || e.status === 404)) {
      if (S.recover?.token === parseLogin(get('lastSeat'))?.token) put('lastSeat', '')
      forgetSeat(S.recover)
      S.recover = null
      refresh('boot')
    }
    toast(e.message)
  } finally {
    S.pending = false
  }
}

export async function command(type, fields = {}) {
  if (!credentials || S.actionBusy || !S.room) return false
  // Stop waiting for updates before surrendering our seat. Otherwise the
  // pending watch can return 401 before the successful leave response.
  const leaving = type === 'leave'
  if (leaving) {
    connection++
    controller?.abort()
  }
  const seq = connection
  S.actionBusy = true
  try {
    const s = await rpc('action', { ...credentials, type, version: S.room.version, ...fields })
    if (seq !== connection) return false
    if (s.left) {
      reset()
      return true
    }
    receive(s)
    return true
  } catch (e) {
    if (seq !== connection) return false
    if (e.status === 401 || e.status === 404) reset(e.message)
    else toast(e.message)
    return false
  } finally {
    S.actionBusy = false
    // Only resume for the same seat when the request failed. A successful
    // leave (or an expired seat) has already reset the connection.
    if (leaving && seq === connection && credentials) void watch(seq)
  }
}

// A gesture is best-effort. It neither acquires the game action lock
// nor retries a late animation once the connection comes back.
export function shareGesture(type) {
  if (
    !gesturesEnabled ||
    !credentials ||
    !S.room?.game ||
    S.report ||
    S.room.paused ||
    S.room.game.phase === 'done'
  )
    return
  if (!S.room.members.some((m, i) => i !== S.room.you && !m.bot && m.online)) return
  void rpc('gesture', { ...credentials, type }).catch(() => {})
}
