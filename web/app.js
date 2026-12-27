import { refreshPreview } from './character-preview.js'
import { profile } from './preferences.js'
import { stopDice, showDice, warmDice, afterDice } from './toss.js'
import { stories, receiveStories, replayDraw } from './events.js'
import { freshIssues } from './newspaper.js'
import { bindSound, syncSound, quiet, toggleSound, sample, effect, soundResult, reaction } from './sound.js'
import { salaryStep } from './movement-notice.js'
import { focusSeat } from './holdings.js'
import {
  S,
  $,
  $$,
  esc,
  icon,
  button,
  game,
  me,
  mine,
  rollable,
  host,
  toast,
  randomName,
  put,
  setRules,
  visibleTabs,
  settingsLabels,
  waitLabel,
  canRemind,
  indicator,
  isSmallScreen,
} from './ui.js'
import { initUpdates, updateAction } from './updates.js'
import { boot, stored, remember, openRoom, command, refreshInvites, listBackups, restoreMatch } from './client.js'
import { chrome, formula, status } from './chrome.js'
import { panel } from './panel.js'
import { roomLinks, selectLink } from './invite.js'
import { dialog, dismiss } from './dialogs.js'
import { playbackSpeeds, playbackRate } from './camera.js'
import { selection, updateSelection, inspectTickets, ticketStatus, nextStation } from './lottery.js'
import { aimChoices, aimResult, directTool, toolReady } from './targeting.js'
import { drawSheet, selectCell } from './sheets.js'
import {
  drawMap,
  showGuides,
  resetMap,
  locate,
  disposeMap,
  reuseMap,
  toggleOrbit,
  toggleNight,
  displayModes,
  retryBoard,
  receiveGesture,
  onArrival,
  onPayday,
  markResult,
  markProperty,
  revealDamage,
  markRoute,
  replayMove,
} from './map.js'
import { setupBook, syncFormat, bookAction, closeMenus, arrow, setZoom, copyText } from './book.js'

let lastSelection = {},
  scrollPositions = {},
  restore = null
const grid = $('#grid')
const playableTab = (k) => ['ledger', 'map', 'logs', 'stocks', 'assets'].includes(k)
const isReady = () => S.cat && !S.pending
const isInput = (el) => !!el.closest('input,textarea,select,[contenteditable]')
function toggleSide(show) {
  if (S.report) return
  if (isSmallScreen()) S.mobileSide = show ?? !S.mobileSide
  else S.side = show ?? !S.side
  $('#workspace').classList.toggle('folded', !S.side)
  $('#workspace').classList.toggle('mobile-show', S.mobileSide)
  $('.toggle-side')?.classList.toggle('chosen', isSmallScreen() ? S.mobileSide : S.side)
}
function updateClock() {
  if (!S.room?.game || S.report) return
  $$('.elapsed').forEach((el) => (el.textContent = waitLabel()))
  const r = S.room,
    g = r.game,
    p = r.members[g.current]
  const status = $('#wait-status')
  if (status)
    status.textContent =
      g.phase === 'done'
        ? '本场已结算'
        : r.paused
          ? '暂停中'
          : p.bot || p.auto
            ? ''
            : p.name + ' · ' + (g.phase === 'roll' ? '等待掷骰' : '等待确认') + ' ' + waitLabel()
  const dot = $('#indicate')
  if (dot) dot.textContent = indicator()
}
function renderSide() {
  const side = $('#side')
  if (S.report) {
    side.innerHTML = ''
    return
  }
  const before = side.querySelector('.panel-body')?.scrollTop || 0
  const feed = side.querySelector('.feed-items[data-filter]')
  const previous = feed?.scrollTop > 0 && Array.from(feed.children).find((node) => node.offsetTop + node.offsetHeight > feed.scrollTop)
  const offset = previous && previous.offsetTop - feed.scrollTop
  const focused = document.activeElement
  const input = focused?.id === 'comment' || focused?.id === 'nickname' || focused?.id === 'roomcode'
  const start = input ? focused.selectionStart : null
  side.innerHTML = panel()
  if (!S.room && S.recover) {
    $('.start-section').insertAdjacentHTML(
      'afterbegin',
      button('recover', icon('cycle', 15) + '返回上次协作 · ' + esc(S.recover.code), 'recover outline'),
    )
  }
  const content = side.querySelector('.panel-body')
  if (content) content.scrollTop = before
  if (S.sub === 'comments' || !S.room?.game) {
    const notes = $('.feed-items')
    if (notes) notes.scrollTop = notes.scrollHeight
  }
  if (previous && feed.dataset.filter === $('.feed-items')?.dataset.filter) {
    const items = $('.feed-items')
    const anchor = items.querySelector('[data-record="' + previous.dataset.record + '"]')
    items.scrollTop = anchor ? anchor.offsetTop - offset : feed.scrollTop
  }
  if (['feed-player', 'feed-round', 'feed-type'].includes(focused?.id) && S.dialog == null) {
    document.getElementById(focused.id)?.focus({ preventScroll: true })
  }
  if (input && S.dialog == null) {
    const el = document.getElementById(focused.id)
    if (el) {
      el.focus({ preventScroll: true })
      el.setSelectionRange(start, start)
    }
  }
  updateClock()
}
function stopAim(refresh = true) {
  if (!S.aim) return
  S.aim = null
  S.aimIndex = -1
  if (refresh && !S.report && S.tab === 'map') {
    showGuides()
    renderSide()
  }
}
function pick(i, person, isLot = false) {
  if (S.aim) {
    if (S.actionBusy) return
    const option = aimResult(i, isLot)
    const id = S.aim
    if (!option)
      return toast(
        id === 'plan' ? '请点标有步数的路格，或直接选择骰面。'
          : id === 'wreck'
          ? '请点带扳手标记的对手建筑。'
          : directTool(id)
            ? '请点前后 1–6 格内带数字的路面。'
            : '请选择带有绿色标记的位置，或切回列表。',
      )
    stopAim()
    S.pos = option.pos
    formula()
    showGuides()
    if (directTool(id)) return void send('card', { card: id, arg: option.arg })
    dialog(id === 'eventLot' ? 'eventPick:' + option.arg : 'target:' + id + ':' + option.arg)
    return
  }
  S.pos = i
  formula()
  showGuides()
  dialog(person == null ? 'property:' + i : 'person:' + person)
}
function draw() {
  if (!S.cat) return
  if (S.tab === 'map') drawMap(pick, stopAim)
  else drawSheet()
  formula()
  syncFormat()
  updateClock()
}
function saveTab() {
  stories.arrive()
  stopDice(S.report)
  lastSelection[S.tab] = S.selected
  scrollPositions[S.tab] = [grid.scrollLeft, grid.scrollTop]
  if (S.tab === 'map') disposeMap()
}
function go(tab) {
  if (!S.cat) return
  if (tab === 'report' && !S.report) {
    cover(true)
    return
  }
  if (tab === 'stocks' && !S.rules.stocks) {
    toast('本房间未启用股票市场')
    return
  }
  if (!visibleTabs().some((t) => t[0] === tab)) return
  if (tab !== 'map' && S.aim) stopAim()
  if (S.tab !== tab) saveTab()
  dismiss()
  closeMenus()
  S.tab = tab
  S.selected =
    lastSelection[tab] ||
    { ledger: 'B4', assets: 'A1', report: 'B4', summary: 'B4', stocks: 'A3', logs: 'D2' }[tab] ||
    'B4'
  S.zoom = tab === 'map' ? S.mapZoom : S.sheetZoom
  if (!S.report) remember('gw.tab', tab)
  if (isSmallScreen()) S.mobileSide = false
  chrome()
  draw()
  const [x, y] = scrollPositions[tab] || [0, 0]
  grid.scrollTo(x, y)
}

// Only replay the newest missed issue. Rewards live exclusively on the
// server. Earlier bulletins remain in the room's newspaper archive.
let missedNews
function catchUp() {
  if (S.report || document.hidden || !S.room?.game) return
  if (missedNews) {
    if (missedNews.city.round > (stories.latestCity()?.city.round || 0)) stories.enqueue([missedNews])
    missedNews = null
  }
  if (game().phase === 'bail' && mine()) {
    stories.after(() => {
      if (!S.report && !document.hidden && !S.dialog && mine() && game().phase === 'bail') dialog('bail')
    })
  }
}

// The ordinary report replaces the board DOM, including popovers and hidden
// controls. No turn state or takeover request is sent to the server.
function cover(hide) {
  if (!S.cat || hide === S.report) return
  $('#toast').hidden = true
  $('#toast').textContent = ''
  closeMenus()
  dismiss()
  document.activeElement?.blur()
  if (hide) {
    quiet()
    missedNews = stories.latestCity() || missedNews
    stories.clear()
    saveTab()
    restore = {
      tab: S.tab,
      side: S.side,
      mobile: S.mobileSide,
      zoom: S.sheetZoom,
      undo: S.undo,
      redo: S.redo,
      font: S.font,
      size: S.size,
      filter: S.filter,
      ownerFilter: S.ownerFilter,
      grid: S.grid,
    }
    S.report = true
    syncSound()
    stopDice(true)
    $('#side').replaceChildren()
    S.tab = 'report'
    S.sheetZoom = 100
    S.filter = 'all'
    S.ownerFilter = null
    S.grid = true
    S.undo = []
    S.redo = []
    S.font = ''
    S.size = 11
    S.mobileSide = false
    document.body.classList.add('masked')
    remember('gw.report', '1')
    go('report')
  } else {
    const tab = restore?.tab || stored('gw.tab', 'ledger')
    S.report = false
    syncSound()
    document.body.classList.remove('masked')
    remember('gw.report', null)
    const restoreMobile = restore?.mobile
    if (restore) {
      const r = restore
      Object.assign(S, {
        side: r.side,
        mobileSide: r.mobile,
        sheetZoom: r.zoom,
        undo: r.undo,
        redo: r.redo,
        font: r.font,
        size: r.size,
        filter: r.filter,
        ownerFilter: r.ownerFilter,
        grid: r.grid,
      })
      restore = null
    }
    go(playableTab(tab) && (tab !== 'stocks' || S.rules.stocks) ? tab : 'ledger')
    if (isSmallScreen() && restoreMobile) toggleSide(true)
    renderSide()
    catchUp()
  }
}
function showLast() {
  if (S.tab === 'map' && S.pos != null) locate(S.pos, false)
  if (S.tab !== 'ledger' || !S.room?.game) return
  const row = $('[data-pos="' + S.pos + '"]')
  if (!row) return
  selectCell('B' + (S.pos + 4))
  const b = row.getBoundingClientRect(),
    wrap = grid.getBoundingClientRect()
  if (b.top < wrap.top + 60 || b.bottom > wrap.bottom)
    row.scrollIntoView({ block: 'center', inline: 'nearest' })
  formula()
  syncFormat()
}
function render(what, old) {
  syncSound()
  if (what === 'links') {
    if (!S.report && S.room && !S.room.game) {
      renderSide()
      if (S.dialog === 'share') dialog('share')
    }
    return
  }
  if (what === 'network') {
    if (!S.report) {
      chrome()
      renderSide()
      syncFormat()
    }
    return
  }
  const r = S.room,
    g = r?.game,
    prev = old?.game,
    first = what === 'boot' || !old
  const newRun = g && (!prev || g.serial < prev.serial || (prev.phase === 'done' && g.phase !== 'done'))
  const moved = g && g.last && g.serial !== prev?.serial
  const newTurn =
    g && (!prev || g.current !== prev.current || g.round !== prev.round || g.phase !== prev.phase)
  if (
    !g ||
    g.phase !== 'roll' ||
    !mine() ||
    newTurn ||
    (S.modeTravel !== 'walk' && !toolReady(S.modeTravel))
  )
    S.modeTravel = 'walk'
  if (S.aim && (newTurn || !aimChoices().length)) stopAim(false)
  if (newRun || (!g && prev)) {
    missedNews = null
    quiet()
    syncSound()
    stories.clear()
    S.spinReceipt = null
    S.sub = 'events'
    S.feedOpen = false
    S.feedPlayer = -1
    S.feedType = 'all'
    S.feedRound = 0
    S.feedLimit = 60
    S.filter = 'all'
    S.ownerFilter = null
    S.pos = me()?.pos || 0
    S.selected = 'B4'
    S.comment = ''
  }
  if (g && prev && !newRun && (S.report || document.hidden || S.resuming)) {
    if ((g.city?.length || 0) > (prev.city?.length || 0))
      missedNews = freshIssues(g, prev, S.cat).filter((item) => item.city).at(-1) || missedNews
    if (S.resuming) catchUp()
  }
  if (moved) S.pos = g.last.to
  if (newTurn && mine() && g.phase === 'roll') S.pos = me().pos
  if (first && !S.report && (stored('gw.report') === '1' || (S.autoHide && document.hidden))) {
    cover(true)
    return
  }
  if (S.report) return
  if (first) {
    const tab = stored('gw.tab', 'ledger')
    if (playableTab(tab) && (tab !== 'stocks' || S.rules.stocks)) S.tab = tab
    if (isSmallScreen()) S.mobileSide = true
  }
  if (r && !g && !old) toggleSide(true)
  if (!old || !g || !prev || newRun) {
    if (
      newRun ||
      (prev && !g) ||
      (old && !g && S.dialog !== 'share' && (old.host !== r.host || r.members.length !== old.members.length))
    )
      dismiss()
    else if (S.dialog === 'rules' && old && !g && !host()) dialog('rules')
    else if (S.dialog === 'characters') refreshPreview()
    if (S.tab === 'map' && !reuseMap(first || newRun || (prev && !g))) {
      disposeMap(true)
      grid.innerHTML = ''
    }
    chrome()
  } else status()
  if (g?.phase === 'done' && prev?.phase !== 'done') {
    dismiss()
    toggleSide(true)
  }
  // Keep the panel collapsed when the player deliberately hid it.
  if (moved && g.last.who === r.you && isSmallScreen() && S.tab === 'map') toggleSide(false)
  const commentOnly =
    prev && g && old.comments?.length !== r.comments?.length && g.log?.length === prev.log?.length
  if (!commentOnly) draw()
  renderSide()
  if (r && S.dialog && /^(share|hand|inspectItem|person|property|briefing)(:|$)/.test(S.dialog))
    dialog(S.dialog)
  if (
    S.dialog?.startsWith('issues') &&
    g &&
    (g.months?.length !== prev?.months?.length || g.city?.length !== prev?.city?.length)
  )
    dialog(S.dialog)
  if (S.dialog === 'recap' && g && (newTurn || g.activity?.at(-1)?.id !== prev?.activity?.at(-1)?.id))
    dialog('recap')
  if (moved && g.last.who === r.you && S.tab === 'ledger') showLast()
  if (moved && prev && !newRun && !S.resuming && S.tab !== 'map' && !S.dialog && g.last.dice?.length)
    showDice(g, g.last, true)
  else if (!g || newRun) stopDice()
  if (g && prev && !newRun && !S.resuming && !document.hidden) {
    if (moved && salaryStep(g.last)) {
      const salary = () => {
        if (S.room?.code !== r.code || S.report || document.hidden) return
        const who = g.last.who
        effect('cash')
        reaction(who, 'salary', { important: true, delay: 0.03 })
        const exact = g.last.to === 0 && g.last.outcome?.includes('全勤奖励')
        toast(g.players[who].name + (exact ? ' · 到站领薪 16 万、全勤奖 6 万' : ' · 经过财务中心，领薪 16 万') + '，道具点 +2')
      }
      if (S.tab === 'map') onPayday(g.last, salary)
      else afterDice(salary)
    }
    receiveStories(
      g,
      prev,
      S.tab === 'map' ? onArrival : afterDice,
      prev.phase === 'spin' &&
        g.visit?.serial === prev.serial &&
        g.visit.who === r.you &&
        !old.members[r.you].auto,
      revealDamage,
    )
    const receipt = g.activity?.at(-1)
    if (moved && g.last.card === 'plan') effect('card')
    else if (moved && g.last.dice?.length && (!S.movement || matchMedia('(prefers-reduced-motion: reduce)').matches))
      effect('dice')
    if (receipt && receipt.id > (prev.activity?.at(-1)?.id || 0)) {
      const present = () => {
        if (S.room?.code !== r.code || S.report || document.hidden) return
        // Another seat may have acted while the dice were still moving.
        // The admission is real even when its map marker is already stale.
        const current = game()?.activity?.at(-1)?.id === receipt.id
        if (current || receipt.detained?.length || receipt.kind === 'waived' || receipt.kind === 'bail' || receipt.waived) soundResult(g, receipt, moved && !!salaryStep(g.last))
        if (!current) return
        const mark = () => {
          if (S.room?.code === r.code && game()?.activity?.at(-1)?.id === receipt.id) markResult(receipt)
        }
        if (stories.busy()) stories.after(mark)
        else mark()
      }
      if (S.tab === 'map') onArrival(present)
      else afterDice(present)
    }
  }
  if (
    S.followPiece &&
    newTurn &&
    mine() &&
    S.tab === 'map' &&
    S.mapZoom > 112 &&
    (!moved || g.last.who !== r.you)
  )
    onArrival(() => {
      if (
        S.followPiece &&
        mine() &&
        !S.report &&
        S.tab === 'map' &&
        S.mapZoom > 112 &&
        game().serial === g.serial
      )
        locate(me().pos, false)
    })
  const controlChanged = r?.paused !== old?.paused || r?.members[r?.you]?.auto !== old?.members[old?.you]?.auto
  if (
    S.dialog &&
    (newTurn || controlChanged) &&
    (/^(tool|target|store|trade|ticket|spin|bail|eventPick|debt|confirmSell|discardCheck|step)/.test(S.dialog) ||
      (S.dialog === 'receipt' && prev?.phase === 'bail')) &&
    !(S.dialog === 'ticket' && !mine() && prev?.phase !== 'done' &&
      !(prev?.phase === 'lottery' && prev.current === r.you) && g?.phase !== 'done')
  )
    dismiss()
  if (!newTurn && S.dialog?.startsWith('store') && g?.phase === 'shop' && mine() &&
    (g.shopBought?.length !== prev?.shopBought?.length || r.hand?.length !== old?.hand?.length))
    dialog('store')
  if (S.dialog === 'ticket' && newTurn && g) dialog('ticket')
  if (
    g?.visit &&
    prev?.phase === 'spin' &&
    prev.serial === g.visit.serial &&
    g.visit.who === r.you &&
    !old.members[r.you].auto &&
    !S.dialog &&
    !document.hidden
  ) {
    // Even the final guest sees the wheel before the rankings. A link
    // on the receipt leads straight to the final totals.
    S.spinReceipt = g.visit
    dialog('receipt')
  } else if (g?.phase === 'done' && prev?.phase !== 'done' && r) {
    const showRanking = () => {
      if (S.room?.code === r.code && game()?.phase === 'done' && !S.report && !S.dialog) dialog('results')
    }
    if (stories.busy()) stories.after(showRanking)
    else if (S.tab === 'map') onArrival(showRanking)
    else afterDice(showRanking)
  } else if (mine() && g.phase !== 'roll' && (newTurn || (controlChanged && g.phase === 'bail'))) {
    const { serial, phase } = g
    const open = () => {
      if (
        S.room?.code !== r.code ||
        game()?.serial !== serial ||
        game()?.phase !== phase ||
        !mine() ||
        S.dialog ||
        S.report ||
        document.hidden
      )
        return
      if (phase === 'target' && S.tab === 'map' && aimChoices('eventLot').length) {
        if (!S.aim) void action('aim:eventLot')
        return
      }
      if (isSmallScreen()) toggleSide(true)
      const popup = { lottery: 'ticket', shop: 'store', supply: 'store', spin: 'spin', bail: 'bail', debt: 'debt', target: 'eventPick' }[
        phase
      ]
      if (popup) dialog(popup)
    }
    if (stories.busy()) stories.after(open)
    else if (S.tab === 'map' && moved) onArrival(open)
    else afterDice(open)
  }
}
function reset(reason) {
  missedNews = null
  quiet()
  stories.clear()
  stopDice(true)
  stopAim(false)
  S.modeTravel = 'walk'
  if (restore) {
    restore.filter = 'all'
    restore.ownerFilter = null
  }
  S.pos = 4
  S.selected = 'B4'
  S.comment = ''
  if (!S.report) {
    dismiss()
    closeMenus()
    S.mobileSide = isSmallScreen()
    if (S.tab === 'map') {
      disposeMap(true)
      grid.innerHTML = ''
    }
    chrome()
    draw()
    renderSide()
    if (reason) toast(reason)
  }
}
async function send(type, fields = {}) {
  dismiss()
  return command(type, fields)
}
async function roll() {
  if (stories.busy()) return
  if (S.aim) return toast('正在地图上选择目标，可点取消后掷骰。')
  if (!rollable() || S.report || S.dialog || S.actionBusy) return
  const vehicle = S.modeTravel
  if (vehicle !== 'walk') await send('card', { card: vehicle })
  else await send('roll')
}
function selectTransport(mode) {
  if (!rollable()) return
  if (mode !== 'walk' && !toolReady(mode)) return
  S.modeTravel = mode
  renderSide()
  if (S.tab === 'map') drawMap(pick, stopAim)
}
async function action(a, node) {
  if (!isReady() || !a) return
  const [key, v, x] = a.split(':'),
    i = Number(v)
  if (!['prev', 'next', 'closeSearch'].includes(key)) closeMenus()
  if (key === 'tab') {
    go(v)
    return
  }
  if (key === 'returnBook' && S.report) {
    cover(false)
    return
  }
  if (key === 'cover') {
    cover(true)
    return
  }
  if (key === 'profile' && S.report) {
    dialog('reportHelp')
    return
  }
  if (bookAction(a, node)) return
  if (key === 'dismiss') {
    dismiss()
    return
  }
  if (S.report) {
    if (key === 'reportHelp') dialog('reportHelp')
    return
  }
  if (
    S.aim &&
    ![
      'roll',
      'aim',
      'aimOff',
      'aimList',
      'aimMove',
      'aimPick',
      'aimStep',
      'reset',
      'locate',
      'locatePos',
      'orbit',
      'retryBoard',
      'night',
      'speed',
      'side',
    ].includes(key)
  )
    stopAim()
  switch (key) {
    case 'toggleSound':
      toggleSound()
      dialog('sound')
      break
    case 'sample':
      sample(v, Number(x))
      break
    case 'closeMonth':
      stories.closeMonth()
      break
    case 'manual':
      window.open('/manual.html', '_blank', 'noopener,noreferrer')
      break
    case 'updates':
    case 'checkUpdates':
    case 'updateAuto':
    case 'updateAutoInstall':
    case 'installUpdate':
    case 'cancelUpdate':
      return updateAction(a, dialog)
    case 'aim': {
      const list = aimChoices(v)
      if (!list.length) return toast('当前没有适用的目标')
      dismiss()
      if (S.tab !== 'map') go('map')
      S.aim = v
      S.aimIndex = -1
      if (isSmallScreen()) toggleSide(false)
      if (v === 'plan' && (isSmallScreen() || S.mapZoom > 112))
        locate(me().pos, isSmallScreen(), list.map((item) => item.pos))
      else if (S.mapZoom > 112) locate(list[0].offset ? me().pos : list[0].pos, false)
      showGuides()
      renderSide()
      break
    }
    case 'aimOff':
      stopAim()
      break
    case 'aimList': {
      const id = S.aim
      stopAim()
      if (id) dialog(id === 'eventLot' ? 'eventPick' : 'tool:' + id)
      break
    }
    case 'aimStep': {
      if (S.aim !== 'plan') break
      const item = aimChoices().find(({ arg }) => arg === i)
      if (item) pick(item.pos)
      break
    }
    case 'aimPick': {
      const item = aimChoices()[S.aimIndex]
      if (item) pick(item.pos, null, S.aim === 'wreck')
      break
    }
    case 'aimMove': {
      const list = aimChoices()
      if (!list.length) return stopAim()
      const index = S.aimIndex < 0 ? (i > 0 ? -1 : 0) : S.aimIndex
      S.aimIndex = (index + i + list.length) % list.length
      locate(list[S.aimIndex].pos)
      showGuides()
      break
    }
    case 'side':
      toggleSide()
      break
    case 'share':
      if (!S.room) {
        S.mode = 'join'
        toggleSide(true)
        renderSide()
        $('#roomcode')?.focus()
      } else {
        if (!S.room.game) void refreshInvites()
        dialog('share')
      }
      break
    case 'mode':
      S.mode = v
      renderSide()
      break
    case 'role':
      if (!Number.isInteger(i) || i < 0 || i > 3 || S.room?.game) break
      if (S.room && !(await command('role', { role: i }))) break
      S.role = i
      put('role', String(i))
      if (S.dialog === 'characters') dismiss()
      renderSide()
      break
    case 'shuffle':
      S.name = randomName()
      renderSide()
      break
    case 'limit':
      S.limit = i
      renderSide()
      break
    case 'rounds':
      S.rounds = i
      renderSide()
      break
    case 'backups':
      await listBackups(dialog)
      break
    case 'resumeSeat':
    case 'restoreLocal':
      if (await restoreMatch(i, key === 'restoreLocal', dialog)) {
        toggleSide(true)
        if (!S.report && S.dialog?.startsWith('backups')) dismiss()
        if (!S.report && S.room?.paused) toast('已恢复进度，当前对局处于暂停中。')
      }
      break
    case 'create':
    case 'quick':
    case 'join':
    case 'recover':
      dismiss()
      await openRoom(key)
      if (key === 'recover' && S.room) toggleSide(true)
      break
    case 'remind':
      if (!canRemind(i)) {
        toast('当前待处理成员已变化')
        break
      }
      await copyText(
        `${S.room.members[i].name}，协作 ${S.room.code} 轮到你${game().phase === 'roll' ? '掷骰' : '确认操作'}了，已等 ${waitLabel()}。方便时来一下，回合会保留。`,
      )
      break
    case 'copyCode':
      await copyText(S.room.code)
      break
    case 'copyLink': {
      const text = node.closest('.invite-url')?.querySelector('code')?.textContent || roomLinks()[i]
      if (!text || S.room?.game) {
        dialog('share')
        break
      }
      const copied = await copyText(text, '邀请链接已复制')
      if (!copied && !S.report && !S.room?.game) {
        if (S.dialog !== 'share') dialog('share')
        selectLink($$('.invite-url code').find((el) => el.textContent === text))
      }
      break
    }
    case 'botSpeed':
      if (host() && playbackSpeeds.includes(i / 100) && i !== S.room.botSpeed)
        await command('botSpeed', { arg: i })
      break
    case 'start':
    case 'back':
    case 'restart':
      await send(key)
      break
    case 'pause':
      if (await send('pause')) toast(S.room?.paused ? '已暂停全房间的对局' : '对局已继续')
      break
    case 'quit':
      await send('leave')
      break
    case 'doKick':
      await send('kick', { arg: i })
      break
    case 'auto':
      if (await send('auto', { arg: i })) toast(i ? '已交给人机托管，点「收回」可继续操作' : '已收回托管')
      break
    case 'post': {
      const message = S.comment.trim()
      if (!message) return
      if (await command('comment', { message })) {
        S.comment = ''
        if ($('#comment')) $('#comment').value = ''
      }
      break
    }
    case 'feedToggle':
      S.feedOpen = !S.feedOpen
      renderSide()
      $('.panel-body').scrollTop = 0
      break
    case 'feedMore':
      S.feedLimit += 60
      renderSide()
      break
    case 'feedRound':
      S.feedRound = i
      S.feedLimit = 60
      renderSide()
      $('.feed-items').scrollTop = 0
      break
    case 'comments':
    case 'events':
      S.sub = key
      renderSide()
      break
    case 'defaults':
      $('#victory-rule').value = 'period'
      $('#goal-field').hidden = true
      $('#wealth-goal').value = '1200'
      for (const [k] of settingsLabels) $('#rule-' + k).checked = !!S.cat.rules[k]
      break
    case 'saveRules': {
      const rules = Object.fromEntries(settingsLabels.map(([k]) => [k, $('#rule-' + k).checked]))
      if ($('#victory-rule').value === 'goal') {
        const input = $('#wealth-goal')
        if (!input.reportValidity()) return
        rules.wealthGoal = Number(input.value) * 10000
      }
      if (S.room) {
        const limit = +$('#new-limit').value,
          rounds = +$('#new-rounds').value
        await send('settings', { rules, limit, rounds })
      } else {
        S.setup = rules
        setRules(rules)
        dismiss()
        disposeMap()
        grid.innerHTML = ''
        chrome()
        draw()
        renderSide()
      }
      break
    }
    case 'savePrefs':
      S.autoHide = $('#blur-hide').checked
      S.movement = $('#motion').checked
      S.motionSpeed = Number($('#motion-speed').value)
      S.followPiece = $('#follow-piece').checked
      S.shortcut = $('#shortcut').value
      put('autoHide', S.autoHide ? '1' : '0')
      put('movement', S.movement ? '1' : '0')
      setPlayback(S.motionSpeed)
      put('followPiece', S.followPiece ? '1' : '0')
      put('shortcut', S.shortcut)
      dismiss()
      chrome()
      renderSide()
      syncFormat()
      if (S.tab === 'map') drawMap(pick, stopAim)
      toast('个人设置已保存')
      break
    case 'speed':
      setPlayback(playbackSpeeds[(playbackSpeeds.indexOf(S.motionSpeed) + 1) % playbackSpeeds.length])
      toast('动画速度 · ' + S.motionSpeed + ' 倍')
      break
    case 'night':
      toggleNight()
      break
    case 'retryBoard':
      retryBoard()
      break
    case 'orbit':
      toggleOrbit()
      break
    case 'reset':
      resetMap()
      break
    case 'journalPlot': {
      const site = S.cat.sites[i]
      if (!site?.price || site.anchor !== i || S.report) break
      stopAim(false)
      S.pos = i
      if (S.tab !== 'map') go('map')
      else { dismiss(); formula(); showGuides() }
      if (isSmallScreen()) toggleSide(false)
      markProperty(i)
      break
    }
    case 'recapMap': {
      const item = game().activity?.find((row) => row.id === i)
      if (!item || item.pos < 0) return toast('当前记录没有对应地块')
      await action('locatePos:' + item.pos)
      markResult(item, true)
      break
    }
    case 'locate':
    case 'locatePos': {
      const pos = key === 'locatePos' ? i : game().players[v == null ? S.room?.you || 0 : i].pos
      S.pos = pos
      if (S.tab !== 'map') go('map')
      else {
        dismiss()
        formula()
        showGuides()
      }
      if (isSmallScreen()) toggleSide(false)
      locate(pos)
      break
    }
    case 'shopMap': {
      const station = nextStation(game(), S.room.you, S.cat.sites, 'shop')
      if (!station) return toast('当前没有可前往的商店')
      await action('locatePos:' + station.pos)
      markRoute(station.route, 'shop')
      break
    }
    case 'stationMap': {
      const station = ticketStatus(game(), S.room.you, S.cat).station
      if (!station) return toast('当前没有可前往的彩票站')
      await action('locatePos:' + station.pos)
      markRoute(station.route)
      break
    }
    case 'replayDraw':
      replayDraw(i)
      break
    case 'closeDraw':
      stories.closeReplay()
      break
    case 'showTickets':
      inspectTickets(i)
      break
    case 'ticket':
    case 'randomTicket': {
      if (!v) {
        dialog('ticket')
        break
      }
      if (!mine() || game().phase !== 'lottery') break
      const next = updateSelection(key, i, S.dialog?.split(':')[1])
      effect('pick')
      dialog('ticket:' + next.join(','))
      break
    }
    case 'bailUse':
    case 'bailKeep':
      if (mine() && game().phase === 'bail' && !S.actionBusy)
        await send(key === 'bailUse' ? 'accept' : 'skip')
      break
    case 'spinNow':
      if (mine() && game().phase === 'spin') await command('accept')
      break
    case 'receipt':
      S.spinReceipt = game()?.visit
      dialog('receipt')
      break
    case 'trade':
      S.focusedStock = i
      dialog(a)
      break
    case 'stock':
      S.focusedStock = i
      go('stocks')
      break
    case 'stocks':
      go('stocks')
      break
    case 'order':
      S.focusedStock = i
      if (await send('trade', { arg: i, qty: +x }))
        toast((+x > 0 ? '已买入 ' : '已卖出 ') + Math.abs(+x) + ' 股' + S.cat.stocks[i])
      break
    case 'replay': {
      if (i !== game()?.last?.serial) return toast('刚刚有新的移动，请再点一次回看')
      dismiss()
      if (S.tab !== 'map') go('map')
      if (isSmallScreen()) toggleSide(false)
      const message = replayMove()
      if (message) toast(message)
      break
    }
    case 'travel':
      selectTransport(v)
      break
    case 'roll':
      await roll()
      break
    case 'accept':
    case 'skip':
    case 'sell':
    case 'defend':
      await send(key, { arg: i || 0 })
      break
    case 'shopBuy': {
      const g = game()
      if (!mine() || g.phase !== 'shop' || g.shopBought?.includes(v) || S.actionBusy) break
      if (await command('shop', { card: v })) {
        if (game()?.phase === 'shop' && mine()) effect('pick')
      }
      break
    }
    case 'buyTicket': {
      if (!mine() || game().phase !== 'lottery') break
      const picks = selection(S.dialog?.split(':')[1], game(), S.cat)
      if (!picks.length) return toast('先选择号码')
      if ((await command('accept', { picks })) && S.tab !== 'map')
        toast('已购入 ' + picks.map((n) => String(n).padStart(2, '0')).join('、') + ' 号彩票')
      break
    }
    case 'showLanding':
      dismiss()
      if (S.feedOpen) {
        S.feedOpen = false
        renderSide()
      }
      toggleSide(true)
      break
    case 'discard':
      if (await send('discard', { card: v }) && mine() && game().phase === 'shop') dialog('store')
      break
    case 'settleSale':
      if (!mine() || game().phase !== 'debt') break
      if (await send('sell', { arg: i }) && mine() && game().phase === 'debt') dialog('debt')
      break
    case 'use':
      if (await send('card', { card: v, arg: +x }) && v === 'build' && mine() && game().phase === 'shop') dialog('store')
      break
    default:
      dialog(a)
  }
}
document.addEventListener('click', (e) => {
  const node = e.target.closest('[data-a]')
  if (node) {
    void action(node.dataset.a, node)
    return
  }
  if (e.target === $('#modal')) {
    dismiss()
    return
  }
  if (!e.target.closest('#popup,#search')) closeMenus()
  if (e.target.closest('.invite-url code')) selectLink(e.target.closest('.invite-url code'))
  const cell = e.target.closest('td[data-cell]')
  if (cell) {
    selectCell(cell.dataset.cell)
    formula()
    syncFormat()
    const row = cell.closest('[data-stock]')
    if (row) {
      S.focusedStock = +row.dataset.stock
      draw()
    }
  }
  if (isSmallScreen() && S.mobileSide && e.target.closest('#grid')) toggleSide(false)
})
document.addEventListener('dblclick', (e) => {
  if (e.target.closest('.brand')) {
    cover(!S.report)
    return
  }
  const row = e.target.closest('[data-pos]')
  if (row && !S.report) dialog('property:' + row.dataset.pos)
})
document.addEventListener('change', (e) => {
  if (e.target.id === 'victory-rule') $('#goal-field').hidden = e.target.value !== 'goal'
  if (e.target.id === 'feed-round') {
    void action('feedRound:' + Number(e.target.value))
    return
  }
  if (e.target.id === 'feed-type') {
    S.feedLimit = 60
    S.feedType = e.target.value
    renderSide()
    return
  }
  if (e.target.id !== 'feed-player') return
  S.feedLimit = 60
  const seat = Number(e.target.value)
  S.feedPlayer = Number.isInteger(seat) && S.room?.game?.players[seat] ? seat : -1
  renderSide()
})
document.addEventListener('input', (e) => {
  const el = e.target
  if (el.id === 'nickname') S.name = el.value
  if (el.id === 'roomcode') {
    el.value = el.value.replace(/\D/g, '').slice(0, 6)
    S.code = el.value
  }
  if (el.id === 'comment') S.comment = el.value
  if (el.closest('.zoom-controls')) setZoom(+el.value)
})
function watchMember(e, active) {
  const seat = e.target.closest('#side [data-view-seat]')
  if (!seat || seat.contains(e.relatedTarget)) return
  focusSeat(active ? seat.dataset.viewSeat : null)
}
document.addEventListener('focusin', (e) => watchMember(e, true))
document.addEventListener('focusout', (e) => watchMember(e, false))
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'touch') watchMember(e, true)
  if (S.tab !== 'map' && e.target.closest('[data-a=roll]')) warmDice()
  if (S.tab === 'map' && e.target.closest('[data-a=roll]'))
    showGuides(S.modeTravel === 'car' ? 18 : S.modeTravel === 'bike' ? 12 : 6)
})
document.addEventListener('pointerout', (e) => {
  if (e.pointerType !== 'touch') watchMember(e, false)
  if (S.tab === 'map' && e.target.closest('[data-a=roll]')) showGuides()
})
document.addEventListener('keydown', (e) => {
  if (e.isComposing || !S.cat) return
  if (e.key === S.shortcut || e.key === 'Escape') {
    e.preventDefault()
    if (!e.repeat) {
      if (e.key === 'Escape' && S.report) {
        dismiss()
        closeMenus()
      } else cover(!S.report)
    }
    return
  }
  // Compact card receipts let clicks through. They must not eat the
  // next step selection, especially after using another card this turn.
  if ($('#event-flash:not([hidden]):not(.compact-flash)')) {
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      if (e.key === 'Enter' && !e.repeat) {
        stories.closeMonth()
        stories.closeReplay()
      }
    }
    return
  }
  if (S.dialog) {
    if (e.key === 'Tab') {
      const focus = $$(
        '#modal button:not(:disabled),#modal input:not(:disabled),#modal select:not(:disabled)',
      )
      if (!focus.length) return
      if (e.shiftKey && document.activeElement === focus[0]) {
        e.preventDefault()
        focus.at(-1).focus()
      } else if (!e.shiftKey && document.activeElement === focus.at(-1)) {
        e.preventDefault()
        focus[0].focus()
      }
    }
    return
  }
  if (isInput(e.target)) {
    if (e.key === 'Enter') {
      if (e.target.id === 'comment') void action('post')
      if (e.target.id === 'roomcode') void action('join')
      if (e.target.id === 'nickname') void action(S.mode === 'join' ? 'join' : 'create')
    }
    return
  }
  if (S.aim && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (S.aim === 'plan' && /^[1-6]$/.test(e.key)) {
      e.preventDefault()
      if (!e.repeat) void action('aimStep:' + e.key)
      return
    }
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (direction) {
      e.preventDefault()
      void action('aimMove:' + direction)
      return
    }
    if (e.key === 'Enter' && S.aimIndex >= 0 && !e.target.closest('button')) {
      e.preventDefault()
      if (!e.repeat) void action('aimPick')
      return
    }
  }
  if (e.ctrlKey || e.metaKey) {
    const k = { z: 'undo', y: 'redo', c: 'copy', b: 'bold', i: 'italic', u: 'underline', f: 'search' }[
      e.key.toLowerCase()
    ]
    if (k && !window.getSelection()?.toString()) {
      e.preventDefault()
      void action(k)
    }
  } else if (S.feedOpen && $('.feed-open')?.getClientRects().length && (e.key === ' ' || e.key.startsWith('Arrow'))) {
    // Let the reader scroll or activate a focused receipt without rolling.
    return
  } else if (e.key === ' ' && !S.report) {
    e.preventDefault()
    if (!e.repeat) void roll()
  } else if (e.key === '0' && S.tab === 'map') resetMap()
  else if (e.key.startsWith('Arrow') && S.tab !== 'map') {
    e.preventDefault()
    arrow(e.key)
  }
})
function onAway() {
  if (S.autoHide && S.cat && !S.report) cover(true)
}
// Pasting an invitation into a tab already on the lobby changes only the
// fragment. Keep the current identity and focus the join form in that case.
window.addEventListener('hashchange', () => {
  const code = location.hash.match(/^#join=(\d{6})$/)?.[1]
  if (!code || !S.cat || S.pending) return
  if (S.room) {
    if (code !== S.room.code) toast('已有协作进行中，请在新标签页打开邀请')
    history.replaceState(null, '', location.pathname)
    return
  }
  S.code = code
  S.mode = 'join'
  if (S.report) return
  dismiss()
  closeMenus()
  toggleSide(true)
  renderSide()
})
window.addEventListener('blur', onAway)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    missedNews = stories.latestCity() || missedNews
    onAway()
  } else {
    updateClock()
    catchUp()
  }
})
setInterval(() => {
  if (!document.hidden) updateClock()
}, 1000)
setupBook(draw, go)
function setPlayback(rate, save = true) {
  S.motionSpeed = playbackRate(rate)
  document.documentElement.style.setProperty('--playback', String(S.motionSpeed))
  if (save) put('motionSpeed', String(S.motionSpeed))
  displayModes()
}
setPlayback(S.motionSpeed, false)
bindSound()
boot(render, reset, receiveGesture)
  .then(() => {
    const warn = (detail) => window.dispatchEvent(new CustomEvent('desk-problem', { detail }))
    if (profile.interrupted && stored('gw.interrupted') !== String(profile.interrupted)) {
      remember('gw.interrupted', String(profile.interrupted))
      warn('[DT-G602] 上次游戏未正常退出，可能是意外关闭、断电或闪退。已尝试加载保存的进度，可从「从备份恢复对局」继续。')
    }
    if (profile.error) warn(profile.error)
    return initUpdates(dialog)
  })
  .catch((err) => {
    console.error(err)
    grid.innerHTML =
      '<div class="loading">[DT-N401] 工作表暂时无法打开。请确认服务已启动。 <button id="retry" class="outline">重新连接</button></div>'
    $('#retry').onclick = () => location.reload()
  })
