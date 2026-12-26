import { S, $, $$, esc, ib, icon, button, toast, visibleTabs, put, game } from './ui.js'
import { selectCell, navigateCell, cellId, rowsForCSV } from './sheets.js'
import { formula, chrome, status } from './chrome.js'
import { zoomMap } from './map.js'

let redraw, go
const pop = () => $('#popup')
export function setupBook(render, switchTab) {
  redraw = render
  go = switchTab
}
export function closeMenus(clearSearch = true) {
  pop().hidden = true
  pop().innerHTML = ''
  if (clearSearch) {
    $('#search').hidden = true
    $('#search').innerHTML = ''
  }
}
export function menu(node, items) {
  const p = pop()
  closeMenus()
  p.innerHTML = items
    .filter((x) => x)
    .map(([key, title, k = '', tip = '', selected = false]) =>
      key === '-'
        ? '<hr>'
        : button(
            key,
            (k ? icon(k, 16) : '') + title + (tip ? `<span>${tip}</span>` : ''),
            selected ? 'selected' : '',
          ),
    )
    .join('')
  const b = node?.getBoundingClientRect() || { left: 10, bottom: 65 }
  p.hidden = false
  p.style.left = Math.max(6, Math.min(innerWidth - p.offsetWidth - 9, b.left)) + 'px'
  p.style.top = Math.max(6, Math.min(innerHeight - p.offsetHeight - 9, b.bottom + 5)) + 'px'
}
const tableTabs = () => visibleTabs().map(([k, n, ic]) => ['tab:' + k, n, ic, '', S.tab === k])
export function ownerOptions() {
  const g = game()
  const count = (seat) =>
    S.cat.sites.filter((s, i) => s.price && s.anchor === i && g.plots[i].owner === seat).length + ' 宗'
  return [
    ['owner:all', '全部持有人', '', '', S.ownerFilter == null],
    ...g.players.map((p, i) => [
      'owner:' + i,
      esc(p.name) + (S.room?.you === i ? '（我）' : ''),
      '',
      count(i),
      S.ownerFilter === i,
    ]),
    ['-'],
    ['owner:-1', '待售地块', '', count(-1), S.ownerFilter === -1],
  ]
}
const filterOptions = () => [
  ['owner', '按持有人筛选', 'filter', '›', S.ownerFilter != null],
  ['-'],
  ...[
    ['all', '全部地块'],
    ['vacant', '待售地块'],
    ['mine', '我的地产'],
    ['large', '大地'],
    ['small', '小地'],
    ['special', '公共设施与道路'],
    ['road', '临时路况'],
    ...S.cat.districts.map((n, i) => ['zone' + i, n]),
  ].map(([k, label]) => [
    'filter:' + k,
    label,
    '',
    '',
    S.filter === k && (k !== 'all' || S.ownerFilter == null),
  ]),
]
const undoRedo = () => [
  ['undo', '撤销格式', 'undo', 'Ctrl+Z'],
  ['redo', '恢复格式', 'redo', 'Ctrl+Y'],
]
const menus = () => [
  [
    ['export', '导出当前工作表', 'download', 'CSV'],
    ['print', '打印工作表', 'print', 'Ctrl+P'],
    ['-'],
    !S.report && ['rules', '房间设置', 'settings'],
    !S.report && ['prefs', '个人设置', 'panels'],
    !S.report && S.room && ['leave', '退出协作', 'exit'],
  ],
  [...undoRedo(), ['-'], ['copy', '复制内容', 'copy', 'Ctrl+C'], ['search', '查找', 'search', 'Ctrl+F']],
  [
    ...tableTabs(),
    ['-'],
    ['gridlines', '网格线', S.grid ? 'check' : 'grid'],
    !S.report && ['side', '协作面板', 'panels'],
    !S.report && ['cover', '切换报表', 'eye', esc(S.shortcut)],
  ],
  S.report
    ? [
        ['tab:report', '费用明细', 'list'],
        ['tab:summary', '部门汇总', 'chart'],
        ['export', '导出 CSV', 'download'],
      ]
    : [...filterOptions(), ['-'], ['briefing', '园区动态', 'chart'], ['gallery', '建筑等级对照', 'build']],
  S.report
    ? [['reportHelp', '使用说明', 'help']]
    : [
        ['manual', '游戏说明书', 'help'],
        ['guide', '快速上手', 'help'],
        ['eventBook', '随机事件图鉴', 'star'],
        ['roadInfo', '路面图例', 'map'],
        ['gallery', '建筑等级对照', 'build'],
        ['prefs', '个人设置', 'settings'],
        [
          'updates',
          '版本与更新',
          'download',
          S.update?.phase === 'available' ? '有新版' : esc(S.version === 'dev' ? '开发版' : S.version || ''),
        ],
      ],
]
const formatKeys = [
  'bold',
  'italic',
  'underline',
  'wrap',
  'color',
  'fill',
  'currency',
  'align',
  'number',
  'font',
  'size',
  'gridlines',
]
export function syncFormat() {
  const f = S.formats[cellId(S.selected)] || {}
  for (const k of formatKeys) {
    const item = $('#toolbar [data-a="' + k + '"]')
    if (item) {
      item.disabled = S.tab === 'map'
      item.classList.toggle('chosen', k === 'gridlines' ? !S.grid : !!f[k])
      if (S.tab === 'map') item.title = '请在表格视图设置格式'
    }
  }
  const a = $('[data-a="undo"]'),
    b = $('[data-a="redo"]')
  if (a) a.disabled = !S.undo.length || S.tab === 'map'
  if (b) b.disabled = !S.redo.length || S.tab === 'map'
}
function format(key, value) {
  if (S.tab === 'map') {
    toast('请先选择一张表格')
    return
  }
  const addr = cellId(S.selected),
    old = { ...S.formats[addr] },
    next = { ...old }
  next[key] = value ?? !old[key]
  S.undo.push({ addr, old, next })
  if (S.undo.length > 120) S.undo.shift()
  S.redo = []
  S.formats[addr] = next
  redraw()
}
function history(undo) {
  if (S.tab === 'map') return
  const from = undo ? S.undo : S.redo,
    to = undo ? S.redo : S.undo,
    step = from.pop()
  if (!step) return
  to.push(step)
  S.formats[step.addr] = undo ? step.old : step.next
  redraw()
}
export async function copyText(text, success = '已复制') {
  let copied = false
  const focus = document.activeElement
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      copied = true
    } catch {
      // Some browsers expose the API but deny writes to HTTP or unfocused tabs.
    }
  }
  if (!copied) {
    const tmp = document.createElement('textarea')
    tmp.value = text
    tmp.readOnly = true
    tmp.style.cssText = 'position:fixed;left:-2000px;top:0'
    document.body.append(tmp)
    try {
      tmp.select()
      copied = document.execCommand('copy')
    } catch {
      copied = false
    } finally {
      tmp.remove()
      focus?.focus?.({ preventScroll: true })
    }
  }
  toast(copied ? success : '浏览器未允许复制，请手动复制选中内容')
  return copied
}
function csv() {
  const rows = rowsForCSV()
  const quote = (x) => {
    const s = String(x)
    const safe = /^[\s]*[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s) ? "'" + s : s
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const blob = new Blob(['\uFEFF', rows.map((r) => r.map(quote).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.href = url
  a.download = (visibleTabs().find((t) => t[0] === S.tab)?.[1] || '工作表') + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function find(dir = 0) {
  const query = $('#find')?.value.trim().toLowerCase()
  if (!query) {
    $('#found').textContent = ''
    return
  }
  const hits = $$('.sheet td[data-cell]').filter((el) => el.dataset.raw.toLowerCase().includes(query))
  if (!hits.length) {
    $('#found').textContent = '无结果'
    return
  }
  let n = hits.findIndex((el) => el.dataset.cell === S.selected)
  if (n < 0) n = 0
  else n = (n + dir + hits.length) % hits.length
  selectCell(hits[n].dataset.cell, true)
  formula()
  $('#found').textContent = n + 1 + ' / ' + hits.length
}
export function search() {
  if (S.tab === 'map') go('ledger')
  closeMenus()
  const b = $('#search')
  b.hidden = false
  b.innerHTML = `<input id="find" placeholder="查找工作表" autocomplete="off"><small id="found"></small>${ib('prev', 'up', '上一项', 14)}${ib('next', 'down', '下一项', 14)}${ib('closeSearch', 'close', '关闭查找', 14)}`
  $('#find').focus()
  $('#find').oninput = () => find()
  $('#find').onkeydown = (e) => {
    if (e.key === 'Enter') find(e.shiftKey ? -1 : 1)
  }
}
function zoom(value) {
  if (S.tab === 'map') zoomMap(value)
  else {
    S.zoom = S.sheetZoom = Math.max(70, Math.min(150, Number(value)))
    $('.sheet').style.zoom = S.zoom / 100
    $$('.scale').forEach((el) => (el.textContent = S.zoom + '%'))
    $('[data-a="zoom"]').innerHTML = S.zoom + '% ' + icon('down', 12)
    $('#status input').value = S.zoom
  }
}
export function bookAction(a, node) {
  const [k, v, t] = a.split(':')
  const next = (l, vs) =>
    menu(
      node,
      vs.map((x) => ['set:' + l + ':' + x, x]),
    )
  switch (k) {
    case 'menu':
      menu(node, menus()[+v])
      break
    case 'tabMenu':
      menu(node, tableTabs())
      break
    case 'favorite':
      S.favorite = !S.favorite
      put('favorite', S.favorite ? '1' : '0')
      node?.classList.toggle('starred', S.favorite)
      break
    case 'goto': {
      const options =
        S.tab === 'map'
          ? S.cat.streets.map((s) => ['locatePos:' + s.start, s.name])
          : $$('.sheet tr td:first-of-type')
              .slice(0, 160)
              .map((el) => [
                'cell:' + el.dataset.cell,
                esc(el.dataset.cell + '　' + el.dataset.raw.slice(0, 12)),
              ])
      menu(node, options)
      break
    }
    case 'cell':
      selectCell(v, true)
      formula()
      syncFormat()
      break
    case 'zoom':
      next(
        'zoom',
        S.tab === 'map' ? [70, 85, 100, 125, 150, 200, 300, 500, 800, 1200] : [70, 85, 100, 110, 125, 150],
      )
      break
    case 'in':
    case 'out':
      zoom(S.zoom + (k === 'in' ? 10 : -10))
      break
    case 'print':
      window.print()
      break
    case 'copy':
      void copyText($('#formula .value')?.textContent || '')
      break
    case 'export':
      csv()
      break
    case 'undo':
    case 'redo':
      history(k === 'undo')
      break
    case 'bold':
    case 'italic':
    case 'underline':
    case 'wrap':
      format(k)
      break
    case 'currency':
      format('number', 'money')
      break
    case 'font':
      next('font', ['微软雅黑', '宋体', '楷体', 'Arial'])
      break
    case 'size':
      next('size', [9, 10, 11, 12, 14, 16, 18])
      break
    case 'number':
      menu(node, [
        ['set:number:', '常规'],
        ['set:number:dec', '两位小数'],
        ['set:number:money', '人民币'],
      ])
      break
    case 'align':
      menu(node, [
        ['set:align:left', '左对齐', 'bars'],
        ['set:align:center', '居中', 'center'],
        ['set:align:right', '右对齐', 'alignRight'],
      ])
      break
    case 'color':
    case 'fill': {
      const choices =
        k === 'fill'
          ? ['#ffffff', '#fbeed8', '#e7f4ea', '#f9e8e7', '#e9f1fa', '#ede9f6']
          : ['#293b40', '#936621', '#147657', '#bb4d4d', '#385996', '#755e99']
      menu(node, [
        ['set:' + k + ':', '自动'],
        ...choices.map((value, i) => [
          'set:' + k + ':' + value,
          `<i class="swatch" style="background:${value}"></i>${['默认', '橙色', '绿色', '红色', '蓝色', '紫色'][i]}`,
        ]),
      ])
      break
    }
    case 'set':
      if (v === 'zoom') zoom(+t)
      else if (v === 'font' || v === 'size') {
        S[v] = t
        chrome()
        redraw()
      } else format(v, t)
      break
    case 'gridlines':
      S.grid = !S.grid
      redraw()
      break
    case 'owner':
    case 'filter':
      if (S.report) {
        search()
        break
      }
      if (!v) {
        const anchor = node?.isConnected ? node : $('[data-a="filter"]')
        menu(anchor, k === 'owner' ? ownerOptions() : filterOptions())
        break
      }
      if (k === 'owner') {
        S.ownerFilter = v === 'all' ? null : Number(v)
        if (['mine', 'vacant', 'special'].includes(S.filter)) S.filter = 'all'
      } else {
        S.filter = v
        if (['all', 'mine', 'vacant', 'special'].includes(v)) S.ownerFilter = null
      }
      if (S.tab !== 'ledger') go('ledger')
      else {
        chrome()
        redraw()
        $('#grid').scrollTop = 0
      }
      break
    case 'search':
      search()
      break
    case 'prev':
    case 'next':
      find(k === 'prev' ? -1 : 1)
      break
    case 'closeSearch':
      closeMenus()
      break
    default:
      return false
  }
  return true
}
export function arrow(key) {
  if (S.tab === 'map') return
  const [x, y] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key]
  navigateCell(x, y)
  formula()
  syncFormat()
}
export function setZoom(value) {
  zoom(value)
}
