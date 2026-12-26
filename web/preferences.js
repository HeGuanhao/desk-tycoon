// Loaded before the settings-dependent modules, including the audio mixer.
// Only this PC's loopback service may store preferences. Never send login data.
const allowed = new Set([
  'name', 'role', 'autoHide', 'favorite', 'shortcut', 'movement', 'followPiece',
  'motionSpeed', 'sound', 'night', 'volume.music', 'volume.effect', 'volume.voice',
])
export const profile = { directory: '', error: '', interrupted: 0 }
const endpoint = '/api/preferences'
const values = new Map()
let queue = Promise.resolve()
let pending
function oldValue(key, fallback) {
  try { return localStorage.getItem('gw.' + key) ?? fallback } catch { return fallback }
}
export function readPreference(key, fallback) {
  if (values.has(key)) return values.get(key)
  if (profile.directory && allowed.has(key)) return fallback
  return oldValue(key, fallback)
}
function store(changes) {
  // Combine changes from one settings form and keep only the latest slider
  // position while the previous write is in flight.
  if (pending) {
    Object.assign(pending, changes)
    return queue
  }
  pending = { ...changes }
  queue = queue.then(async () => {
    const patch = pending
    pending = null
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch), keepalive: true,
    })
    const saved = await response.json()
    if (!response.ok || Object.keys(patch).some((key) => saved?.values?.[key] !== patch[key]))
      throw new Error('write')
    profile.error = ''
  }).catch(() => {
    profile.error = '[DT-D204] 偏好保存失败，本次修改仅在当前页面生效。请检查存档目录的写入权限。'
    window.dispatchEvent(new CustomEvent('desk-problem', { detail: profile.error }))
  })
  return queue
}
export function writePreference(key, raw) {
  const value = String(raw)
  if (allowed.has(key)) {
    values.set(key, value)
    if (profile.directory) return store({ [key]: value })
    if (profile.error) return
  }
  // Remote clients have no access to the host's profile. Seat credentials
  // are browser credentials, never preferences or data transferred to disk.
  try { localStorage.setItem('gw.' + key, value) } catch {}
}
export function importablePreferences(saved, read = oldValue) {
  const patch = {}
  const formats = {
    role: /^[0-3]$/, motionSpeed: /^(?:0\.75|1|1\.5|2)$/, shortcut: /^F(?:7|8|9|10)$/,
    name: /^[\p{L}\p{M}\p{N}\p{P}\p{S} ]{1,12}$/u,
  }
  for (const key of allowed) {
    if (saved?.[key] != null) continue
    const value = read(key)
    const match = formats[key] || (key.startsWith('volume.') ? /^(?:[0-9]{1,2}|100)$/ : /^[01]$/)
    if (typeof value === 'string' && match.test(value)) patch[key] = value
  }
  return patch
}
function askImport(count) {
  const prompt = document.createElement('dialog')
  prompt.className = 'profile-import'
  prompt.setAttribute('aria-labelledby', 'import-title')
  prompt.innerHTML = '<form method="dialog"><h2 id="import-title">沿用旧版个人设置？</h2>' +
    '<p>在这个浏览器里发现 ' + count + ' 项旧设置。可将缺少的署名、音量或操作偏好复制到下面的目录。</p>' +
    '<code></code><p>保留原件及已有设置，登录凭据仍由浏览器保管。跳过后使用安装目录中的设置。</p>' +
    '<footer><button class="outline" value="skip">跳过</button><button class="primary" value="copy">确认导入</button></footer></form>'
  prompt.querySelector('code').textContent = profile.directory
  document.body.append(prompt)
  return new Promise((resolve) => {
    prompt.onclose = () => { prompt.remove(); resolve(prompt.returnValue) }
    prompt.showModal()
  })
}
async function load() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4500)
  try {
    const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal })
    if (!response.ok) throw new Error('read')
    const data = await response.json()
    if (!data?.directory) return
    profile.directory = data.directory
    profile.interrupted = data.interrupted || 0
    for (const key of allowed) {
      if (typeof data.values?.[key] === 'string') values.set(key, data.values[key])
    }
    if (!data.values?.browserImport && ['/', '/index.html'].includes(location.pathname)) {
      const initial = importablePreferences(data.values)
      const count = Object.keys(initial).length
      if (count) {
        const choice = await askImport(count)
        if (choice === 'copy') {
          for (const [key, value] of Object.entries(initial)) values.set(key, value)
          await store({ ...initial, browserImport: '1' })
        } else if (choice === 'skip') await store({ browserImport: '0' })
      }
    }
    if (data.unreadable) {
      profile.error = '[DT-D202] 有 ' + data.unreadable + ' 个存档无法打开。原文件已保留，请检查备份。'
    }
  } catch {
    profile.error = '[DT-D203] 暂时无法读取本机偏好，原文件已保留。请检查目录及 preferences.json。'
  } finally {
    clearTimeout(timer)
  }
}
if (typeof window !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location?.hostname)) await load()
