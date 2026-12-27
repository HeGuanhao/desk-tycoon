import { $, S, esc, icon, button, num, colors, game, toast } from './ui.js'
import { effect, soundStory, soundDraw, announceDraw, reaction, soundReport, soundCity } from './sound.js'
import { freshIssues, cityMarkup, monthMarkup, productionSummary } from './newspaper.js'
import { drawMarkup, freshDraws, freshStays, stayMarkup } from './bulletins.js'
import { itemArt } from './item-art.js'
import { portrait } from './people.js'
import { oldEventTitle } from './journal.js'

export function reversalTargets(g, you, can) {
  return g.players
    .map((p, i) =>
      p.out
        ? ''
        : button(
            'target:reverse:' + i,
            `${portrait(i, 34)}<span><b>${esc(p.name)}${i === you ? ' · 我' : ''}</b>
      <small>${p.detour ? '反向 → 正向' : '正向 → 反向'}${p.returnLeft ? ' · 回到主路后生效' : ''}</small></span>${icon('right', 16)}`,
            'outline event-pick reversal-option',
            can ? '' : 'disabled',
          ),
    )
    .join('')
}

// Long polls can skip moves. Only *new* reports belong on screen, never the
// history received on login, a replay, the sample board or a restored game.
export function newReports(g, prev) {
  if (!prev || !g || prev.phase === 'done' || prev.serial >= g.serial) return []
  return (g.events || []).filter((e) => e.serial > prev.serial && e.serial <= g.serial)
}

// One independent layer for the whole room. The underlying dialog remains
// mounted (including unsent orders, notes and scroll positions).
export function makeEventQueue(show, hide, clock = globalThis) {
  let current, timer, gate, fallback, revealing
  const queue = [],
    callbacks = []
  function advance() {
    if (current || revealing || (gate && gate === queue[0])) return
    if (!queue.length) {
      for (const callback of callbacks.splice(0)) callback()
      return
    }
    current = queue.shift()
    show(current)
    timer = clock.setTimeout(finish, current.ms)
  }
  function hideCurrent() {
    clock.clearTimeout(timer)
    hide()
    const finished = current
    current = null
    return finished?.after?.()
  }
  function finish() {
    // Let the damaged buildings settle before a refund, the next broadcast,
    // or the monthly report covers them again.
    const ms = hideCurrent()
    if (!(ms > 0)) return advance()
    revealing = true
    timer = clock.setTimeout(() => {
      revealing = false
      advance()
    }, ms)
  }
  function arrive() {
    clock.clearTimeout(fallback)
    gate = null
    advance()
  }
  return {
    enqueue(batch, waitForLanding, hold = batch.at(-1)) {
      if (gate) arrive()
      if (!batch.length) return
      if (current?.replay) hideCurrent()
      queue.push(...batch)
      if (waitForLanding) {
        const entry = (gate = hold)
        const ready = () => {
          if (entry === gate) arrive()
        }
        // A cancelled WebGL load must not strand a decision or a result.
        fallback = clock.setTimeout(ready, 6800)
        waitForLanding(ready)
      }
      advance()
    },
    closeMonth() {
      if (current?.month) finish()
    },
    closeReplay() {
      if (current?.replay) finish()
    },
    resolve(report) {
      const item = [current, ...queue].find((q) => q?.event?.serial === report.serial)
      if (!item) return false
      item.event = report
      if (item === current) show(item, true)
      return true
    },
    arrive,
    after(fn) {
      if (current || revealing || queue.length) callbacks.push(fn)
      else fn()
    },
    latestCity: () => [current, ...queue].reverse().find((item) => item?.city),
    busy: () => !!(revealing || (current && !current.compact) || queue.some((item) => !item.compact)),
    clear() {
      clock.clearTimeout(timer)
      clock.clearTimeout(fallback)
      for (const item of [current, ...queue]) item?.after?.(true)
      queue.length = callbacks.length = 0
      revealing = false
      current = gate = null
      hide()
    },
  }
}

function artwork(info, lazy = false) {
  return `<img src="/events/${encodeURIComponent(info.id)}.webp" alt="${esc(info.title)}" width="500" height="330" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'}>`
}

const storyTag = (info) =>
  info.id === 'news' ? '利好' : info.id === 'downturn' ? '利空' : info.good ? '好运' : '变数'

export function storyMarkup({ event, info, actor, ms }) {
  const held = event.stock?.holders?.[event.who]
  return `<article class="event-story ${info.good || info.id === 'news' ? 'lucky' : 'twist'}" style="--story-time:${ms}ms;--seat:${colors[event.who]}" data-event="${esc(info.id)}">
    <div class="story-scene">${artwork(info)}
      <span class="story-tag">${icon('star', 15)} 随机事件 <i></i> ${storyTag(info)}</span>
    </div>
    <div class="story-text">
      <div class="story-line">${portrait(event.who, 25)}<b>${esc(actor)}</b>触发${held == null ? '' : held ? ' · 持有该股' : ' · 未持有该股'}<span>第 ${event.round} 期</span></div>
      <h2>${esc(info.title)}</h2>
      <p>${esc(info.story)}</p>
      <div class="story-outcome">${esc(event.result)}</div>
    </div>
    <div class="story-clock" aria-hidden="true"></div>
  </article>`
}

// Read the original result from the permanent journal even when the
// short animation queue has moved on. No new draw, payout, or voice.
export function journalEvent(g, index) {
  const row = g?.log?.[index]
  const title = oldEventTitle(row)
  const info = S.cat?.events?.find((item) => row?.event ? item.id === row.event : title && item.title === title)
  const actor = g?.players?.[row?.who]?.name
  if (!info || !actor) return ['随机事件', '<p>找不到这条事件记录。</p>']
  const prefix = info.title + ' · '
  const result = row.text.startsWith(prefix) ? row.text.slice(prefix.length) : row.text
  const event = { round: row.round, who: row.who, result }
  return ['事件回看', `<div class="journal-story">${storyMarkup({ event, info, actor, ms: 0 })}</div>`]
}

// Effects have their own IDs because several cards can share a move serial
// (placing a barrier, building remotely, then rolling on the same turn).
export function newEffects(g, prev) {
  if (!prev || !g || prev.phase === 'done' || prev.serial > g.serial) return []
  const last = prev.effects?.at(-1)?.id || 0
  return (g.effects || []).filter((entry) => entry.id > last)
}
export function effectMarkup({ notice, actor, title, ms, players }) {
  const { card, who, round, text } = notice
  if (card === 'mayor') {
    return `<article class="event-story lucky mayor-story" style="--story-time:${ms}ms" data-card="mayor">
      <div class="story-scene">${artwork({ id: 'giveaway', title: '市长颁奖' })}
        <span class="story-tag">${icon('star', 15)} 园区公告 <i></i> 第 ${round} 期</span>
      </div>
      <div class="story-text"><h2>十期经营补贴已到账</h2><p>${notice.output?.length ? '本期建筑产出已结算' : '每位在场玩家都收到相同的现金和道具点。'}</p>${productionSummary(notice.output, players || [])}
        <div class="story-outcome">${notice.mayorCash ? '现金 +' + num(notice.mayorCash) + ' · ' : ''}全员道具点 +${S.cat.mayorPoints}</div></div>
      <div class="story-clock" aria-hidden="true"></div></article>`
  }
  return `<article class="effect-slip" data-card="${esc(card)}" style="--story-time:${ms}ms;--story-edge:${colors[who]}">
    <div class="effect-art">${card === 'debt' ? icon('wallet', 32) : itemArt(card === 'refund' ? 'wreck' : card)}</div>
    <div><div class="effect-person">${portrait(who, 22)}<b>${esc(actor)}</b>${card === 'refund' ? '收到' : card === 'debt' ? '·' : '使用'}<strong>${esc(title)}</strong></div>
    <p>${esc(text)}</p></div><div class="story-clock" aria-hidden="true"></div></article>`
}

let revealTimer
function showStory(item, update) {
  if (S.report) return
  const root = $('#event-flash')
  if (update && !root.hidden) {
    root.querySelector('.story-outcome').textContent = item.event.result
    soundStory(item, true)
    return
  }
  root.classList.toggle('compact-flash', !!item.compact)
  if (item.month) {
    root.innerHTML = monthMarkup(item)
    soundReport(item.month)
    effect('good')
  } else if (item.city) {
    root.innerHTML = cityMarkup(item)
    soundCity(item.city)
    effect(item.info.good ? 'good' : 'bad')
  } else if (item.draw) {
    root.innerHTML = drawMarkup(item)
    if (!item.replay) effect('wheel')
    announceDraw(item)
    const card = root.querySelector('.lotto-show')
    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1680
    card.style.setProperty('--reel-time', delay + 'ms')
    revealTimer = setTimeout(() => {
      if (S.report || root.hidden || !card.isConnected) return
      card.classList.add('revealed')
      // A carried ticket can be several rows down. Reveal it without moving
      // the surrounding game, even if the modal underneath has its own scroll.
      const hit = card.querySelector('.lotto-hit')
      if (hit) {
        const list = hit.parentElement
        if (hit.offsetTop + hit.offsetHeight > list.clientHeight)
          list.scrollTop = hit.offsetTop - (list.clientHeight - hit.offsetHeight) / 2
      }
      if (!item.replay && !document.hidden) soundDraw(item.draw)
    }, delay)
  } else if (item.stay) {
    root.innerHTML = stayMarkup(item)
    if (!item.stay.arrival && item.stay.waived)
      reaction(item.stay.who, 'waived', { important: true })
    else if (!item.stay.arrival && (item.stay.early || item.stay.day === item.stay.days) && !item.departed)
      reaction(item.stay.who, 'leave')
  } else {
    root.innerHTML = item.notice ? effectMarkup(item) : storyMarkup(item)
    if (!item.notice) soundStory(item)
    else if (!item.compact) effect('good')
  }
  root.hidden = false
}

export const stories = makeEventQueue(showStory, () => {
  clearTimeout(revealTimer)
  const el = $('#event-flash')
  el.hidden = true
  el.classList.remove('compact-flash')
  el.replaceChildren()
})

function drawStory(g, draw, replay = false) {
  return {
    draw,
    replay,
    players: g.players,
    rounds: g.rounds,
    you: S.room?.you,
    finished: g.phase === 'done' && draw.round === g.round,
    ms: S.cat.showTimes?.draw || 6000,
  }
}

// Replays are local. They never request another draw or replay a cash award.
export function replayDraw(round) {
  const g = game()
  const draw = g?.draws?.find((d) => d.round === round)
  if (draw && !S.report && !stories.busy()) stories.enqueue([drawStory(g, draw, true)])
}

export function receiveStories(g, prev, landing, spinReceipt = false, afterEvent) {
  if (S.report || !prev || !g) return
  const pending = prev.events?.at(-1)
  if (pending?.pending) {
    const settled = g.events?.find((e) => e.serial === pending.serial && !e.pending)
    if (settled && !stories.resolve(settled)) {
      toast(settled.result)
      const info = S.cat.events?.find((e) => e.id === settled.id)
      if (info) soundStory({ event: settled, info }, true)
    }
  }
  const batch = freshIssues(g, prev, S.cat)
  const reports = new Set(batch.filter((item) => item.month).map((item) => item.month.round))
  for (const notice of newEffects(g, prev)) {
    if (notice.card === 'mayor' && reports.has(notice.round)) continue
    const actor = g.players[notice.who]?.name
    const mayor = notice.card === 'mayor'
    const title = ({ refund: '拆楼退款', debt: '抵债结算' })[notice.card] || S.cat.tools[notice.card]?.name
    if (!mayor && (!actor || !title)) continue
    const ms = mayor
      ? S.cat.showTimes?.mayor || 3000
      : Math.max(1250, (notice.text.length > 35 ? 2650 : 1950) / (S.motionSpeed || 1))
    batch.push({ notice, actor, title, players: g.players, compact: !mayor, ms })
  }
  for (const event of newReports(g, prev)) {
    const info = S.cat.events?.find((e) => e.id === event.id)
    const actor = g.players[event.who]?.name
    if (!info || !actor) continue
    const image = new Image()
    image.src = '/events/' + encodeURIComponent(info.id) + '.webp'
    batch.push({ event, info, actor, image, ms: S.cat.eventMS || 3000,
      after: (cancelled) => afterEvent?.(event.serial, cancelled) })
  }
  for (const draw of freshDraws(g, prev)) batch.push(drawStory(g, draw))
  for (const stay of freshStays(g, prev, S.room?.you))
    batch.push({
      stay,
      actor: g.players[stay.who].name,
      place: S.cat.sites[stay.anchor]?.name || '',
      compact: true,
      departed: g.players[stay.who].out || g.players[stay.who].wait || g.phase === 'done',
      ms: Math.max(1600, 2650 / (S.motionSpeed || 1)),
    })
  if (!batch.length) return
  // At equal serials, show the landing before period-end awards.
  const detail = (i) => i.event || i.notice || i.draw || i.stay || i.city || i.month
  const order = (i) =>
    i.event || i.stay?.arrival ? 0 : i.notice && i.compact ? 1 : i.stay ? 2 : i.month ? 5 : i.draw ? 4 : 3
  batch.sort(
    (a, b) => detail(a).serial - detail(b).serial || detail(a).round - detail(b).round || order(a) - order(b),
  )
  if (spinReceipt && batch.some((i) => !i.compact)) {
    // Let the player see the wheel settle before any full-screen award.
    stories.enqueue(batch, (ready) => setTimeout(ready, 2900), batch[0])
    return
  }
  const hold = g.serial !== prev.serial && batch.find((i) => detail(i).serial === g.serial)
  stories.enqueue(batch, hold ? landing : null, hold)
}

export function eventGallery(page) {
  const g = game(),
    book = S.cat.events || []
  const chapters = [...new Set(book.map((item) => item.chapter))]
  const recent = (g?.events || []).slice().reverse()
  const view = page === 'recent' ? -1 : Math.max(0, Math.min(chapters.length - 1, Number(page) || 0))
  const chip = (id, label) =>
    button(
      'eventBook:' + (id === -1 ? 'recent' : id),
      esc(label),
      'story-chip',
      `aria-pressed="${view === id}"`,
    )
  const cards =
    view === -1
      ? recent
          .map((event) => ({ event, info: book.find((item) => item.id === event.id) }))
          .filter((item) => item.info)
      : book.filter((item) => item.chapter === chapters[view]).map((info) => ({ info }))
  const rows = cards
    .map(({ event, info }) => {
      const who = event ? '第 ' + event.round + ' 期 · ' + g.players[event.who]?.name : info.condition
      return `<article class="story-index-item ${info.good || info.id === 'news' ? 'lucky' : 'twist'}">
      ${artwork(info, true)}
      <div><h4>${esc(info.title)} <small>${storyTag(info)}</small></h4>
      <span>${esc(who)}</span><p>${esc(info.story)}</p><strong>${esc(event?.result || info.effect)}</strong></div>
      </article>`
    })
    .join('')
  return [
    '随机事件图鉴 · ' + book.length + ' 张',
    `<section class="story-index">
      <div class="story-sections">${chip(-1, '本局回顾')}${chapters.map((title, i) => chip(i, title)).join('')}</div>
      <p>${view === -1 ? '保留最近 16 次事件，最新的在前。' : '每组 5 次有 4 次好运和 1 次变数。两次变数之间至少有 3 次好运。'}</p>
      <div class="story-list">${rows || '<p class="caption">本局还没有触发随机事件。停在问号格时，全员都会收到快讯。</p>'}</div>
    </section>`,
  ]
}
