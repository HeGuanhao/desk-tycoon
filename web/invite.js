import { S, button, esc, icon } from './ui.js'

export function localHost(host) {
  return /^(localhost\.?|(?:.*\.)?localhost|\[::1\]|\[::\]|0\.0\.0\.0|127\..*)$/i.test(host)
}

// Never include a seat token, query string, or an old invitation in a shared URL.
export function invitationURLs(code, current, hosts = []) {
  if (!/^\d{6}$/.test(code)) return []
  const here = new URL(current)
  const source = localHost(here.hostname) ? hosts : [here.origin]
  const urls = new Set()
  for (const value of source ?? []) {
    try {
      const url = new URL(value)
      if (!['http:', 'https:'].includes(url.protocol) || localHost(url.hostname)) continue
      if (url.username || url.password) continue
      urls.add(`${url.origin}/#join=${code}`)
    } catch {
      // Ignore malformed entries while retaining the remaining interfaces.
    }
  }
  return [...urls]
}

export function roomLinks(room = S.room) {
  if (!room || room.game) return []
  return invitationURLs(room.code, location.origin, S.links)
}

export function invitationBlock(room) {
  const links = roomLinks(room)
  if (!links.length) {
    if (S.linkStatus === 'loading') return '<div class="callout" role="status">正在获取局域网邀请地址…</div>'
    const message = S.linkStatus === 'error'
      ? '暂时无法读取邀请地址，当前房间仍保留。'
      : '服务暂未提供局域网地址。请确认已连接局域网，并启用了联机模式。'
    return '<section class="invite-area"><p role="status">' + message + '</p>' +
      button('share', '重新获取地址', 'outline') + '</section>'
  }
  const line = (url, i) => `<div class="invite-url">
    <code tabindex="0" dir="ltr" aria-label="完整邀请链接">${esc(url)}</code>
    ${button('copyLink:' + i, icon('copy', 16) + '复制链接', i === 0 ? 'primary' : 'outline')}
  </div>`
  const more =
    links.length > 1
      ? `<details class="invite-more"><summary>其他地址（${links.length - 1}）</summary>
       <p class="caption">如果上面的链接打不开，试试与同事处于同一网段的地址。</p>
       ${links
         .slice(1)
         .map((url, i) => line(url, i + 1))
         .join('')}</details>`
      : ''
  return `<section class="invite-area">
    <h4>局域网邀请链接</h4>
    ${line(links[0], 0)}
    <p class="caption">发给同一局域网的同事，打开链接会自动填好房间号。</p>
    ${more}
  </section>`
}

export function selectLink(el) {
  if (!el) return
  el.focus({ preventScroll: true })
  const range = document.createRange()
  range.selectNodeContents(el)
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
}
