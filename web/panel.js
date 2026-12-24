import {
  S,
  icon,
  ib,
  num,
  esc,
  pad,
  signed,
  button,
  game,
  mine,
  kindName,
  host,
  waitLabel,
  canRemind,
  locationName,
  dieText,
  posCode,
  netFee,
  posName,
} from './ui.js'
import { portrait } from './people.js'
import { roomLinks } from './invite.js'
import { miniature, displayLevel } from './symbols.js'

const main = (a, t, disabled = false) => button(a, t, 'primary main-op', disabled ? 'disabled' : '')
const sub = (a, t) => button(a, t, 'outline main-op')
function heading() {
  return `<div class="panel-title between"><h2>${icon('users', 18)}协作面板</h2>
    <div class="flex">${ib('roomMenu', S.room ? 'more' : 'settings', '设置菜单', 18)}
    ${ib('side', 'close', '收起面板', 16)}</div></div>`
}
function segments(a, values, selected, unit) {
  return `<div class="segments">${values.map((n) => button(a + ':' + n, n + ' ' + unit, n === selected ? 'on' : '')).join('')}</div>`
}
function shortcuts() {
  return `<div class="shortcuts"><div class="between"><b>快捷操作</b>${button('guide', '使用指南 ' + icon('right', 13), 'green')}</div>
    <p>切换费用报表 <kbd>${esc(S.shortcut)}</kbd></p><p>推进一回合 <kbd>空格</kbd></p><p>重置地图视角 <kbd>0</kbd></p>
    </div>`
}
function lobby() {
  const create = S.mode === 'new',
    r = S.room
  if (!r)
    return `<div class="panel-body">
    <section class="start-section">
      <div class="segments mode">${button('mode:new', '新建协作', create ? 'on' : '')}${button('mode:join', '加入协作', create ? '' : 'on')}</div>
      <label for="nickname">我的署名</label><div class="edit-line"><input id="nickname" value="${esc(S.name)}" placeholder="输入署名" maxlength="12" autocomplete="off">
        ${ib('shuffle', 'cycle', '随机署名', 15)}</div>
      ${
        create
          ? `<label>参与人数</label>${segments('limit', [2, 3, 4], S.limit, '人')}
        <label>经营周期</label>${segments('rounds', [20, 40, 60], S.rounds, '期')}
        ${button('rules', icon('settings', 16) + '玩法设置<span>' + Object.values(S.setup).filter(Boolean).length + ' 项已启用</span>' + icon('right', 14), 'options-link')}
        <div class="launch-buttons">${main('create', icon('plus', 18) + '创建房间')}${sub('quick', '单人开始 · ' + (S.limit - 1) + ' 位人机')}</div>
        <p class="caption">创建后可邀请同一局域网的同事。开始时空位由人机补齐，真人回合不限时。</p>`
          : `<label for="roomcode">协作编号</label><input class="text-in" id="roomcode" maxlength="6" placeholder="输入 6 位房间号" inputmode="numeric" pattern="[0-9]{6}" value="${esc(S.code)}">
          <div class="launch-buttons" style="margin-top:14px">${main('join', icon('userPlus', 18) + '加入房间')}</div>
          <p class="caption">请使用房主发来的局域网网址。房间号只在同一个服务器上有效。</p>`
      }
    </section>${shortcuts()}
  </div>`
  const isHost = host(),
    empty = r.limit - r.members.length
  return `<div class="panel-body"><section class="waiting">
    <div class="between"><h3>等待成员加入</h3><span class="muted">${r.members.length} / ${r.limit} 人</span></div>
    <div class="room-code"><div><small>协作编号</small><strong>${r.code}</strong></div><div class="invite-actions">${button('share', icon('link', 15) + '邀请', 'outline')}${roomLinks(r).length ? button('copyLink:0', '复制链接', 'primary') : ''}</div></div>
    ${Array.from({ length: r.limit }, (_, i) => {
      const m = r.members[i]
      return `<div class="member-line">${m ? portrait(i, 31) : '<span class="placeholder">' + icon('plus', 15) + '</span>'}
       <div class="member-name">${m ? esc(m.name) : '空位 · 开始时人机补齐'}</div>${m ? `<small>${!m.online ? '离线' : i === r.host ? '房主' : i === r.you ? '我' : '在线'}</small>${isHost && i !== r.you ? ib('kick:' + i, 'close', '移除此成员', 13) : ''}` : ''}</div>`
    }).join('')}
    ${button('rules', icon('settings', 16) + '玩法设置 <span>' + r.limit + ' 人 · ' + r.rounds + ' 期</span>' + icon('right', 14), 'options-link')}
    ${isHost ? main('start', empty ? '开始 · 补齐 ' + empty + ' 位人机' : '开始经营') : main('ready', '等待房主开始', true)}
    ${button('leave', '退出协作', 'muted leave-link')}
  </section>${feed(null)}</div>`
}

export function panel() {
  const r = S.room
  if (!r?.game) return heading() + lobby()
  const g = r.game,
    p = g.players[g.current]
  return (
    heading() +
    `<div class="panel-body">
    <section class="members">
      ${r.saveFailed ? '<div class="callout warn">本机存档写入失败。请提醒房主检查存档目录和可用空间。</div>' : ''}
      <div class="between period"><h3>第 ${pad(g.round)} <span>/ ${g.rounds} 期</span></h3>
      ${button('hot', '热点 · ' + S.cat.districts[g.hot] + ' ' + icon('info', 13), 'hot')}</div>
      <div class="people head"><span>参与成员</span><span>可用资金</span><span>净资产</span></div>
      ${g.players
        .map((a, i) => {
          const m = r.members[i],
            tag = m.bot ? '人机' : !m.online ? '离线' : m.auto ? '托管' : i === r.you ? '我' : ''
          return `<button class="people ${i === g.current && g.phase !== 'done' ? 'active' : ''} ${a.out ? 'out' : ''}" data-a="person:${i}" title="${esc(a.name + ' · ' + locationName(a) + ' · ' + tag)}">
         <span>${portrait(i, 28)}<span class="person-name">${esc(a.name)}</span>${tag ? '<small>' + tag + '</small>' : ''}</span>
         <span>${a.out ? '已破产' : num(a.cash)}</span><span>${num(a.worth)}</span></button>`
        })
        .join('')}
    </section>
    <section class="operation">${decisions(g, p)}</section>
    ${feed(g)}
  </div>`
  )
}
function walkIcon() {
  return '<svg class="ic" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="4" r="2"/><path d="M6 13l2-4 5-2 3 4 4 1M13 8l-2 6-5 7m5-7 5 2 1 6"/></svg>'
}
function transport(g, r) {
  const option = [
    ['walk', '步行', '1'],
    ['bike', '自行车', '2'],
    ['car', '汽车', '3'],
  ]
  const count = { walk: 1, bike: 2, car: 3 }[S.modeTravel]
  return `<div class="travel">${option
    .map(([a, name, n]) => {
      const owned = r.hand?.includes(a)
      const can = a === 'walk' || (!g.used && owned)
      const tip = can ? n + ' 颗骰子' : !owned ? '需要' + name + '道具' : '本期已用过主动工具'
      return button(
        'travel:' + a,
        (a === 'walk' ? walkIcon() : icon(a, 19)) + '<span>' + name + '</span>',
        a === S.modeTravel ? 'travel-active' : '',
        `title="${tip}" ${can ? '' : 'disabled'}`,
      )
    })
    .join('')}</div>
    ${button('roll', icon('arrow', 19) + `掷 ${count} 颗骰子　${count}–${count * 6} 格 <kbd>空格</kbd>`, 'primary main-op roll-now', S.connected ? '' : 'disabled')}`
}
function choose(g, s, p) {
  const r = S.room,
    b = g.plots[p.pos]
  const cancel = button('skip', g.phase === 'release' ? '休息一期' : '跳过', 'outline')
  const decide = (body, label, cost) => {
    const no = g.cost > p.cash
    return (
      body +
      `<div class="decide">${main('accept:0', label + (cost ? ' ' + netFee(g.cost) : ''), no)}${cancel}</div>`
    )
  }
  switch (g.phase) {
    case 'roll':
      return transport(g, r)
    case 'buy':
      if (s.kind === 'large')
        return `<p class="caption">购入连续三格并建造 · ${netFee(g.cost)}</p>
        <div class="big-choice">${S.cat.buildings.map((a, i) => button('accept:' + i, miniature('large', { owner: r.you, level: 1, building: a.id }) + '<b>' + a.name + '</b><small>' + ['高租金', '定期收入', '过路费'][i] + '</small>', 'outline', `title="${esc(a.effect)}"`)).join('')}</div>
        <div class="between">${button('property:' + p.pos, '查看不同建筑收益', 'green')}${cancel}</div>`
      return decide(
        `<div class="hint-strip">${miniature('small', { owner: r.you, building: 'house', level: 1 })}<span>购入并新建独栋平房<br><small>${s.street} · 基准租金 ${num(s.base)}</small></span></div>`,
        '买地',
        true,
      )
    case 'upgrade': {
      const to = { ...b, level: b.level + 1 }
      return decide(
        `<div class="hint-strip">${miniature(s.kind, to)}<span>${displayLevel(b)} → ${displayLevel(to)}<br><small>现场建设享半价优惠</small></span></div>`,
        b.level ? '升级' : '重建',
        true,
      )
    }
    case 'release':
      return decide(
        `<p class="caption">${p.status === 'jail' ? '服刑' : '住院'}剩余 ${p.wait} 期，期间不收租。离开后还需走 5 格并回主路。</p>`,
        '提前离开',
        true,
      )
    case 'lottery':
      return `<p class="caption">免费选一注，本期奖池 ${netFee(g.pot)}</p>${numbers('accept')}<div class="right-align">${cancel}</div>`
    case 'supply':
    case 'shop':
      return `<p class="caption">${g.cost ? '采购一件 · ¥ 300' : '免费领取一件'}</p>
      <div class="offer-grid">${g.offered.map((id, i) => button('offer:' + i, S.cat.tools[id].name, 'outline', `title="${esc(S.cat.tools[id].help)}"`)).join('')}</div>
      <div class="right-align">${cancel}</div>`
  }
  return ''
}
export function numbers(a) {
  return `<div class="numbers">${Array.from({ length: S.cat.numbers }, (_, i) => button(a + ':' + (i + 1), pad(i + 1), 'outline')).join('')}</div>`
}
function decisions(g, p) {
  const r = S.room,
    s = S.cat.sites[p.pos],
    m = r.members[r.you],
    current = r.members[g.current]
  if (g.phase === 'done') {
    return `<h3>核算完成</h3><p class="caption">第一名 · ${esc(g.players[g.ranking[0]].name)}　净资产 ${netFee(g.players[g.ranking[0]].worth)}</p>
      ${main('results', '查看排名与结算')}${host() ? button('restart', '再来一局', 'green leave-link') : ''}${button('leave', '退出协作', 'muted leave-link')}`
  }
  const active = mine(),
    title = r.paused
      ? '已暂停'
      : active
        ? g.phase === 'roll'
          ? '轮到你了'
          : '请确认本次操作'
        : (current.bot ? '人机 · ' : current.auto ? '托管 · ' : '等待 ') + esc(p.name)
  const elapsed =
    current.bot || current.auto || r.paused
      ? ''
      : `<span class="timer" title="已等待时长，不限时">${icon('time', 14)}已等 <span class="elapsed">${waitLabel()}</span>${canRemind(g.current) ? ib('remind:' + g.current, 'copy', '复制私聊提醒', 14, 'remind') : ''}</span>`
  const report = g.last?.dice?.length ? dieText(g.last.dice) : '指定'
  const last = g.last
    ? `<button data-a="property:${g.last.to}" class="last-step">上次 · ${esc(g.players[g.last.who].name)}　${report} → ${posName(g.last.to)}</button>`
    : ''
  let control = ''
  if (r.paused) control = host() ? main('pause', '继续经营') : main('hold', '等待房主继续', true)
  else if (m.auto) control = main('auto:0', '收回托管')
  else if (active) control = choose(g, s, p)
  else
    control = button(
      'locate:' + g.current,
      icon('focus', 15) +
        (current.bot
          ? '人机操作中'
          : current.auto
            ? '托管操作中'
            : (!current.online ? '已离线 · ' : '') + '等待' + (g.phase === 'roll' ? '掷骰' : '确认')),
      'outline main-op',
    )
  const tools = [
    ['hand', 'case', '工具 ' + (r.hand?.length || 0)],
    ['build', 'build', '建设'],
  ]
  if (S.rules.lottery) tools.push(['ticket', 'ticket', '彩票'])
  if (S.rules.stocks) tools.push(['stocks', 'chart', '股票'])
  const warning = g.plots.findIndex((b, i) => b.owner === r.you && b.due && S.cat.sites[i].anchor === i)
  const urgent =
    warning >= 0
      ? button('property:' + warning, '拆除提醒 · ' + posName(warning) + '　查看申诉', 'warning')
      : ''
  return `<div class="between"><h3 class="turn-title ${active ? 'turn-on' : ''}">${title}</h3>${elapsed}</div>
    <div class="location">${icon('pin', 15)} ${posCode(p.pos)}　${locationName(p)}
    ${s ? '<span>·</span>' + kindName[s.kind] : ''}${p.detour ? ' · 反向 ' + p.detour + ' 次' : ''}</div>
    ${urgent}${control}
    <div class="utilities" style="grid-template-columns:repeat(${tools.length},1fr)">${tools.map(([a, k, t]) => button(a, icon(k, 18) + t)).join('')}</div>
    ${last}`
}
function feed(g) {
  const r = S.room,
    comments = S.sub === 'comments' || !g,
    all = r.comments || []
  const events = g
    ? g.log
        .slice(-18)
        .reverse()
        .map(
          (
            l,
          ) => `<div class="entry"><span class="when">${pad(l.round)} 期</span><div>${l.who >= 0 ? '<b>' + esc(g.players[l.who].name) + '</b>　' : ''}${esc(l.text)}
    ${l.delta ? ` <span class="delta ${l.delta > 0 ? 'plus' : ''}">${signed(l.delta)}</span>` : ''}</div></div>`,
        )
        .join('')
    : ''
  const notes =
    all.map((x) => `<div class="entry"><div><b>${esc(x.name)}</b>　${esc(x.body)}</div></div>`).join('') ||
    '<p class="caption">仅本房间成员可见</p>'
  return `<section class="feed"><div class="feed-title">
      ${g ? button('events', '近期动态', comments ? '' : 'selected-feed') : ''}
      ${button('comments', '批注' + (all.length ? ' ' + all.length : ''), comments ? 'selected-feed' : '')}
      ${g ? ib('tab:logs', 'list', '全部流水', 16) : ''}</div>
    <div class="feed-items">${comments ? notes : events}</div>
    ${comments ? `<div class="comment-box"><input maxlength="60" id="comment" placeholder="添加房间批注…" value="${esc(S.comment)}">${ib('post', 'plane', '发送批注')}</div>` : ''}
  </section>`
}
