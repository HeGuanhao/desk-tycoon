import { S, game, esc, icon, button, num, signed, at, posCode } from './ui.js'
import { position } from './commerce.js'
import { estateRate } from './visits.js'
import { holdings, salePrice } from './holdings.js'

export function assetDetails(g, id, sites) {
  const player = g.players[id]
  const total = holdings(g, id, sites)
  const titles = g.plots.flatMap((b, i) =>
    b.owner === id && b.level !== 0 && sites[i]?.anchor === i ? [{ pos: i, site: sites[i], b }] : [],
  )
  const stocks = g.prices.flatMap((price, i) => {
    const row = position(player, i, price)
    return row.shares > 0 ? [{ ...row, i, price, cost: row.total - row.profit }] : []
  })
  const changes = (g.log || []).filter((e) => e.who === id && e.delta).reverse()
  return { player, total, titles, stocks, changes }
}

// Only forecast the current close. Gifts, sales and other players' moves
// can change the amount before the room actually settles the period.
export function budgetHint(g, total, rules) {
  if (!rules.reliefInterval || g.phase === 'done') return ''
  if (g.round >= g.rounds) return '最后一期不再发下期预算和周转补贴'
  const next = Math.ceil(g.round / rules.reliefInterval) * rules.reliefInterval
  const late = rules.operatingBase != null && g.round > (rules.monthLength || 30)
  const extra = late ? Math.min(total.small || 0, rules.housingLimit) * rules.housingAllowance : 0
  const amountDue = late ? rules.operatingBase + extra : rules.stipend
  const budget = '期末预算 +' + num(amountDue) + (late ? '（含住宅补贴 ' + num(extra) + '）' : '')
  if (next >= g.rounds) return budget + ' · 本局后续没有周转补贴'
  const now = total.cash + total.stocks + amountDue
  const amount = Math.min(rules.reliefCap, Math.max(0, rules.liquidTarget - now))
  if (next === g.round)
    return budget + ' · 按当前现金和股票试算，本期周转补贴 +' + num(amount) + '，以期末结算为准'
  return (
    budget +
    ' · 第 ' +
    next +
    ' 期末若现金和股票合计低于 ' +
    num(rules.liquidTarget) +
    '，最多补 ' +
    num(rules.reliefCap)
  )
}

export function renderAssets({ shell, c, index, headings }) {
  const real = !!S.room?.game
  const g = game(),
    id = real ? S.room.you : 0
  const { player, total, titles, stocks, changes } = assetDetails(g, id, S.cat.sites)
  const portion = (n) => (total.worth > 0 ? ((n * 100) / total.worth).toFixed(1) + '%' : '0%')
  const summary = (col, key, amount, label, suffix, mark) =>
    c(
      col + '1',
      amount,
      `<div class="asset-cell ${key}"><span>${icon(mark, 15)}${label}</span>
      <strong>${num(amount)}</strong><small>${suffix}</small></div>`,
      'asset-amount',
      'colspan="2"',
    )
  let body = `<tr>${index(1)}
    ${summary('A', 'all', total.worth, '总资产', esc(player.name) + (real ? ' · 第 ' + g.round + ' 期' : ' · 示例数据'), 'wallet')}
    ${summary('C', 'cash', total.cash, '可用现金', portion(total.cash) + ' · 可用余额', 'currency')}
    ${summary('E', 'realty', total.realty, '房产估值', portion(total.realty) + ' · 共 ' + titles.length + ' 宗', 'build')}
    ${summary('G', 'shares', total.stocks, '股票市值', S.rules.stocks ? portion(total.stocks) + ' · ' + stocks.length + ' 只持仓' : '本局未启用', 'chart')}
    </tr>`
  let n = 1
  const line = (label, hint, action = '') => {
    n++
    body += `<tr>${index(n)}${c('A' + n, label, `<div class="asset-group"><b>${label}</b><span>${hint}</span>${action}</div>`, 'asset-section', 'colspan="8"')}</tr>`
  }
  const empty = (text) => {
    n++
    body += `<tr>${index(n)}${c('A' + n, text, undefined, 'asset-empty', 'colspan="8"')}</tr>`
  }
  function value(col, x, sign = false) {
    const style = sign && x ? (x > 0 ? 'income' : 'expense') : ''
    return c(col + n, x, sign ? signed(x) : num(x), 'figure ' + style)
  }
  const link = (action, label) => button(action, label + icon('right', 13), 'asset-link')
  const budget = real && !player.out && budgetHint(g, total, S.cat)
  if (budget) line('资金周转', budget, link('tab:logs', '经营流水'))
  line(
    '房产明细',
    `小地 ${total.small} · 大地 ${total.large}　大地三格计一宗`,
    link('tab:ledger', '地块台账'),
  )
  if (titles.length) {
    body += headings(++n, [
      '编号',
      '地块名称',
      '街区 / 类型',
      '建筑等级',
      '当前估值',
      '租金 / 费用',
      '卖出可得',
      '操作',
    ])
    for (const { pos, site, b } of titles) {
      n++
      body += `<tr data-pos="${pos}">${index(n)}${c('A' + n, posCode(pos))}${c('B' + n, site.name)}
        ${c('C' + n, site.street || '转角大地')}${c('D' + n, at(site, b))}${value('E', b.value)}
        ${c('F' + n, estateRate(b))}${value('G', salePrice(b.value))}
        ${c('H' + n, '详情', link('property:' + pos, '详情'))}</tr>`
    }
  } else empty('还没有房产。停在待售地块时可以购买，买地款会等额转入房产。')
  if (S.rules.stocks) {
    const profit = stocks.reduce((s, r) => s + r.profit, 0)
    line('股票持仓', '浮动盈亏 ' + signed(profit) + '　按最新价计入总资产', link('tab:stocks', '证券行情'))
    if (stocks.length) {
      body += headings(++n, [
        '片区',
        '名称',
        '数量 / 股',
        '持仓均价',
        '持仓成本',
        '最新价',
        '持仓市值',
        '盈亏',
      ])
      for (const stock of stocks) {
        n++
        body += `<tr>${index(n)}${c('A' + n, S.cat.districts[stock.i])}${c('B' + n, S.cat.stocks[stock.i])}
          ${value('C', stock.shares)}${c('D' + n, stock.average)}${value('E', stock.cost)}${value('F', stock.price)}
          ${value('G', stock.total)}${value('H', stock.profit, true)}</tr>`
      }
    } else empty('当前未持有股票。买入后会在这里显示持仓成本、市值与盈亏。')
  }
  line(
    '近期现金收支',
    `累计收到租金、房费和油费 ${num(player.rentEarned || 0)}　只列影响现金的记录`,
    link('tab:logs', '全部流水'),
  )
  if (!changes.length) empty('还没有现金收支记录。购地、升级、每期预算和租金将分笔显示。')
  let balance = total.cash
  for (const e of changes.slice(0, 16)) {
    n++
    body += `<tr>${index(n)}${c('A' + n, '第 ' + e.round + ' 期')}${c('B' + n, e.text, undefined, 'desc', 'colspan="4"')}
      ${value('F', e.delta, true)}${c('G' + n, balance, '余额 ' + num(balance), 'figure', 'colspan="2"')}</tr>`
    balance -= e.delta
  }
  return shell([9, 17, 13, 13, 13, 14, 12, 9], body, 'assets-sheet')
}
