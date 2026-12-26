import { $, S, esc, icon, button, colors, game, toast } from './ui.js'
import { soundStory } from './sound.js'
import { portrait } from './people.js'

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
  let current, timer, gate, fallback
  const queue = [],
    callbacks = []
  function advance() {
    if (current || (gate && gate === queue[0])) return
    if (!queue.length) {
      for (const callback of callbacks.splice(0)) callback()
      return
    }
    current = queue.shift()
    show(current)
    timer = clock.setTimeout(() => {
      hide()
      current = null
      advance()
    }, current.ms)
  }
  function arrive() {
    clock.clearTimeout(fallback)
    gate = null
    advance()
  }
  return {
    enqueue(batch, waitForLanding) {
      if (gate) arrive()
      if (!batch.length) return
      queue.push(...batch)
      if (waitForLanding) {
        const entry = (gate = batch.at(-1))
        const ready = () => {
          if (entry === gate) arrive()
        }
        // A cancelled WebGL load must not strand a decision or a result.
        fallback = clock.setTimeout(ready, 6800)
        waitForLanding(ready)
      }
      advance()
    },
    resolve(report) {
      const item = [current, ...queue].find((q) => q?.event.serial === report.serial)
      if (!item) return false
      item.event = report
      if (item === current) show(item, true)
      return true
    },
    arrive,
    after(fn) {
      if (current || queue.length) callbacks.push(fn)
      else fn()
    },
    busy: () => !!(current || queue.length),
    clear() {
      clock.clearTimeout(timer)
      clock.clearTimeout(fallback)
      queue.length = callbacks.length = 0
      current = gate = null
      hide()
    },
  }
}

function artwork(info, lazy = false) {
  return `<img src="/events/${encodeURIComponent(info.id)}.webp" alt="${esc(info.title)}" width="500" height="330" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'}>`
}

export function storyMarkup({ event, info, actor, ms }) {
  return `<article class="event-story ${info.good ? 'lucky' : 'twist'}" style="--story-time:${ms}ms;--seat:${colors[event.who]}" data-event="${esc(info.id)}">
    <div class="story-scene">${artwork(info)}
      <span class="story-tag">${icon('star', 15)} 随机事件 <i></i> ${info.good ? '好运' : '变数'}</span>
    </div>
    <div class="story-text">
      <div class="story-line">${portrait(event.who, 25)}<b>${esc(actor)}</b>触发<span>第 ${event.round} 期</span></div>
      <h2>${esc(info.title)}</h2>
      <p>${esc(info.story)}</p>
      <div class="story-outcome">${esc(event.result)}</div>
    </div>
    <div class="story-clock" aria-hidden="true"></div>
  </article>`
}

function showStory(item, update) {
  if (S.report) return
  const root = $('#event-flash')
  if (update && !root.hidden) {
    root.querySelector('.story-outcome').textContent = item.event.result
    return
  }
  root.innerHTML = storyMarkup(item)
  soundStory(item)
  root.hidden = false
}

export const stories = makeEventQueue(showStory, () => {
  const el = $('#event-flash')
  el.hidden = true
  el.replaceChildren()
})

export function receiveStories(g, prev, landing) {
  if (S.report || !prev || !g) return
  const pending = prev.events?.at(-1)
  if (pending?.pending) {
    const settled = g.events?.find((e) => e.serial === pending.serial && !e.pending)
    if (settled && !stories.resolve(settled)) toast(settled.result)
  }
  if (g.serial === prev.serial) return
  const batch = []
  for (const event of newReports(g, prev)) {
    const info = S.cat.events?.find((e) => e.id === event.id)
    const actor = g.players[event.who]?.name
    if (!info || !actor) continue
    const image = new Image()
    image.src = '/events/' + encodeURIComponent(info.id) + '.webp'
    batch.push({ event, info, actor, image, ms: S.cat.eventMS || 3000 })
  }
  stories.enqueue(batch, batch.at(-1)?.event.serial === g.serial ? landing : null)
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
      return `<article class="story-index-item ${info.good ? 'lucky' : 'twist'}">
      ${artwork(info, true)}
      <div><h4>${esc(info.title)} <small>${info.good ? '好运' : '变数'}</small></h4>
      <span>${esc(who)}</span><p>${esc(info.story)}</p><strong>${esc(event?.result || info.effect)}</strong></div>
      </article>`
    })
    .join('')
  return [
    '随机事件图鉴 · ' + book.length + ' 张',
    `<section class="story-index">
      <div class="story-sections">${chip(-1, '本局回顾')}${chapters.map((title, i) => chip(i, title)).join('')}</div>
      <p>${view === -1 ? '保留最近 16 次事件，最新的在前。' : '每次至少有 75% 的机会抽到好运。任何连续 4 次触发中，至少有 3 次好运。'}</p>
      <div class="story-list">${rows || '<p class="caption">本局还没有触发随机事件。停在问号格时，全员都会收到快讯。</p>'}</div>
    </section>`,
  ]
}
