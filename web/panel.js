import { journal } from './journal.js'
import { issueLink } from './newspaper.js'
import { landingCardReady, directTool } from './targeting.js'
import { briefing } from './holdings.js'
import { drawReceipt } from './commerce.js'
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
import { landingText } from './movement-notice.js'
import { summaryStrip } from './activity.js'
import { ticketStatus } from './lottery.js'
import { waitLabelFor, stayPanel } from './visits.js'
import { roundChoices, victoryLabel, achieved, colors } from './ui.js'
import { portrait, rolePortrait, team } from './people.js'
import { roomLinks } from './invite.js'
import { miniature, displayLevel } from './symbols.js'

const main = (a, t, disabled = false) => button(a, t, 'primary main-op', disabled ? 'disabled' : '')
const sub = (a, t) => button(a, t, 'outline main-op')
export function panelHeading(r = S.room) {
  const live = r?.game && r.game.phase !== 'done'
  const settings = button('roomMenu', icon('settings', 16) + '设置', 'panel-command', 'title="房间与个人设置"')
  const close = ib('side', 'close', '仅收起面板，保留席位', 16)
  if (!r)
    return `<div class="panel-title between"><h2>${icon('users', 18)}协作面板</h2><div class="flex">${settings}${close}</div></div>`

  const actions = []
  if (live && !r.game.players[r.you].out) {
    const auto = !!r.members[r.you].auto
    actions.push(button(auto ? 'auto:0' : 'auto:1', icon(auto ? 'undo' : 'cycle', 16) + (auto ? '收回' : '托管'),
      'panel-command', `aria-pressed="${auto}" title="${auto ? '收回托管，自己操作' : '暂时交给人机托管，随时可以收回'}"`))
  }
  if (live && r.host === r.you)
    actions.push(button('pause', icon(r.paused ? 'play' : 'pause', 16) + (r.paused ? '继续' : '暂停'),
      'panel-command', `aria-pressed="${!!r.paused}" title="${r.paused ? '继续全房间的对局' : '暂停全房间的对局'}"`))
  else actions.push(button('share', icon('users', 16) + (r.game ? '成员' : '邀请'), 'panel-command'))
  actions.push(settings)
  return `<div class="panel-title room-controls" role="group" aria-label="房间操作">
    ${actions.join('')}<i aria-hidden="true"></i>
    ${button('leave', icon('exit', 16) + '退出', 'panel-command leave-game', 'title="退出房间"')}
    ${close}</div>`
}
function segments(a, values, selected, unit) {
  return `<div class="segments ${a === 'rounds' ? 'round-choices' : ''}">${values.map((n) => button(a + ':' + n, n + ' ' + unit, n === selected ? 'on' : '')).join('')}</div>`
}
function shortcuts() {
  return `<div class="shortcuts"><div class="between"><b>快捷操作</b>${button('guide', '使用指南 ' + icon('right', 13), 'green')}</div>
    <p>切换费用报表 <kbd>${esc(S.shortcut)}</kbd></p><p>推进一回合 <kbd>空格</kbd></p><p>重置地图视角 <kbd>0</kbd></p>
    </div>`
}
export function characterPicker(room = S.room) {
  const selected = room ? room.members[room.you]?.role ?? room.you : S.role
  const names = ['绿色', '蓝色', '橙色', '紫色']
  return `<div class="character-field">
    <div class="between"><span>我的角色</span>${button('characters', '3D 预览与试听' + icon('right', 13), 'green', 'title="预览角色，选择不影响出场顺序"')}</div>
    <div class="character-picks" role="group" aria-label="选择我的角色">${team.map((t, i) => {
      const taken = room?.members.find((m, j) => j !== room.you && (m.role ?? j) === i)
      const active = selected === i
      const title = names[i] + ' · ' + t.name + (taken ? '（' + esc(taken.name || '玩家') + '已选）' : '')
      return button('role:' + i, rolePortrait(i, 35) + '<span>' + (taken ? '已选' : t.name) + '</span>' +
        (active ? '<i aria-hidden="true">✓</i>' : ''), 'character-pick',
        `style="--role-color:${t.ink}" aria-label="${title}" title="${title}" aria-pressed="${active}" ${taken ? 'disabled' : ''}`)
    }).join('')}</div></div>`
}

function lobby() {
  const create = S.mode === 'new',
    r = S.room
  if (!r)
    return `<div class="panel-body">
    <section class="start-section">
      ${button('backups', icon('cycle', 18) + '<span><b>从备份恢复对局</b><small>当前为示例 · 继续人机或联机进度</small></span>' + icon('right', 15), 'open-backups')}
      <div class="segments mode">${button('mode:new', '新建协作', create ? 'on' : '')}${button('mode:join', '加入协作', create ? '' : 'on')}</div>
      <label for="nickname">我的署名</label><div class="edit-line"><input id="nickname" value="${esc(S.name)}" placeholder="输入署名" maxlength="12" autocomplete="off">
        ${ib('shuffle', 'cycle', '随机署名', 15)}</div>
      ${create ? characterPicker(null) : ''}
      ${
        create
          ? `<label>参与人数</label>${segments('limit', [2, 3, 4], S.limit, '人')}
        <label>经营周期</label>${segments('rounds', roundChoices, S.rounds, '期')}
        ${button('rules', '<span>胜利条件</span><b>' + victoryLabel(S.setup) + '</b>' + icon('right', 14), 'goal-edit')}
        ${button('rules', icon('settings', 16) + '玩法设置<span>' + Object.values(S.setup).filter((v) => v === true).length + ' 项已启用</span>' + icon('right', 14), 'options-link')}
        <div class="launch-buttons">${main('create', icon('plus', 18) + '创建房间')}${sub('quick', '单人开始 · ' + (S.limit - 1) + ' 位人机')}</div>
        <p class="caption">创建后可邀请同一局域网的同事。开始时空位由人机补齐，真人回合不限时。</p>`
          : `<label for="roomcode">协作编号</label><input class="text-in" id="roomcode" maxlength="6" placeholder="输入 6 位房间号" inputmode="numeric" pattern="[0-9]{6}" value="${esc(S.code)}">
          <div class="launch-buttons" style="margin-top:14px">${main('join', icon('userPlus', 18) + '加入房间')}</div>
          <p class="caption">请使用房主发来的局域网网址。加入后可在准备区选择空闲角色。</p>`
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
      return `<div class="member-line">${m ? rolePortrait(m.role ?? i, 31) : '<span class="placeholder">' + icon('plus', 15) + '</span>'}
       <div class="member-name">${m ? esc(m.name) : '空位 · 开始时人机补齐'}</div>${m ? `<small>${!m.online ? '离线' : i === r.host ? '房主' : i === r.you ? '我' : '在线'}</small>${isHost && i !== r.you ? ib('kick:' + i, 'close', '移除此成员', 13) : ''}` : ''}</div>`
    }).join('')}
    ${characterPicker(r)}
    <p class="caption">${victoryLabel(r.rules)}</p>
    ${button('rules', icon('settings', 16) + '玩法设置 <span>' + r.limit + ' 人 · ' + r.rounds + ' 期</span>' + icon('right', 14), 'options-link')}
    ${isHost ? main('start', empty ? '开始 · 补齐 ' + empty + ' 位人机' : '开始经营') : main('ready', '等待房主开始', true)}
  </section>${feed(null)}</div>`
}

export function panel() {
  const r = S.room
  if (!r?.game)
    return panelHeading() + '<div id="holding" class="demo-holding" data-focus="-1" hidden></div>' + lobby()
  const g = r.game,
    p = g.players[g.current]
  if (S.feedOpen) {
    const own = !r.paused && g.current === r.you && g.phase !== 'done' && !r.members[r.you].auto
    const status = g.phase === 'done' ? '已结算' : r.paused ? '已暂停' : own ? '轮到你了' : esc(p.name) + ' 行动中'
    return panelHeading() + `<div class="panel-body feed-open">
      ${button('feedToggle', `${icon('left', 15)} 返回操作 <span>第 ${pad(g.round)} 期 · ${status}</span>`,
        'feed-back' + (own ? ' my-turn' : ''), 'aria-expanded="true"')}
      ${r.saveFailed ? '<p class="callout warn">[DT-D201] 本机存档写入失败，请检查存档目录。</p>' : ''}
      ${feed(g)}
    </div>`
  }
  const target = g.phase === 'done' ? g.ranking[0] : g.current
  const order = g.players.map((_, i) => (i + (g.first || 0)) % g.players.length)
  return (
    panelHeading() +
    `<div class="panel-body">
    <section class="members">
      ${r.saveFailed ? '<div class="callout warn">[DT-D201] 本机存档写入失败。请提醒房主检查存档目录和可用空间。</div>' : ''}
      <div class="between period"><h3>第 ${pad(g.round)} <span>/ ${g.rounds} 期</span></h3>
      ${button('briefing', icon('time', 14) + ' 园区动态 ' + icon('right', 12), 'brief-open')}</div>
      ${g.rules.wealthGoal ? goalProgress(g, r.you) : ''}
      ${g.rules.cityNews || g.rounds >= 30 ? issueLink(g) : ''}
      <div class="people head"><span>${g.rules.drawFirst ? '本期行动顺序' : '参与成员'}</span><span>现金</span><span>总资产</span></div>
      ${order
        .map((i) => {
          const a = g.players[i],
            m = r.members[i],
            tag =
              waitLabelFor(a).replaceAll(' ', '') ||
              (m.bot ? '人机' : !m.online ? '离线' : m.auto ? '托管' : i === r.you ? '我' : '')
          const direction = a.detour ? '反向' : '正向'
          return `<button data-view-seat="${i}" class="people ${i === g.current && g.phase !== 'done' ? 'active' : ''} ${a.out ? 'out' : ''}" data-a="person:${i}" title="${esc(a.name + ' · ' + locationName(a) + ' · ' + direction + ' · ' + tag)}">
         <span>${portrait(i, 28)}<span class="person-name">${esc(a.name)}</span>${a.detour && !a.out ? '<small class="reverse-label">反向</small>' : ''}${tag ? '<small>' + tag + '</small>' : ''}</span>
         <span>${a.out ? '已破产' : num(a.cash)}</span><span>${num(a.worth)}</span></button>`
        })
        .join('')}
    </section>
    <div id="holding" data-focus="${target}">${briefing(g, target)}</div>
    ${stayPanel(g, r.you)}
    <section class="operation">${decisions(g, p)}</section>
    ${feed(g)}
  </div>`
  )
}
function goalProgress(g, who) {
  const amount = g.rules.wealthGoal
  const gap = Math.max(0, amount - g.players[who].worth)
  const lead = g.players[g.ranking[0]]
  const progress = Math.min(100, (lead.worth * 100) / amount)
  return `<div class="goal-progress" title="${esc(lead.name)} 领先 · 总资产 ${netFee(lead.worth)}">
    <span>${victoryLabel(g.rules)}</span><b>${achieved(g) ? '已达标' : g.players[who].out ? '已退出' : '我还差 ' + netFee(gap)}</b>
    <i><em style="width:${progress}%;background:${colors[g.ranking[0]]}"></em></i></div>`
}
function walkIcon() {
  return '<svg class="ic" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="4" r="2"/><path d="M6 13l2-4 5-2 3 4 4 1M13 8l-2 6-5 7m5-7 5 2 1 6"/></svg>'
}
function transport(r) {
  const option = [
    ['walk', '步行', '1'],
    ['bike', '自行车', '2'],
    ['car', '汽车', '3'],
  ]
  const count = { walk: 1, bike: 2, car: 3 }[S.modeTravel]
  return `<div class="travel">${option
    .map(([a, name, n]) => {
      const owned = r.hand?.filter((id) => id === a).length || 0
      const can = a === 'walk' || owned > 0
      const tip = can ? n + ' 颗骰子' : '需要' + name + '卡'
      return button(
        'travel:' + a,
        (a === 'walk' ? walkIcon() : icon(a, 19)) +
          '<span>' +
          name +
          '</span>' +
          (owned ? '<small>×' + owned + '</small>' : ''),
        a === S.modeTravel ? 'travel-active' : '',
        `title="${tip}" aria-pressed="${S.modeTravel === a}" ${can ? '' : 'disabled'}`,
      )
    })
    .join('')}</div>
    ${S.modeTravel !== 'walk' ? '<div class="ride-note">消耗 1 张' + S.cat.tools[S.modeTravel].name + '卡 · 不占主动道具次数</div>' : ''}
    <div class="roll-options">${button('roll', icon('arrow', 19) + `掷 ${count} 颗骰子　${count}–${count * 6} 格 <kbd>空格</kbd>`, 'primary main-op roll-now', S.connected ? '' : 'disabled')}
      ${r.hand?.includes('plan') ? button('aim:plan', '指定步数', 'outline plan-now', 'title="用指定步数卡代替掷骰，可选 1–6 格"') : ''}</div>`
}
function choose(g, s, p) {
  const r = S.room,
    b = g.plots[s?.anchor ?? p.pos]
  const cancel = button('skip', '跳过', 'outline')
  const cashLeft = p.cash - g.cost
  const warning = cashLeft < 0
    ? '现金还差 ' + netFee(-cashLeft) + '，可跳过本次办理'
    : cashLeft < 150000 ? '支付后只剩 ' + netFee(cashLeft) + ' 现金，请留意后续租金' : ''
  const bridge = g.theft?.amount >= -cashLeft && cashLeft < 0 && ['buy', 'upgrade'].includes(g.phase)
  const risk = (warning ? '<p class="cash-warning">' + warning + '</p>' : '') +
    (bridge ? sub('tool:steal', '用偷窃卡补款 · +' + netFee(g.theft.amount)) : '')
  const decide = (body, label, cost) => {
    const no = g.cost > p.cash
    return (
      body + risk +
      `<div class="decide">${main('accept:0', label + (cost ? ' ' + netFee(g.cost) : ''), no)}${cancel}</div>`
    )
  }
  switch (g.phase) {
    case 'roll':
      if (S.aim)
        return (
          '<div class="callout">' +
          (directTool(S.aim)
            ? (S.aim === 'plan' ? '点骰面、点路格或按数字键 1–6，立即出发。' : S.aim === 'wreck'
                ? '点扳手或对手建筑立即拆除。'
                : '点数字或路面立即放置。绿色向前，蓝色向后。') + '右键取消，不消耗道具。'
            : '在地图中选择高亮目标，确认后使用' + S.cat.tools[S.aim].name + '。') +
          '</div>' +
          button('aimOff', '取消选择', 'outline aim-launch')
        )
      return transport(r)
    case 'buy':
      if (s.kind === 'large')
        return `<p class="caption">购入连续三格并建造 · ${netFee(g.cost)}</p>${risk}
        <div class="big-choice">${S.cat.buildings.map((a, i) => button('accept:' + i, miniature('large', { owner: r.you, level: 1, building: a.id }) + '<b>' + a.name + '</b><small>' + ['按天收房费', '持续加租', '收油费 · 送车', '生产道具点'][i] + '</small>', 'outline', `title="${esc(a.effect)}" ${p.cash < g.cost ? 'disabled' : ''}`)).join('')}</div>
        <div class="between">${button('property:' + p.pos, '查看不同建筑收益', 'green')}${cancel}</div>`
      return decide(
        `<div class="hint-strip">${miniature('small', { owner: r.you, building: 'house', level: 1 })}<span>购入并新建独栋平房<br><small>${s.street} · 基准租金 ${num(s.base)}</small></span></div>`,
        '买地',
        true,
      )
    case 'upgrade': {
      const to = { ...b, level: b.level + 1 }
      const label = '升级'
      return (
        decide(
          `<div class="hint-strip">${miniature(s.kind, to)}<span>${displayLevel(b)} ${b.level} → ${to.level} 级<br><small>本次落点 · 基础地价的 ${Math.round(g.cost / s.price * 100)}%</small></span></div>`,
          label,
          true,
        )
      )
    }
    case 'take': {
      const spin = b.building === 'hotel' || b.building === 'gas'
      const decline = spin && b.rent ? '照常转盘' : b.rent ? '照常结算' : '免费通行'
      return `<div class="hint-strip">${miniature(s.kind, b)}<span>${esc(g.players[b.owner].name)} · ${displayLevel(b)}<br><small>强制收购 · 保留 ${b.level} 级，免本次费用<br>地价 ${S.cat.takeoverPercent}% ${netFee(g.cost - (b.level - 1) * b.upgradeCost)}${b.level > 1 ? ' ＋ 升级费 ' + netFee((b.level - 1) * b.upgradeCost) : ''}</small></span></div>${risk}
        <div class="decide">${main('use:take:' + s.anchor, '收购 ' + netFee(g.cost), !landingCardReady('take'))}${button('skip', decline, 'outline')}</div>`
    }
    case 'bail':
      return '<p class="bail-hint" role="status">保释卡可用 · 可免停 ' + g.bail.days + ' 天</p>' +
        main('bail', p.cash < g.bail.total ? '查看保释选项 · 还差 ' + netFee(g.bail.total - p.cash)
          : '选择是否保释 · 合计 ' + netFee(g.bail.total))
    case 'debt':
      return '<div class="cash-warning">' + esc(g.debt.reason) + ' · 应付 ' + netFee(g.debt.amount) +
        '</div>' + main('debt', '选择房产抵债 · 还差 ' + netFee(g.debt.amount - p.cash))
    case 'spin':
      return main('spin', b.building === 'hotel' ? '转动宾馆入住转盘' : '转动加油站转盘')
    case 'target':
      if (S.aim === 'eventLot')
        return '<div class="callout">点亮起的大地选择改建用途，右键取消选择。</div>' + button('aimList', '查看所有可改建大地', 'outline aim-launch')
      return main(
        ['convert', 'park'].includes(g.choice) ? 'aim:eventLot' : 'eventPick',
        g.choice === 'convert'
          ? '改建对手的一宗大地'
          : g.choice === 'park'
            ? '指定一处大地改成公园'
            : g.choice === 'jail'
              ? '指定一人入狱'
              : '指定一人住院',
      )
    case 'lottery':
      return `<div class="decide">${main('ticket', '到站选号 · 最多 3 注')}${cancel}</div>`
    case 'shop': {
      const n = g.shopBought?.length || 0
      return `<div class="decide">${main('store', n ? '继续购物 · 已买 ' + n + ' / ' + S.cat.shopLimit + ' 件' : '到店选购 · 已领 3 道具点')}${button('skip', '离店', 'outline')}</div>`
    }
    case 'supply':
      return `<div class="decide">${main('store', '免费选一件道具')}${cancel}</div>`
  }
  return ''
}
function decisions(g, p) {
  const r = S.room,
    s = S.cat.sites[p.pos],
    m = r.members[r.you],
    current = r.members[g.current]
  if (g.phase === 'done') {
    return `<h3>${achieved(g) ? '总资产达标 · 获胜' : '核算完成'}</h3><p class="caption">第一名 · ${esc(g.players[g.ranking[0]].name)}　总资产 ${netFee(g.players[g.ranking[0]].worth)}</p>
      ${main('results', '查看排名与结算')}${summaryStrip(g, r.you)}${host() ? button('restart', '再来一局', 'green leave-link') : ''}`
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
  const last = summaryStrip(g, r.you) || (g.last
    ? `<div class="last-turn"><button data-a="property:${g.last.to}" class="last-step" title="${esc(landingText(g.players[g.last.who], g.last, S.cat.sites[g.last.to]?.kind, posName(g.last.to)))}">上次 · ${esc(g.players[g.last.who].name)}　${report} → ${posName(g.last.to)}</button>
       ${g.last.path?.length && S.movement && !matchMedia('(prefers-reduced-motion: reduce)').matches ? button('replay:' + g.last.serial, icon('cycle', 13) + '回看', 'replay-step', 'title="在地图上回看上次移动"') : ''}</div>`
    : '')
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
    ['hand', 'case', '背包 ' + (r.hand?.length || 0)],
    ['properties', 'build', '房产'],
    ['store', 'wallet', mine() && g.phase === 'shop' ? '商店' : mine() && g.phase === 'supply' ? '补给' : '价目表'],
  ]
  if (S.rules.lottery) {
    const info = ticketStatus(g, r.you, S.cat)
    const suffix = info.station && info.open.length ? ' ' + info.station.steps + '格' : info.here ? ' 到站' : ''
    tools.push(['ticket', 'ticket', '彩票' + suffix, info.label + ' · 需要正好停在彩票站才能购买'])
  }
  if (S.rules.stocks) tools.push(['trade:' + S.focusedStock, 'chart', '股票'])
  const warning = g.plots.findIndex((b, i) => b.owner === r.you && b.due && S.cat.sites[i].anchor === i)
  const urgent =
    warning >= 0
      ? button('property:' + warning, '拆除提醒 · ' + posName(warning) + '　查看申诉', 'warning')
      : ''
  return `<div class="between"><h3 class="turn-title ${active ? 'turn-on' : ''}">${title}</h3>${elapsed}</div>
    <div class="location">${icon('pin', 15)} ${posCode(p.pos)}　${locationName(p)}
    ${s ? '<span>·</span>' + kindName[s.kind] : ''} · ${p.detour ? '反向' : '正向'}</div>
    ${urgent}${control}
    <div class="point-line"><span>我的道具点 <b>${g.players[r.you].points}</b></span><span>每 10 期 +3 点、30 万</span></div>
    <div class="utilities" style="grid-template-columns:repeat(${tools.length},1fr)">${tools.map(([a, k, t, title]) => button(a, icon(k, 18) + t, '', title ? 'title="' + esc(title) + '"' : '')).join('')}</div>
    ${S.rules.lottery && g.drawResult?.round === g.round - 1 ? button(g.draws?.length ? 'replayDraw:' + g.drawResult.round : 'ticket', icon('ticket', 14) + drawReceipt(g, r.you) + (g.draws?.length ? '<b>回看</b>' : ''), 'draw-news') : ''}
    ${last}`
}
export function feed(g) {
  const r = S.room,
    comments = S.sub === 'comments' || !g,
    all = r.comments || []
  const seat = g?.players[S.feedPlayer] ? S.feedPlayer : -1
  const picker = comments
    ? ''
    : `<select id="feed-player" aria-label="按玩家筛选近期动态" title="${seat < 0 ? '全部玩家' : '与 ' + esc(g.players[seat].name) + ' 有关的动态和全员公告'}">
       <option value="-1"${seat < 0 ? ' selected' : ''}>全部玩家</option>
       ${g.players.map((p, i) => `<option value="${i}"${i === seat ? ' selected' : ''}>${esc(p.name)}${i === r.you ? '（我）' : ''}</option>`).join('')}
      </select>`
  const notes =
    all.map((x) => `<div class="entry"><div><b>${esc(x.name)}</b>　${esc(x.body)}</div></div>`).join('') ||
    '<p class="caption">仅本房间成员可见</p>'
  return `<section class="feed"><div class="feed-title">
      ${g ? button('events', '近期动态', comments ? '' : 'selected-feed') : ''}
      ${button('comments', '批注' + (all.length ? ' ' + all.length : ''), comments ? 'selected-feed' : '')}
      ${picker}${g && !S.feedOpen ? button('feedToggle', '展开' + icon('up', 13), 'feed-expand', 'title="展开动态与批注" aria-expanded="false"') : ''}
      ${g ? ib('tab:logs', 'list', '全部流水', 16) : ''}</div>
    ${comments ? '<div class="feed-items">' + notes + '</div>' : journal(g, seat)}
    ${comments ? `<div class="comment-box"><input maxlength="60" id="comment" placeholder="添加房间批注…" value="${esc(S.comment)}">${ib('post', 'plane', '发送批注')}</div>` : ''}
  </section>`
}
