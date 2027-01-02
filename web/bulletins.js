import { button, colors, esc, icon, netFee, pad } from './ui.js'
import { portrait } from './people.js'

// Run the reels only for newly settled draws. The server chose the number;
// no local randomness, replay or delayed network response can redraw it.
export function freshDraws(g, prev) {
  if (!g || !prev || prev.phase === 'done' || g.serial < prev.serial) return []
  const round = prev.drawResult?.round || prev.draws?.at(-1)?.round || 0
  const draws = g.draws?.length ? g.draws : g.drawResult ? [g.drawResult] : []
  return draws
    .filter((d) => d.round > round)
    .map((d) => ({
      ...d,
      number: d.number || g.lastDraw,
      serial: d.serial ?? g.serial,
    }))
    .filter((d) => d.number >= 1 && d.number <= 99)
}

export function drawLine(g, d) {
  const who = d.hits.findIndex((v) => v > 0)
  if (d.winners) return (g.players[who]?.name || '中奖者') + ' 独得 ' + netFee(d.pool)
  if (d.round + 15 > g.rounds || (g.phase === 'done' && g.round === d.round)) return '无人中奖 · 本局开奖结束'
  return '无人中奖 · 下期奖池 ' + netFee(d.pool + 100000)
}

// Read from the draw receipt, never from the live seat. Paid, gifted and
// rolled tickets can all disappear before this frame reaches a second player.
function drawSeats(d, players, you) {
  if (!d.seats) return '<p class="lotto-legacy">旧版开奖记录未保存个人票根</p>'
  const wide = d.seats.some((seat) => seat.tickets?.length > 9)
  const cards = d.seats
    .map(({ tickets = [], out }, id) => {
      const name = esc(players[id]?.name ?? '玩家 ' + (id + 1))
      const win = !!d.hits[id] && !out
      const chips = [...tickets]
        .sort((a, b) => a - b)
        .map((n) => `<span${win && n === d.number ? ' class="lotto-hit"' : ''}>${pad(n)}</span>`)
        .join('')
      return `<section class="lotto-seat${win ? ' won' : ''}" data-draw-seat="${id}" style="--owner:${colors[id]};--slot:${(id * 100) / 3}%">
      <div class="lotto-actor" aria-hidden="true"><i class="holder-piece"></i><i class="holder-piece"></i></div>
      <div class="lotto-seat-copy"><div class="lotto-who"><b title="${name}">${name}</b>${out ? '<small>已退出</small>' : id === you ? '<small>我</small>' : ''}</div>
        <div class="lotto-picks">${chips || '<small>未持票</small>'}</div></div>
      ${win ? `<strong class="lotto-prize">${icon('star', 13)}中奖</strong>` : ''}
    </section>`
    })
    .join('')
  return `<div class="lotto-seats${wide ? ' many-picks' : ''}" style="--seats:${d.seats.length}" role="group" aria-label="本期个人票根">${cards}</div>`
}

function confetti() {
  return `<div class="lotto-confetti" aria-hidden="true">${Array.from(
    { length: 18 },
    (_, i) =>
      `<i style="--x:${5 + ((i * 23) % 90)}%;--drift:${(i % 2 ? 1 : -1) * (8 + ((i * 7) % 21))}px;--lag:${(i * 89) % 380}ms"></i>`,
  ).join('')}</div>`
}

export function drawMarkup({ draw: d, players, rounds, finished, ms, you, replay }) {
  const number = pad(d.number)
  const winner = d.winners > 0
  const carry = !winner && d.round + 15 <= rounds && !finished
  const count = d.seats?.reduce((sum, seat) => sum + (seat.tickets?.length || 0), 0)
  const digit = (n, i) => {
    const end = (i ? 25 : 20) + Number(n)
    const strip = Array.from(
      { length: end + 1 },
      (_, j) => '<i>' + ((j + 10 - (end % 10) + Number(n)) % 10) + '</i>',
    ).join('')
    return `<span class="lotto-reel" aria-hidden="true"><b style="--land:-${end}em">${strip}</b></span>`
  }
  const balls = [12, 67, 33, 75, 21, 90]
    .map(
      (n, i) =>
        `<span style="--x:${[12, 81, 7, 76, 19, 83][i]}%;--y:${[23, 50, 58, 10, 74, 78][i]}%;--n:${i}">${pad(n)}</span>`,
    )
    .join('')
  const parts =
    Number.isFinite(d.guarantee) && Number.isFinite(d.stakes)
      ? `保底 ${netFee(d.guarantee)} <i>＋</i> 购票款 ${netFee(d.stakes)}`
      : '本期开奖前累计奖池'
  const verdict = drawLine({ players, rounds, round: d.round, phase: finished ? 'done' : 'roll' }, d)
  return `<article class="event-story lucky lotto-show${winner ? ' has-winner' : ''}" data-draw="${d.round}" style="--story-time:${ms}ms">
    <header>${icon('ticket', 20)}<b>园区彩票站</b><span>第 ${d.round} 期 · ${replay ? '开奖回看' : '开奖'}</span>
      ${count == null ? '' : `<small>共 ${count} 注</small>`}
      ${replay ? button('closeDraw', icon('close', 17), 'lotto-close', 'aria-label="关闭回看"') : ''}
    </header>
    <div class="lotto-ticket">
      <section class="lotto-stage">
        <div class="lotto-tumble" aria-hidden="true">${balls}</div>
        <div class="lotto-machine">${digit(number[0], 0)}${digit(number[1], 1)}</div>
        <div class="lotto-drum-label"><span>正在摇号</span><b>中奖号码 ${number}</b></div>
      </section>
      <section class="lotto-payout"><small>本期奖金</small><strong>${netFee(d.pool)}</strong>
        <div>${parts}</div>
      </section>
      ${winner ? confetti() : ''}
    </div>
    <section class="lotto-verdict">
      <span>${icon('ticket', 16)} 正在核对本期票根…</span>
      <div><b>${esc(verdict)}</b>
      <small>${winner ? '奖金已到账，本期号码已释放' : carry ? '号码和票款保留，保底增加 10 万' : '最后一期不再滚存'}</small></div>
    </section>
    ${drawSeats(d, players, you)}
    <div class="story-clock" aria-hidden="true"></div></article>`
}

export function freshStays(g, prev, you) {
  if (!g || !prev || prev.phase === 'done' || g.serial < prev.serial) return []
  const seen = prev.activity?.at(-1)?.id || 0
  const result = []
  for (const receipt of g.activity || []) {
    if (receipt.id <= seen) continue
    if (receipt.kind === 'hotel' && receipt.stayDays && receipt.who !== you) {
      result.push({
        who: receipt.who,
        serial: receipt.serial,
        round: receipt.round,
        anchor: receipt.pos,
        days: receipt.stayDays,
        paid: receipt.paid,
        ...(receipt.waived ? { waived: true } : {}),
        arrival: true,
      })
    }
    for (const step of receipt.staySteps || [])
      if (g.players[step.who]) result.push({ ...step, serial: receipt.serial })
  }
  return result
}

export function stayMarkup({ stay: s, actor, place, ms }) {
  const left = s.days - s.day
  const title = s.early
    ? '提前退房'
    : s.arrival
      ? '强制入住 ' + s.days + ' 天'
      : '停留 ' + s.day + '/' + s.days + ' 天 · 跳过行动'
  const tip = s.early
    ? '解除住店限制'
    : s.arrival
      ? '入住' + (s.paid ? '房费 ' + netFee(s.paid) : '未扣款') + ' · 将停 ' + s.days + ' 次'
      : left
        ? (s.waived ? '免租卡抵扣一天' : s.paid ? '房费 ' + netFee(s.paid) : '房费已结清') + ' · 还要停 ' + left + ' 次'
        : '房费已结清，下次可正常行动'
  return `<article class="effect-slip stay-slip" data-stay="${s.who}" style="--story-time:${ms}ms;--story-edge:${colors[s.who]}">
    <div class="stay-sleeper">${portrait(s.who, 43)}${s.early || left === 0 ? '' : '<span>Z<span>z</span></span>'}</div>
    <div><small>第 ${s.round} 期 · ${esc(place)}宾馆</small>
    <strong>${esc(actor)}　${title}</strong><p>${tip}</p></div><div class="story-clock"></div></article>`
}
