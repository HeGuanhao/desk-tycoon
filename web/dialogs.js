import { mountPreview, releasePreview } from './character-preview.js'
import { profile } from './preferences.js'
import { diceLine } from './movement-notice.js'
import { updatesPage } from './updates.js'
import { backupPage } from './backups.js'
import { issueArchive, districtBrief } from './newspaper.js'
import { eventGallery, reversalTargets, journalEvent } from './events.js'
import { holdings, salePrice, properties, numbers, moneyItems, allocation } from './holdings.js'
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
  roadNote,
  waitLabel,
  canRemind,
  posName,
} from './ui.js'
import { portrait } from './people.js'
import { miniature, displayLevel } from './symbols.js'
import { roundChoices, victoryLabel, achieved } from './ui.js'
import { facilityOutput, fuelRange } from './tariffs.js'
import { storeWindow, stockWindow, lotteryWindow, drawReceipt } from './commerce.js'
import { recapWindow } from './activity.js'
import { soundWindow, syncSound } from './sound.js'
import {
  currentProperty,
  landingCardReady,
  pathChoices,
  landChoices,
  aimChoices,
  nearbyRoad,
  toolReady,
  directionLabel,
  stopText,
} from './targeting.js'
import { mountCatalogue, releaseCatalogue } from './catalogue.js'
import { visitWindow, bailWindow, eventWindow, estateRate, neighbors } from './visits.js'
import { streetIcon } from './avenues.js'
import { roomPage, bagPage, itemInfo, inspectItem } from './room-pages.js'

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
    <label>经营周期<select id="new-rounds">${[...new Set([...roundChoices, r.rounds])].map((v) => `<option value="${v}" ${v === r.rounds ? 'selected' : ''}>${v} 期</option>`).join('')}</select></label></div>`
      : ''
  return [
    '房间设置',
    options +
      `<div class="goal-box">${
        edit
          ? `<div class="rule-row">
        <label>胜利条件<select id="victory-rule"><option value="period">期满排名</option><option value="goal" ${setup.wealthGoal ? 'selected' : ''}>总资产先达标</option></select></label>
        <label id="goal-field" ${setup.wealthGoal ? '' : 'hidden'}>目标金额（万）<input id="wealth-goal" type="number" min="${(S.cat.startCash || 3000000) / 10000 + 1}" max="9999" step="1" required inputmode="numeric" value="${setup.wealthGoal / 10000 || 1200}"></label>
      </div>`
          : '<b>' + victoryLabel(setup) + '</b>'
      }
      <p>现金、房产和股票合计达标即胜。无人达标则期满排名。</p></div>` +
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
        [2, '加速 · 2 倍'],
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
      (profile.directory ? title('本机存档和配置') +
        '<input class="text-in" aria-label="本机存档和配置目录" readonly value="' + esc(profile.directory) +
        '" title="' + esc(profile.directory) + '"><p class="caption">本机对局、声音与个人偏好和更新选项保存在这里。联机登录凭据仅由浏览器保管。</p>' : '') +
      (profile.error ? note(esc(profile.error)) : '') +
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
        action('gallery', '建筑等级对照', 'build') +
        action('updates', S.update?.phase === 'available' ? '版本与更新 · 有新版' : '版本与更新', 'download'),
    ]
  const controls =
    action('rules', '房间设置', 'settings') +
    action('prefs', '个人设置', 'panels') +
    action('share', r.game ? '协作成员' : '邀请同事', 'users')
  const saveInfo =
    r.game && r.game.phase !== 'done'
      ? note(
          r.saveFailed
            ? '[DT-D201] 存档写入失败，请检查服务端目录。'
            : r.saving
              ? '对局已自动保存在房主的电脑上。暂时离开可直接关闭网页，再用相同浏览器和网址返回。'
              : '临时模式。关闭服务端会清除本局进度。',
        )
      : ''
  return [
    '房间与个人设置',
    saveInfo +
      controls +
      action('guide', '玩法与快捷键', 'help') +
      action('gallery', '建筑等级对照', 'build') +
      action('updates', S.update?.phase === 'available' ? '版本与更新 · 有新版' : '版本与更新', 'download'),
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
    `<div class="detail-hero">${portrait(i, 52)}<div><h3>${esc(locationName(p))}</h3><p>${p.out ? '已破产' : p.detour ? '反向行进 · 直到下次反向' : '正向行进'} · 持有 ${p.cards || 0} 件道具</p></div></div>` +
      row('现金', netFee(totals.cash)) +
      row('房产估值', netFee(totals.realty)) +
      row('股票市值', netFee(totals.stocks)) +
      row('房产分布', properties(totals)) +
      row(
        '道具及点数',
        r?.game
          ? button(
              'hand:' + i,
              icon('case', 15) +
                totals.items +
                ' 件 · ' +
                totals.points +
                ' 点　查看道具包' +
                icon('right', 14),
              'open-bag',
            )
          : totals.items + ' 件　道具点 ' + totals.points,
      ) +
      (S.rules.lottery
        ? row(
            '未开奖彩票 <small>· ' + totals.tickets.length + ' 注</small>',
            '<div class="owned-balls">' + numbers(totals.tickets) + '</div>',
          )
        : '') +
      row('累计租金、房费和油费', netFee(p.rentEarned)) +
      row('总资产', netFee(p.worth)) +
      (r?.game && r.you === i ? action('tab:assets', '查看我的资产明细', 'wallet') : '') +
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
        (g.returnRoad?.[i] ? row('路况', esc(instructions(i))) : '') +
        note('先走四格单向支路，第五步并入主路。若本次还有步数，继续沿主路前进。') +
        end(btn('locatePos:' + i, '查看位置')),
    ]
  }
  const a = s.anchor,
    b = g.plots[a],
    isOwner = !!S.room?.game && b.level > 0 && b.owner === S.room.you
  const owner = b.owner < 0 || !b.level ? '无主待售' : esc(g.players[b.owner].name)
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
    if (b.level < (s.kind === 'large' ? 3 : 5)) body += row('升级费用', netFee(b.upgradeCost))
    if (b.invested && b.owner >= 0) body += row('购地及升级实付', netFee(b.invested))

    if (b.parkBonus) {
      body += row('临街公园加租', '+' + b.parkBonus + '% · 已计入')
      if (b.parkFee) body += row('公园分成', netFee(b.parkFee)) + row('房东实收', netFee(b.rent - b.parkFee))
    }
    if (b.building === 'park') body += row('持续加租', '+' + S.cat.parkRate * b.level + '% · 建成即生效')
    if (b.building === 'gas' || b.building === 'lab')
      body += row('每 10 期末产出', facilityOutput(b.building, b.level))
    if (b.building === 'house')
      body += row(
        '本级租金上限',
        netFee(S.cat.rentCaps[b.level]) + (b.rent === S.cat.rentCaps[b.level] ? ' · 已封顶' : ''),
      )
    if (s.kind === 'large') body += row(b.building === 'park' ? '公园影响街道' : '相邻街道', neighbors(a))
    if (b.owner >= 0) body += row('地产估值', netFee(b.value))
    if (s.street)
      body += row(
        '所属街道',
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
              ? fuelRange(S.cat, S.cat.fuelRates[1]) + ' · '
              : k.id === 'hotel'
                ? netFee(S.cat.hotelRates[1]) + ' / 天 · '
                : '') + k.effect,
          ),
        )
        .join('')
    if (b.due)
      body += `<div class="callout warn">拆楼卡将在第 ${b.due} 期末生效，拆除后退还 ${netFee(b.invested)}，地块重新开放购买。持有防拆盾可自动抵挡，或花费 ${netFee(s.price / 2)} 申诉。</div>`
    if (isOwner) {
      if (b.due)
        body += end(
          btn(
            'defend:' + a,
            '申诉 · ' + netFee(s.price / 2),
            rollable() && me().cash >= s.price / 2,
          ),
        )
      if (b.level < (s.kind === 'small' ? 5 : 3) && !currentProperty(a))
        body += toolReady('build')
          ? end(btn('target:build:' + a, '指定升级卡 · ' + netFee(b.upgradeCost), me().cash >= b.upgradeCost))
          : note('停在这里可付费升级。持有指定升级卡时，自己回合也可远程办理。')
      if (rollable() || (mine() && g.phase === 'debt'))
        body += end(btn('confirmSell:' + a, '半价出售 · ' + netFee(salePrice(b.value)), true, 'outline'))
    }
    if (currentProperty(a)) body += end(btn('showLanding', '处理本次落点'))
  }
  if (!s.price || g.plots[i].hazard || g.plots[i].meeting) body += `<div class="callout">${esc(instructions(i))}</div>`
  if (s.kind === 'shop' && S.room?.game)
    body += end(btn('store', mine() && g.phase === 'supply' ? '领取补给' : mine() && g.phase === 'shop' ? '进入道具商店' : '查看道具价目表', true, 'outline'))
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
    '我的房产',
    note(
      '停在自有地可升级。持指定升级卡时，自己回合可另选一宗自有地，照常付费。' +
        (g.landVersion === 0
          ? '本局沿用旧价格，升级费为基础地价的 25%。'
          : g.landVersion === 1 ? '本局沿用旧价格，小地 25%，大地 40%。'
            : '本局升级费为基础地价的 ' + (40 + g.players.length * 10) + '%（住宅）、' + (50 + g.players.length * 10) + '%（大地）。'),
    ) +
      (list.length
        ? list
            .map((i) => {
              const s = S.cat.sites[i],
                p = g.plots[i]
              const price = '估值 ' + netFee(p.value)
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
function roadPicker(id, can) {
  const spots = nearbyRoad(me(), game().plots, game().returnRoad)
  return `<div class="road-picker">${[1, -1].map((dir) => {
    const cells = spots.filter((slot) => slot.offset * dir > 0)
    return `<section><h4>${dir === 1 ? '前方' : '后方'}</h4>${cells.map(({ pos, offset, blocked }) =>
      button('target:' + id + ':' + pos,
        `<b>${Math.abs(offset)}</b><span>${esc(posName(pos))}<small>${blocked || (pos < 120 ? '第 ' + posCode(pos) + ' 格' : '支路第 ' + (pos % 5) + ' 格')}</small></span>`,
        'outline', can && !blocked ? '' : 'disabled')).join('') || note('后方没有回程路格')}</section>`
  }).join('')}</div>`
}

function tool(id) {
  const g = game(),
    t = S.cat.tools[id],
    p = me(),
    can = toolReady(id)
  let body = itemInfo(id)
  if (can && aimChoices(id).length)
    body += button(
      'aim:' + id,
      icon('map', 16) + (id === 'plan' ? '在地图上选落点' : t.target === 'road' ? '在地图上选路格' : '在地图上选地块'),
      'aim-launch outline',
    )
  if (t.target === 'sweep') {
    if (!rollable()) body += note('请在自己回合移动前使用。')
    else if (!can) body += note('前方 ' + S.cat.cleanRange + ' 格没有可清理的物品，清洁卡已保留。')
    else {
      const targets = g.cleanTargets
      const direction = (p.pos >= 120 ? '沿支路回主路 · ' : '') + (p.detour ? '反向' : '正向')
      body += `<section class="clean-preview" aria-label="清理预览">
        <header><b>${direction} · 前方 ${S.cat.cleanRange} 格</b><span>共 ${targets.length} 件</span></header>
        <ol>${targets.map(({ step, pos, item }) => `<li>
          <span>第 ${step} 格</span>
          <span>${pos < 120 ? posCode(pos) + ' · ' + esc(posName(pos)) : esc(posName(pos)) + '第 ' + pos % 5 + ' 格'}</span>
          <b class="${item === 'bag' || item === 'cash' ? 'reward' : ''}">${esc(S.cat.cleanNames[item])}</b>
        </li>`).join('')}</ol>
      </section>`
      if (targets.some(({ item }) => item === 'bag' || item === 'cash'))
        body += '<p class="clean-warning">清扫会一并移除路上的奖励，无法领取。</p>'
      body += end(btn('use:clean:0', '确认清理 ' + targets.length + ' 件'))
    }
  } else if (t.target === 'nearest') {
    if (mine() && g.theft) {
      const { who, distance, amount } = g.theft
      const target = g.players[who]
      body += row('最近的对手', esc(target.name) + ' · ' + distance + ' 格')
        + row('对方房产', target.count + ' 宗') + row('本次可获得', netFee(amount))
      if (amount) body += end(btn('use:steal:0', '确认偷取 ' + netFee(amount), can))
      else body += note('对方没有现金，卡片保留。')
    } else body += note(rollable() ? '最近的对手没有现金，卡片保留。' : '掷骰前可使用，买地或升级时也可用来补齐差额。')
  } else if (t.target === 'landing') {
    if (landingCardReady(id)) {
      body += row('本次落点', posName(p.pos))
      body += end(
        btn(
          'use:' + id + ':' + S.cat.sites[p.pos].anchor,
          '确认收购 · ' + netFee(g.cost),
        ),
      )
    } else body += note('到达符合条件的地块后，协作面板会出现用卡选项。该卡不能在地图上指定其他地块。')
  } else if (t.target === 'road') {
    body += roadPicker(id, can)
  } else if (t.target === 'player') {
    body += title('选择反向对象') + reversalTargets(g, S.room.you, can)
  } else if (t.target === 'steps') {
    const route = pathChoices(p, g.plots, 6, g.returnRoad)
    body += '<div class="step-grid">' + route.map(({ pos, arg }) =>
      button('step:' + arg,
        diceLine([arg]) + '<b>' + esc(posName(pos)) + '</b><small>' + esc(stopText(pos)) + '</small>',
        'outline', can ? '' : 'disabled')).join('') + '</div>'
    if (route.length < 6) body += note('路障也会拦住放置者，只能选择路障以内的落点。')
  } else if (!t.target) body += end(btn('use:' + id + ':0', '使用并立即移动', can))
  else if (t.target !== 'passive') {
    const targets = landChoices(id)
    if (id === 'build' && mine() && g.phase === 'upgrade')
      body += end(btn('showLanding', '当前落点直接升级 · 不消耗卡片', true, 'outline'))
    body += title(id === 'build' ? '选择自有地产 · 现金 ' + netFee(p.cash) : '选择目标')
    body +=
        targets
          .map(({ pos: i }) => {
            const b = g.plots[i]
            if (id === 'build') {
              const short = b.upgradeCost > p.cash
              return action('target:build:' + i,
                `${posName(i)} · ${b.level} → ${b.level + 1} 级<small>${displayLevel(b)}　${netFee(b.upgradeCost)}${short ? ' · 资金不足' : ''}</small>`,
                'right', !can || short)
            }
            return action(
              'target:' + id + ':' + i,
              `${posName(i)} · ${esc(g.players[b.owner].name)}<small>${displayLevel(b)} · ${b.level} 级</small>`,
              'right',
              !can,
            )
          })
          .join('') || note('目前没有符合条件的地块。')
  }
  if (!can && !['nearest', 'passive', 'landing', 'sweep'].includes(t.target))
    body += note(id === 'build' ? '请在自己的回合使用，先处理待结算的账单。' : '请在自己回合移动前使用。')
  return [
    t.name,
    body +
      end(
        btn('hand', '返回背包', true, 'outline') +
          btn('discardCheck:' + id, '丢弃', rollable() || (mine() && g.phase === 'shop'), 'outline danger'),
      ),
  ]
}
function target(id, i) {
  const g = game(),
    b = g.plots[i],
    s = S.cat.sites[i],
    item = S.cat.tools[id]
  if (item.target === 'landing') return tool(id)
  if (item.target === 'road') {
    const slot = aimChoices(id).find((c) => c.pos === i)
    if (!slot) return tool(id)
    return ['放置' + item.name, itemInfo(id) +
      row('相对位置', directionLabel(slot.offset)) +
      row('目标路格', esc(posName(i)) + ' · ' + (i < 120 ? posCode(i) : '支路 ' + (i % 5))) +
      row('当前路况', esc(stopText(i))) +
      end(btn('aim:' + id, '重新选择', true, 'outline') + btn('use:' + id + ':' + i, '确认放置'))]
  }
  if (item.target === 'player') {
    const q = g.players[i]
    if (!q || q.out) return tool(id)
    return [
      '使用反向卡',
      itemInfo(id) +
        row('目标玩家', esc(q.name) + (i === S.room.you ? '（我）' : '')) +
        row('行进方向', q.detour ? '反向 → 正向' : '正向 → 反向') +
        end(
          btn('tool:reverse', '重新选择', true, 'outline') +
            btn('use:reverse:' + i, '确认反向', rollable()),
        ),
    ]
  }
  let body = note(item.help) + row('目标地块', s.name) + row('当前持有人', esc(g.players[b.owner]?.name))
  if (id === 'build') {
    if (!aimChoices(id).some((x) => x.pos === i)) return tool(id)
    const next = { ...b, level: b.level + 1 }
    body += `<div class="compare"><div>${miniature(s.kind, b)}<small>${b.level} 级</small></div>${icon('arrow', 21)}<div>${miniature(s.kind, next)}<small>${next.level} 级</small></div></div>`
    body += row('升级费用', netFee(b.upgradeCost)) + row('支付后现金', netFee(me().cash - b.upgradeCost))
    if (['buy', 'take', 'upgrade'].includes(g.phase) && me().cash - b.upgradeCost < g.cost)
      body += note('本次升级后现金将不足以支付当前落点的操作。')
  }
  if (id === 'wreck' || (id === 'lower' && b.level === 1))
    body += row('预计退给原业主', netFee(b.invested)) + row('拆除后', '无主待售')
  if (['lower', 'wreck'].includes(id)) {
    const level = id === 'wreck' ? 0 : Math.max(0, b.level - 1)
    body += `<div class="compare"><div>${miniature(s.kind, b)}<small>${b.level} 级</small></div>${icon('arrow', 21)}<div>${miniature(s.kind, { ...b, level })}<small>${level ? level + ' 级' : '无主待售'}</small></div></div>`
  }
  return [
    '使用' + item.name,
    body +
      end(
        btn('aim:' + id, '重新选择', true, 'outline') +
          btn('use:' + id + ':' + i, id === 'build' ? '支付并升级' : '确认使用', toolReady(id)),
      ),
  ]
}

function results() {
  const g = game()
  return [
    '经营结算 · 第 ' + g.round + ' 期',
    `<div class="callout">${achieved(g) ? '达成 ' + num(g.rules.wealthGoal / 10000) + ' 万目标 · ' : ''}${esc(g.players[g.ranking[0]].name)} 排名第一，总资产 ${netFee(g.players[g.ranking[0]].worth)}</div>` +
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
    <p>开局前从四个角色中选一个，点「3D 预览与试听」可拖动模型、试动作和听配音。联机时每人一个角色，已选角色会标出占用者。由一台电脑运行服务，房主创建房间，把邀请链接发给同一局域网的同事。总人数 2 至 4 人，未坐满的席位在开始时由人机补上。</p>
    <h4>推进与等待</h4>
    <p>轮到自己时，移动前可连续使用多件道具，同类卡也可连用。每回合只能移动一次。步行掷一颗，自行车两颗，汽车三颗。落定后从正上方读取骰子顶面，点数相加就是步数。车卡和指定步数卡都用于移动，每次消耗一张。移动后按面板提示结算。每个人行动一次为一期。默认依座次轮流，选用抽先手时会避开刚行动的玩家。</p>
    <p>点「房间明细」查看席位、玩家资产及道具。房主可调整人机和托管的行动速度。个人动画可在棋盘或个人设置中调速，不会催促其他玩家。</p>
    <p>真人一直保留回合。面板显示已等待多久，时间不会耗尽。点击时长旁的复制图标可复制私聊提醒，需要自己发送。临时离开可点协作面板顶部的「托管」，回来后点「收回」。房主可在这里暂停和继续对局。关掉网页不会自动托管。主动退出会把席位永久交给人机。</p>
    <h4>地产与收益</h4>
    <p>小地占一格，最高五级。同一街区每多持有一宗小地，各宗租金增加 20%。转角大地占三格，只算一份产权，独立计租，最高三级。落在对手宾馆转盘住 1–3 天，每天支付一次房费。公园建成即为两侧最近的住宅街加租 15% / 30% / 45%，从加租部分分得 10%，每笔合计不超过 2,000。访客停在公园免费，园主停在自己的满级公园可领巡视补贴。加油站收基础油费加转盘每点 2,000，经过免费，不限行。每 10 期末，一级站送自行车，二级送汽车，三级各送一张。背包满时最多暂存两张，满后不折点。研究中心免费通行，每 10 期末按等级产 1、2、3 道具点。</p>
    <p>停在待售地才能买地。停在自有地可升一级，新局按开局人数定价，2、3、4 人局地价分别为基准的 100%、120%、140%。住宅每次升级付本局地价的 60%、70%、80%，大地分别付 70%、80%、90%。指定升级卡保留当前地图视角，可连续使用，每张付费升一级。强制收购卡可买下本次停到的对手住宅、宾馆、加油站或研究中心，任意等级均可。支付基础地价的 ${S.cat.takeoverPercent}% 加已有升级费，保留等级。待拆地不能收购。</p>
    <p>降级后仍有楼层就保留产权。降到零级、火灾或拆楼卡拆除时，退回购地和付费升级款，地块无主待售，不能用升级卡复建。点背包里的拆楼卡，用扳手点中对手建筑立即拆除，右键或点「取消」可退出选楼。防拆盾自动抵挡一次拆除或降层。</p>
    <h4>道具与商店</h4>
    <p>开局 6 道具点。停在商店先领 3 点，点道具立即扣点入包，同一次到店限买 3 件不同道具。第 2 件加 1 点，第 3 件加 2 点，下次到店恢复原价。每满 10 期市长给每人 3 点，随机事件也能送点。用指定步数卡时，点骰面、点地图上的步数或按数字键 1–6 即可出发。升级、降级和拆楼也能直接在地图上选楼。点背包里的路障或地雷，再点地图上前后 1–6 格的空闲路面即可放置，不限产权。绿色向前，蓝色向后，右键取消不耗卡。路障拦停第一个经过的人，地雷只在有人停下时引爆。两者对所有人都生效，包括放置者，触发一次后立即消失。</p>
    <p>清洁卡售价 3 点。沿行进方向清除前方 1–15 格的礼包、红包、路障和地雷。转向后按新方向计算，回程支路仍按单行道走。清掉的奖励不会入账，前方没有目标时保留卡片。</p>
    <p>偷窃卡售价 6 点。按最近对手的房产数，每宗多拿 1 万，另有 5 万基础额，最高 20 万，不超过对手现有现金。掷骰前可用，买地或升级时若手里的偷窃卡能补齐差额，也可在确认前使用。</p>
    <p>保释卡售价 3 点。住院、坐牢或入住宾馆时可付 5 万免去这一次的全部停留。医院和监狱仍从支路出发，宾馆仍要结清房费，每张免租卡抵一天。现金不足或选择不用就保留卡片。免处罚卡会优先挡住住院或坐牢。</p>
    <h4>主路与支路</h4>
    <p>主路 120 格。路边红包每 3 期换位置，礼盒每 5 期换位置，避开人物、路障、地雷和上一批未领取的位置。鼠标移到图例上的红包或礼盒，可以查看分布和下次刷新时间。财务中心开局不发薪，正向经过领 8 万，反向经过领 5 万，任一方向停在这里都只领 15 万。正向另领 2 道具点和随机道具。固定反向格只有 033、071、104 三处。反向格和反向卡都会切换行进方向，直到下次反向。反向卡可指定自己或对手，用完仍能掷骰。出院、出狱后先走四个单向格，第五步汇入主路。急诊入口和稽查岗各一格。停在入口就会触发，包括被路障提前截停。路过不触发。住院或服刑暂停 3 天，期间不能收租，重复中招最多补满 3 天。指定事件可选对手，街区事件可同时影响站在同一街上的所有人。</p>
    <h4>资金与胜负</h4>
    <p>每人起始 300 万。每 10 期末，在场玩家各领 30 万经营补贴和 3 道具点。每 30 期末，末位分享 5 万鼓励金，全员并列时不发。停在自己的满级建筑领 3 万巡视补贴。每期掷骰前最多买卖一笔股票，新买入后总仓位不能超过总资产的 15%。每局重新生成开盘前的走势和后续行情，读档保留原有记录。常规涨跌不超过 3%。问号格的个股消息让股价当场涨跌 6%–8%，园区新闻让收盘价涨跌 4%–5%。同一期不叠加，下期恢复常规波动。</p>
    <p>只有停在彩票站才能购买 01–99 号独占彩票。一次最多 3 注，依次 1 万、2 万、3 万，下次到站重新计价。每 15 期末开奖，开启声音可听到中奖号码和结果。保底 10 万加全体票款。无人中奖则号码与票款顺延，保底再加 10 万。中奖后清空所有号码，保底重置。最后一次开奖后停止售票。</p>
    <p>强制缴费时，先自动卖股票。不够时自己选房，按估值半价出售并拆除，地块重新待售。卖完仍不足则破产。到期按现金、地产估值、股票市值之和排名，仅剩一人则提前结束。</p>
    <h4>园区新闻与月报</h4>
    <p>默认 120 期。开局前可改选总资产先达标，结清必付费用后判定。期满没人达标就按总资产排名。</p>
    <p>全员新闻无须踩格，固定每 7 期末播出一条，和其他结算同一期时依次展示。新闻和问号独立抽取，各自每组 5 条中有 4 条利好。点「园区动态」查看往期新闻、持续效果，以及福利、开奖和盘点还有几期。每满 30 期全员收到月报，单列总资产、净赚、收租和购楼数。排名后，仍在经营的末位获得 5 万鼓励金，并列均分，全部并列不发。回看不会重复发钱。</p>
    <p>「近期动态」按玩家和期次筛选，选「上期」逐期回看。点买房记录里带下划线的地名，棋盘会定位并连续高亮三次。回到「全部期次」可展开更早的记录。</p>
    <h4>立体棋盘</h4>
    <p>滚轮缩放，左键平移。右键或 Shift 加左键拖动，左右旋转，上下调俯角。从棋盘上半部向下拖，或从下半部向上拖，可翻面。触屏可点「旋转」再拖动，或双指缩放、旋转。按住右键不动可翻看背面，松开复原。点小地图定位，按 0 复位。可切换昼夜。</p>
    <p>点自己的小人或姓名牌，再点「特写」看细节。前排房屋会自动变淡。点「挥手」「欢呼」「鞠躬」，正在看立体地图的同事也能看到。点房子可查看街道、收益和各级模型。</p>
    <h4>工作表与快速隐藏</h4>
    <p>点击台账单元格查看内容，双击地块看详情。空格掷骰。按 ${esc(S.shortcut)} 或 Esc 立即切到费用表，按 ${esc(S.shortcut)}、点「返回台账」或双击左上表格图标恢复。个人设置中可启用切窗自动隐藏。</p>
    </div>` +
      end(
        btn('roadInfo', '路面图例', true, 'outline') +
          btn('eventBook', '事件图鉴', true, 'outline') +
          btn('gallery', '建筑图鉴'),
      ),
  ]
}
function roadInfo() {
  const lines = [
    ['pay', '正向路过发薪，停留有额外奖励'],
    ['chance', '随机消息、奖励或街区事件'],
    ['shop', '到店领 3 道具点，点击即买，最多 3 件且同款限 1 件'],
    ['gift', roadNote('bag', game())],
    ['supply', '固定补给点 · 三件道具中免费选一件'],
    ['cash', roadNote('cash', game())],
    ['turn', '切换行进方向，直到再遇反向效果'],
    ['meeting', '下一位经过的对手必须停在这里'],
  ]
  if (S.rules.lottery) lines.push(['lottery', '到站选 1–3 注，每 15 期末开奖'])
  if (S.rules.hospital) lines.push(['hospital', '停在急诊入口住院 3 天，路障截停也触发'], ['pit', '踩中地雷，前往中心医院'])
  if (S.rules.jail) lines.push(['jail', '停在稽查岗入狱 3 天，路障截停也触发'])
  return [
    '路面图例',
    lines
      .map(([k, v]) => `<div class="road-help"><svg viewBox="-33 -33 66 66">${streetIcon(k)}</svg>${v}</div>`)
      .join('') +
      note('带底色的连续三个转角格属于同一块大地。小地右下角的数字代表建筑等级。') +
      end(btn('guide', '完整说明', true, 'outline')),
  ]
}
function debtWindow(g) {
  if (!mine() || g.phase !== 'debt') return ['抵债结算', '当前没有待处理的欠款。']
  const { reason, amount, to } = g.debt
  const gap = amount - me().cash
  const lots = g.plots.flatMap((b, i) => b.owner === g.current && b.level && S.cat.sites[i].anchor === i
    ? [{ i, b, payout: salePrice(b.value) }] : []).sort((a, b) => a.payout - b.payout)
  const warning = lots.reduce((sum, a) => sum + a.payout, 0) < gap
    ? '全部房产售出后仍不足，将按实付金额结算并破产退出。'
    : '按当前估值的 50% 变卖，建筑拆除，地块重新待售。付清后剩余现金归你。'
  return [
    '选择房产抵债',
    '<div class="callout warn">' + esc(reason) + (to >= 0 ? ' · 收款人 ' + esc(g.players[to].name) : '') + '</div>' +
      row('应付金额', netFee(amount)) + row('现有现金', netFee(me().cash)) +
      row('还差', netFee(gap)) + note(warning) +
      lots.map(({i, b, payout}) => action('confirmSell:' + i,
        esc(posName(i)) + ' · ' + displayLevel(b) + ' ' + b.level + ' 级' +
          '<small>可收回 ' + netFee(payout) + ' · ' + (payout >= gap ? '付清后剩 ' + netFee(payout-gap) : '仍差 ' + netFee(gap-payout)) + '</small>')).join(''),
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
    case 'backups':
      return backupPage()
    case 'recap':
      return recapWindow(g, r.you)
    case 'sound':
      return soundWindow()
    case 'confirmRestore': {
      const row = S.backups?.rows?.[i]
      if (!row?.local || row.known || row.online) return backupPage()
      return confirm(
        '恢复本机席位',
        `继续 ${esc(row.name)} 在房间 ${esc(row.code)} 的第 ${Number(row.round)} 期进度？原页面的登录凭据将失效，其他玩家和当前进度不受影响。`,
        'restoreLocal:' + i,
        '确认恢复',
      )
    }
    case 'rules':
      return rules()
    case 'updates':
      return updatesPage(arg === 'confirm')
    case 'prefs':
      return pref()
    case 'roomMenu':
      return roomMenu()
    case 'profile':
      return pref()
    case 'guide':
      return guide()
    case 'roadInfo':
      return roadInfo()
    case 'share':
      return roomPage()
    case 'person':
      return person(i)
    case 'property':
      return property(i)
    case 'properties':
      return buildings()
    case 'hand':
      return bagPage(arg == null ? r?.you : i)
    case 'inspectItem':
      return inspectItem(i, arg2)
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
    case 'bail':
      return bailWindow()
    case 'spin':
      return visitWindow()
    case 'receipt':
      return visitWindow(true)
    case 'eventPick':
      return eventWindow(arg == null ? null : i)
    case 'issues':
      return issueArchive(arg, Number(arg2))
    case 'journalEvent':
      return journalEvent(g, i)
    case 'eventBook':
      return eventGallery(arg)
    case 'trade':
      return stockWindow(i, +arg2)
    case 'results':
      return results()
    case 'briefing':
      return districtBrief(g, S.cat)
    case 'debt':
      return debtWindow(g)
    case 'confirmSell': {
      const debt = mine() && g.phase === 'debt'
      const amount = salePrice(g.plots[i].value)
      const gap = debt ? g.debt.amount - me().cash - amount : 0
      const message = '拆除 ' + esc(posName(i)) + '，按估值的 50% 收回 ' + netFee(amount) + '。地块将变为无主待售。'
      if (!debt) return confirm('半价出售房产', message, 'sell:' + i, '确认出售')
      const balance = gap > 0 ? '出售后仍差 ' + netFee(gap) + '。' : '付清后剩余现金 ' + netFee(-gap) + '。'
      return ['确认变卖抵债', note(message + balance) + end(btn('debt', '重新选择', true, 'outline') + btn('settleSale:' + i, '确认变卖'))]
    }
    case 'discardCheck':
      return confirm(
        '丢弃道具',
        '丢弃一件「' + S.cat.tools[arg].name + '」并腾出一个位置。',
        'discard:' + arg,
        '丢弃',
      )
    case 'kick':
      return confirm('移除成员', '移除房间中的 ' + esc(r.members[i]?.name) + '？', 'doKick:' + i, '移除')
    case 'leave': {
      if (!r?.game || g.phase === 'done') return confirm('退出房间', '确定退出当前房间吗？', 'quit', '确认退出')
      const offerAuto = !me().out && !r.members[r.you].auto
      const hint = me().out ? '你已退出经营，离开房间后将无法继续旁观。'
        : '确认退出后，席位将永久交给人机，无法再以原席位返回。'
      return [
        '退出房间？',
        '<p class="confirm-note">' + hint + '</p>' +
          (offerAuto ? note('只是暂时离开？选择「暂时托管」，回来后点「收回」就能继续玩。') : '') +
          end(btn('dismiss', '取消', true, 'outline') +
            (offerAuto ? btn('auto:1', '暂时托管', true, 'outline') : '') +
            btn('quit', '确认退出', true, 'quit-game')),
      ]
    }
    case 'reportHelp':
      return [
        '使用说明',
        note(
          '单击选择单元格，使用方向键移动，Ctrl+C 复制。底部可切换明细与部门汇总。当前工作表使用本地示例数据。点右上角「返回台账」可回到之前的工作表。',
        ),
      ]
    default:
      return ['提示', '当前操作不可用']
  }
}
export function dismiss() {
  releasePreview()
  releaseCatalogue()
  $('#modal').hidden = true
  $('#modal').innerHTML = ''
  S.dialog = null
  syncSound()
}
export function dialog(a) {
  if (S.report && a !== 'reportHelp') return
  releasePreview()
  releaseCatalogue()
  const m = $('#modal')
  const previous = S.dialog
  const same = previous?.split(':')[0] === a.split(':')[0]
  if (!same) S.ticketInspect = null
  const active = same && document.activeElement?.dataset?.a
  const key = (d, i) => d.closest('[data-receipt]')?.dataset.receipt || (d.classList.contains('rc-older') ? 'older' : i)
  const expanded = new Set()
  if (previous === a) m.querySelectorAll('details').forEach((d, i) => {
    if (d.open) expanded.add(key(d, i))
  })
  const page = m.querySelector('.dialog-content')
  const y = page?.scrollTop || 0
  const anchor = a === 'recap' && same && y > 0 &&
    Array.from(page.querySelectorAll('[data-receipt]')).find((el) => el.getBoundingClientRect().bottom > page.getBoundingClientRect().top)
  const offset = anchor && anchor.getBoundingClientRect().top
  const scroll = m.querySelector('.shelves')?.scrollTop || 0
  S.dialog = a
  syncSound()
  if (a === 'characters') mountPreview(m)
  else if (a.split(':')[0] === 'gallery') {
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
  m.querySelectorAll('details').forEach((d, i) => {
    if (expanded.has(key(d, i))) d.open = true
  })
  if (same && m.querySelector('.dialog-content') && (!/^(hand|eventBook|issues)/.test(a) || previous === a))
    m.querySelector('.dialog-content').scrollTop = y
  if (anchor) {
    const next = m.querySelector('[data-receipt="' + anchor.dataset.receipt + '"]')
    if (next) {
      const group = next.closest('.rc-older')
      if (group) group.open = true
      m.querySelector('.dialog-content').scrollTop += next.getBoundingClientRect().top - offset
    }
  }
  const first =
    (same &&
      (a.startsWith('ticket') || previous === a) &&
      Array.from(m.querySelectorAll('button:not(:disabled)')).find((el) => el.dataset.a === active)) ||
    m.querySelector('.invite-url button') ||
    (previous?.split(':')[0] === a.split(':')[0] && m.querySelector('[data-a="' + a + '"]')) ||
    m.querySelector('button')
  first?.focus({ preventScroll: true })
}
