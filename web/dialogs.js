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
import { numbers } from './panel.js'
import { nextStop } from './plan-data.js'
import { catalogue } from './catalogue.js'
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
    <label>经营周期<select id="new-rounds">${[20, 40, 60].map((v) => `<option value="${v}" ${v === r.rounds ? 'selected' : ''}>${v} 期</option>`).join('')}</select></label></div>`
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
      switches('motion', '显示移动过程', '在地图上逐格走动，关闭后直接更新位置。', S.movement, true) +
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
    if (host())
      controls += action('pause', r.paused ? '继续经营' : '暂停全房间', r.paused ? 'play' : 'pause')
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
  const list = g.plots.flatMap((b, j) => (b.owner === i && S.cat.sites[j].anchor === j ? [j] : []))
  return [
    esc(p.name) + ' · 资产',
    `<div class="detail-hero">${portrait(i, 52)}<div><h3>${esc(locationName(p))}</h3><p>${p.out ? '已破产' : p.detour ? '反向行进 · 剩 ' + p.detour + ' 次' : '正向行进'} · 持有 ${p.cards || 0} 件工具</p></div></div>` +
      row('可用资金', netFee(p.cash)) +
      row('地产估值', netFee(p.realty)) +
      (S.rules.stocks ? row('证券市值', netFee(p.worth - p.realty - p.cash)) : '') +
      row('累计收租及油费', netFee(p.rentEarned)) +
      row('净资产', netFee(p.worth)) +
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
      note(
        '停留两期，期间不能收租。可以在自己的回合支付 ' + (medical ? '600 提前出院。' : '800 提前出狱。'),
      ) +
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
      row(b.owner < 0 ? '参考租金' : '停留租金', netFee(b.rent))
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
      body += S.cat.buildings.map((k) => row(k.name, k.effect)).join('')
    if (b.due)
      body += `<div class="callout warn">拆除令将在第 ${b.due} 期末生效。持有加固券可自动抵挡，或花费 ${netFee(s.price / 2)} 和一次主动工具机会申诉。</div>`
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
    btn('locatePos:' + i, '地图定位', true, 'outline') + btn('gallery', '建筑图鉴', true, 'outline'),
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
    note('每次掷骰前可远程升级一处，费用为基础地价的 50%。停在自己的地块还可以半价建设。') +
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
  const r = S.room,
    g = game()
  return [
    '随身工具 · ' + (r.hand?.length || 0) + ' / ' + S.cat.handLimit,
    note('每期掷骰前可使用一件主动工具。选择自行车或汽车并掷骰也会消耗这次机会。') +
      ((r.hand || [])
        .map((id, i) =>
          button(
            'tool:' + id,
            `<span><b>${S.cat.tools[id].name}</b><small>${S.cat.tools[id].help}</small></span>${icon('right', 14)}`,
            'item-line',
          ),
        )
        .join('') || note('暂无工具。路面礼盒、商店和发薪点均可补充。')) +
      (g.used ? note('本期已经用过主动工具。') : '') +
      end(btn('roadInfo', '查看路面标记', true, 'outline')),
  ]
}
function eligible(type, i, b) {
  const r = S.room,
    s = S.cat.sites[i]
  if (i !== s.anchor || b.owner < 0) return false
  if (b.owner === r.you) {
    if (type === 'own') return b.level && !b.meeting && !b.hazard
    if (type === 'upgrade') return b.level < (s.kind === 'small' ? 5 : 3)
    return false
  }
  if (type === 'other') return b.level === 1 && !b.due
  if (type === 'empty') return s.kind === 'small' && !b.meeting && !b.hazard
  if (type === 'occupied') return b.level > 0
  if (type === 'demolish') return b.level > 0 && !b.due
  return false
}
function tool(id) {
  const g = game(),
    t = S.cat.tools[id],
    p = me(),
    can = rollable() && !g.used
  let body = `<div class="callout">${t.help}</div>`
  if (t.target === 'steps') {
    let pos = p.pos
    for (let d = 1; d <= 6; d++) {
      pos = nextStop(pos, p.detour ? -1 : 1)
      const b = g.plots[pos]
      body += action(
        'use:' + id + ':' + d,
        d + ' 格　' + posName(pos) + (b?.owner >= 0 ? ' · 租金 ' + netFee(b.rent) : ''),
        'arrow',
        !can,
      )
      if (b?.meeting && b.owner !== S.room.you) break
    }
  } else if (!t.target) body += end(btn('use:' + id + ':0', '使用并立即移动', can))
  else if (t.target !== 'passive') {
    const targets = g.plots.flatMap((b, i) => (eligible(t.target, i, b) ? [i] : []))
    body += title('选择目标')
    if (id === 'wreck' && g.round === g.rounds) body += note('最后一期无法再发起拆除。')
    else
      body +=
        targets
          .map((i) => {
            const b = g.plots[i],
              cost = id === 'take' ? S.cat.sites[i].price * 1.5 : 0
            return action(
              'target:' + id + ':' + i,
              `${posName(i)} · ${esc(g.players[b.owner].name)}<small>${displayLevel(b)} · ${b.level} 级 ${cost ? ' · ' + netFee(cost) : ''}</small>`,
              'right',
              !can || cost > p.cash,
            )
          })
          .join('') || note('目前没有符合条件的地块。')
  }
  if (!can && t.target !== 'passive') body += note('请在自己的掷骰阶段、尚未使用主动工具时操作。')
  return [
    t.name,
    body +
      end(
        btn('hand', '返回工具栏', true, 'outline') +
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

function lottery() {
  const g = game(),
    p = me(),
    next = Math.min(g.rounds, Math.ceil(g.round / 4) * 4)
  return [
    '彩票登记',
    row('当前奖池', netFee(g.pot)) +
      row('开奖时间', '第 ' + next + ' 期末') +
      row('上期号码', g.lastDraw ? pad(g.lastDraw) : '尚未开奖') +
      row('我的号码', p?.tickets?.map(pad).join('、') || '暂无') +
      note(
        '每注 200，每期最多主动购买一注。停在彩票站额外免费选一注。命中者按注平分奖池，无人命中则累积。',
      ) +
      (rollable() && !g.boughtTicket && p.cash >= 200
        ? title('点选号码购买一注') + numbers('buyTicket')
        : note(g.boughtTicket && mine() ? '本期已购买。' : '请在自己掷骰前购买，并预留 200 现金。')),
  ]
}
function trade(i) {
  const g = game(),
    p = me(),
    price = g.prices[i],
    held = p?.shares[i] || 0
  const can = rollable() && !g.traded
  return [
    '证券委托 · ' + S.cat.stocks[i],
    row('当前价格', netFee(price)) +
      row('可用资金', netFee(p?.cash || 0)) +
      row('持有股数', held + ' 股') +
      note('本期只能下一笔委托，成交后按当期股价计入资产。') +
      [10, 20, 30, 40, 50]
        .map(
          (n) => `<div class="order-line"><span>${n} 股 · ${netFee(price * n)}</span>
      ${btn('order:' + i + ':' + n, '买入', can && price * n <= p.cash)}
      ${btn('order:' + i + ':-' + n, '卖出', can && held >= n, 'outline')}</div>`,
        )
        .join('') +
      (!can ? note(g.traded && mine() ? '本期已委托。' : '请在自己掷骰前交易。') : '') +
      end(btn('stocks', '查看证券行情', true, 'outline')),
  ]
}
function results() {
  const g = game()
  return [
    '经营结算 · 第 ' + g.round + ' 期',
    `<div class="callout">${esc(g.players[g.ranking[0]].name)} 排名第一，净资产 ${netFee(g.players[g.ranking[0]].worth)}</div>` +
      g.ranking
        .map((j, i) => {
          const p = g.players[j]
          return `<div class="rank-line"><b>${pad(i + 1)}</b>${portrait(j, 32)}<div><strong>${esc(p.name)}</strong><small>${p.count} 宗地 · 累计收租 ${num(p.rentEarned)}</small></div><b>${p.out ? '破产' : netFee(p.worth)}</b></div>`
        })
        .join('') +
      note('按净资产排名。资产相同则现金较多者优先，仍相同时按加入顺序。') +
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
    <p>轮到自己时，先决定是否交易、买彩票、建设和使用工具，再掷骰。步行掷一颗，自行车两颗，汽车三颗，载具仅用一次。移动后按面板提示结算。每个人行动一次为一期。</p>
    <p>真人一直保留回合。面板显示已等待多久，时间不会耗尽。点击时长旁的复制图标可复制私聊提醒，需要自己发送。临时离开可在右上角「…」中托管，自己可以随时收回。关掉网页不会自动托管。主动退出会把席位永久交给人机。</p>
    <h4>地产与收益</h4>
    <p>小地占一格，最高五级。同一街区每多持有一宗小地，各宗租金增加 20%。热点片区小地再加 30%，每三期轮换。转角大地占三格，只算一份产权，独立计租，最高三级。宾馆加租，公园定期收益，加油站收过路费。</p>
    <p>每次掷骰前可远程升级一处，费用为基础地价的一半。落在自有地块还可以半价建设。拆成空地后保留产权，重建前不收租。拆除令到期前，可用一次主动工具机会加半价地款申诉。加固券自动抵挡一次拆除或降层。</p>
    <h4>主路与支路</h4>
    <p>主路 120 格。正向经过财务中心领 1,600 和随机工具，正好停下多领 600。改道会使下两次移动反向。出院、出狱后先走四个单向格，第五步汇入主路。住院和服刑期间不能收租。</p>
    <h4>资金与胜负</h4>
    <p>起始资金 12,000。非最后一期结算后补充预算 800。按房间设置，每期掷骰前最多买卖一笔股票、购买一注彩票。付不起费用会依次自动卖出股票和七折出售较便宜的地块，仍不足则破产。到期按现金、地产估值、股票市值之和排名，仅剩一人则提前结束。</p>
    <h4>工作表与快速隐藏</h4>
    <p>点击台账单元格查看内容，双击地块看详情。地图滚轮缩放，拖拽平移，点小地图定位，按 0 复位。空格掷骰。按 ${esc(S.shortcut)} 或 Esc 立即切到费用表，按 ${esc(S.shortcut)} 或双击左上表格图标恢复。个人设置中可启用切窗自动隐藏。</p>
    </div>` + end(btn('roadInfo', '路面图例', true, 'outline') + btn('gallery', '建筑图鉴')),
  ]
}
function roadInfo() {
  const lines = [
    ['pay', '正向路过发薪，停留有额外奖励'],
    ['chance', '随机消息、奖励或街区事件'],
    ['shop', '消费 300 选购一件工具'],
    ['gift', '拾取随机工具或进入后勤补给点'],
    ['cash', '拾取红包，增加 800 资金'],
    ['turn', '后续两次反向，再次遇到恢复正常'],
    ['meeting', '对手必须停在邀请会议的地块'],
  ]
  if (S.rules.lottery) lines.push(['lottery', '免费登记彩票或获得随机赠票'])
  if (S.rules.hospital) lines.push(['pit', '发生意外，前往中心医院'])
  if (S.rules.jail) lines.push(['audit', '接受稽查，前往园区监狱'])
  return [
    '路面图例',
    lines
      .map(
        ([k, v]) => `<div class="road-help"><svg viewBox="-33 -33 66 66">${streetIcon(k)}</svg>${v}</div>`,
      )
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
    case 'ticket':
      return lottery()
    case 'trade':
      return trade(i)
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
        '将以估值七折出售 ' +
          posName(i) +
          '，收回 ' +
          netFee(Math.floor((g.plots[i].value * 7) / 10)) +
          '。',
        'sell:' + i,
        '确认出售',
      )
    case 'discardCheck':
      return confirm(
        '丢弃工具',
        '丢弃一件「' + S.cat.tools[arg].name + '」并腾出一个位置。',
        'discard:' + arg,
        '丢弃',
      )
    case 'offer': {
      const t = S.cat.tools[g.offered?.[i]]
      if (!t) return ['已结束', '此项已处理。']
      return confirm(t.name, t.help, 'accept:' + i, g.cost ? '购买 · ' + netFee(g.cost) : '免费领取')
    }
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
  $('#modal').hidden = true
  $('#modal').innerHTML = ''
  S.dialog = null
}
export function dialog(a) {
  if (S.report && a !== 'reportHelp') return
  const m = $('#modal')
  S.dialog = a
  if (a.split(':')[0] === 'gallery') m.innerHTML = catalogue(+a.split(':')[1] || 0)
  else {
    const [label, body] = content(a)
    m.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${label}">
      <div class="dialog-title between"><h3>${label}</h3>${ib('dismiss', 'close', '关闭', 18)}</div>
      <div class="dialog-content">${body}</div></div>`
  }
  m.hidden = false
  const first = m.querySelector('.invite-url button') || m.querySelector('button')
  first?.focus({ preventScroll: true })
}
