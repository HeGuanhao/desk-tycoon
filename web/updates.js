import { S, button, icon, esc, toast } from './ui.js'
import { portrait } from './people.js'

const releases = 'https://github.com/HeGuanhao/desk-tycoon/releases/'
const stable = /^v\d+\.\d+\.\d+$/
const hasDigest = (u) => /^[0-9a-f]{64}$/.test(u?.sha256 || '')
let view,
  timer,
  requestID = 0,
  recovering = 0,
  posting = false
const active = () => ['updates', 'updates:confirm'].includes(S.dialog)
const busy = (phase) => ['checking', 'downloading', 'restarting'].includes(phase)

export function showNewVersion() {
  if (S.report) return
  document
    .querySelector('#header [data-a="menu:4"]')
    ?.classList.toggle('has-release', S.update?.phase === 'available')
}

// A running seat is recovered from sessionStorage by boot(). Cover mode is
// stored there too, so an update never reveals a board behind the report.
export function changedVersion(next) {
  if (!next || !S.version || next === S.version || !stable.test(next) || !stable.test(S.version)) return false
  try {
    sessionStorage.setItem('gw.updated', next)
  } catch {}
  location.reload()
  return true
}

function schedule(delay) {
  clearTimeout(timer)
  timer = setTimeout(() => refresh(), delay)
}

function paint(state) {
  S.update = state
  showNewVersion()
  if (active() && !S.report)
    view?.(S.dialog === 'updates:confirm' && state.phase === 'available' ? 'updates:confirm' : 'updates')
  if (busy(state.phase)) schedule(state.phase === 'downloading' ? 375 : 850)
}

async function refresh(body) {
  if (!S.localUpdates || (posting && !body)) return
  const id = ++requestID
  clearTimeout(timer)
  const ctrl = new AbortController(),
    timeout = setTimeout(() => ctrl.abort(), 4500)
  try {
    const res = await fetch('/api/updates', {
      cache: 'no-store',
      signal: ctrl.signal,
      ...(body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Desk-Update': S.update?.token || '' },
            body: JSON.stringify(body),
          }
        : {}),
    })
    const data = await res.json()
    if (id !== requestID) return
    if (!res.ok) {
      toast(data.error || '服务暂时不可用。')
      if (body) schedule(250)
      return
    }
    if (changedVersion(data.current)) return
    recovering = 0
    paint(data)
    return data
  } catch {
    if (id !== requestID) return
    if (body?.action === 'apply' || ['downloading', 'restarting'].includes(S.update?.phase) || recovering) {
      // The listener closes during hand-off. Do not resubmit the install.
      if (++recovering < 46) {
        paint({ ...S.update, phase: 'restarting', message: '正在重新连接本机服务…' })
        return
      }
    }
    recovering = 0
    paint({
      ...S.update,
      phase: 'error',
      message: '[DT-N401] 暂时连不上本机服务。请确认托盘程序正在运行，再刷新页面。',
    })
  } finally {
    clearTimeout(timeout)
  }
}

export async function updateAction(cmd, dialog) {
  if (cmd === 'updates' || cmd === 'updates:confirm') {
    dialog(cmd)
    if (cmd === 'updates' && S.localUpdates) await refresh()
    return
  }
  if (posting || !S.localUpdates || S.report) return
  posting = true
  try {
    if (cmd === 'checkUpdates') {
      if (!S.update?.token) {
        posting = false
        await refresh()
        return
      }
      await refresh({ action: 'check' })
    } else if (cmd === 'updateAuto') {
      await refresh({ action: 'auto', auto: !S.update.auto })
    } else if (cmd === 'updateAutoInstall' && S.update?.auto && S.update.canInstall) {
      await refresh({ action: 'autoInstall', auto: !S.update.autoInstall })
    } else if (
      cmd === 'installUpdate' &&
      S.dialog === 'updates:confirm' &&
      S.update?.phase === 'available' &&
      hasDigest(S.update)
    ) {
      await refresh({ action: 'apply', tag: S.update.latest, sha256: S.update.sha256 })
    } else if (cmd === 'cancelUpdate' && S.update?.phase === 'downloading') {
      await refresh({ action: 'cancel', tag: S.update.latest, sha256: S.update.sha256 })
    }
  } finally {
    posting = false
  }
}

export async function initUpdates(dialog) {
  view = dialog
  const tray = location.hash === '#updates'
  if (tray) history.replaceState(null, '', location.pathname + location.search)
  try {
    const installed = sessionStorage.getItem('gw.updated')
    if (installed === S.version) {
      sessionStorage.removeItem('gw.updated')
      if (!S.report) toast('已更新至 ' + installed + '，服务已重新连接。')
    }
  } catch {}
  if (!S.localUpdates) return
  if (tray && !S.report) dialog('updates')
  const state = await refresh()
  if (
    tray &&
    state &&
    !busy(state.phase) &&
    state.phase !== 'available' &&
    (!state.checked || Date.now() - state.checked > 5000)
  )
    await updateAction('checkUpdates', dialog)
}

export function updatesPage(confirm = false) {
  const local = S.localUpdates,
    u = S.update || {}
  const version = esc(S.version === 'dev' ? '开发版' : S.version || '未知')
  const latest = stable.test(u.latest) ? u.latest : ''
  const incomplete = local && u.phase === 'available' && (!latest || !hasDigest(u))
  const phase = incomplete ? 'error' : local ? u.phase : 'remote',
    available = phase === 'available' && latest
  confirm = confirm && available && u.canInstall
  const values = {
    idle: ['检查新版本', '可随时手动检查，不影响当前对局。'],
    checking: ['正在检查更新…', '正在查询 GitHub 正式版并验证发布签名。'],
    current: ['已是最新版本', '可以继续使用当前版本。'],
    available: [
      '发现新版本 ' + latest,
      (u.message || '已验证发布签名。') +
        (u.size ? ' 下载大小约 ' + (u.size / 1048576).toFixed(1) + ' MB。' : ''),
    ],
    error: ['更新未完成', incomplete ? '更新信息不完整，请重新检查。' : u.message || '请稍后重试。'],
    downloading: ['正在下载 ' + latest, '将复核签名、文件大小和 SHA-256，通过后保存对局并重启。'],
    restarting: ['正在保存并重启', u.message || '联机会短暂中断，重新连接后此页面会自动刷新。'],
    remote:
      S.version === 'dev'
        ? ['当前为源码开发版', '开发版不会自动更新。可在发布页下载 Windows 免安装版。']
        : ['服务端统一更新', '请在运行 EXE 的电脑上，右键托盘图标选择「检查更新」。其他玩家无需安装。'],
  }
  const [title, hint] = values[phase] || ['正在读取版本…', '稍候即可查看检查结果。']
  const homepage = releases + (latest ? 'tag/' + latest : 'latest')
  const details = `<a href="${homepage}" target="_blank" rel="noopener noreferrer">发布说明 ${icon('right', 14)}</a>`
  const close = button('dismiss', busy(phase) ? '后台继续' : '关闭', 'outline')
  const status = `<div class="release-identity">${portrait(0)}<div><strong>工位大亨</strong><span>Desk Tycoon · 当前版本 ${version}</span></div>${details}</div>`
  if (confirm)
    return [
      '更新并重启',
      `<section class="release-box">${status}
 <div class="release-note"><b>${version}　→　${esc(latest)}</b><p>下载期间可以取消。验证完成后，将保存进行中的对局并短暂中断所有联机。准备中的房间、已结算的房间和批注将清除。</p><p>会在原 EXE 旁保留一份 .bak 备份，存档目录保持不变。</p>
 <small>发布签名已验证　SHA-256　${esc(u.sha256.slice(0, 12))}…</small></div>
 <div class="release-actions">${button('updates', '稍后再说', 'outline')}${button('installUpdate', '确认更新并重启', 'primary')}</div></section>`,
    ]
  const disable = busy(phase) ? 'disabled' : ''
  const changed = u.checked
    ? new Date(u.checked).toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : ''
  const pct = Math.max(0, Math.min(100, Number(u.percent) || 0))
  const action =
    available && u.canInstall
      ? button('updates:confirm', '更新并重启', 'primary')
      : button('checkUpdates', phase === 'error' ? '重新检查' : '检查更新', 'primary', disable)
  return [
    '版本与更新',
    `<section class="release-box">${status}
 <div class="release-note ${phase === 'error' ? 'release-warning' : ''}" role="status">
 <b>${esc(title)}</b><p>${esc(hint)}</p>
 ${phase === 'downloading' ? `<div class="release-progress"><progress max="100" value="${pct}"></progress>${pct}%</div>` : ''}
 ${changed && !busy(phase) ? `<small>上次检查　${esc(changed)}</small>` : ''}
 </div>
 ${
   local && u.token
     ? `<div class="release-auto"><div>启动时检查更新<small>关闭后也将关闭自动安装，可随时手动检查。</small></div>
 ${button('updateAuto', '', 'release-toggle', `role="switch" aria-label="启动时检查更新" aria-checked="${!!u.auto}" ${disable}`)}</div>
 ${u.canInstall ? `<div class="release-auto"><div>空闲时自动安装<small>启动时可带离线存档更新。有玩家在线、房间未保存或上次异常退出时只提示。</small></div>
 ${button('updateAutoInstall', '', 'release-toggle', `role="switch" aria-label="空闲时自动安装" aria-checked="${!!u.autoInstall}" ${u.auto ? disable : 'disabled'}`)}</div>` : ''}`
     : ''
 }
 <div class="release-actions">${close}${local && phase === 'downloading' ? button('cancelUpdate', '取消下载', 'outline') : local && !busy(phase) ? action : ''}</div></section>`,
  ]
}
