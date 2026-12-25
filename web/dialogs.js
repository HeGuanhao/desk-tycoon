import { holdings, properties, numbers, moneyItems, allocation } from './holdings.js'
import {
  S,
  $,
  num,
  icon,
  ib,
  button,
  esc,
  netFee,
  pad,
  kindName,
  mine,
  rollable,
  me,
  game,
  host,
  settingsLabels,
  locationName,
  posCode,
  instructions,
  waitLabel,
  canRemind,
  posName,
} from './ui.js'
import { portrait } from './people.js'
import { miniature, displayLevel } from './symbols.js'
import {
  storeWindow,
  stockWindow,
  lotteryWindow,
  rideTip,
  rideForecast,
  itemSymbol,
  itemSummary,
  drawReceipt,
} from './commerce.js'
import { pathChoices, landChoices, aimChoices, stopText } from './targeting.js'
import { mountCatalogue, releaseCatalogue } from './catalogue.js'
import { visitWindow, eventWindow, estateRate, neighbors } from './visits.js'
import { streetIcon } from './avenues.js'
import { invitationBlock } from './invite.js'

const btn = (a, t, on = true, style = 'primary') => button(a, t, style, on ? '' : 'disabled')
const row = (l, v) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`
const note = (t) => `<p class="caption">${t}</p>`
const title = (t) => `<h4>${t}</h4>`
const end = (body) => `<div class="dialog-end">${body}</div>`
const switches = (
  id,
  t,
  help,
  v,
  editable,
) => `<label class="switch-line"><span>${t}<small>${help}</small></span>
  <input class="switch" type="checkbox" id="${id}" ${v ? 'checked' : ''} ${editable ? '' : 'disabled'}></label>`
const action = (a, t, ico = 'right', off = false) =>
  button(a, `<span>${t}</span>${icon(ico, 16)}`, 'list-action', off ? 'disabled' : '')
const rules = () => {
  const r = S.room,
    setup = r?.rules || S.setup,
    edit = !r || (host() && !r.game)
  const options =
    r && !r.game && host()
      ? `<div class="rule-row"><label>参与人数<select id="new-limit">${[2, 3, 4]
          .filter((n) => n >= r.members.length)
          .map((v) => `<option value="${v}" ${v === r.limit ? 'selected' : ''}>${v} 人</option>`)
          .join('')}</select></label>
    <label>经营周期<select id="new-rounds">${[20, 30, 40, 45, 60].map((v) => `<option value="${v}" ${v === r.rounds ? 'selected' : ''}>${v} 期</option>`).join('')}</select></label></div>`
      : ''
  return [
    '房间设置',
    options +
      settingsLabels.map(([k, t, h]) => switches('rule-' + k, t, h, setup[k], edit)).join('') +
      note(
        '真人回合不限时，只有本人主动托管才会自动操作。' +
          (edit ? '启用的规则对全房间生效。' : '规则由房主在开局前设定。'),
      ) +
      (edit ? end(btn('defaults', '恢复默认', true, 'outline') + btn('saveRules', '保存设置')) : ''),
  ]
}
function pref() {
  return [
    '个人设置',
    title('快速切换') +
      `<div class="kv"><span>报表快捷键</span><select id="shortcut">${['F8', 'F7', 'F9', 'F10'].map((k) => `<option ${S.shortcut === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>` +
      switches(
        'blur-hide',
        '切换窗口时自动隐藏',
        '切走标签页或窗口后显示费用表，需主动切回。',
        S.autoHide,
        true,
      ) +
      title('地图与移动') +
      switches('motion', '显示移动过程', '关闭后直接显示落点，系统减少动态效果设置优先。', S.movement, true) +
      `<div class="kv"><span>移动速度</span><select aria-label="移动速度" id="motion-speed">${[
        [0.75, '舒缓 · 0.75 倍'],
        [1, '标准 · 1 倍'],
        [1.5, '快速 · 1.5 倍'],
      ]
        .map(
          ([v, label]) => `<option value="${v}" ${v === S.motionSpeed ? 'selected' : ''}>${label}</option>`,
        )
        .join('')}</select></div>` +
      switches(
        'follow-piece',
        '放大后跟随我',
        '轮到自己时定位角色，拖动或缩放即可中断跟随。',
        S.followPiece,
        true,
      ) +
      note(
        '任意界面按 Esc 也可立即隐藏。报表模式下没有游戏提醒，回合会保留。按设置的快捷键，或双击表格图标恢复。',
      ) +
      end(btn('savePrefs', '保存个人设置')),
  ]
}
function roomMenu() {
  const r = S.room
  if (!r)
    return [
      '设置菜单',
      action('rules', '房间设置', 'settings') +
        action('prefs', '个人设置', 'panels') +
        action('guide', '玩法与快捷键', 'help') +
        action('gallery', '建筑等级对照', 'build'),
    ]
  const p = r.members[r.you]
  let controls =
    action('rules', '房间设置', 'settings') +
    action('prefs', '个人设置', 'panels') +
    action('share', r.game ? '协作成员' : '邀请同事', 'users')
  if (r.game && r.game.phase !== 'done') {
    if (!me().out)
      controls += action('auto:' + (p.auto ? 0 : 1), p.auto ? '收回托管' : '交给人机托管', 'cycle')
    if (host()) controls += action('pause', r.paused ? '继续经营' : '暂停全房间', r.paused ? 'play' : 'pause')
  }
  const saveInfo =
    r.game && r.game.phase !== 'done'
      ? note(
          r.saveFailed
            ? '存档写入失败，请检查服务端目录。'
            : r.saving
              ? '对局已自动保存在房主的电脑上。暂时离开可直接关闭网页，再用相同浏览器和网址返回。'
              : '临时模式。关闭服务端会清除本局进度。',
        )
      : ''
  return [
    '设置菜单',
    saveInfo +
      controls +
      action('guide', '玩法与快捷键', 'help') +
      action('gallery', '建筑等级对照', 'build') +
      action('leave', '<span class="danger">退出协作</span>', 'exit'),
  ]
}
function share() {
  const r = S.room
  if (!r) return ['邀请同事', note('请先创建一个协作房间。') + end(btn('create', '创建房间'))]
  const names = r.members
    .map(
      (m, i) => `<div class="member-line">${portrait(i, 30)}
    <div class="member-name">${esc(m.name)}</div><small>${i === r.host ? '房主 · ' : ''}${m.bot ? '人机' : m.auto ? '托管' : m.online ? '在线' : '离线'}</small></div>`,
    )
    .join('')
  const links = r.game
    ? note('已经开始，当前仅允许原有成员重连。可在结算后返回准备区邀请新成员。')
    : invitationBlock(r)
  return [
    r.game ? '协作成员' : '邀请协作',
    links + row('协作编号', r.code + ' ' + ib('copyCode', 'copy', '仅复制编号', 15)) + names,
  ]
}
function person(i) {
  const g = game(),
    p = g.players[i],
    r = S.room
  if (!p) return ['暂无记录', '']
  const totals = holdings(g, i, S.cat.sites)
  const list = g.plots.flatMap((b, j) => (b.owner === i && S.cat.sites[j].anchor === j ? [j] : []))
  return [
    esc(p.name) + ' · 资产',
    `<div class="detail-hero">${portrait(i, 52)}<div><h3>${esc(locationName(p))}</h3><p>${p.out ? '已破产' : p.detour ? '反向行进 · 剩 ' + p.detour + ' 次' : '正向行进'} · 持有 ${p.cards || 0} 件道具</p></div></div>` +
      row('现金', netFee(totals.cash)) +
      row('房产估值', netFee(totals.realty)) +
      row('股票市值', netFee(totals.stocks)) +
      row('房产分布', properties(totals)) +
      row('道具及点数', totals.items + ' 件　' + totals.points + ' 点') +
      (S.rules.lottery
        ? row(
            '未开奖彩票 <small>· ' + totals.tickets.length + ' 注</small>',
            '<div class="owned-balls">' + numbers(totals.tickets) + '</div>',
          )
        : '') +
      (p.rideReady > g.round ? row('载具停用', '第 ' + p.rideReady + ' 期可用') : '') +
      row('累计租金、房费和油费', netFee(p.rentEarned)) +
      row('总资产', netFee(p.worth)) +
      (r?.game?.current === i && g.phase !== 'done' && !r.paused && !r.members[i].auto && !r.members[i].bot
        ? row('已等待', `<span class="elapsed">${waitLabel()}</span>`)
        : '') +
      end(
        btn('locate:' + i, '地图定位', !p.out, 'outline') +
          (canRemind(i) ? btn('remind:' + i, '复制私聊提醒') : '') +
          (i === r?.you && g.phase !== 'done' && !p.out
            ? btn('auto:' + (r.members[i].auto ? 0 : 1), r.members[i].auto ? '收回托管' : '人机托管')
            : ''),
      ) +
      (list.length
        ? title('持有地块 · ' + list.length) +
          list.map((j) => action('property:' + j, posName(j) + '　' + displayLevel(g.plots[j]))).join('')
        : ''),
  ]
}
function property(i) {
  const g = game(),
    s = S.cat.sites[i]
  if (!s) {
    const medical = i < 125,
      remaining = 5 - (i % 5)
    const title = (medical ? '中心医院' : '园区监狱') + (remaining < 5 ? ' · 回程支路' : '')
    return [
      title,
      note('暂停 3 天，期间不能收租。再次中招最多补至 3 天，系统自动跳过不能行动的回合。') +
        row('并入主路', medical ? '第 026 格' : '第 105 格') +
        row('从此处还需', remaining + ' 步') +
        note('先走四格单向支路，第五步并入主路。若本次还有步数，继续沿主路前进。') +
        end(btn('locatePos:' + i, '查看位置')),
    ]
  }
  const a = s.anchor,
    b = g.plots[a],
    isOwner = !!S.room?.game && b.owner === S.room.you
  const owner = b.owner < 0 ? '待售' : esc(g.players[b.owner].name)
  const label =
    s.kind === 'large'
      ? '转角大地 · ' + posCode(a - 1) + '–' + posCode(a + 1) + ' 格'
      : s.kind === 'small'
        ? '小地 · 1 格'
        : kindName[s.kind]
  let body = `<div class="detail-hero">${miniature(s.kind, b, i)}<div><h3>${s.price ? displayLevel(b) : kindName[s.kind]} ${b.level ? '· ' + b.level + ' 级' : ''}</h3><p>${label}　${S.cat.districts[s.zone]}</p></div></div>`
  if (s.price) {
    body +=
      row('持有人', owner) +
      row('购地价', netFee(b.asking) + (b.asking > s.price ? ' · 上浮 30%' : '')) +
      (s.kind === 'large' && b.owner < 0
        ? row('参考房费', netFee(S.cat.hotelRates[1]) + ' / 天')
        : row(b.owner < 0 ? '参考租金' : '落脚费用', estateRate(b)))
    if (b.parkBonus) body += row('公园加租', '+' + b.parkBonus + '%')
    if (s.kind === 'large' && (b.owner < 0 || b.building === 'park'))
      body += row('公园影响街区', neighbors(a))
    if (b.owner >= 0) body += row('地产估值', netFee(b.value))
    if (s.street)
      body += row(
        '街区',
        s.street + (b.owner >= 0 ? ' · 同持 ' + (1 + b.bonus / 20) + ' 宗　加租 ' + b.bonus + '%' : ''),
      )
    if (b.level && s.kind === 'large')
      body += note(S.cat.buildings.find((v) => v.id === b.building)?.effect || '')
    body += note(s.note)
    if (s.kind === 'large' && b.owner < 0)
      body += S.cat.buildings
        .map((k) =>
          row(
            k.name,
            (k.id === 'gas'
              ? netFee(S.cat.fuelRates[1]) + ' / 点 · '
              : k.id === 'hotel'
                ? netFee(S.cat.hotelRates[1]) + ' / 天 · '
                : '') + k.effect,
          ),
        )
        .join('')
    if (b.due)
      body += `<div class="callout warn">拆楼卡将在第 ${b.due} 期末生效。持有防拆盾可自动抵挡，或花费 ${netFee(s.price / 2)} 和一次主动道具机会申诉。</div>`
    if (isOwner) {
      if (b.due)
        body += end(
          btn(
            'defend:' + a,
            '申诉 · ' + netFee(s.price / 2),
            rollable() && !g.used && me().cash >= s.price / 2,
          ),
        )
      body += end(
        btn('confirmSell:' + a, '出售 · ' + netFee(Math.floor(b.value * 0.7)), rollable(), 'outline') +
          (b.level < (s.kind === 'small' ? 5 : 3)
            ? btn(
                'construct:' + a,
                (b.level ? '升级' : '重建') + ' · ' + netFee(s.price / 2),
                rollable() && !g.built && me().cash >= s.price / 2,
              )
            : ''),
      )
    }
  }
  if (!s.price || b.hazard || b.meeting) body += `<div class="callout">${instructions(i)}</div>`
  body += end(
    btn('locatePos:' + i, '地图定位', true, 'outline') +
      btn(s.price ? 'gallery:' + a : 'gallery', s.price ? '查看模型与租金' : '建筑图鉴', true, 'outline'),
  )
  return [posCode(i) + ' · ' + s.name, body]
}
function buildings() {
  const r = S.room,
    g = game()
  const list = g.plots.flatMap((p, i) =>
    r?.game && p.owner === r.you && S.cat.sites[i].anchor === i ? [i] : [],
  )
  return [
    '项目建设',
    note(
      '开局有 6 道具点，每期获得 1 点，正向经过财务中心再得 2 点。随身商店每期掷骰前可买一件，到店可再买一件并减 2 点。每次掷骰前可远程升级一处，费用为基础地价的 50%。停在自己的地块还可以半价建设。',
    ) +
      (list.length
        ? list
            .map((i) => {
              const s = S.cat.sites[i],
                p = g.plots[i]
              const price = p.level === (s.kind === 'small' ? 5 : 3) ? '满级' : netFee(s.price / 2)
              return button(
                'property:' + i,
                miniature(s.kind, p) +
                  `<span><b>${s.name}</b><small>${displayLevel(p)} · ${p.level} 级</small></span><em>${p.due ? '拆除预警' : price}</em>`,
                'building-item',
              )
            })
            .join('')
        : note('尚未持有地块，停在待售地块可以购买。')) +
      end(btn('gallery', '查看建筑等级对照', true, 'outline')),
  ]
}
function hand() {
  const ids = S.room.hand || [],
    g = game(),
    p = me()
  const intro =
    g.used && mine()
      ? '本期已使用主动道具，自动道具仍可触发。'
      : '掷骰前可用一件主动道具。自动生效的卡无需操作。'
  const body = [...new Set(ids)]
    .map((id) => {
      const amount = ids.filter((k) => k === id).length
      const item = S.cat.tools[id]
      const rest = S.cat.rideRest[id] && rideTip(p, g.round)
      const passive = item.target === 'passive'
      const unavailable = !passive && !rest && rollable() && !g.used && item.target && !aimChoices(id).length
      const status = passive
        ? '自动生效'
        : rest
          ? '第 ' + p.rideReady + ' 期可用'
          : !rollable()
            ? '等待回合'
            : g.used
              ? '下期可用'
              : id === 'wreck' && g.round === g.rounds
                ? '已到末期'
                : unavailable
                  ? id === 'take' && landChoices(id).length
                    ? '现金不足'
                    : '暂无目标'
                  : '可使用'
      const badge = passive ? 'passive' : status === '可使用' ? 'ready' : ''
      return button(
        'tool:' + id,
        itemSymbol(id) +
          `<span><b>${item.name}${amount > 1 ? '<em>×' + amount + '</em>' : ''}</b>
       <small>${itemSummary(id)}</small></span>
       <strong class="${badge}">${status}</strong>${icon('right', 14)}`,
        'item-line',
      )
    })
    .join('')
  return [
    '道具背包 · ' + ids.length + ' / ' + S.cat.handLimit,
    note(intro) +
      '<div class="bag-list">' +
      (body || note('暂无道具。路面礼盒、商店和发薪点均可补充。')) +
      '</div>' +
      end(btn('roadInfo', '路面图例', true, 'outline') + btn('store', '逛商店 · ' + p.points + ' 点')),
  ]
}
function tool(id) {
  const g = game(),
    t = S.cat.tools[id],
    p = me(),
    cooldown = S.cat.rideRest[id] && rideTip(p, g.round),
    can = rollable() && !g.used && !cooldown
  let body = `<div class="callout">${t.help}</div>`
  if (cooldown) body += note(cooldown)
  if (can && S.cat.rideRest[id]) body += note(rideForecast(id, g))
  if (can && aimChoices(id).length)
    body += button(
      'aim:' + id,
      icon('map', 16) + (id === 'plan' ? '在地图上选落点' : '在地图上选地块'),
      'aim-launch outline',
    )
  if (t.target === 'steps') {
    for (const { pos, arg } of pathChoices(p, S.room.you, g.plots)) {
      body += action(
        'use:' + id + ':' + arg,
        `${arg} 格　${posName(pos)}<small>${esc(stopText(pos))}</small>`,
        'arrow',
        !can,
      )
    }
  } else if (!t.target) body += end(btn('use:' + id + ':0', '使用并立即移动', can))
  else if (t.target !== 'passive') {
    const targets = landChoices(id)
    body += title('选择目标')
    if (id === 'wreck' && g.round === g.rounds) body += note('最后一期无法再发起拆除。')
    else
      body +=
        targets
          .map(({ pos: i, cost, disabled }) => {
            const b = g.plots[i]
            return action(
              'target:' + id + ':' + i,
              `${posName(i)} · ${esc(g.players[b.owner].name)}<small>${displayLevel(b)} · ${b.level} 级 ${cost ? ' · ' + netFee(cost) : ''}</small>`,
              'right',
              !can || disabled,
            )
          })
          .join('') || note('目前没有符合条件的地块。')
  }
  if (!can && !cooldown && t.target !== 'passive')
    body += note('请在自己的掷骰阶段、尚未使用主动道具时操作。')
  return [
    t.name,
    body +
      end(
        btn('hand', '返回背包', true, 'outline') +
          btn('discardCheck:' + id, '丢弃', rollable(), 'outline danger'),
      ),
  ]
}
function target(id, i) {
  const g = game(),
    b = g.plots[i],
    s = S.cat.sites[i],
    item = S.cat.tools[id]
  let body = note(item.help) + row('目标地块', s.name) + row('当前持有人', esc(g.players[b.owner]?.name))
  if (['lower', 'wreck', 'build'].includes(id)) {
    const level = id === 'wreck' ? 0 : id === 'lower' ? Math.max(0, b.level - 1) : b.level + 1
    body += `<div class="compare"><div>${miniature(s.kind, b)}<small>${b.level} 级</small></div>${icon('arrow', 21)}<div>${miniature(s.kind, { ...b, level })}<small>${level ? level + ' 级' : '空地'}</small></div></div>`
  }
  if (id === 'take') body += row('转让价', netFee(s.price * 1.5))
  return [
    '使用' + item.name,
    body +
      end(
        btn('tool:' + id, '重新选择', true, 'outline') +
          btn('use:' + id + ':' + i, '确认使用', rollable() && !g.used),
      ),
  ]
}

function results() {
  const g = game()
  return [
    '经营结算 · 第 ' + g.round + ' 期',
    `<div class="callout">${esc(g.players[g.ranking[0]].name)} 排名第一，总资产 ${netFee(g.players[g.ranking[0]].worth)}</div>` +
      g.ranking
        .map((j, i) => {
          const p = g.players[j]
          const totals = holdings(g, j, S.cat.sites)
          return `<div class="rank-account"><div class="rank-line"><b>${pad(i + 1)}</b>${portrait(j, 32)}<div><strong>${esc(p.name)}</strong><small>${properties(totals)}</small></div><b>${p.out ? '破产' : netFee(p.worth)}</b></div>${allocation(totals, g.players[g.ranking[0]].worth)}${moneyItems(totals)}</div>`
        })
        .join('') +
      (g.drawResult?.round === g.round ? note(drawReceipt(g, S.room.you)) : '') +
      note(
        '总资产为现金、房产估值和股票市值之和。破产者排在最后。总额相同时现金多者优先，仍相同按加入顺序。',
      ) +
      end(
        host()
          ? btn('back', '返回准备区', true, 'outline') + btn('restart', '再来一局')
          : btn('leave', '退出协作', true, 'outline'),
      ),
  ]
}
function guide() {
  return [
    '工位大亨 · 使用指南',
    `<div class="guide">
    <h4>同事联机，或者单人开始</h4>
    <p>一台电脑运行服务，房主创建房间，把邀请链接发给同一局域网的同事。总人数 2 至 4 人，未坐满的席位在开始时由人机补上。</p>
    <h4>推进与等待</h4>
    <p>轮到自己时，先决定是否交易、购买道具、建设和使用道具，再掷骰。步行掷一颗，自行车两颗，汽车三颗，载具仅用一次。自行车和汽车共享冷却，用完分别休息两期、三期。移动后按面板提示结算。每个人行动一次为一期。</p>
    <p>真人一直保留回合。面板显示已等待多久，时间不会耗尽。点击时长旁的复制图标可复制私聊提醒，需要自己发送。临时离开可在右上角「…」中托管，自己可以随时收回。关掉网页不会自动托管。主动退出会把席位永久交给人机。</p>
    <h4>地产与收益</h4>
    <p>小地占一格，最高五级。同一街区每多持有一宗小地，各宗租金增加 20%。热点片区小地再加 30%，每三期轮换。转角大地占三格，只算一份产权，独立计租，最高三级。落在对手宾馆转盘住 1–3 天，每天支付一次房费。公园免费，两边最近的住宅街每级加租 15%。加油站转盘抽 1–6 点，按点数付费并禁用同等天数载具，经过免费。</p>
    <p>每次掷骰前可远程升级一处，费用为基础地价的一半。落在自有地块还可以半价建设。拆成空地后保留产权，重建前不收租。拆楼卡到期前，可用一次主动道具机会加半价地款申诉。防拆盾自动抵挡一次拆除或降层。</p>
    <h4>主路与支路</h4>
    <p>主路 120 格。正向经过财务中心领 16 万、2 道具点和随机道具，正好停下多领 6 万。改道会使下两次移动反向。出院、出狱后先走四个单向格，第五步汇入主路。急诊入口和稽查岗各一格。住院或服刑暂停 3 天，期间不能收租，重复中招最多补满 3 天。指定事件可选对手，街区事件可同时影响站在同一街上的所有人。</p>
    <h4>资金与胜负</h4>
    <p>起始资金 120 万。非最后一期结算后补充预算 8 万。每期掷骰前最多买卖一笔股票，每期收盘涨跌不超过 3%，新买入后总仓位不能超过总资产的 15%。</p>
    <p>只有停在彩票站才能购买 01–99 号独占彩票。一次最多 3 注，依次 1 万、2 万、3 万，下次到站重新计价。每 15 期末开奖，保底 10 万加全体票款。无人中奖则号码与票款顺延，保底再加 10 万。中奖后清空所有号码，保底重置。最后一次开奖后停止售票。</p>
    <p>付不起费用会依次自动卖出股票和七折出售较便宜的地块，仍不足则破产。到期按现金、地产估值、股票市值之和排名，仅剩一人则提前结束。</p>
    <h4>立体棋盘</h4>
    <p>滚轮缩放，左键平移。右键或 Shift 加左键拖动，左右旋转，上下调俯角。继续往下拖可翻面。触屏可点「旋转」再拖动，或双指缩放、旋转。点小地图定位，按 0 复位。右上角可切换轻量视图。</p>
    <p>点自己的小人或姓名牌，再点「特写」看细节。前排房屋会自动变淡。点「挥手」「欢呼」「鞠躬」，正在看立体地图的同事也能看到。点房子可查看收益和各级模型。</p>
    <h4>工作表与快速隐藏</h4>
    <p>点击台账单元格查看内容，双击地块看详情。空格掷骰。按 ${esc(S.shortcut)} 或 Esc 立即切到费用表，按 ${esc(S.shortcut)} 或双击左上表格图标恢复。个人设置中可启用切窗自动隐藏。</p>
    </div>` + end(btn('roadInfo', '路面图例', true, 'outline') + btn('gallery', '建筑图鉴')),
  ]
}
function roadInfo() {
  const lines = [
    ['pay', '正向路过发薪，停留有额外奖励'],
    ['chance', '随机消息、奖励或街区事件'],
    ['shop', '用道具点选购一件，到店比随身商店便宜 2 点'],
    ['gift', '拾取随机道具或进入后勤补给点'],
    ['cash', '拾取红包，增加 8 万资金'],
    ['turn', '后续两次反向，再次遇到恢复正常'],
    ['meeting', '下一位经过的对手必须停在这里'],
  ]
  if (S.rules.lottery) lines.push(['lottery', '到站选 1–3 注，每 15 期末开奖'])
  if (S.rules.hospital) lines.push(['hospital', '停在急诊入口，住院 3 天'], ['pit', '踩中地雷，前往中心医院'])
  if (S.rules.jail) lines.push(['jail', '停在稽查岗，入狱 3 天'])
  return [
    '路面图例',
    lines
      .map(([k, v]) => `<div class="road-help"><svg viewBox="-33 -33 66 66">${streetIcon(k)}</svg>${v}</div>`)
      .join('') +
      note('带底色的连续三个转角格属于同一块大地。小地右下角的数字代表建筑等级。') +
      end(btn('guide', '完整说明', true, 'outline')),
  ]
}
function confirm(title, body, yes, label = '确定') {
  return [
    title,
    `<p class="confirm-note">${body}</p>` + end(btn('dismiss', '取消', true, 'outline') + btn(yes, label)),
  ]
}
function content(a) {
  const [id, arg, arg2] = a.split(':'),
    i = Number(arg),
    r = S.room,
    g = game()
  switch (id) {
    case 'rules':
      return rules()
    case 'prefs':
      return pref()
    case 'roomMenu':
    case 'profile':
      return roomMenu()
    case 'guide':
      return guide()
    case 'roadInfo':
      return roadInfo()
    case 'share':
      return share()
    case 'person':
      return person(i)
    case 'property':
      return property(i)
    case 'build':
      return buildings()
    case 'hand':
      return hand()
    case 'tool':
      return tool(arg)
    case 'target':
      return target(arg, +arg2)
    case 'step': {
      const spot = aimChoices('plan').find((c) => c.arg === i)
      if (!spot) return ['指定步数卡', note('当前不能选择这个落点。')]
      return [
        '确认落点',
        row('移动', i + ' 格') +
          row('到达', posName(spot.pos)) +
          note(esc(stopText(spot.pos))) +
          end(btn('aim:plan', '重新选择', true, 'outline') + btn('use:plan:' + i, '使用并出发')),
      ]
    }
    case 'store':
      return storeWindow(arg)
    case 'ticket':
      return lotteryWindow(arg)
    case 'spin':
      return visitWindow()
    case 'receipt':
      return visitWindow(true)
    case 'eventPick':
      return eventWindow()
    case 'trade':
      return stockWindow(i, +arg2)
    case 'results':
      return results()
    case 'hot':
      return [
        '本期动态',
        row('热点片区', S.cat.districts[g.hot]) +
          note('本片区内的小地租金上浮 30%，每三期轮换。转角大地不参加。') +
          (g.expensive ? row('购地成本上浮 30%', esc(g.expensive) + ' · 至第 ' + g.until + ' 期末') : '') +
          (g.advisory ? `<div class="callout">第 ${g.eventRound} 期 · ${esc(g.advisory)}</div>` : '') +
          end(btn('tab:logs', '经营流水', true, 'outline')),
      ]
    case 'confirmSell':
      return confirm(
        '出售地块',
        '将以估值七折出售 ' + posName(i) + '，收回 ' + netFee(Math.floor((g.plots[i].value * 7) / 10)) + '。',
        'sell:' + i,
        '确认出售',
      )
    case 'discardCheck':
      return confirm(
        '丢弃道具',
        '丢弃一件「' + S.cat.tools[arg].name + '」并腾出一个位置。',
        'discard:' + arg,
        '丢弃',
      )
    case 'kick':
      return confirm('移除成员', '移除房间中的 ' + esc(r.members[i]?.name) + '？', 'doKick:' + i, '移除')
    case 'leave':
      return confirm(
        '退出协作',
        r?.game && g.phase !== 'done'
          ? '本席位将由人机永久接管，不能再以原席位返回。如果只是临时离开，可以直接切换到费用报表。'
          : '确定退出当前协作吗？',
        'quit',
        '退出',
      )
    case 'reportHelp':
      return [
        '使用说明',
        note(
          '单击选择单元格，使用方向键移动，Ctrl+C 复制。底部可切换明细与部门汇总。当前工作表使用本地示例数据。',
        ),
      ]
    default:
      return ['提示', '当前操作不可用']
  }
}
export function dismiss() {
  releaseCatalogue()
  $('#modal').hidden = true
  $('#modal').innerHTML = ''
  S.dialog = null
}
export function dialog(a) {
  if (S.report && a !== 'reportHelp') return
  releaseCatalogue()
  const m = $('#modal')
  const previous = S.dialog
  const same = previous?.split(':')[0] === a.split(':')[0]
  if (!same) S.ticketInspect = null
  const active = same && document.activeElement?.dataset?.a
  const y = m.querySelector('.dialog-content')?.scrollTop || 0
  const scroll = m.querySelector('.shelves')?.scrollTop || 0
  S.dialog = a
  if (a.split(':')[0] === 'gallery') {
    const index = +a.split(':')[1]
    mountCatalogue(m, S.cat, S.cat.sites[index], game()?.plots[index])
  } else {
    const [label, body] = content(a)
    m.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${label}">
      <div class="dialog-title between"><h3>${label}</h3>${ib('dismiss', 'close', '关闭', 18)}</div>
      <div class="dialog-content">${body}</div></div>`
  }
  m.hidden = false
  if (previous?.startsWith('store') && a.startsWith('store') && m.querySelector('.shelves'))
    m.querySelector('.shelves').scrollTop = scroll
  if (same && m.querySelector('.dialog-content')) m.querySelector('.dialog-content').scrollTop = y
  const first =
    (same &&
      a.startsWith('ticket') &&
      Array.from(m.querySelectorAll('button:not(:disabled)')).find((el) => el.dataset.a === active)) ||
    m.querySelector('.invite-url button') ||
    (previous?.split(':')[0] === a.split(':')[0] && m.querySelector('[data-a="' + a + '"]')) ||
    m.querySelector('button')
  first?.focus({ preventScroll: true })
}
