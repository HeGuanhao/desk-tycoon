import { journalText } from './journal.js'
import { fuelRange } from './tariffs.js'
import {
  S,
  $,
  $$,
  esc,
  num,
  pad,
  signed,
  icon,
  button,
  badge,
  game,
  me,
  kindName,
  colors,
  at,
  instructions,
} from './ui.js'
import { position, trend, buyingRoom } from './commerce.js'
import { renderAssets } from './asset-sheet.js'
import { thumbnail } from './symbols.js'

const col = (n) => String.fromCharCode(65 + n)
const dash = '<span class="dash">—</span>'
const cash = (n) => (n ? num(n) : dash)
export function cellId(addr) {
  return S.tab + '!' + addr
}
function c(address, raw, html, cls = '', attrs = '') {
  const fmt = S.formats[cellId(address)] || {}
  const style = [
    fmt.bold ? 'font-weight:bold' : '',
    fmt.italic ? 'font-style:italic' : '',
    fmt.underline ? 'text-decoration:underline' : '',
    fmt.fill ? 'background-color:' + fmt.fill : '',
    fmt.color ? 'color:' + fmt.color : '',
    fmt.align ? 'text-align:' + fmt.align : '',
    fmt.wrap ? 'white-space:normal;overflow-wrap:anywhere' : '',
  ]
    .filter(Boolean)
    .join(';')
  if (fmt.number && typeof raw === 'number') {
    html =
      (fmt.number === 'money' ? '¥ ' : '') +
      raw.toLocaleString('en-US', { minimumFractionDigits: fmt.number === 'dec' ? 2 : 0 })
  }
  return `<td data-cell="${address}" data-raw="${esc(raw)}" class="${cls} ${S.selected === address ? 'selected' : ''}" style="${style}" ${attrs}>${html ?? esc(raw)}</td>`
}
function shell(widths, content, type = '') {
  return `<table class="sheet ${type} ${S.grid ? '' : 'no-grid'}" style="zoom:${S.zoom / 100};font-family:${S.font || 'var(--font)'};font-size:${(S.size || 11) * 1.2}px">
    <colgroup><col style="width:40px">${widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>
    <thead><tr class="axis"><th class="corner"></th>${widths.map((w, i) => `<th data-col="${col(i)}">${col(i)}</th>`).join('')}</tr></thead>
    <tbody>${content}</tbody></table>`
}
const index = (n) => `<th class="rowno" data-row="${n}">${n}</th>`
function headings(n, labels, controls = {}) {
  return `<tr class="headings">${index(n)}${labels.map((label, j) => c(col(j) + n, label, controls[j])).join('')}</tr>`
}
function quote(n) {
  const history = game().history[n],
    price = history.at(-1),
    delta = price - history.at(-2)
  const pct = (delta > 0 ? '+' : '') + ((delta / history.at(-2)) * 100).toFixed(2) + '%'
  const color = delta > 0 ? '#c75f51' : delta < 0 ? '#178467' : '#7e8e9e'
  return { history, price, delta, pct, color }
}
function spark(n) {
  const { history, price, pct, color } = quote(n)
  const a = history.slice(-12),
    lo = Math.min(...a),
    hi = Math.max(...a)
  const path = a
    .map((v, i) => (i ? 'L' : 'M') + i * 9 + ',' + (32 - (27 * (v - lo)) / (hi - lo || 1)))
    .join(' ')
  return `<button type="button" class="ticker" data-a="stock:${n}" title="查看${S.cat.stocks[n]}的行情">
    <div><div class="ticker-name">${S.cat.stocks[n]} <span>${S.cat.districts[n]}</span></div>
    <div class="quote"><strong>${num(price)}</strong><span style="color:${color}">${pct}</span></div></div>
    <svg width="101" height="40" viewBox="-1 0 103 40" aria-hidden="true"><defs>
      <linearGradient id="shade${n}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${color}" stop-opacity=".18"/><stop offset="1" stop-opacity="0" stop-color="${color}"/></linearGradient></defs>
      <path d="${path} V39 H0Z" fill="url(#shade${n})"/><path d="${path}" stroke="${color}" fill="none" stroke-width="1.9" stroke-linejoin="round"/></svg>
  </button>`
}
export function matches(i) {
  const s = S.cat.sites[i],
    p = game().plots[i]
  if (S.ownerFilter != null && (!s.price || p.owner !== S.ownerFilter)) return false
  switch (S.filter) {
    case 'all':
      return true
    case 'mine':
      return !!S.room?.game && p.owner === S.room.you
    case 'vacant':
      return s.price > 0 && p.owner < 0
    case 'special':
      return !s.price
    case 'road':
      return !!(p.meeting || p.hazard)
    default:
      return s.kind === S.filter || 'zone' + s.zone === S.filter
  }
}
// Keep the table and untouched rows mounted during multiplayer updates.
// The weak key lets a hidden report or a different tab release the old sheet.
const ledgerRows = new WeakMap()
function drawLedger(grid) {
  const g = game(),
    r = S.room
  const rows = S.cat.sites
    .map((s, i) => {
      if (!matches(i)) return ''
      const n = i + 4,
        p = g.plots[i],
        owner = g.players[p.owner],
        marker = p.meeting ? '路障' : S.cat.hazards[p.hazard]
      const occupied = g.players.flatMap((a, j) => (!a.out && a.pos === i ? [j] : []))
      const active = r?.game && g.phase !== 'done' && occupied.includes(g.current)
      const title = esc(instructions(i))
      const rate =
        p.level && p.building === 'lab'
          ? `<span class="park-free">每 10 期 +${p.level} 点</span>`
          : p.level && p.building === 'gas'
            ? fuelRange(S.cat, p.rent)
            : p.level && p.building === 'park'
              ? `<span class="park-free">邻街 +${S.cat.parkRate * p.level}%</span>`
              : s.kind === 'large' && p.owner < 0
                ? dash
                : s.price
                  ? num(p.rent) + (p.level && s.kind === 'large' ? '<small>／天</small>' : '')
                  : dash
      const build = p.owner >= 0 ? at(s, p) : s.price ? '待开发' : ''
      const kind = s.kind === 'large' ? '大地 ' + (i - s.anchor + 2) + '/3' : kindName[s.kind]
      return `<tr data-pos="${i}" class="parcel ${active ? 'current' : ''}" title="${title}">
      ${index(n)}${c('A' + n, pad(i + 1), undefined, 'serial')}
      ${c('B' + n, s.name, `<div class="asset-name">${thumbnail(s.kind, p)}<span>${s.name}</span></div>`, 'asset')}
      ${c('C' + n, S.cat.districts[s.zone])}
      ${c('D' + n, kind, `<span class="kind ${s.kind}">${kind}</span>`)}
      ${c('E' + n, p.asking || '', cash(p.asking), p.asking > s.price ? 'figure premium' : 'figure')}
      ${c('F' + n, s.price && (s.kind !== 'large' || p.owner >= 0) ? p.rent : '', rate, 'figure venue-rate')}
      ${c('G' + n, build, build || dash, p.building ? 'structure' : 'empty')}
      ${c('H' + n, owner?.name || '', owner ? `<span class="owner"><i style="background:${colors[p.owner]}"></i>${esc(owner.name)}</span>` : dash)}
      ${c('I' + n, marker || '', marker ? `<span class="condition ${p.hazard}">${marker}</span>` : '')}
      ${c('J' + n, occupied.map((j) => g.players[j].name).join('、'), `<div class="visitors">${occupied.map((j) => badge(g.players[j], j)).join('')}</div>`)}
    </tr>`
    })
    .filter(Boolean)
  const title = r?.game ? '园区资产清单' : '园区资产清单　·　示例'
  const byOwner = S.ownerFilter != null
  const ownerName = S.ownerFilter === -1 ? '待售' : esc(g.players[S.ownerFilter]?.name || '')
  const summary = byOwner
    ? `${ownerName} · ${S.cat.sites.filter((s, i) => s.anchor === i && matches(i)).length} 宗地 / ${rows.length} 格`
    : `共 ${rows.length} 项`
  const filters =
    S.filter === 'all' && !byOwner
      ? ''
      : button('filter:all', '清除筛选 ' + icon('close', 13), 'clear-filter')
  const info = `<div class="sheet-caption"><div class="flex"><b>${title}</b><span>${summary}</span>${filters}</div>
      <div class="flex">${r?.game ? `<span>第 ${pad(g.round)} 期</span><i></i>${button('briefing', icon('time', 14) + ' 园区动态', 'link-text')}` : '双击任意地块查看详情'}${button('tab:map', icon('map', 15) + '查看平面图', 'go-plan')}</div></div>`
  const lines = [
    `<tr class="quotes">${index(1)}${c(
      'A1',
      S.rules.stocks ? '片区行情' : '片区资产',
      `<div class="tickers">${
        S.rules.stocks
          ? S.cat.stocks.map((s, i) => spark(i)).join('')
          : S.cat.districts
              .map((s, i) => {
                const parts = g.plots.filter(
                  (v, j) => S.cat.sites[j].zone === i && S.cat.sites[j].anchor === j && S.cat.sites[j].price,
                )
                return button(
                  'filter:zone' + i,
                  `<div><b>${s}</b><div class="quote"><strong>${parts.filter((v) => v.owner >= 0).length}</strong>/ ${parts.length} 宗已开发</div></div>`,
                  'ticker',
                )
              })
              .join('')
      }</div>`,
      '',
      'colspan="10"',
    )}</tr>`,
    `<tr class="summary">${index(2)}${c('A2', title, info, '', 'colspan="10"')}</tr>`,
    headings(
      3,
      [
        '序号',
        '地块名称',
        '所在片区',
        '类型',
        '地价',
        '租金及费用',
        '建筑情况',
        '持有人',
        '路况',
        '当前停留',
      ],
      {
        7: button(
          'owner',
          '持有人' + icon('filter', 14),
          'owner-filter' + (byOwner ? ' active' : ''),
          'title="按持有人筛选" aria-label="按持有人筛选" aria-haspopup="true"',
        ),
      },
    ),
    ...(rows.length ? rows : ['<tr><th></th><td colspan="10" class="no-data">暂无匹配记录</td></tr>']),
  ]
  const layout = [S.grid, S.zoom, S.font, S.size].join('|')
  let table = grid.querySelector('table.ledger')
  const previous = ledgerRows.get(table)
  if (previous?.layout === layout && table.tBodies[0].rows.length === lines.length) {
    const mounted = table.tBodies[0].rows
    for (let i = 0; i < lines.length; i++) if (lines[i] !== previous.lines[i]) mounted[i].outerHTML = lines[i]
  } else {
    grid.innerHTML = shell([5.5, 15.4, 8.8, 8.3, 8.8, 10.9, 11.4, 10.1, 8.8, 12], lines.join(''), 'ledger')
    table = grid.querySelector('table.ledger')
  }
  ledgerRows.set(table, { layout, lines })
}

function logs() {
  const g = game()
  const log =
    !S.room?.game && !S.rules.stocks ? (g.log || []).filter((l) => !l.text.includes('买入')) : g.log || []
  const rows = log
    .slice()
    .reverse()
    .map((e, j) => {
      const n = j + 2,
        who = e.who >= 0 ? g.players[e.who].name : '系统'
      return `<tr>${index(n)}${c('A' + n, pad(log.length - j))}${c('B' + n, '第 ' + pad(e.round) + ' 期')}
      ${c('C' + n, who)}${c('D' + n, e.text, journalText(e), 'desc')}
      ${c('E' + n, e.delta, e.delta ? signed(e.delta) : dash, 'figure ' + (e.delta > 0 ? 'income' : e.delta < 0 ? 'expense' : ''))}</tr>`
    })
    .join('')
  return shell(
    [10, 13, 15, 46, 16],
    headings(1, ['流水号', '周期', '经办人', '内容摘要', '资金变动']) + rows,
    'journal',
  )
}
export function stockChart(i) {
  const { history, color } = quote(i)
  const lo = Math.floor((Math.min(...history) - 1) / 5) * 5,
    hi = Math.ceil((Math.max(...history) + 1) / 5) * 5
  const x = (j) => 59 + (881 * j) / (history.length - 1),
    y = (v) => 249 - (212 * (v - lo)) / (hi - lo)
  const path = history.map((v, j) => (j ? 'L' : 'M') + x(j) + ',' + y(v)).join(' ')
  return `<svg viewBox="0 0 980 290" class="stock-chart" aria-label="历史价格曲线">
    <defs><linearGradient id="price-fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${color}" stop-opacity=".15"/><stop offset="1" stop-opacity=".01" stop-color="${color}"/></linearGradient></defs>
    ${Array.from(
      { length: 5 },
      (_, j) => `<path d="M58 ${37 + 53 * j}H942" stroke="#dde4e4" stroke-dasharray="4 4"/>
      <text x="50" y="${42 + 53 * j}" text-anchor="end">${(hi - ((hi - lo) * j) / 4).toFixed(0)}</text>`,
    ).join('')}
    <path d="${path}V249H59Z" fill="url(#price-fill)"/><path d="${path}" stroke="${color}" fill="none" stroke-width="2.5" stroke-linejoin="round"/>
    ${history
      .map((v, j) => {
        const period = j - S.cat.history[i].length + 1
        const periodName = period <= 0 ? '参考 ' + (j + 1) : '第 ' + period + ' 期'
        const diff = v - history[j - 1]
        const headline = period > 0 && Math.abs(diff) * 100 > history[j - 1] * S.cat.priceLimit
        const marker = headline
          ? ' · ' + (diff > 0 ? '利好 +' : '利空 ') + ((diff / history[j - 1]) * 100).toFixed(2) + '%'
          : ''
        return `<g><title>${periodName} · ${v}${marker}</title>${
          headline
            ? `<path class="news-quote" d="M${x(j)} ${y(v) - 8}l8 8-8 8-8-8Z" fill="${diff > 0 ? '#c75f51' : '#178467'}" stroke="white" stroke-width="1.5"/>`
            : `<circle cx="${x(j)}" cy="${y(v)}" r="4" fill="white" stroke="${color}" stroke-width="2"/>`
        }
        ${(j % Math.ceil(history.length / 11) === 0 || j === history.length - 1) && j !== history.length - 2 ? `<text x="${x(j)}" y="274" text-anchor="middle">${periodName}</text>` : ''}</g>`
      })
      .join('')}</svg>`
}
function stocks() {
  const id = S.focusedStock,
    catalog = S.cat
  const p = me(),
    g = game()
  const rows = catalog.stocks
    .map((name, i) => {
      const n = i + 3,
        { price, color, pct, delta } = quote(i),
        { shares: held, profit, average } = position(p, i, price)
      return `<tr class="stock-row ${id === i ? 'active' : ''}" data-stock="${i}">${index(n)}
      ${c('A' + n, name, button('stock:' + i, esc(name) + (g.shockRound?.[i] === g.round && g.round ? ' · 已计价' : ''), 'link-text'))}${c('B' + n, price, num(price), 'figure')}
      ${c('C' + n, delta, '<span style="color:' + color + '">' + pct + '</span>', 'figure')}
      ${c('D' + n, held, undefined, 'figure')}${c('E' + n, average, undefined, 'figure')}
      ${c('F' + n, held ? profit : '—', held ? '<b class="pnl ' + trend(profit) + '">' + signed(profit) + '</b>' : '—', 'figure')}
      ${c('G' + n, '委托', button('trade:' + i, '买入 / 卖出', 'link-text'))}</tr>`
    })
    .join('')
  const { market, cap } = buyingRoom(p, g.prices, catalog.shareLimit)
  const chart = `<div class="chart-panel"><div class="between"><b>${catalog.stocks[id]}　<span class="muted">价格走势</span></b><span>常规 ±${catalog.priceLimit}% · ◆ 消息最高 ±${catalog.shockLimit}% · 含 ${catalog.history[id].length} 个开局参考价</span></div>
    ${stockChart(id)}</div>`
  const hint =
    '持仓盈亏 = 当前市值 − 持仓成本。掷骰前每只股票可买卖一笔，每笔最多 100 股，四只股票合计最多按总资产的 ' +
    catalog.shareLimit +
    '% 买入。'
  return shell(
    [19, 11, 12, 13, 14, 15, 16],
    `
    <tr class="summary">${index(1)}${c('A1', '证券持仓', `<div class="sheet-caption"><b>证券持仓</b><span>可用资金　¥ ${num(p?.cash || 0)}　　 持仓市值　¥ ${num(market)}　　 买入上限　¥ ${num(cap)}</span></div>`, '', 'colspan="7"')}</tr>
    ${headings(2, ['公司', '股价', '涨跌幅', '持有股数', '每股成本', '持仓盈亏', '交易'])}${rows}
    <tr>${index(7)}${c('A7', catalog.stocks[id], chart, '', 'colspan="7"')}</tr>
    <tr>${index(8)}${c('A8', hint, undefined, 'desc muted', 'colspan="7"')}</tr>`,
    'market',
  )
}

const expenses = [
  '办公用品采购',
  '网络专线服务',
  '设备维护费',
  '会议物料采购',
  '市内交通费',
  '打印耗材',
  '办公区域保洁',
  '快递服务',
  '系统维护服务',
  '园区绿植养护',
  '差旅住宿费',
  '日常维修费',
]
const departments = ['行政部', '财务部', '市场部', '研发部', '综合管理部', '客服部']
const budget = [960, 2400, 1850, 1300, 750, 560, 2200, 480, 3600, 880, 2120, 1570]
function report() {
  const today = new Date(),
    year = today.getFullYear(),
    month = pad(today.getMonth() + 1)
  const count = 48,
    groups = departments.map((d, i) => [pad(i + 1), d, 0, 0, 0, 0, 0])
  const data = Array.from({ length: count }, (_, i) => {
    const j = (i * 7 + Math.floor(i / 12) * 5) % 12
    const k = (i * 5 + Math.floor(i / 6) * 3) % departments.length
    const cost = budget[j],
      amount = Math.round(cost * (0.71 + ((i * 19 + 7) % 30) / 100) * 100) / 100
    const status = i < count - 9 ? '已入账' : i % 3 ? '待复核' : '待归档'
    const dept = groups[k]
    dept[2]++
    dept[3] += cost
    dept[4] += amount
    dept[5] += cost - amount
    dept[6] += status === '已入账' ? 1 : 0
    return [
      pad(i + 1),
      year + '-' + month + '-' + pad(1 + Math.floor((i * Math.max(1, today.getDate() - 1)) / count)),
      'XZ-' + (year % 100) + month + '-' + (301 + i),
      departments[k],
      expenses[j],
      cost,
      amount,
      cost - amount,
      status,
    ]
  })
  const summary = S.tab === 'summary'
  const widths = summary ? [8, 22, 12, 17, 16, 15, 10] : [6, 12, 14, 11, 16, 10, 11, 10, 10]
  const headers = summary
    ? ['序号', '归属部门', '单据数', '预算合计', '实际支出', '结余', '已入账']
    : ['序号', '业务日期', '凭证编号', '归属部门', '费用摘要', '核定预算', '支出金额', '预算结余', '审核状态']
  const title = `${year} 年 ${month} 月行政费用${summary ? '汇总' : '明细'}表`
  const body = (summary ? groups : data)
    .map((row, j) => {
      const n = j + 4
      return `<tr>${index(n)}${row
        .map((v, k) => {
          const amount = summary ? k >= 3 && k <= 5 : k >= 5 && k <= 7
          const raw = amount ? Math.round(v * 100) / 100 : v
          return c(
            col(k) + n,
            raw,
            amount ? raw.toLocaleString('en-US', { minimumFractionDigits: 2 }) : null,
            amount ? 'figure' : '',
          )
        })
        .join('')}</tr>`
    })
    .join('')
  return shell(
    widths,
    `<tr class="report-title">${index(1)}${c('A1', title, null, '', 'colspan="' + widths.length + '"')}</tr>
    <tr>${index(2)}${c('A2', '编制部门　综合管理部　　　　 金额单位　元', null, 'desc', 'colspan="' + widths.length + '"')}</tr>
    ${headings(3, headers)}${body}`,
    'report',
  )
}

export function drawSheet() {
  const grid = $('#grid')
  const body = {
    stocks,
    logs,
    report,
    summary: report,
    assets: () => renderAssets({ shell, c, index, headings }),
  }[S.tab]
  const x = grid.scrollLeft,
    y = grid.scrollTop
  if (S.tab === 'ledger') drawLedger(grid)
  else grid.innerHTML = body()
  grid.scrollTo(x, y)
  if (!$('.sheet [data-cell="' + S.selected + '"]'))
    S.selected = $('.sheet tr:not(.summary,.quotes,.headings) td')?.dataset.cell || 'A1'
  selectCell(S.selected)
}
export function selectCell(addr, reveal = false) {
  const cell = $('.sheet [data-cell="' + addr + '"]')
  if (!cell) return false
  $$('.sheet .selected,.sheet .lit').forEach((el) => el.classList.remove('selected', 'lit'))
  cell.classList.add('selected')
  S.selected = addr
  const i = cell.closest('tr').dataset.pos
  if (i !== undefined) S.pos = Number(i)
  $("[data-col='" + addr[0] + "']")?.classList.add('lit')
  $("[data-row='" + addr.slice(1) + "']")?.classList.add('lit')
  if (reveal) cell.scrollIntoView({ block: 'center', inline: 'nearest' })
  return true
}
export function navigateCell(dx, dy) {
  const rows = $$('.sheet tr').filter((tr) => tr.querySelector('td'))
  const row = rows.findIndex((tr) => tr.querySelector('.selected'))
  const cells = rows[Math.max(0, Math.min(rows.length - 1, row + dy))]?.querySelectorAll('td')
  if (!cells?.length) return
  const idx = Math.min(cells.length - 1, Math.max(0, S.selected.charCodeAt(0) - 65 + dx))
  selectCell(cells[idx].dataset.cell)
  cells[idx].scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
export function rowsForCSV() {
  if (S.tab === 'map')
    return [
      ['序号', '名称', '区域', '建筑', '租金及费用', '计费单位', '持有人'],
      ...S.cat.sites.map((s, i) => {
        const p = game().plots[i]
        return [
          pad(i + 1),
          s.name,
          S.cat.districts[s.zone],
          at(s, p),
          p.rent,
          p.building === 'hotel'
            ? '天'
            : p.building === 'lab'
              ? '免费，每 10 期 +' + p.level + ' 道具点'
              : p.building === 'gas'
                ? '基础费，另加每点 ' + S.cat.fuelStep
                : p.building === 'park'
                  ? '临街加租'
                  : s.price
                    ? '次'
                    : '',
          game().players[p.owner]?.name || '',
        ]
      }),
    ]
  return $$('.sheet tbody tr')
    .map((tr) => [...tr.querySelectorAll('[data-cell]')].map((c) => c.dataset.raw))
    .filter((row) => row.length > 1)
}
