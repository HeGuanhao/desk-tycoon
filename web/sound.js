import { roleFor } from './roles.js'
import { S, $, button, esc, get, icon, put, toast } from './ui.js'
import { portrait, team } from './people.js'
import { effects, lines, drawCues } from './sound-cues.js'
import { extras, stockLines } from './reactions.js'
import { special, bailCues } from './special-voices.js'

const defaults = { music: 26, effect: 55, voice: 72 }
export const channels = Object.keys(defaults)
export function readMix(read = get) {
  const mix = { enabled: read('sound', '1') !== '0' }
  for (const id of channels) {
    const value = Number(read('volume.' + id, defaults[id]) ?? defaults[id])
    mix[id] = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : defaults[id]
  }
  return mix
}
const mix = readMix()
let ctx,
  master,
  bus,
  music,
  musicOffset = 0,
  musicAt = 0,
  musicFilter,
  nightMusic = get('night') === '1',
  rateFrom = 1,
  rateTo = 1,
  speech,
  loadingMusic = false
let generation = 0,
  speaking = 0,
  pageAway = false,
  active = false,
  failed = false
const cache = new Map(),
  playing = new Set()
const allowed = () =>
  mix.enabled &&
  !pageAway &&
  !S.report &&
  !document.hidden &&
  S.connected &&
  !S.room?.paused &&
  ctx?.state === 'running'
const playingRoom = () => (S.room?.game && S.room.game.phase !== 'done') || S.dialog === 'sound'

async function recording(file) {
  if (!cache.has(file)) {
    const request = fetch('/audio/' + file + '.mp3')
      .then((r) => {
        if (!r.ok) throw Error()
        return r.arrayBuffer()
      })
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => {
        cache.delete(file)
        if (!failed && allowed()) toast('[DT-W504] 声音资源加载失败，可在声音设置中重试')
        failed = true
        return null
      })
    cache.set(file, request)
  }
  return cache.get(file)
}
// One recording and one continuous playhead. Integrate the short linear
// rate transition so a mute, tab switch or quick second toggle resumes
// at the right beat, even in the middle of the fade.
const fade = 1.2
export function musicProgress(time, from, to) {
  const t = Math.max(0, time)
  const ramp = Math.min(t, fade)
  return {
    rate: from + ((to - from) * ramp) / fade,
    elapsed: t * to + (from - to) * ramp * (1 - ramp / (2 * fade)),
  }
}
export function setNightMusic(night) {
  if (nightMusic === night) return
  nightMusic = night
  if (!music) return
  const now = ctx.currentTime
  const step = musicProgress(now - musicAt, rateFrom, rateTo)
  musicOffset = (musicOffset + step.elapsed) % 60
  musicAt = now
  rateFrom = step.rate
  rateTo = night ? 0.84 : 1
  const rate = music.playbackRate
  rate.cancelScheduledValues(now)
  rate.setValueAtTime(rateFrom, now)
  rate.linearRampToValueAtTime(rateTo, now + fade)
  musicFilter.frequency.setTargetAtTime(night ? 3900 : 20000, now, 0.28)
  volumes(0.26)
}
function volumes(smoothing = 0.045) {
  if (!bus) return
  for (const id of channels) {
    const level = (mix[id] / 100) * (id === 'music' ? (nightMusic ? 0.68 : 1) * (speech ? 0.35 : 1) : 1)
    const gain = bus[id].gain
    gain.cancelScheduledValues(ctx.currentTime)
    if (!level) gain.value = 0
    else gain.setTargetAtTime(level, ctx.currentTime, smoothing)
  }
}
function stopMusic() {
  if (!music) return
  musicOffset = (musicOffset + musicProgress(ctx.currentTime - musicAt, rateFrom, rateTo).elapsed) % 60
  music.stop()
  music = null
}
async function syncMusic() {
  if (!active || !playingRoom() || !mix.music) return stopMusic()
  if (music || loadingMusic) return
  loadingMusic = true
  const buffer = await recording('tea')
  loadingMusic = false
  if (!buffer || !allowed() || !active || !playingRoom() || !mix.music || music) return
  music = ctx.createBufferSource()
  music.buffer = buffer
  music.loop = true
  // The half-second handles keep codec edge padding out of the loop.
  music.loopStart = 0.5
  music.loopEnd = 60.5
  rateFrom = rateTo = nightMusic ? 0.84 : 1
  music.playbackRate.value = rateTo
  if (!musicFilter) {
    musicFilter = ctx.createBiquadFilter()
    musicFilter.type = 'lowpass'
    musicFilter.Q.value = -3
    musicFilter.connect(bus.music)
  }
  musicFilter.frequency.cancelScheduledValues(ctx.currentTime)
  musicFilter.frequency.value = nightMusic ? 3900 : 20000
  music.connect(musicFilter)
  musicAt = ctx.currentTime
  music.start(0, 0.5 + musicOffset)
}
export function quiet() {
  generation++
  cancelVoices()
  active = false
  if (master) master.gain.value = 0
  for (const source of playing) source.stop()
  playing.clear()
  speech = null
  stopMusic()
}
export function syncSound() {
  if (!allowed()) return active && quiet()
  active = true
  master.gain.value = 0.88
  volumes()
  void syncMusic()
}
export function unlock() {
  if (!mix.enabled || S.report || pageAway || document.hidden) return
  try {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.connect(ctx.destination)
      bus = Object.fromEntries(
        channels.map((id) => {
          const channel = ctx.createGain()
          channel.gain.value = mix[id] / 100
          channel.connect(master)
          return [id, channel]
        }),
      )
      ctx.onstatechange = syncSound
    }
    if (ctx.state === 'suspended') ctx.resume().then(syncSound, () => {})
    if (!active) syncSound()
    if (mix.effect && !cache.has('effects')) void recording('effects')
  } catch {
    if (!failed) toast('[DT-W504] 当前浏览器不支持播放声音')
    failed = true
  }
}
export function bindSound() {
  document.addEventListener('pointerdown', unlock, true)
  // Touch gestures may only grant audio activation on release.
  document.addEventListener('pointerup', unlock, true)
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== S.shortcut) unlock()
    },
    true,
  )
  document.addEventListener('visibilitychange', syncSound)
  window.addEventListener('pagehide', () => {
    pageAway = true
    quiet()
  })
  window.addEventListener('pageshow', () => {
    pageAway = false
    syncSound()
  })
  document.addEventListener('input', (e) => {
    const id = e.target.dataset.channel
    if (!channels.includes(id)) return
    mix[id] = Number(e.target.value)
    if (id === 'voice' && !mix.voice) cancelVoices()
    put('volume.' + id, mix[id])
    e.target.closest('label').querySelector('output').textContent = mix[id] + '%'
    for (const btn of document.querySelectorAll('[data-a^="sample:"]'))
      btn.disabled = !mix.enabled || !mix[/^sample:(voice:|draw$)/.test(btn.dataset.a) ? 'voice' : 'effect']
    syncSound()
  })
}
export async function effect(id, delay = 0) {
  const range = effects[id]
  if (!range || !active || !allowed() || !mix.effect) return
  const token = generation,
    start = ctx.currentTime
  const buffer = await recording('effects')
  if (
    !buffer ||
    token !== generation ||
    !allowed() ||
    !mix.effect ||
    ctx.currentTime - start > 1.2 ||
    playing.size >= 7
  )
    return
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(bus.effect)
  playing.add(source)
  source.onended = () => {
    playing.delete(source)
    source.disconnect()
  }
  source.start(Math.max(ctx.currentTime, start + delay), range[0], range[1])
}
// Extra takes first, then the original line. Fill sparse scenes with
// compatible reactions in the same voice. Never borrow another seat's voice.
const scenes = {
  stay: [
    [0, 1, 2],
    [1, 3, 7],
  ],
  leave: [
    [3, 4],
    [0, 2],
  ],
  buy: [
    [5, 6],
    [4, 0],
  ],
  upgrade: [
    [7, 8],
    [5, 0],
  ],
  collect: [
    [9, 10],
    [6, 0],
  ],
  pay: [
    [11, 12],
    [7, 1],
  ],
  street: [
    [13, 14],
    [8, 0],
  ],
  card: [
    [15, 16],
    [9, 2],
  ],
  ticket: [
    [17, 18],
    [10, 2],
  ],
  win: [
    [19, 20],
    [11, 0],
  ],
  good: [[21], [0, 2]],
  bad: [[22], [1, 3]],
  gas: [
    [23, 24],
    [1, 3],
  ],
}
export function reactionChoices(who, kind) {
  if (kind === 'bail' && bailCues[who]) return [{ file: 'voice-bail', range: bailCues[who] }]
  if (special[who] && Object.hasOwn(special[who], kind))
    return special[who][kind].map((range) => ({ file: 'voice-special-' + who, range }))
  if (stockLines[who] && Object.hasOwn(stockLines[who], kind))
    return stockLines[who][kind].map((range) => ({ file: 'voice-market-' + who, range }))
  if (!lines[who] || !Object.hasOwn(scenes, kind)) return []
  const [added, original] = scenes[kind]
  const choices = added
    .filter((id) => extras[who]?.[id])
    .map((id) => ({ file: 'voice-more-' + who, range: extras[who][id] }))
  for (const id of original) {
    choices.push({ file: 'voice-' + who, range: lines[who][id] })
    if (choices.length >= 3) break
  }
  return choices
}
const rotation = lines.map(() => new Map())
export function nextReaction(who, kind) {
  const choices = reactionChoices(who, kind)
  if (!choices.length) return
  const history = rotation[who]
  let next = history.get(kind) || 0
  if (choices[next].range === history.get('last')) next = (next + 1) % choices.length
  history.set(kind, (next + 1) % choices.length)
  history.set('last', choices[next].range)
  return choices[next]
}
// Keep each exchange together even when one of the two voice banks is
// uncached. Keep the latest ordinary exchange and preserve explicit notices
// (salary, admission and draw) if they arrive in the same move.
function cancelVoices() {
  speaking++
  waiting.length = 0
  conversation = null
  speech?.stop()
  speech = null
}
let conversation = null
const waiting = []
function queueVoice(item) {
  if (!conversation) return void talk(item)
  if (!waiting.at(-1)?.important) waiting.pop()
  waiting.push(item)
}
async function talk(item) {
  conversation = item
  const version = speaking
  const buffers = await Promise.all(item.lines.map((l) => recording(l.file)))
  for (let i = 0; i < item.lines.length; i++) {
    if (version !== speaking || !active || !allowed() || !mix.voice) break
    if (!buffers[i]) continue
    const { range } = item.lines[i]
    const source = ctx.createBufferSource()
    speech = source
    source.buffer = buffers[i]
    source.connect(bus.voice)
    playing.add(source)
    volumes()
    await new Promise((resolve) => {
      source.onended = () => {
        playing.delete(source)
        source.disconnect()
        if (speech === source) speech = null
        resolve()
      }
      const start = i ? ctx.currentTime + (item.lines[i].gap ?? 0.09) : Math.max(ctx.currentTime, item.start)
      source.start(start, range[0], range[1])
    })
  }
  if (version !== speaking) return
  conversation = null
  volumes()
  while (waiting.length) {
    const next = waiting.shift()
    if (next.important || ctx.currentTime - next.start < 4.5) return void talk(next)
  }
}
function say(group, { delay = 0.15, priority = false, important = false } = {}) {
  if (!active || !allowed() || !mix.voice || !group.length) return
  if (conversation && group.length === 1 && !priority && !important) return
  const lines = group.map(([who, kind]) => nextReaction(roleFor(who), kind)).filter(Boolean)
  if (!lines.length) return
  queueVoice({ lines, start: ctx.currentTime + delay, important })
}
export function reaction(who, kind, options) {
  say([[who, kind]], options)
}
function pair(who, kind, other, reply) {
  const lines = [[who, kind]]
  if (Number.isInteger(other) && other >= 0 && other !== who) lines.push([other, reply])
  return lines
}
// Road events belong to the mover. Shared headlines have no mover,
// so each player hears their own seat react to the affected stock.
export function eventVoices(event, good, viewer = S.room?.you) {
  if (event.pending) return []
  if (event.detained?.length)
    return [[event.detained.includes(viewer) ? viewer : event.detained[0], event.detention || 'bad']]
  if (['flu', 'raid', 'ill', 'jail', 'audit', 'checkup', 'nearestJail', 'nearestHospital',
    'chooseHospital', 'chooseJail'].includes(event.id)) return []
  if (event.duel) return pair(event.duel.winner, 'good', event.duel.loser, 'bad')
  if (['news', 'downturn', 'liftoff', 'typo'].includes(event.id)) {
    const who = event.who ?? viewer
    if (!Number.isInteger(who) || !lines[who]) return []
    const rising = event.id === 'news' || event.id === 'liftoff'
    const held = event.stock?.holders?.[who]
    // Old reports have no holdings. Avoid claiming a win or loss in them.
    if (typeof held !== 'boolean') return []
    return [[who, held ? (rising ? 'stockUp' : 'stockDown') : rising ? 'missedRise' : 'avoidedLoss']]
  }
  return [[event.who, good ? 'good' : 'bad']]
}
export function soundStory({ event, info }, resolved = false) {
  if (!resolved) effect(info.good || event.id === 'news' ? 'good' : 'bad')
  say(eventVoices(event, info.good), { priority: !!event.stock, important: !!event.detained?.length })
}
export function soundCity(city) {
  if (city.duel || city.stock) say(eventVoices(city, false), { priority: !!city.stock })
}
export function soundReport(month) {
  const bonus = month.rows.find((r) => r.bonus)
  if (bonus) say(pair(month.rows[0].who, 'good', bonus.who, 'bad'), { delay: 0.3 })
}
export function drawLines({ draw, rounds, finished }) {
  const n = draw.number
  if (!Number.isInteger(n) || n < 1 || n > 99) return []
  const ending = draw.winners ? 'win' : !finished && draw.round + 15 <= rounds ? 'carry' : 'end'
  return ['intro', 'n' + Math.floor(n / 10), 'u' + (n % 10), ending].map((id, i) => ({
    file: 'voice-draw', range: drawCues[id], gap: i === 3 ? 0.075 : 0.015,
  }))
}
export function announceDraw(item) {
  if (!active || !allowed() || !mix.voice) return
  const lines = drawLines(item)
  if (!lines.length) return
  // Start with the reels. No unrelated reaction can interrupt the two digits.
  if (!conversation?.important && !waiting.some((q) => q.important)) cancelVoices()
  queueVoice({ lines, start: ctx.currentTime, important: true })
}
export function soundDraw(draw) {
  effect(draw.winners ? 'win' : 'stamp')
  if (draw.winners) reaction(draw.hits.findIndex((v) => v > 0), 'win', { priority: true })
}
export const actionEffect = (r) =>
  ({
    buy: 'build',
    upgrade: 'build',
    take: 'stamp',
    sell: 'cash',
    rent: 'cash',
    gas: 'wheel',
    hotel: 'wheel',
    lottery: 'stamp',
    shop: 'card',
    trade: 'cash',
    supply: 'card',
    defend: 'pass',
    waived: 'pass',
    bail: 'pass',
    discard: 'card',
    card:
      { lower: 'damage', reverse: 'reverse', wreck: 'stamp', meet: 'block', pit: 'block', steal: r.notes?.some((n) => n.card === 'bodyguard') ? 'pass' : 'cash' }[r.card] || 'card',
  })[r.kind]
export function resultVoices(r) {
  const { kind, who, other, card, trap } = r
  if (kind !== 'event' && r.detained?.length) return [[r.detained[0], r.detention || 'bad']]
  switch (kind) {
    case 'rent':
      return r.paid ? pair(who, 'pay', other, 'collect') : []
    case 'bail':
      return [[who, 'bail']]
    case 'waived':
      return pair(who, 'waived', other, 'bad')
    case 'hotel':
      if (r.waived) return pair(who, 'waived', other, 'bad')
      return pair(who, 'stay', other, r.paid ? 'collect' : 'bad')
    case 'gas':
      return pair(who, 'gas', other, 'good')
    case 'take':
      return pair(who, 'buy', other, 'bad')
    case 'buy':
      return [[who, r.street === 20 ? 'street' : 'buy']]
    case 'upgrade':
      return [[who, 'upgrade']]
    case 'lottery':
      return [[who, 'ticket']]
    case 'event':
      return []
    case 'card':
      if (card === 'lower' || card === 'wreck') {
        const damaged = r.changes?.some((c) => c.pos === r.pos && c.level < c.before)
        return damaged ? pair(who, 'card', other, 'bad') : pair(who, 'bad', other, 'good')
      }
      if (card === 'steal' && r.notes?.some((n) => n.card === 'bodyguard')) return pair(who, 'bad', other, 'good')
      if (card === 'reverse' || card === 'steal') return pair(who, 'card', other, 'bad')
      return [[who, 'card']]
  }
  if (trap) return pair(who, trap.protected ? 'good' : 'bad', trap.by, trap.protected ? 'bad' : 'good')
  return []
}
export function soundResult(g, r, salary = false) {
  if (r.kind === 'event') return // timed by the shared illustration
  const s = actionEffect(r)
  if (s) effect(s)
  else if (r.cash?.[r.who] > 0 && !salary) effect('cash')
  else if (g.players[r.who].wait) effect('bad')
  if (r.blocked || r.trap) effect('block')
  const spin = r.kind === 'hotel' || r.kind === 'gas'
  const important = !!r.detained?.length || r.kind === 'bail' || r.kind === 'waived' || !!r.waived
  say(resultVoices(r), spin ? { priority: true, important, delay: 0.65 } : { important })
}

export function soundButton() {
  return button(
    'sound',
    icon(mix.enabled ? 'speaker' : 'mute', 17),
    'icon-button sound-button' + (mix.enabled ? ' enabled' : ''),
    'aria-label="声音设置" title="声音设置 · ' + (mix.enabled ? '已开启' : '已静音') + '"',
  )
}
export function toggleSound() {
  mix.enabled = !mix.enabled
  put('sound', mix.enabled ? '1' : '0')
  failed = false
  if (mix.enabled) {
    unlock()
    syncSound()
  } else quiet()
  const anchor = $('.sound-button')
  if (anchor) anchor.outerHTML = soundButton()
}
const demo = lines.map(() => 0)
const samples = ['waived', 'salary', 'hospital', 'jail', 'stay', 'leave', 'collect', 'card', 'upgrade', 'good', 'bad', 'gas', 'ticket', 'win', 'stockUp', 'stockDown', 'missedRise', 'avoidedLoss']
const previewScenes = [
  ['', '轮流播放'], ['waived', '免租卡'], ['bail', '保释成功'], ['salary', '财务中心'], ['hospital', '住院'],
  ['jail', '入狱'], ['collect', '收租'], ['upgrade', '升级'], ['win', '中奖'],
]
export const voiceLabel = () => !mix.voice ? '语音音量为零' : mix.enabled ? '试听语音' : '开启声音并试听'
export function previewVoice(role) {
  if (!mix.voice) return toast('请先在声音设置中调高角色语音音量')
  if (!mix.enabled) toggleSound()
  sample('voice', role)
}
export function stopVoicePreview() {
  if (S.dialog === 'characters') cancelVoices()
}
export function sample(id, index) {
  if (!mix.enabled) return
  unlock()
  if (id !== 'voice' && id !== 'draw') return void effect(id)
  if (!active || !allowed() || !mix.voice) return
  // A preview button identifies a model directly, even when its seat differs.
  // Only actual game events use the seat-to-role translation in say().
  let preview
  if (id === 'draw') {
    preview = drawLines({ draw: { number: 9, winners: 1 } })
  } else {
    if (!team[index]) return
    const kind = $('#preview-scene')?.value || samples[demo[index]++ % samples.length]
    preview = [nextReaction(index, kind)].filter(Boolean)
  }
  if (!preview.length) return
  cancelVoices()
  queueVoice({ lines: preview, start: ctx.currentTime })
}
export function soundWindow() {
  const slider = (id, title) =>
    `<label><b>${title}</b><input type="range" min="0" max="100" step="1" value="${mix[id]}" data-channel="${id}" aria-label="${title}音量"><output>${mix[id]}%</output></label>`
  const previews = [
    ['dice', '掷骰'],
    ['card', '出卡'],
    ['bike', '单车'],
    ['build', '盖楼'],
    ['cash', '收租'],
  ]
  const names = team.map((_, i) => team[roleFor(i)].name)
  return [
    '声音设置',
    `<div class="sound-settings">
    <header><div>${icon(mix.enabled ? 'speaker' : 'mute', 22)}<b>${mix.enabled ? '声音已开启' : '已静音'}</b></div>
    ${button('toggleSound', mix.enabled ? '一键静音' : '开启声音', mix.enabled ? 'outline' : 'primary', 'aria-pressed="' + mix.enabled + '"')}</header>
    ${slider('music', '背景音乐')}${slider('effect', '动作音效')}${slider('voice', '角色语音')}
    <h4>音效试听</h4>
    <div>${previews.map(([id, title]) => button('sample:' + id, title, 'outline', mix.enabled && mix.effect ? '' : 'disabled')).join('')}</div>
    <h4 class="sound-previews"><label for="preview-scene">角色试听</label>
    <select id="preview-scene" aria-label="试听场景">${previewScenes.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select>
    ${button('sample:draw', icon('speaker', 13) + '开奖示例 · 09 号', 'outline', mix.enabled && mix.voice ? '' : 'disabled')}</h4>
    <div>${names.map((name, i) => button('sample:voice:' + roleFor(i), portrait(i, 23) + esc(S.room?.game?.players[i]?.name || name), 'outline', mix.enabled && mix.voice ? '' : 'disabled')).join('')}</div>
    <p>夜景沿用同一首曲子，自动放慢、降低音量，音效与语音不变。开服电脑的设置随本机存档保存，访客保存在自己的浏览器中。切到费用报表或其他标签页会立即静音，返回后继续播放音乐。</p>
  </div>`,
  ]
}
