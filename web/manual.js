import { miniature } from './symbols.js'
import { esc, num } from './ui.js'

// The README and the standalone desktop handbook read the same file.
// Only support the small, escaped subset used by manual.md; no raw HTML.
const models = [
  ['home', '住宅与街区', 'house', '最高 5 级'],
  ['hotel', '宾馆', 'hotel', '按天结算'],
  ['garden', '公园', 'park', '持续加租'],
  ['fuel', '加油站', 'gas', '油费与车卡'],
  ['lab', '研究中心', 'lab', '生产道具点'],
]
const chapters = [
  'start',
  'goals',
  'lots',
  ...models.map((m) => m[0]),
  'items',
  'lottery',
  'issues',
  'desktop',
  'errors',
]
export function sections(md) {
  return md
    .replaceAll('\r', '')
    .trim()
    .split(/^## /m)
    .slice(1)
    .map((s, i) => {
      const [title, ...body] = s.trim().split('\n')
      return { id: chapters[i] || 's' + i, title, body: body.join('\n').trim() }
    })
}
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
export function paragraphs(s) {
  return s
    .split(/\n\n+/)
    .map((b) => {
      if (!b.startsWith('|')) return '<p>' + rich(b) + '</p>'
      const rows = b.split('\n').map((row) =>
        row
          .slice(1, -1)
          .split('|')
          .map((cell) => rich(cell.trim())),
      )
      const tr = (cells, tag) =>
        '<tr>' + cells.map((cell) => '<' + tag + '>' + cell + '</' + tag + '>').join('') + '</tr>'
      return (
        '<div class="grid"><table><thead>' +
        tr(rows[0], 'th') +
        '</thead><tbody>' +
        rows
          .slice(2)
          .map((row) => tr(row, 'td'))
          .join('') +
        '</tbody></table></div>'
      )
    })
    .join('')
}

const parcel = (i, level) =>
  miniature(i === 0 ? 'small' : 'large', { building: models[i][2], owner: [0, 1, 0, 2, 3][i], level })
function examples(id) {
  const i = models.findIndex((m) => m[0] === id)
  if (i < 0) return ''
  const modelsRow = Array.from(
    { length: i === 0 ? 5 : 3 },
    (_, k) => `<span>${parcel(i, k + 1)}<b>${k + 1} 级</b></span>`,
  ).join('')
  const charge =
    id === 'garden'
      ? `<div id="trial"><label>试算一笔租金 <select id="park-level" aria-label="公园等级"><option value="1">一级公园</option><option value="2" selected>二级公园</option><option value="3">三级公园</option></select></label>
    <label>五级原租金 <select id="base" aria-label="住宅原租金"><option value="36000">36,000</option><option value="43200" selected>43,200</option><option value="57600">57,600</option><option value="68000">68,000</option></select></label>
    <output id="calc" aria-live="polite"></output>
    <small>按五级住宅、一座他人公园、无其他加成、足额收租试算。封顶 68,000。</small></div>`
      : ''
  return `<div class="levels">${modelsRow}</div>${charge}`
}

export function parkExample(base, level) {
  const extra = Math.max(0, Math.min(68000 - base, Math.round((base * 15 * level) / 100)))
  const fee = Math.min(2000, Math.floor(extra / 10))
  return [base + extra, base + extra - fee, fee]
}

export function setupManual(md) {
  const get = (id) => document.getElementById(id)
  const data = sections(md)
  get('buildings').innerHTML = models
    .map(
      ([id, name, , tag], i) =>
        `<a href="#${id}">${parcel(i, i === 0 ? 3 : 2)}<b>${name.split('与')[0]}</b><small>${tag}</small></a>`,
    )
    .join('')
  get('text').innerHTML = data
    .map(
      ({ id, title, body }, i) =>
        `<section id="${id}"><h2><small>${String(i + 1).padStart(2, '0')}</small>${esc(title)}</h2>${examples(id)}${paragraphs(body)}</section>`,
    )
    .join('')
  get('contents').innerHTML = data
    .map(
      ({ id, title }, i) =>
        `<a href="#${id}"><small>${String(i + 1).padStart(2, '0')}</small>${esc(title)}</a>`,
    )
    .join('')
  const query = get('query')
  const nav = Array.from(get('contents').children)
  const active = () => {
    const view = data.findLast(
      (item) => !get(item.id).hidden && get(item.id).getBoundingClientRect().top < 155,
    )
    nav.forEach((el, i) => el.classList.toggle('selected', data[i] === view))
  }
  function filter() {
    const keys = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
    let n = 0
    for (const [i, item] of data.entries()) {
      const hide = keys.some((k) => !(item.title + item.body).toLowerCase().includes(k))
      nav[i].hidden = get(item.id).hidden = hide
      if (!hide) n++
    }
    get('cover').hidden = !!keys.length
    get('match').textContent = keys.length
      ? n
        ? '找到 ' + n + ' 个章节'
        : '没有匹配的章节，换个关键词试试。'
      : ''
    window.scrollTo(0, 0)
    active()
  }
  get('return').onclick = () => {
    window.close()
    if (!window.closed) location.assign('/')
  }
  const calc = () => {
    const amounts = parkExample(+get('base').value, +get('park-level').value)
    get('calc').innerHTML = ['访客支付', '房东实收', '园主分成']
      .map((v, i) => `<span>${v}<b>${num(amounts[i])}</b></span>`)
      .join('')
  }
  get('trial').addEventListener('change', calc)
  query.addEventListener('input', filter)
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && e.target !== query && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault()
      query.focus()
      query.select()
    }
    if (e.key === 'Escape' && query.value) {
      query.value = ''
      filter()
    }
  })
  window.addEventListener('scroll', active, { passive: true })
  filter()
  calc()
  get(location.hash.slice(1))?.scrollIntoView()
  active()
}

if (typeof document !== 'undefined' && document.getElementById('contents')) {
  fetch('/manual.md')
    .then((r) => {
      if (!r.ok) throw Error()
      return r.text()
    })
    .then(setupManual)
    .catch(() => {
      document.getElementById('match').innerHTML =
        '读取失败，请确认本机服务仍在运行。<a href="/manual.md">查看文字版</a>'
    })
}
