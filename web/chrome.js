import { showNewVersion } from './updates.js'
import { soundButton } from './sound.js'
import { estateRate } from './visits.js'
import {
  S,
  $,
  esc,
  game,
  icon,
  ib,
  button,
  nameMark,
  visibleTabs,
  at,
  posName,
  posCode,
  indicator,
  isSmallScreen,
} from './ui.js'

export function chrome() {
  const r = S.room,
    show = !S.report,
    title = show ? '园区资产运营台账' : '园区行政费用统计表'
  document.title = title + ' - 在线表格'
  const person = show ? r?.members[r.you]?.name || S.name : '行政'
  $('#header').innerHTML = `<img class="brand" src="/sheet.svg" alt="表格">
    <div class="heading"><div class="title-line"><h1>${title}</h1>
    ${ib('favorite', 'star', '收藏工作表', 15, S.favorite ? 'starred' : '')}
    <span class="net ${S.connected ? '' : 'offline'}">${icon('cloud', 16)}${!show ? '本地数据' : S.connected ? '局域网已连接' : '连接中断 · DT-N401'}</span></div>
    <div class="menus">${['文件', '编辑', '视图', '数据', '帮助'].map((s, i) => button('menu:' + i, s)).join('')}</div></div>
    <div class="header-actions">
     ${show ? button('manual', icon('help', 16) + '<span>说明书</span>', 'manual-open', 'title="打开游戏说明书" aria-label="游戏说明书"') + soundButton() : ''}
     ${show ? button('cover', icon('panels', 16) + '切换报表 <kbd>' + esc(S.shortcut) + '</kbd>', 'quiet') : button('returnBook', icon('undo', 15) + '返回台账', 'return-book', `title="返回原工作表（${esc(S.shortcut)}）"`)}
     ${show ? button('share', icon('userPlus', 17) + '<span>' + (r?.game ? '房间明细' : r ? '邀请协作' : '加入协作') + '</span>', 'primary share') : ''}
     ${button('profile', nameMark(person), 'profile', `aria-label="个人设置" title="${esc(person)}"`)}
    </div>`
  showNewVersion()
  $('#toolbar').innerHTML = `<div class="tools">
    ${ib('undo', 'undo', '撤销格式', 17, '', S.undo.length ? '' : 'disabled')}${ib('redo', 'redo', '恢复格式', 17, '', S.redo.length ? '' : 'disabled')}
    ${ib('print', 'print', '打印')}${ib('copy', 'copy', '复制选中内容')}
    <i></i>${button('zoom', S.zoom + '% ' + icon('down', 12), 'tool-select')}
    <i></i>${button('font', (S.font || '微软雅黑') + icon('down', 12), 'tool-select family')}
    ${button('size', (S.size || 11) + icon('down', 12), 'tool-select size')}
    <i></i>${button('bold', '<b>B</b>', 'letter', 'title="加粗"')}${button('italic', '<em>I</em>', 'letter', 'title="斜体"')}
    ${button('underline', '<u>U</u>', 'letter', 'title="下划线"')}
    ${ib('color', 'color', '文字颜色', 18)}${ib('fill', 'bucket', '填充颜色', 18)}
    <i></i>${ib('gridlines', 'grid', '显示或隐藏网格线', 16)}
    ${button('align', icon('bars', 17) + icon('down', 11), 'tool-select', 'title="对齐方式"')}
    ${ib('wrap', 'wrap', '自动换行')}<i></i>
    ${button('currency', '¥', 'letter', 'title="货币格式"')}${button('number', '123' + icon('down', 12), 'tool-select', 'title="数字格式"')}
    <i></i>${ib('filter', 'filter', show ? '筛选地块' : '查找费用', 17, S.filter === 'all' && S.ownerFilter == null ? '' : 'chosen')}
    ${ib('search', 'search', '查找 Ctrl+F', 18)}
    </div><div class="tool-end">${show ? button('side', icon('panels', 16) + '<span>协作面板</span><span id="indicate"></span>', 'toggle-side ' + ((isSmallScreen() ? S.mobileSide : S.side) ? 'chosen' : ''), 'aria-label="切换协作面板"') : ''}</div>`
  const nav = visibleTabs()
  $('#tabs').innerHTML =
    ib('tabMenu', 'list', '工作表列表', 17) +
    `<i></i>${nav.map(([id, t, k]) => button('tab:' + id, icon(k, 15) + t, 'tab ' + (S.tab === id ? 'active' : ''))).join('')}`
  $('#workspace').classList.toggle('folded', !S.side || S.report)
  $('#workspace').classList.toggle('mobile-show', S.mobileSide && !S.report)
  status()
}

export function formula() {
  const i = S.pos,
    b = game().plots[i],
    s = S.cat.sites[i]
  const v =
    S.tab === 'map' && !s
      ? posName(i)
      : S.tab === 'map'
        ? `${posCode(i)}  ·  ${s.name}　 ${at(s, b)}${b.owner >= 0 ? '　 持有人  ' + game().players[b.owner].name : ''}${b.bonus ? '　 同街加租 +' + b.bonus + '%' : ''}${b.parkBonus ? '　 公园加租 +' + b.parkBonus + '%' : ''}${s.price && (s.kind !== 'large' || b.owner >= 0) ? '　 ' + estateRate(b) : ''}`
        : document.querySelector('.selected[data-cell]')?.dataset.raw || ''
  $('#formula').innerHTML =
    `<button class="address" data-a="goto">${S.tab === 'map' ? 'B' + (i + 4) : esc(S.selected)}${icon('down', 12)}</button><span class="fx">ƒx</span><span class="value">${esc(v)}</span>`
}
export function status() {
  const r = S.room
  $('#status').innerHTML =
    `<div class="ready">${icon('check', 14)}${S.report ? '就绪' : indicator() || '就绪'}</div><span class="sep"></span><span>${S.report ? '本地工作表' : r ? `协作编号　${r.code}` : '示例数据 · 尚未开始'}</span>
    <span id="wait-status"></span><span class="status-detail">${S.report ? '' : S.tab === 'map' ? '滚轮缩放 · 左键平移 · 右键拖转 / 翻面 · 0 复位' : S.tab === 'ledger' ? '双击地块查看详情' : ''}</span>
    <div class="zoom-controls">${ib('out', 'minus', '缩小', 14)}<input type="range" min="${S.tab === 'map' ? 55 : 70}" max="${S.tab === 'map' ? (innerWidth <= 930 ? 1800 : 1400) : 150}" step="5" value="${S.zoom}" aria-label="缩放">
    ${ib('in', 'plus', '放大', 14)}<span class="scale">${S.zoom}%</span></div>`
}
