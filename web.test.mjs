import { updatesPage } from './web/updates.js'
// Run with Node.js 22.7+ using `node --test web.test.mjs`. No npm dependencies.
import test from 'node:test'
import { boardView, fromPlan, stopXZ, outline, units, panAfterOrbit } from './web/table-view.js'
import { T, Batch, disposeGeo } from './web/solid.js'
import { wheelAngle, eventLots, bailWindow } from './web/visits.js'
import { faceNormals, holdArm, pipOrder, releaseTime, throwPose, throwTiming } from './web/throw-path.js'
import { landingRotation } from './web/throw-stage.js'
import { sightLines } from './web/sight.js'
import { estate } from './web/estates.js'
import { strideAngles } from './web/tokens.js'
import { figurine } from './web/transport.js'
import { freePin } from './web/board-pins.js'
import './web/map.js'
import assert from 'node:assert/strict'
import {
  road,
  roadCells,
  large,
  streets,
  sites,
  coordinates,
  miniPlayers,
  nextStop,
  updatePlan,
  marks,
} from './web/plan-data.js'
import { branches } from './web/facilities.js'
import { graphics } from './web/avenues.js'
import { lot, parcel, structure, tiers } from './web/architecture.js'
import { enlarged, tierRent } from './web/catalogue.js'
import { actor, portrait, stridePose } from './web/people.js'
import { xy, withProjection } from './web/town.js'
import {
  anchoredPan,
  badgePosition,
  viewpoint,
  orbitDrag,
  playbackRate,
  pathPoint,
  stepProgress,
  duration,
  animationTime,
  heading,
} from './web/camera.js'
import { holdings, salePrice } from './web/holdings.js'
import { assetDetails, budgetHint } from './web/asset-sheet.js'
import { lampSites, curbLights } from './web/lamps.js'
import { roomPage, bagPage, inspectItem } from './web/room-pages.js'
import { availableNumbers, selection, updateSelection, ticketCost } from './web/lottery.js'
import { landingText } from './web/movement-notice.js'
import { mapHint, lotChanges, placeTooltip } from './web/map-info.js'
import {
  position,
  buyingRoom,
  storeCards,
  ticketPool,
  drawReceipt,
  itemSummary,
  itemSymbol,
} from './web/commerce.js'
import {
  currentProperty,
  landingCardReady,
  toolReady,
  pathChoices,
  aimChoices,
  aimFocus,
  aimResult,
  eligible,
  nearbyRoad,
  stopText,
} from './web/targeting.js'
import { elapsed, S, roadNote } from './web/ui.js'
import { feed } from './web/panel.js'
import { invitationURLs, invitationBlock, roomLinks } from './web/invite.js'
import { boot, refreshInvites, openRoom, command } from './web/client.js'
import {
  makeEventQueue,
  newEffects,
  effectMarkup,
  newReports,
  reversalTargets,
  storyMarkup,
  journalEvent,
  eventGallery,
} from './web/events.js'
import { mergeSeats, validSeat, backupPage } from './web/backups.js'
import { ownerOptions } from './web/book.js'
import { matches, stockChart } from './web/sheets.js'

test('走势图只将实际交易期的大幅消息行情标记为涨跌菱形', () => {
  const old = { room: S.room, cat: S.cat }
  try {
    S.cat = { priceLimit: 3, history: [[950, 1000]] }
    S.room = { game: { history: [[950, 1000, 1030, 1100, 1027]] } }
    const svg = stockChart(0)
    assert.equal((svg.match(/news-quote/g) || []).length, 2)
    assert.match(svg, /第 2 期 · 1100 · 利好 \+6.80%/)
    assert.match(svg, /第 3 期 · 1027 · 利空 -6.64%/)
  } finally {
    Object.assign(S, old)
  }
})

test('插图快讯等到落地，连续事件每张展示三秒，结算和清屏不会重放', () => {
  let now = 0,
    seq = 0,
    ready
  const timers = new Map(),
    frames = []
  const clock = {
    setTimeout(fn, ms) {
      timers.set(++seq, { fn, at: now + ms })
      return seq
    },
    clearTimeout(id) {
      timers.delete(id)
    },
  }
  function tick(ms) {
    const end = now + ms
    for (;;) {
      const first = [...timers].sort((a, b) => a[1].at - b[1].at)[0]
      if (!first || first[1].at > end) break
      now = first[1].at
      timers.delete(first[0])
      first[1].fn()
    }
    now = end
  }
  const q = makeEventQueue(
    ({ event }) => frames.push([now, event.result]),
    () => frames.push([now, 'hide']),
    clock,
  )
  const events = [1, 2, 4].map((serial) => ({ serial, result: '故事' + serial }))
  const g = { serial: 4, events }
  assert.deepEqual(newReports(g, null), [])
  assert.deepEqual(newReports(g, g), [])
  assert.deepEqual(newReports(g, { serial: 0, phase: 'done' }), [])
  const batch = newReports(g, { serial: 1 })
  assert.deepEqual(batch, events.slice(1))
  const items = batch.map((event) => ({ event, ms: 3000 }))
  q.enqueue(items, (fn) => {
    ready = fn
  })
  q.after(() => frames.push([now, 'decision']))
  tick(3150)
  assert.deepEqual(frames, [
    [0, '故事2'],
    [3000, 'hide'],
  ])
  assert.ok(q.busy())
  ready()
  tick(600)
  assert.ok(q.resolve({ serial: 4, result: '确定目标' }))
  tick(2399)
  assert.equal(frames.at(-1)[1], '确定目标')
  tick(1)
  assert.equal(q.busy(), false)
  assert.deepEqual(frames.slice(2), [
    [3150, '故事4'],
    [3750, '确定目标'],
    [6150, 'hide'],
    [6150, 'decision'],
  ])
  q.enqueue(items, (fn) => {
    ready = fn
  })
  q.after(() => assert.fail('hidden report must suppress dialogs'))
  q.clear()
  const count = frames.length
  ready()
  tick(10000)
  assert.equal(frames.length, count)
  assert.equal(timers.size, 0)
})

test('事件详情与反向卡正确转义玩家名，目标包括自己和在场的对手', () => {
  const info = {
    id: 'overhaul',
    chapter: '街巷',
    story: '屋顶被飞碟带走',
    title: '外星人来拆楼',
    good: false,
  }
  const event = { id: info.id, who: 0, round: 3, result: '<甲>的楼降低 1 级' }
  const g = {
    players: [{ name: '<甲>' }, { name: '乙', detour: 1 }, { name: '丙', out: true }],
    events: [event],
  }
  const card = storyMarkup({ event, info, actor: '<甲>', ms: 3000 })
  assert.match(card, /overhaul\.webp/)
  assert.match(card, /&lt;甲&gt;的楼降低 1 级/)
  assert.doesNotMatch(card, /<甲>/)
  const html = reversalTargets(g, 0, true)
  assert.match(html, /target:reverse:0/)
  assert.match(html, /target:reverse:1/)
  assert.match(html, /反向 → 正向/)
  assert.doesNotMatch(html, /target:reverse:2|<甲>/)
  const old = { room: S.room, cat: S.cat }
  try {
    S.room = { game: g }
    S.cat = { events: [info] }
    assert.match(eventGallery('recent')[1], /&lt;甲&gt;的楼降低 1 级/)
  } finally {
    Object.assign(S, old)
  }
})

test('台账按席位筛选可与地块类型或片区叠加，三格大地只计一宗，公共道路不算待售', () => {
  const old = { room: S.room, demo: S.demo, cat: S.cat, filter: S.filter, ownerFilter: S.ownerFilter }
  try {
    S.room = null
    S.cat = {
      sites: [0, 1, 1, 1, 4, 5, 6].map((anchor, i) => ({
        anchor,
        zone: i < 4 ? 0 : 1,
        price: i ? 400 : 0,
        kind: i === 0 ? 'road' : i < 4 ? 'large' : 'small',
      })),
    }
    S.demo = {
      players: [{ name: '<甲>' }, { name: '乙' }],
      plots: [-1, 0, 0, 0, 0, 1, -1].map((owner) => ({ owner })),
    }
    S.filter = 'all'
    S.ownerFilter = 0
    const visible = () => S.cat.sites.map((_, i) => i).filter(matches)
    assert.deepEqual(visible(), [1, 2, 3, 4])
    assert.deepEqual(ownerOptions()[1].slice(0, 4), ['owner:0', '&lt;甲&gt;', '', '2 宗'])
    S.filter = 'large'
    assert.deepEqual(visible(), [1, 2, 3])
    S.filter = 'zone1'
    assert.deepEqual(visible(), [4])
    S.filter = 'all'
    S.ownerFilter = -1
    assert.deepEqual(visible(), [6])
    S.ownerFilter = 1
    S.room = { game: S.demo, you: 1 }
    assert.deepEqual(visible(), [5])
    S.demo.plots[4].owner = 1
    assert.deepEqual(visible(), [4, 5])
    S.ownerFilter = null
    assert.equal(visible().length, 7)
  } finally {
    Object.assign(S, old)
  }
})

test('续局按房间和席位合并，优先使用浏览器原凭据，列表不显示密钥', () => {
  const token = 'a'.repeat(48)
  const recent = [
    { name: '甲', code: '123456', token, round: 2, updated: 5 },
    { name: '乙', code: '123456', token: 'b'.repeat(48), round: 3, updated: 4 },
  ]
  assert.ok(validSeat(recent[0]))
  assert.equal(validSeat({ ...recent[0], code: '123x56' }), false)
  const rows = mergeSeats(recent, [
    { code: '123456', name: '甲', round: 4, updated: 8, online: true, rounds: 45 },
    { code: '654321', name: '<丙>', round: 2, updated: 2, online: false, rounds: 45 },
  ])
  assert.equal(rows.length, 3)
  assert.ok(rows[0].known && rows[0].local)
  assert.equal(rows[0].round, 4)
  assert.equal(rows[1].name, '乙')
  assert.equal(rows[2].known, false)
  assert.doesNotMatch(JSON.stringify(rows), /token|a{48}/)
  const old = S.backups
  try {
    S.backups = { rows }
    const body = backupPage()[1]
    assert.match(body, /resumeSeat:0/)
    assert.match(body, /confirmRestore:2/)
    assert.doesNotMatch(body, /<丙>|a{48}|token/)
  } finally {
    S.backups = old
  }
})

test('近期动态可回看往期，席位与期数可同时筛选，批注和全部流水保持独立', () => {
  const before = { room: S.room, sub: S.sub, feedPlayer: S.feedPlayer, feedRound: S.feedRound, feedLimit: S.feedLimit }
  try {
    const log = [
      { who: 0, round: 1, text: '首笔入账', delta: 50 },
      ...Array.from({ length: 21 }, (_, n) => ({ who: 1, round: n + 1, text: '其他玩家' + n })),
      { who: -1, round: 22, text: '系统通知' },
      { who: 0, round: 23, text: '再次入账' },
    ]
    const game = { players: [{ name: '<阿甲>' }, { name: '阿乙' }, { name: '尚未行动' }], log }
    S.room = { game, you: 0, comments: [{ name: '甲', body: '房间批注' }] }
    S.sub = 'events'
    S.feedPlayer = -1
    const all = feed(game)
    assert.equal((all.match(/class="entry"/g) || []).length, 24)
    assert.match(all, /系统通知/)
    assert.match(all, /首笔入账/)
    S.feedRound = 1
    assert.match(feed(game), /首笔入账/)
    assert.doesNotMatch(feed(game), /再次入账/)
    S.feedRound = 0
    S.feedPlayer = 0
    const mine = feed(game)
    assert.match(mine, /value="0" selected/)
    assert.match(mine, /&lt;阿甲&gt;（我）/)
    assert.match(mine, /首笔入账/)
    assert.ok(mine.indexOf('再次入账') < mine.indexOf('首笔入账'))
    assert.doesNotMatch(mine, /其他玩家|系统通知|<阿甲>/)
    S.sub = 'comments'
    assert.doesNotMatch(feed(game), /feed-player|首笔入账/)
    assert.match(feed(game), /房间批注/)
    S.sub = 'events'
    assert.match(feed(game), /首笔入账/)
    S.feedPlayer = 2
    assert.match(feed(game), /这位玩家暂无动态/)
    log.push({ who: 2, round: 24, text: '刚刚行动' })
    assert.match(feed(game), /刚刚行动/)
    S.feedPlayer = 42
    assert.match(feed(game), /系统通知/)
    assert.equal(log[0].text, '首笔入账')
    S.feedPlayer = -1
    log.push(...Array.from({ length: 76 }, () => ({ who: 0, round: 25, text: '新消息' })))
    assert.match(feed(game), /再看更早的动态 · 还有 41 条/)
    S.feedLimit = 120
    assert.match(feed(game), /首笔入账/)
    S.feedRound = 1
    S.feedPlayer = 0
    assert.doesNotMatch(feed(game), /其他玩家|新消息/)
    assert.match(feed(game), /首笔入账/)
  } finally {
    Object.assign(S, before)
  }
})

test('120 unique, connected stops and eight contiguous corner parcels', () => {
  assert.equal(road.length, 120)
  assert.equal(new Set(road.map((r) => r.pos.join(','))).size, 120)
  for (const r of road) {
    const next = road[nextStop(r.id, 1)]
    assert.deepEqual(next.pos, [r.pos[0] + r.sx, r.pos[1] + r.sy])
    assert.equal(nextStop(next.id, -1), r.id)
  }
  assert.equal(large.length, 8)
  assert.equal(streets.length, 14)
  assert.equal(sites.length, 71)
  for (const p of sites) {
    const slots = road.filter((r) => r.plot === p).map((r) => r.id)
    if (p.big) {
      assert.ok(road[p.id].corner)
      assert.deepEqual(slots, [p.id - 1, p.id, p.id + 1])
      assert.equal(p.street, undefined)
    } else {
      assert.deepEqual(slots, [p.id])
      assert.ok(p.street)
    }
  }
})

test('branch markers and physical paths agree with five mandatory steps', () => {
  for (const [index, b] of branches.entries()) {
    let i = 120 + index * 5
    assert.deepEqual(coordinates(i), xy(...b.center))
    for (const step of b.steps) {
      assert.equal(nextStop(i, -1), nextStop(i, 1))
      i = nextStop(i, 1)
      assert.deepEqual(coordinates(i), xy(...step))
    }
    assert.equal(i, index ? 104 : 25)
  }
})

test('multiple players remain distinct on all main and recovery cells', () => {
  for (let i = 0; i < 130; i++) {
    for (const positions of [
      [i, i, i, i],
      [i, nextStop(i, 1), nextStop(i, -1), i],
    ]) {
      const list = miniPlayers(positions)
      assert.equal(list.length, 4)
      for (const [index, a] of list.entries()) {
        assert.deepEqual([a.x, a.y], coordinates(positions[index]))
        for (const b of list.slice(0, index)) assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) >= 220)
      }
    }
  }
  assert.equal(miniPlayers([-1, 0, 6, 3]).length, 3)
  assert.equal(new Set([0, 1, 2, 3].map((i) => portrait(i))).size, 4)
  assert.equal(new Set(['walk', 'bike', 'car'].map((mode) => actor(0, 10, 12, mode))).size, 3)
})

test('each building tier has distinct geometry, including demolished lots', () => {
  for (const [type, labels] of Object.entries(tiers)) {
    assert.equal(labels.length, type === '住宅' ? 5 : 3)
    const levels = labels.map((label, i) => structure(type, i + 1, '#138369'))
    for (const svg of levels) {
      assert.doesNotMatch(svg, /undefined|NaN|Infinity/)
      assert.ok(svg.includes('<polygon'))
    }
    assert.equal(new Set(levels).size, labels.length)
    assert.doesNotMatch(parcel(type, 0, '#138369'), /undefined|NaN/)
  }
  for (const p of sites) {
    const svg = lot({ ...p, owner: 0, level: 0, type: '空地', holder: '甲' })
    assert.match(svg, /无主待售/)
    assert.doesNotMatch(svg, /甲 ·|可重建|undefined|NaN/)
  }
})

test('disabled facilities, flag visibility and names containing markup', () => {
  const g = {
    players: [{ name: '甲<&>' }],
    plots: road.map((p) => ({
      owner: p.plot ? 0 : -1,
      building: p.plot ? 'house' : '',
      level: p.plot ? 1 : 0,
    })),
  }
  const c = { sites: road.map((p) => ({ kind: p.plot ? 'small' : 'road' })) }
  updatePlan(g, c)
  for (const hospital of [false, true])
    for (const jail of [false, true]) {
      const svg = graphics({ hospital, jail })
      assert.equal(svg.includes('中心医院'), hospital)
      assert.equal(svg.includes('园区监狱'), jail)
      assert.equal(svg.match(/class="plan-lot"/g).length, 71)
      assert.doesNotMatch(svg, /undefined|NaN|甲<&>/)
      assert.match(svg, /甲&lt;&amp;&gt;/)
    }
  assert.equal(elapsed(72 * 60 * 60 * 1000 + 43000), '3天 00:00:43')
})

test('invite link contains the port and six digits without local-only URLs or session data', () => {
  const local = 'http://127.0.0.1:8765/?token=hidden#join=555555'
  const network = [
    'http://10.8.0.9:8765',
    'http://localhost:8765',
    'http://127.0.0.1:8765',
    'http://10.8.0.9:8765/',
    'http://[::1]:8765',
    'not-a-url',
  ]
  assert.deepEqual(invitationURLs('000987', local, network), ['http://10.8.0.9:8765/#join=000987'])
  assert.deepEqual(invitationURLs('000987', 'http://[::1]:8765', []), [])
  assert.deepEqual(invitationURLs('000987', 'http://192.168.1.2:9000/?token=hide', network), [
    'http://192.168.1.2:9000/#join=000987',
  ])
  assert.deepEqual(invitationURLs('bad', local, network), [])
})

function roomCatalog() {
  return {
    sites: road.map((p, i) => ({ anchor: p.plot?.id ?? i, price: 0, base: 0 })),
    rules: {},
    buildings: [],
    history: [
      [987, 1000],
      [1215, 1200],
      [889, 900],
      [1106, 1100],
    ],
    hotelRates: [0, 68000, 124000, 182000],
    fuelRates: [0, 5000, 7000, 9000],
    rentRates: [0, 100, 180, 270, 400, 580],
    ticketPrice: 10000,
    jackpotBase: 100000,
  }
}

test('server addresses survive room changes and invitation retries', async (t) => {
  const saved = { ...S }
  const location = globalThis.location
  globalThis.location = new URL('http://127.0.0.1:8765/')
  t.after(() => {
    Object.assign(S, saved)
    if (location === undefined) delete globalThis.location
    else globalThis.location = location
  })
  const catalog = roomCatalog()
  const origin = 'http://192.168.25.8:8765'
  const paths = []
  let config, result
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(options.cache, 'no-store')
    if (path === '/api/config') return Response.json({ catalog, links: config })
    paths.push(path)
    return result
  })

  for (const [initial, endpoint] of [
    [null, '/_local/links.js'],
    [[], '/api/links'],
  ]) {
    config = initial
    S.room = null
    paths.length = 0
    await boot(
      () => {},
      () => {},
    )
    S.room = { code: '001234' }
    result = Response.error()
    const pending = refreshInvites()
    assert.match(invitationBlock(S.room), /正在获取/)
    await pending
    assert.match(invitationBlock(S.room), /重新获取地址/)
    assert.deepEqual(roomLinks(), [])

    result = Response.json([origin])
    const retry = refreshInvites()
    S.room = { code: '009876' }
    await retry
    assert.deepEqual(roomLinks(), [origin + '/#join=009876'])
    assert.match(invitationBlock(S.room), /复制链接/)
    assert.doesNotMatch(invitationBlock(S.room), /001234|127\.0\.0\.1/)
    S.room = { code: '012345' }
    result = Response.error()
    await refreshInvites()
    assert.deepEqual(roomLinks(), [origin + '/#join=012345'])
    result = Response.json(['http://10.9.8.7:8765'])
    await refreshInvites()
    assert.deepEqual(roomLinks(), ['http://10.9.8.7:8765/#join=012345'])
    assert.deepEqual(paths, Array(4).fill(endpoint))
    S.room.game = {}
    assert.deepEqual(roomLinks(), [])
  }
})

test('leaving cancels the old watch, a rejected leave resumes it and a new room uses the new link', async (t) => {
  const original = { ...S }
  const location = globalThis.location
  globalThis.location = new URL('http://127.0.0.1:8765/')
  t.after(() => {
    Object.assign(S, original)
    if (location === undefined) delete globalThis.location
    else globalThis.location = location
  })
  const links = ['http://10.0.0.2:8765']
  const watches = []
  const resets = []
  const leaves = []
  const rooms = ['123456', '654321']
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/api/config') return Response.json({ catalog: roomCatalog(), links })
    if (path === '/api/links') return Response.json(links)
    if (path === '/api/create')
      return Response.json({
        code: rooms.shift(),
        token: 'a'.repeat(48),
        version: 1,
        rules: {},
        members: [{ name: '林晓' }],
        you: 0,
      })
    if (path === '/api/watch') {
      watches.push(options.signal)
      return new Promise((_, reject) =>
        options.signal.addEventListener('abort', () => reject(Error('closed')), { once: true }),
      )
    }
    if (path === '/api/action') {
      leaves.push([JSON.parse(options.body).code, watches.at(-1)?.aborted])
      if (leaves.length === 1) return Response.json({ error: '请重试' }, { status: 409 })
      return Response.json({ left: true })
    }
    throw Error('unexpected endpoint ' + path)
  })
  S.room = null
  S.name = '林晓'
  S.report = true
  await boot(
    () => {},
    (reason) => resets.push(reason),
  )
  await openRoom('create')
  assert.equal(await command('leave'), false)
  assert.equal(watches.length, 2)
  assert.equal(watches[1].aborted, false)
  assert.deepEqual(roomLinks(), ['http://10.0.0.2:8765/#join=123456'])
  assert.equal(await command('leave'), true)
  assert.equal(S.room, null)
  await openRoom('create')
  assert.deepEqual(roomLinks(), ['http://10.0.0.2:8765/#join=654321'])
  assert.equal(await command('leave'), true)
  assert.deepEqual(leaves, [
    ['123456', true],
    ['123456', true],
    ['654321', true],
  ])
  assert.equal(watches.length, 3)
  assert.deepEqual(resets, ['', ''])
})

test('camera transforms 130 ground anchors, keeps buildings upright and leaves atlas untouched', () => {
  const reference = xy(8, 15, 38)
  const close = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) < epsilon, a + ' ≠ ' + b)
  const a = viewpoint(4, 0.85)
  for (const c of [viewpoint(-99, 2), viewpoint(), viewpoint(99, 0.01)]) {
    const [m, n, p, q, e, f] = c.relative(a)
    assert.ok(c.turn >= -6 && c.turn <= 21 && c.tilt > 0)
    for (let i = 0; i < 130; i++) {
      const point = coordinates(i),
        [x, y] = a.place(point)
      const [u, v] = c.place(point)
      const [r, s] = c.unplace([u, v])
      close(r, point[0])
      close(s, point[1])
      close(m * x + p * y + e, u)
      close(n * x + q * y + f, v)
      const [roofX, roofY] = c.place(point, 55)
      close(roofX, u)
      close(v - roofY, 55 * c.height)
    }
    withProjection(c, () => {
      const roof = xy(8, 15, 38),
        ground = xy(8, 15)
      close(ground[0], roof[0])
      close(ground[1] - roof[1], 38 * c.height, 0.11)
      const markup = graphics({ hospital: true, jail: true })
      assert.doesNotMatch(markup, /NaN|Infinity|undefined/)
      assert.match(markup, /linearGradient/)
    })
    assert.deepEqual(xy(8, 15, 38), reference)
  }
  assert.throws(() =>
    withProjection(a, () => {
      throw new Error('draw interrupted')
    }),
  )
  assert.deepEqual(xy(8, 15, 38), reference)
})

test('one continuous path on bends, reverse, payday and branch exit', () => {
  const bend = [
    [0, 0],
    [10, 0],
    [10, 10],
  ]
  assert.deepEqual(pathPoint(bend, 0), [0, 0])
  assert.deepEqual(pathPoint(bend, 2), [10, 10])
  const [x, y] = pathPoint(bend, 1)
  assert.ok(x > 9 && x < 10 && y > 0 && y < 1)
  for (const stops of [
    [118, 119, 0, 1],
    [1, 0, 119, 118],
    [123, 124, 25, 26],
    [128, 129, 104, 103],
  ]) {
    const path = stops.map(coordinates)
    let prev = path[0],
      progress = 0
    for (let i = 1; i <= 240; i++) {
      const k = stepProgress(i / 240)
      const curr = pathPoint(path, k * (stops.length - 1))
      assert.ok(k > progress)
      assert.ok(Math.hypot(curr[0] - prev[0], curr[1] - prev[1]) < 2)
      prev = curr
      progress = k
    }
    assert.deepEqual(prev, path.at(-1))
  }
  assert.ok(duration(6, 'bike') < duration(6, 'walk'))
  assert.ok(duration(6, 'car') < duration(6, 'bike'))
  assert.ok(duration(18, 'car') < 2000)
  assert.match(actor(0, 0, 0, 'car'), /class="rim"/)
  assert.match(actor(1, 0, 0, 'bike'), /class="pedal-leg"/)
  assert.match(actor(2, 0, 0, 'walk'), /class="arm"/)
})

test('property quotes use current asking prices, detours have independent directions', () => {
  for (let i = 120; i < 130; i++) {
    const h = mapHint(i, false)
    assert.match(h.name, i < 125 ? /医院/ : /监狱/)
    if (i % 5) assert.ok(h.detail.includes(5 - (i % 5) + ' 步'))
  }
  const cat = {
    sites: [
      { anchor: 0, price: 1000, kind: 'small', name: '样例', street: '甲街', zone: 0 },
      { anchor: 1, price: 1200, kind: 'small', street: '甲街', zone: 0 },
    ],
  }
  const g = {
    hot: 0,
    plots: [
      { owner: -1, rent: 230, asking: 1300 },
      { owner: 0, level: 1 },
    ],
  }
  const hint = mapHint(0, true, g, cat, 0)
  assert.match(hint.detail, /1,300/)
  assert.match(hint.foot, /同街 \+20%/)
  const before = new Map([
    [1, { owner: 0, level: 1 }],
    [2, { owner: 1, level: 2 }],
    [3, { owner: 0, level: 1 }],
  ])
  assert.deepEqual(
    lotChanges(before, [
      { id: 1, owner: 0, level: 2 },
      { id: 2, owner: 1, level: 0 },
      { id: 3, owner: 1, level: 1 },
    ]).map((c) => c.effect),
    ['built', 'damaged', 'transferred'],
  )
})

test('车卡只取决于本次移动和持卡，旧冷却、旧新闻和已用主动卡都不能锁车', (t) => {
  const saved = S.room
  t.after(() => { S.room = saved })
  const g = { phase: 'roll', current: 0, round: 5, city: [{ id: 'walk', round: 4 }], players: [{ rideReady: 7 }], used: true }
  S.room = { game: g, members: [{}, {}], hand: ['bike', 'car', 'reverse'], you: 0 }
  assert.ok(toolReady('bike') && toolReady('car'))
  assert.ok(toolReady('reverse'))
  S.room.hand.shift()
  assert.ok(!toolReady('bike') && toolReady('car'))
  g.phase = 'buy'
  assert.ok(!toolReady('car'))
  g.phase = 'roll'
  g.current = 1
  assert.ok(!toolReady('car'))
})

test('商店会根据规则提供道具，股票明细按成本计盈亏', () => {
  const basic = storeCards({})
  for (const id of ['pit', 'proof', 'lower', 'guard', 'wreck']) assert.ok(!basic.includes(id))
  assert.ok(storeCards({ jail: true }).includes('proof'))
  assert.ok(!storeCards({ jail: true }).includes('pit'))
  assert.ok(basic.includes('steal'))
  assert.ok(basic.includes('bail')) // a hotel does not require hospital or jail
  assert.ok(basic.includes('clean'))
  assert.ok(basic.includes('bodyguard'))
  assert.equal(storeCards({ hospital: true, damage: true }).length, 17)
  assert.deepEqual(position({ shares: [20], basis: [2000] }, 0, 115), {
    shares: 20,
    total: 2300,
    profit: 300,
    average: '100.00',
  })
  assert.equal(position({ shares: [0], basis: [0] }, 0, 115).average, '—')
})

test('consecutive turns accelerate continuously and reversible models face the road', () => {
  for (const t0 of [0, 250, 990, 1760]) {
    let prev = 0
    for (let ms = 0; ms <= 1840; ms += 5) {
      const now = animationTime(ms, 1840, t0)
      assert.ok(now >= prev)
      if (ms <= t0) assert.equal(now, ms / 1840)
      if (ms >= t0 + 200) assert.ok(now >= 1)
      prev = now
    }
  }
  for (const [dx, dy] of [
    [1, 1],
    [-1, -1],
    [0, 10],
    [0, -10],
  ]) {
    const { flip, bearing } = heading(dx, dy, 'car')
    const markup = actor(0, 0, 0, 'car', flip, bearing)
    assert.equal(markup.includes('class="rear"'), dy < 0)
    assert.doesNotMatch(markup, /NaN|Infinity/)
    assert.equal(flip, dx < 0)
  }
})

test('map hints avoid neighbouring avatars and stay on the board', () => {
  const view = { left: 0, top: 0, right: 600, bottom: 450 }
  const tile = { left: 200, top: 175, right: 260, bottom: 210 }
  const actor = { left: 210, top: 100, right: 250, bottom: 155 }
  const size = { width: 160, height: 70 }
  const [x, y] = placeTooltip(tile, size, view, [actor])
  assert.ok(y > tile.bottom && x >= 0 && x + size.width <= view.right)
  const [u, v] = placeTooltip({ left: 580, top: 0, right: 650, bottom: 50 }, size, view, [])
  assert.ok(u >= 0 && v >= 0 && u + size.width <= view.right && v + size.height <= view.bottom)
  assert.ok(u + size.width < 580 || v > 50)
})

test('step choices stop at the first roadblock, even our own, and follow the correct return lane', () => {
  const lots = []
  lots[118] = { owner: 0, meeting: true }
  lots[116] = { owner: 1, meeting: true }
  assert.deepEqual(pathChoices({ pos: 0, detour: 2 }, lots), [
    { arg: 1, pos: 119 },
    { arg: 2, pos: 118 },
  ])
  assert.deepEqual(
    pathChoices({ pos: 123, detour: 1 }, lots, 4).map((c) => c.pos),
    [124, 25, 24, 23],
  )
  assert.deepEqual(
    pathChoices({ pos: 129 }, lots, 2).map((c) => c.pos),
    [104, 105],
  )
  assert.deepEqual(
    pathChoices({ pos: 117 }, lots, 5).map((c) => c.pos),
    [118],
  )
})

test('remodelling on the board only selects eligible opponent lots and preserves each plot anchor', () => {
  const sites = Array.from({ length: 8 }, (_, i) => ({ kind:'large', anchor: i === 1 || i === 3 ? 2 : i }))
  sites[5].kind = 'small'
  const plots = sites.map(() => ({ owner: 1, level: 2, building: 'hotel' }))
  plots[0].owner = 0
  plots[4].building = 'park'
  plots[6].due = 12
  plots[7].owner = -1
  const g = { plots, phase: 'target', current: 0, choice: 'convert' }
  const ids = () => eventLots(g, sites).map((b) => b.pos)
  assert.deepEqual(ids(), [2,4])
  g.choice = 'park'
  assert.deepEqual(ids(), [2,6])
  g.choice = 'jail'
  assert.deepEqual(ids(), [])
  g.choice = 'convert'
  g.phase = 'roll'
  assert.deepEqual(ids(), [])
})

test('targeting separates paid remote upgrades, physical stops and onsite-only purchases', () => {
  const before = { room: S.room, cat: S.cat, aim: S.aim }
  try {
    const plots = Array.from({ length: 120 }, () => ({ owner: -1 }))
    const sites = plots.map((_, i) => ({ anchor: i, kind: 'road' }))
    for (const i of [8, 9, 10]) {
      plots[i] = { owner: 1, level: 1, rent: 1050 }
      sites[i] = { anchor: 9, kind: 'large', price: 3000 }
    }
    const g = {
      plots,
      players: [{ cash: 4400, pos: 2 }, { name: '青禾' }],
      phase: 'roll',
      round: 1,
      rounds: 20,
      current: 0,
    }
    S.cat = {
      sites,
      tools: {
        take: { target: 'landing' },
        build: { target: 'upgrade' },
        pit: { target: 'road' },
        wreck: { target: 'demolish' },
      },
    }
    S.room = { game: g, you: 0, members: [{}, {}], hand: ['build', 'take', 'plan', 'wreck'] }
    S.aim = 'take'
    assert.equal(aimChoices().length, 0)
    g.players[0].cash = 4500
    assert.equal(aimChoices().length, 0)
    assert.equal(aimChoices('build').length, 0)
    assert.ok(!aimResult(8))
    g.phase = 'take'
    g.cost = 4500
    g.serial = 1
    g.last = { who: 0, to: 8, serial: 1 }
    g.players[0].pos = 8
    assert.ok(currentProperty(9) && !currentProperty(1))
    assert.ok(landingCardReady('take') && !landingCardReady('build'))
    assert.equal(aimChoices().length, 0)
    g.phase = 'upgrade'
    assert.ok(!landingCardReady('build') && !landingCardReady('take'))
    sites[3] = { anchor: 3, kind: 'small', price: 1500 }
    plots[3] = { owner: 0, level: 1, upgradeCost: 375 }
    assert.deepEqual(aimChoices('build'), [{ pos: 3, arg: 3 }])
    g.used = true
    assert.ok(!landingCardReady('build'))
    g.used = false
    g.serial = 2
    assert.ok(!currentProperty(9))
    g.phase = 'roll'
    g.players[0].pos = 2
    assert.match(stopText(9), /青禾.*1,050/)
    S.aim = 'plan'
    assert.equal(aimResult(8).arg, 6)
    assert.equal(aimResult(9, true).arg, 6)
    assert.ok(!aimResult(10))
    g.players[0].pos = 6
    assert.equal(aimResult(9, true), null, 'do not infer steps from a building with multiple possible stops')
    assert.equal(aimResult(8).arg, 2)
    assert.equal(aimResult(10).arg, 4)
    g.players[0].pos = 2
    S.aim = 'wreck'
    assert.equal(aimChoices().length, 1)
    assert.equal(aimResult(8), null)
    assert.equal(aimResult(8, true).arg, 9)
    assert.equal(aimResult(10, true).arg, 9)
    g.round = 20
    assert.equal(aimChoices().length, 1)
    g.used = true
    assert.equal(aimChoices('plan').length, 6)
    assert.equal(eligible('upgrade', 9, plots[9], 1, sites[9]), true)
    assert.equal(eligible('upgrade', 9, plots[9], 0, sites[9]), false)
    assert.equal(aimChoices('build').length, 1)
    g.upgradeUsed = true
    assert.equal(aimChoices('build').length, 1)
    assert.equal(aimChoices('wreck').length, 1)
    S.room.hand.push('pit')
    S.aim = 'pit'
    assert.equal(aimResult(8).offset, 6)
    assert.ok(!aimResult(9) && !aimResult(10) && !aimResult(9, true))
  } finally {
    Object.assign(S, before)
  }
})

test('only unclaimed numbers can be picked and historic receipts remain readable', () => {
  assert.deepEqual(ticketPool([1, 2, 2], 5), [3, 4, 5])
  assert.deepEqual(ticketPool([1, 2], 3), [3])
  assert.deepEqual(ticketPool([1, 2, 3], 3), [])
  assert.equal(drawReceipt({}, 0), '')
  const drawResult = { round: 4, winners: 3, pool: 2200, hits: [2, 1, 0, 0] }
  const g = { lastDraw: 2, drawResult }
  assert.match(drawReceipt(g, 0), /02 号.*2 注.*1,466/)
  assert.match(drawReceipt(g, 2), /每注.*733/)
  assert.match(
    drawReceipt({ lastDraw: 4, drawResult: { ...drawResult, winners: 0, hits: [0, 0, 0, 0] } }, 0),
    /滚存/,
  )
  for (const id of storeCards({ hospital: true, damage: true, jail: true })) {
    assert.match(itemSymbol(id), /<svg/)
    assert.ok(itemSummary(id).length > 1)
  }
})

test('walking feet swing along the street with an alternating planted foot', () => {
  const linear = heading(1, 0, 'walk'),
    away = heading(0, -1, 'walk')
  assert.ok(away.bearing < -1 && linear.bearing > 0 && linear.bearing < 0.5)
  for (const bearing of [linear.bearing, away.bearing, -away.bearing]) {
    for (let t = 0; t < Math.PI * 2; t += 0.1) {
      const l = stridePose(bearing, t, true),
        r = stridePose(bearing, t, false)
      assert.equal(Math.min(l.lift, r.lift), 0)
      assert.ok(Math.abs(l.x) < 24 && Math.abs(l.y) < 20)
      assert.doesNotMatch(l.path + l.boot, /NaN|Infinity/)
      assert.equal(stridePose(bearing, t, true, 0).y, -6)
    }
  }
  const walkX = stridePose(linear.bearing, Math.PI / 2, false)
  const walkY = stridePose(away.bearing, Math.PI / 2, false)
  assert.ok(walkX.x > walkY.x && walkY.y < walkX.y)
})

// An unclosed group may pull the rest of a street inside a fountain or
// shop. Each independent sprite must end at exactly its starting depth.
test('SVG fragments are balanced before they are patched into the board', () => {
  const check = (markup) => {
    const stack = []
    for (const m of markup.matchAll(/<(\/?)([\w:-]+)\b[^>]*?(\/?)>/g)) {
      if (m[3]) continue
      if (m[1]) assert.equal(stack.pop(), m[2])
      else stack.push(m[2])
    }
    assert.deepEqual(stack, [])
  }
  for (const [type, levels] of Object.entries(tiers)) {
    levels.forEach((_, i) => check(parcel(type, i + 1, '#138369', type !== '住宅')))
  }
  for (let i = 0; i < 4; i++) {
    check(portrait(i))
    for (const m of ['walk', 'bike', 'car'])
      for (const facing of [-1, -0.25, 0.25, 1]) check(actor(i, 0, 0, m, false, facing))
  }
  check(graphics({ hospital: true, jail: true }))
})

test('changed colours, levels and footprints repaint the exact affected road stops', () => {
  const g = { players: [{ name: '甲' }], plots: road.map(() => ({ owner: -1, level: 0 })) }
  const c = { sites: road.map(() => ({ kind: 'road' })) }
  updatePlan(g, c)
  let d = updatePlan(g, c)
  assert.deepEqual([d.lots.length, d.tiles.size, d.icons], [0, 0, false])
  g.plots[1] = { owner: 0, level: 1, building: 'house' }
  d = updatePlan(g, c)
  assert.deepEqual(
    d.lots.map((p) => p.id),
    [1],
  )
  assert.deepEqual([...d.tiles], [1])
  g.plots[1].level = 2
  assert.deepEqual([...updatePlan(g, c).tiles], [1])
  g.plots[9] = { owner: 0, level: 2, building: 'park' }
  g.plots[24].hazard = 'cash'
  d = updatePlan(g, c)
  assert.deepEqual([...d.tiles], [8, 9, 10, 24])
  assert.deepEqual(d.fresh, [24])
  assert.deepEqual(updatePlan(g, c).fresh, [])
  assert.deepEqual(
    d.lots.map((p) => p.id),
    [9],
  )
  assert.equal(d.icons, true)
  g.plots[9].level = 3
  assert.deepEqual([...updatePlan(g, c).tiles], [8, 9, 10])
  c.sites[11].kind = 'supply'
  g.plots[21].hazard = 'bag'
  d = updatePlan(g, c)
  assert.equal(marks[11], 'supply')
  assert.equal(marks[21], 'gift')
  assert.equal(roadNote('bag', { round: 5, rounds: 20 }), '礼盒 · 随机获得一件道具 · 第 6 期刷新')
  assert.match(roadNote('bag', { round: 6, rounds: 20 }), /11 期刷新/)
  assert.match(roadNote('cash', { round: 3, rounds: 20 }), /红包.*8 万.*4 期刷新/)
  assert.match(roadNote('cash', { round: 4, rounds: 20 }), /7 期刷新/)
  assert.match(roadNote('cash', { round: 19, rounds: 20 }), /最后一批/)
  assert.match(roadNote('bag', { round: 16, rounds: 20 }), /最后一批/)
  g.plots[21].hazard = ''
  g.plots[41].hazard = 'bag'
  d = updatePlan(g, c)
  assert.deepEqual([...d.tiles], [21, 41])
  assert.deepEqual(d.fresh, [41])
  assert.equal(marks[21], undefined)
  assert.equal(marks[41], 'gift')
  assert.equal(marks[11], 'supply')
})

test('personal speed only rescales visual durations', () => {
  for (const mode of ['walk', 'bike', 'car']) {
    const base = duration(5, mode)
    assert.equal(duration(5, mode, 0.75), base / 0.75)
    assert.equal(duration(5, mode, 1.5), base / 1.5)
    for (const value of [-5, 0, Infinity, NaN]) assert.equal(duration(5, mode, value), base)
  }
})

test('a pinch follows the original ground point while the board twists', () => {
  const current = viewpoint(3, 0.81),
    origin = [1232, 745]
  const point = [990, 813],
    pan = [43, -50],
    scale = 0.51
  const start = current.place(point).map((v, i) => pan[i] + (v - origin[i]) * scale)
  for (const angle of [-6, 0, 18])
    for (const k of [0.3, 0.9, 2.3]) {
      const next = viewpoint(angle, 0.72)
      const end = [81, 62]
      const shift = anchoredPan(current, next, scale, k, pan, start, end)
      const screen = next.place(point).map((v, i) => shift[i] + (v - origin[i]) * k)
      assert.ok(screen.every((v, i) => Math.abs(v - end[i]) < 1e-8))
    }
})

test('a step badge clears both neighbouring tiles on a bend', () => {
  for (const yaw of [-6, 2, 21]) {
    const v = viewpoint(yaw, 0.64)
    for (const tile of road.filter((s) => s.corner)) {
      const p = v.place(coordinates(tile.id))
      const prev = v.place(coordinates(nextStop(tile.id, -1))),
        next = v.place(coordinates(nextStop(tile.id, 1)))
      const [x, y] = badgePosition(p, next, prev)
      for (const pt of [p, prev, next]) assert.ok(Math.hypot(x - pt[0], y - pt[1]) >= 43)
    }
  }
})

test('map receipts show the actual finance payment alongside rent and roadblocks', () => {
  const p = { name: '北岸', pos: 1 }
  const m = { path: [0, 1], to: 1, dice: [3, 4], steps: 2, salary: 80000, outcome: '路边红包 +800 · 青禾路租金 -350' }
  assert.match(landingText(p, m, 'small', '青禾路'), /正向经过财务中心 \+8 万.*道具点.*路障.*实走 2 格.*800.*350/)
  assert.equal(
    landingText({ ...p, pos: 0 }, { path: [0], to: 0, steps: -1, salary: 150000 }, 'pay', '财务中心'),
    '停在财务中心 +15 万',
  )
  assert.equal(
    landingText(p, { ...m, steps: 1, path: [1], dice: [], outcome: '北岸 · 领取 4 道具点' }, 'event', '随机'),
    '领取 4 道具点',
  )
})

test('building previews project every tier, without mutating the board or sharing material IDs', () => {
  const base = xy(0, 0)
  for (const [type, labels] of Object.entries(tiers)) {
    for (let i = 1; i <= labels.length; i++) {
      const a = enlarged(type, i, '#138369', viewpoint(-6, 1.06))
      const b = enlarged(type, i, '#138369', viewpoint(21, 0.64))
      assert.notEqual(a, b)
      for (const model of [a, b]) {
        assert.doesNotMatch(model, /NaN|undefined|surface-/)
        assert.ok(model.includes(labels[i - 1]))
        assert.match(model, /id="viewer-/)
        const ids = [...model.matchAll(/ id="([^"]+)"/g)].map((match) => match[1])
        assert.equal(new Set(ids).size, ids.length)
        for (const ref of model.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(ref[1]))
      }
      assert.deepEqual(xy(0, 0), base)
    }
  }
})
test('tier comparisons distinguish nightly rates, rent caps, free lab and gas base', () => {
  const cat = {
    hotelRates: [0, 78000, 86000, 94000],
    fuelRates: [0, 50000, 54000, 58000],
    rentRates: [0, 100, 120, 140, 160, 180],
  }
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((n) => tierRent(cat, '住宅', n, 200000)),
    [20000, 24000, 28000, 32000, 36000],
  )
  assert.equal(tierRent(cat, '住宅', 5, 260000), 46800)
  assert.equal(tierRent(cat, '宾馆', 1, 520000), 78000)
  assert.equal(tierRent(cat, '公园', 2, 520000), 0)
  assert.equal(tierRent(cat, '研究中心', 3, 520000), 0)
  assert.equal(tierRent(cat, '加油站', 3, 520000), 58000)
})

test('all stops survive a perspective round trip at every orbit, pitch and zoom', () => {
  for (const turn of [-180, -151, -92, -35, 0, 11, 80, 149, 179, 990]) {
    for (const pitch of [12, 23, 51, 73, 89.6]) {
      const lens = boardView(turn, pitch)
      for (const id of Array.from({ length: 130 }, (_, i) => i)) {
        const [x, z] = stopXZ(id),
          uv = lens.project(x, z)
        const [u, v] = lens.ground(...uv)
        assert.ok(Math.hypot(u - x, v - z) < 1e-10)
        const [a, b] = fromPlan(coordinates(id))
        assert.ok(Math.hypot(a - x, b - z) < 0.002)
      }
      const n = boardView(turn + 129, 42),
        center = [143, -36],
        offset = [-245, 290]
      const scale = lens.fit(880, 513) * 6
      const after = n.fit(880, 513) * 14
      const [x, z] = lens.ground(
        (center[0] - offset[0]) / (units * scale),
        (center[1] - offset[1]) / (units * scale),
      )
      const target = [-30, 81]
      const [dx, dy] = panAfterOrbit(lens, n, scale, after, offset, center, target)
      const [u, v] = n.project(x, z)
      assert.ok(Math.hypot(u * units * after + dx - target[0], v * units * after + dy - target[1]) < 1e-8)
      for (const hospital of [false, true])
        for (const jail of [false, true]) {
          const ratio = lens.fit(864, 630, { hospital, jail }) * units
          for (const [px, pz] of outline(hospital, jail))
            for (const py of [-0.69, 1.12]) {
              const [u, v] = lens.project(px, pz, py)
              assert.ok(Math.abs(u * ratio) < 432 && Math.abs(v * ratio) < 315)
            }
        }
    }
  }
})

test('all eight large buildings are directly inside the three adjacent stops, including 南园广场', () => {
  const corners = sites.filter((p) => p.big)
  assert.equal(corners.length, 8)
  assert.ok(corners.find((p) => p.name === '南园广场'))
  for (const p of corners) {
    const stops = road.filter((cell) => cell.plot === p)
    assert.deepEqual(
      stops.map((s) => s.id),
      [p.id - 1, p.id, p.id + 1],
    )
    for (const {
      pos: [x, z],
    } of stops)
      assert.ok(Math.abs(Math.max(Math.abs(x - p.x), Math.abs(z - p.y)) - 1.42) < 1e-6, p.name)
  }
})

test('placement offsets wrap, reverse, and stop behind a one-way exit', () => {
  const plots = Array.from({ length: 120 }, () => ({}))
  plots[118].meeting = true
  const all = nearbyRoad({ pos: 0 }, plots)
  assert.deepEqual(
    all.map((s) => s.pos),
    [1, 119, 2, 118, 3, 117, 4, 116, 5, 115, 6, 114],
  )
  assert.ok(all[3].blocked && !all[4].blocked)
  assert.deepEqual(
    nearbyRoad({ pos: 0, detour: 1 }, plots).map((s) => s.pos),
    [119, 1, 118, 2, 117, 3, 116, 4, 115, 5, 114, 6],
  )
  const lane = nearbyRoad({ pos: 122, detour: 1 }, plots, { 123: { hazard: 'pit' } })
  assert.deepEqual(
    lane.map((s) => s.pos),
    [123, 121, 124, 25, 24, 23, 22],
  )
  assert.ok(lane[0].blocked)
  assert.deepEqual(pathChoices({ pos: 122 }, plots, 6, { 123: { meeting: true, meetingBy: 0 } }), [
    { pos: 123, arg: 1 },
  ])
  assert.equal(pathChoices({ pos: 122 }, plots, 6, { 123: { hazard: 'pit', pitBy: 0 } }).length, 6)
})

test('card notices arrive without a roll, ignore history and escape player content', () => {
  const row = { id: 2, who: 0, card: 'pit', text: '<x>放置地雷' }
  const state = { serial: 3, effects: [{ id: 1 }, row] }
  assert.deepEqual(newEffects(state, null), [])
  assert.deepEqual(newEffects(state, state), [])
  assert.deepEqual(newEffects(state, { serial: 3, effects: [{ id: 1 }] }), [row])
  const slip = effectMarkup({ notice: row, actor: '<甲>', title: '地雷', ms: 1700 })
  assert.ok(slip.includes('&lt;甲&gt;') && slip.includes('&lt;x&gt;') && !slip.includes('<甲>'))
})

test('night music continues the same loop at a slower rate even during a quick reversal', () => {
  const first = musicProgress(0.6, 1, 0.84)
  assert.ok(Math.abs(first.rate - 0.92) < 1e-8)
  assert.ok(Math.abs(first.elapsed - 0.576) < 1e-8)
  const second = musicProgress(12, first.rate, 1)
  assert.equal(second.rate, 1)
  assert.ok(Math.abs(second.elapsed - 11.952) < 1e-8)
  assert.ok(Math.abs(musicProgress(10, 0.84, 0.84).elapsed - 8.4) < 1e-8)
})

test('the physical land tiles do not overlap roads or another foundation', () => {
  const footprints = sites.map((p) => ({ x: p.x, z: p.y, d: p.big ? 1.689 : 0.954, id: 'plot ' + p.id }))
  for (const r of road) footprints.push({ x: r.pos[0], z: r.pos[1], d: 0.976, id: 'road ' + r.id })
  for (let k = 0; k < footprints.length; k++) {
    const a = footprints[k]
    for (const b of footprints.slice(k + 1)) {
      const gap = Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) - (a.d + b.d) / 2
      assert.ok(gap >= -0.0001, a.id + ' and ' + b.id + ' overlap by ' + -gap)
    }
  }
})

test('14 distinct solid models stay within their base, with sound vertices and normals', () => {
  const profiles = new Set()
  const mat = new T.MeshBasicMaterial()
  for (const [type, labels] of Object.entries(tiers)) {
    for (let k = 0; k < labels.length; k++) {
      const b = new Batch()
      estate(b, type, k + 1, k % 4)
      const m = b.mesh(mat)
      const g = m.geometry
      const radius = type === '住宅' ? 0.478 : 0.846
      const { min, max } = g.boundingBox
      assert.ok(Math.max(-min.x, -min.z, max.x, max.z) <= radius, type + ' ' + (k + 1))
      assert.ok(max.y > 0.5 && min.y >= -0.01)
      profiles.add(g.attributes.position.count + ':' + max.y.toFixed(3))
      for (const attr of Object.values(g.attributes)) {
        assert.ok(attr.array.every(Number.isFinite))
      }
      for (const key of ['color', 'normal']) {
        const attr = g.attributes[key]
        assert.equal(attr.normalized, true)
        assert.equal(attr.array.BYTES_PER_ELEMENT, 2)
      }
      const normals = g.attributes.normal
      for (let k = 0; k < normals.count; k += 47) {
        const len = new T.Vector3().fromBufferAttribute(normals, k).length()
        assert.ok(Math.abs(1 - len) < 0.0001, 'invalid normal in ' + type)
      }
      assert.equal(g.index.count % 3, 0)
      assert.ok(g.index.array.every((i) => i < g.attributes.position.count))
      g.dispose()
    }
  }
  assert.equal(profiles.size, 17)
  mat.dispose()
})

test('rigged miniatures have stable poses on foot, on pedals and in cars', () => {
  for (const [down, forward] of [
    [0.287, -0.096],
    [0.197, 0.102],
    [0.306, 0],
    [0.12, -0.05],
  ]) {
    const [a, b, c] = strideAngles(down, forward)
    assert.ok(Math.abs(a + b + c) < 1e-10)
    assert.ok(Math.abs(0.161 * (Math.cos(a) + Math.cos(a + b)) - down) < 0.0001)
    assert.ok(Math.abs(-0.161 * (Math.sin(a) + Math.sin(a + b)) - forward) < 0.0001)
  }
  const mat = new T.MeshBasicMaterial(),
    scene = new T.Scene()
  for (let id = 0; id < 4; id++) {
    const person = figurine(scene, mat, id)
    for (const vehicle of ['walk', 'bike', 'car', 'walk']) {
      for (const gesture of [null, 'wave', 'cheer', 'bow']) {
        for (const t of [0, 0.28, 0.75, 1]) {
          person.pose(vehicle, t, gesture ? 0 : 1, gesture, t)
          scene.updateMatrixWorld(true)
          const head = person.head.getWorldPosition(new T.Vector3())
          assert.ok(head.y > 0.47 && head.y < 1.58)
          person.root.traverseVisible((obj) => {
            if (!obj.matrixWorld.elements.every(Number.isFinite)) assert.fail(vehicle + ' ' + gesture)
          })
        }
      }
    }
    disposeGeo(person.root)
  }
  mat.dispose()
})

test('zoomed-in sight lines reveal feet, shoulders and head, then restore exact original materials', () => {
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 30)
  camera.position.set(0, 1, 8)
  camera.lookAt(0, 0.6, 0)
  camera.updateMatrixWorld(true)
  const sight = sightLines(camera),
    scene = new T.Scene()
  const root = new T.Group(),
    head = new T.Group()
  head.position.set(0, 1, 0)
  root.add(head)
  scene.add(root)
  const material = new T.MeshBasicMaterial()
  const obstacle = new T.Mesh(new T.BoxGeometry(0.34, 0.23, 0.15), material)
  obstacle.geometry.computeBoundingBox()
  scene.add(obstacle)
  const frame = { w: 600, h: 600, angle: boardView(0, 16), zoom: 5, ppu: 190 }
  const player = { root, head, ride: 'walk' }
  const sample = (x, y, z, t, animated = false) => {
    obstacle.position.set(x, y, z)
    scene.updateMatrixWorld(true)
    return sight.check([player], [obstacle], frame, t, animated)
  }
  for (const [x, y] of [
    [0, 0.235],
    [0.269, 0.42],
    [0.305, 1],
  ]) {
    sample(x, y, 1, 0)
    assert.ok(sight.hidden(obstacle))
    assert.ok(obstacle.material.transparent && obstacle.material.opacity < 0.2)
    assert.equal(obstacle.children.length, 1)
    assert.ok(obstacle.children[0].material.depthWrite)
    sample(x, y, -1, 200)
    assert.equal(obstacle.material, material)
    assert.equal(obstacle.children.length, 0)
  }
  assert.ok(sample(0, 0.61, 1, 500, true))
  for (let i = 1; i < 11; i++) sample(0, 0.61, 1, 500 + i * 16, true)
  assert.ok(sight.hidden(obstacle))
  for (let i = 1; i < 14; i++) sample(1, 0.61, 1, 700 + i * 16, true)
  assert.equal(obstacle.material, material)
  // Only the corner of the die is behind a roof here. The centre
  // ray, face, legs and hands all miss this narrow obstruction.
  const held = new T.Group()
  held.position.set(0.415, 0.75, 0.36)
  held.scale.setScalar(0.5)
  scene.add(held)
  sample(0.6, 0.57, 1, 1020)
  assert.equal(obstacle.material, material)
  player.grip = [held]
  sample(0.6, 0.57, 1, 1036, true)
  assert.ok(sight.hidden(obstacle))
  assert.ok(obstacle.material.opacity < 0.2)
  player.grip = null
  sample(0.6, 0.57, 1, 1052)
  assert.equal(obstacle.material, material)
  sight.dispose()
  obstacle.geometry.dispose()
  material.dispose()
})

test('pins avoid buildings, other labels, board controls and edges', () => {
  const limits = { w: 240, h: 150 }
  const reserved = [{ x: 10, y: 10, w: 78, h: 56 }]
  const out = freePin(
    [
      [4, 4],
      [39, 27],
      [144, 91],
    ],
    40,
    22,
    limits,
    reserved,
  )
  assert.deepEqual(out, { x: 124, y: 80, w: 40, h: 22 })
  assert.equal(
    freePin(
      [
        [4, 4],
        [39, 27],
        [144, 91],
      ],
      40,
      22,
      limits,
      [...reserved, out],
    ),
    null,
  )
})

test('a lottery order never includes reserved numbers, duplicate numbers or a fourth pick', () => {
  const g = { players: [{ tickets: [1, 2, 99] }, { tickets: [6, 10] }, { tickets: null }] }
  const c = { numbers: 99, ticketLimit: 3 }
  assert.equal(availableNumbers(g, c.numbers).length, 94)
  assert.deepEqual(selection('1,3,4,4,99,100,5,9', g, c), [3, 4, 5])
  assert.deepEqual(updateSelection('ticket', 4, '3,4,5', g, c), [3, 5])
  assert.deepEqual(updateSelection('ticket', 99, '3,4', g, c), [3, 4])
  assert.deepEqual(updateSelection('ticket', 9, '3,4,5', g, c), [3, 4, 5])
  for (let i = 0; i < 100; i++) {
    const picks = updateSelection('randomTicket', 3, '3,4', g, c)
    assert.equal(picks.length, 3)
    assert.deepEqual(selection(picks.join(','), g, c), picks)
  }
  assert.deepEqual(
    [0, 1, 2, 3].map((n) => ticketCost(n, 10000)),
    [0, 10000, 30000, 60000],
  )
  assert.match(
    drawReceipt(
      { lastDraw: 9, rounds: 45, drawResult: { round: 15, pool: 310000, hits: [1, 0, 0, 0], winners: 1 } },
      0,
    ),
    /09 号.*独得.*310,000/,
  )
  assert.match(
    drawReceipt({ lastDraw: 77, rounds: 45, drawResult: { round: 15, hits: [0, 0, 0, 0], winners: 0 } }, 1),
    /滚存.*10 万/,
  )
})
test('a three-stop estate has one entry, cash and equity never double-counted', () => {
  const plot = { owner: 0, level: 3 },
    small = { owner: 0, level: 1 },
    vacant = { owner: 0, level: 0 }
  const p = {
    cash: 475000,
    realty: 660000,
    shares: [10, 20],
    worth: 1169000,
    tickets: [95, 5],
    cards: 3,
    points: 6,
  }
  const g = { players: [p], prices: [1000, 1200], plots: [plot, plot, plot, small, vacant] }
  const summary = holdings(
    g,
    0,
    [1, 1, 1, 3, 4].map((anchor, i) => ({ anchor, kind: i < 3 ? 'large' : 'small' })),
  )
  assert.deepEqual(summary, {
    cash: 475000,
    realty: 660000,
    stocks: 34000,
    worth: 1169000,
    small: 1,
    large: 1,
    tickets: [5, 95],
    items: 3,
    points: 6,
  })
  assert.deepEqual(p.tickets, [95, 5])
  assert.deepEqual(buyingRoom(p, g.prices, 15), { market: 34000, cap: 175350, budget: 141350 })
  assert.equal(buyingRoom({ ...p, worth: 150000 }, g.prices, 15).budget, 0)
  assert.equal(buyingRoom({ ...p, cash: 1 }, g.prices, 15).budget, 1)
})

test('each server result is the single upward face under an overhead camera', () => {
  for (let n = 1; n <= 6; n++) {
    assert.equal(new Set(pipOrder[n]).size, n)
    assert.ok(pipOrder[n].every((j) => j >= 0 && j < 9))
    const a = new T.Vector3(...faceNormals[n - 1]),
      b = new T.Vector3(...faceNormals[6 - n])
    assert.equal(a.dot(b), -1)
    for (let i = -1; i <= 1; i++) {
      const result = landingRotation(n, i * 0.105 - 0.078)
      const normal = a.clone().applyQuaternion(result)
      assert.ok(normal.y > 1 - 1e-9)
      for (let k = 0; k < faceNormals.length; k++)
        if (k !== n - 1) {
          const side = new T.Vector3(...faceNormals[k]).applyQuaternion(result)
          assert.ok(side.y < 1e-9)
        }
    }
  }
})

test('miniature hands maintain a stable reach and the three dice bounce and settle in sequence', () => {
  for (let i = 0; i <= 100; i++) {
    const pose = throwPose(i / 100)
    for (const k of Object.values(pose)) assert.ok(k >= 0 && k <= 1)
    const distance = 0.238 + 0.042 * pose.lift - 0.021 * pose.wind,
      drop = 0.137 - 0.25 * pose.lift + 0.028 * pose.wind
    const [a, b] = holdArm(distance, drop)
    const z = -0.148 * Math.sin(a) - 0.153 * Math.sin(a + b),
      y = 0.148 * Math.cos(a) + 0.153 * Math.cos(a + b)
    const reach = Math.min(0.3009, Math.hypot(distance, drop))
    assert.ok(Math.abs(Math.hypot(z, y) - reach) < 1e-9)
    assert.ok(Math.abs(z * drop - y * distance) < 1e-9)
  }
  for (let index = 0; index < 3; index++) {
    const land = 0.641 + 0.033 * index
    const peaks = [(land + releaseTime) / 2, land + 0.047, land + 0.094 + 0.029].map(
      (t) => throwTiming(t, index).jump,
    )
    assert.ok(peaks[0] > peaks[1] && peaks[1] > peaks[2] && peaks[2] > 0)
    let prev = 0
    for (let i = 0; i <= 1000; i++) {
      const { jump, angle } = throwTiming(i / 1000, index)
      assert.ok(angle >= prev && angle <= 1 && jump >= 0 && jump < 1)
      if (i <= releaseTime * 1000) assert.equal(angle + jump, 0)
      if (i >= 880) {
        assert.equal(angle, 1)
        assert.equal(jump, 0)
      }
      prev = angle
    }
  }
})

test('hotel and fuel wheels land exactly in the centre of every possible server sector', () => {
  for (const sectors of [3, 6]) {
    assert.equal(wheelAngle(0, sectors), 0)
    for (let n = 1; n <= sectors; n++) {
      const rotation = wheelAngle(n, sectors)
      assert.ok(rotation >= 720)
      assert.equal((rotation + ((n - 1) * 360) / sectors) % 360, 0)
    }
  }
})

test('dragging either edge follows the pointer in screen space, even at reverse headings', () => {
  for (const yaw of [0, 11, 90, 162, 179, -126]) {
    const angle = boardView(yaw, 51)
    for (const near of [true, false]) {
      const start = { angle, near }
      const before = angle.project(13.5, 8.99)
      const point = angle.ground(before[0], before[1] + (near ? 5 : -5))
      const delta = (v) => v.project(...point).map((n, i) => n - v.project(13.5, 8.99)[i])
      const [x, y] = delta(angle)
      for (const sign of [-1, 1]) {
        const { turn } = orbitDrag(start, sign * 32, 0, 1000)
        const { pull } = orbitDrag(start, 0, sign * 32, 1000)
        assert.ok(sign * (delta(boardView(turn, 51))[0] - x) > 0)
        assert.ok(sign * (delta(boardView(yaw, 51 - pull * 0.252))[1] - y) > 0)
      }
      assert.ok(orbitDrag(start, 0, near ? -430 : 430, 375).pull > 400)
      assert.equal(orbitDrag(start, 0, near ? -16 : 16, 375).pull, 16)
    }
  }
})
test('server presentation times respect the viewer speed and ignore invalid saves', () => {
  assert.equal(duration(6, 'walk', 0.75, 1500), 2000)
  assert.equal(duration(6, 'walk', 1.5, 1500), 1000)
  for (const value of [0, -7, NaN, 999999]) {
    assert.equal(duration(6, 'walk', 1, value), duration(6, 'walk'))
  }
})

test('local 2x and room bot speeds do not double-accelerate the same move', () => {
  assert.equal(playbackRate(2), 2)
  assert.equal(playbackRate(1, { botSpeed: 75 }), 0.75)
  assert.equal(playbackRate(2, { botSpeed: 200 }), 2)
  assert.equal(playbackRate(0.75, { botSpeed: 200 }), 2)
  assert.equal(duration(6, 'walk', 2, 1500), 750)
})

test('asset detail counts one deed per corner, individual stocks and personal cash flows only', () => {
  const sites = [{ kind: 'small', anchor: 0 }, ...Array(3).fill({ kind: 'large', anchor: 2 })]
  assert.equal(salePrice(180000), 90000)
  assert.equal(salePrice(360000), 180000)
  assert.equal(salePrice(157501), 78750)
  const log = [
    { who: 0, delta: -300 },
    { who: 1, delta: 10 },
    { who: 0, delta: 0 },
    { who: 0, delta: 60 },
  ]
  const g = {
    players: [{ cash: 760, realty: 300, worth: 1280, shares: [0, 2], basis: [0, 214] }],
    plots: [{ owner: 1 }, ...Array(3).fill({ owner: 0, level: 1, value: 300 })],
    prices: [85, 110],
    log,
  }
  const { total, stocks, changes, titles } = assetDetails(g, 0, sites)
  assert.equal(total.cash + total.stocks + total.realty, total.worth)
  assert.deepEqual(
    titles.map((t) => t.pos),
    [2],
  )
  assert.equal(total.large, 1)
  assert.deepEqual(
    stocks.map((s) => [s.i, s.total, s.cost, s.profit]),
    [[1, 220, 214, 6]],
  )
  assert.deepEqual(changes, [log[3], log[0]])
  assert.equal(log[0].delta, -300)
})

test('room details and illustrated inventories are scoped to the selected seat', () => {
  const before = { cat: S.cat, room: S.room, rules: S.rules }
  try {
    S.rules = { hospital: true, jail: true, damage: true }
    const ids = storeCards(S.rules)
    assert.equal(new Set(ids.map(itemSymbol)).size, ids.length)
    for (const id of ids) {
      assert.match(itemSymbol(id), /<svg .*viewBox="0 0 84 72"/)
      assert.doesNotMatch(itemSymbol(id), /undefined|<image/)
    }
    S.cat = {
      tools: Object.fromEntries(
        ids.map((k) => [k, { name: k, help: 'help', target: k === 'guard' ? 'passive' : '' }]),
      ),
      handLimit: 6,
    }
    const players = [
      { name: '我', cash: 600, points: 6 },
      { name: '<林晓>', cash: 800, points: 2 },
      { name: '人机', cash: 900, points: 8 },
    ]
    S.room = {
      host: 0,
      you: 0,
      limit: 3,
      botSpeed: 150,
      code: '001234',
      members: players.map((p, i) => ({ ...p, online: true, bot: i === 2 })),
      hand: ['bike', 'guard'],
      bags: [['bike', 'guard'], ['car', 'car'], []],
      game: { players, phase: 'roll', current: 0, round: 1, rounds: 20 },
    }
    const own = bagPage(0)[1],
      other = bagPage(1)[1],
      bot = bagPage(2)[1]
    assert.match(own, /data-a="tool:bike"/)
    assert.match(own, /data-a="tool:guard"/)
    assert.match(own, /自动生效/)
    assert.doesNotMatch(own, /data-a="tool:car"/)
    assert.match(other, /data-a="inspectItem:1:car"/)
    assert.match(other, /×2/)
    assert.match(bot, /暂时没有道具/)
    for (const text of [other, bot, inspectItem(1, 'car')[1]]) {
      assert.doesNotMatch(text, /data-a="(?:tool:|use:|discard|store|aim:)|<林晓>/)
    }
    const hostView = roomPage()[1]
    assert.match(hostView, /data-a="botSpeed:150" aria-pressed="true"/)
    assert.match(hostView, /data-a="hand:2"/)
    S.room.you = 1
    const guest = roomPage()[1]
    assert.doesNotMatch(guest, /data-a="pause"|<林晓>/)
    assert.equal((guest.match(/data-a="botSpeed:\d+" aria-pressed="\w+" disabled/g) || []).length, 4)
    S.room.game.phase = 'done'
    assert.doesNotMatch(roomPage()[1], /botSpeed:/)
  } finally {
    Object.assign(S, before)
  }
})

test('night accents only illuminate selected surfaces and use unique streetlight sites', () => {
  assert.equal(new Set(lampSites.map((p) => p.join())).size, 20)
  const studs = curbLights(road)
  assert.ok(studs.length > 30)
  assert.equal(new Set(studs.map((p) => p.join())).size, studs.length)
  for (const [x, z] of studs) {
    const offset = Math.min(...road.map(({ pos }) => Math.hypot(pos[0] - x, pos[1] - z)))
    assert.ok(offset > 0.44 && offset < 0.47)
  }
  const solid = new Batch()
  solid.box(0, 0, 0, 1, 1, 1, '#aaaaaa')
  const mat = new T.MeshStandardMaterial()
  const day = solid.mesh(mat)
  assert.equal(day.geometry.getAttribute('uv'), undefined)
  const offset = solid.pos.length / 3
  solid.lit(3, () => solid.box(0, 1, 0, 1, 1, 1, '#fff9cf'))
  const lit = solid.mesh(mat)
  const uv = lit.geometry.getAttribute('uv')
  assert.equal(uv.count, solid.pos.length / 3)
  assert.equal(uv.getX(offset - 1), 0)
  assert.ok(uv.getX(offset) > 0.75)
  day.geometry.dispose()
  lit.geometry.dispose()
  mat.dispose()
})

test('desktop updates require an available local release and a separate confirmation', () => {
  const before = { version: S.version, localUpdates: S.localUpdates, update: S.update }
  try {
    S.version = 'v1.0.0'
    S.localUpdates = false
    S.update = { phase: 'available', latest: 'v1.1.0', token: 'host-only', auto: true, canInstall: true }
    assert.doesNotMatch(updatesPage(true)[1], /checkUpdates|installUpdate|updateAuto|host-only/)
    S.localUpdates = true
    assert.doesNotMatch(updatesPage(true)[1], /installUpdate|已验证发布签名/)
    assert.match(updatesPage()[1], /更新信息不完整/)
    S.update.sha256 = 'abcd'.repeat(16)
    assert.match(updatesPage()[1], /已验证发布签名/)
    assert.match(updatesPage()[1], /updates:confirm/)
    assert.doesNotMatch(updatesPage()[1], /installUpdate|host-only/)
    assert.match(updatesPage(true)[1], /installUpdate/)
    assert.match(updatesPage(true)[1], /\.bak/)
    assert.match(updatesPage(true)[1], /abcdabcdabcd…/)
    S.update.phase = 'downloading'
    S.update.percent = 23
    assert.match(updatesPage()[1], /23%/)
    assert.match(updatesPage()[1], /cancelUpdate/)
    assert.doesNotMatch(updatesPage(true)[1], /installUpdate/)
    S.update.phase = 'restarting'
    assert.doesNotMatch(updatesPage()[1], /installUpdate|cancelUpdate/)
    S.update.phase = 'error'
    S.update.message = '<失败>'
    assert.match(updatesPage()[1], /&lt;失败&gt;/)
    assert.doesNotMatch(updatesPage()[1], /<失败>/)
    S.update.phase = 'current'
    assert.doesNotMatch(updatesPage(true)[1], /installUpdate|updates:confirm/)
  } finally {
    Object.assign(S, before)
  }
})

import { nextStation, ticketStatus, lotteryWindow } from './web/lottery.js'
import { sinceLastTurn, premiums, shortResult, recapWindow } from './web/activity.js'
import { markerLabel, landingIncome, fitBubble } from './web/markers.js'

test('手机底部通知不能把到账明细和房产定位标记挤出棋盘', () => {
  const notice = { width: 370, left: 10, right: 380, top: 525, bottom: 599 }
  const mobile = top => fitBubble(165, top, 122, 88, 390, 662, 165, notice)
  assert.deepEqual(mobile(250), [165, 250])
  assert.deepEqual(mobile(600), [165, 519])
  const toolbar = { width: 186, left: 10, right: 196, top: 8, bottom: 130 }
  assert.deepEqual(fitBubble(112, 100, 100, 66, 390, 662, 112, toolbar), [112, 202])
  assert.deepEqual(fitBubble(220, 100, 100, 66, 960, 662, 220, toolbar), [302, 100])
})

test('同次移动按来源列出每笔进账，不会把买房后的净额当作补贴', () => {
  const r = { kind: 'move', who: 0, cash: [270000, 0], notes: [
    { who: 0, source: 'salary', delta: 160000 },
    { who: 0, source: 'packet', delta: 80000 },
    { who: 1, source: 'inspection', delta: 30000 },
    { who: 0, source: 'inspection', delta: 30000 },
  ] }
  assert.equal(markerLabel({ players: [] }, r), '财务中心 +160,000 · 红包 +80,000 · 巡视补贴 +30,000')
  r.kind = 'buy'
  r.paid = 300000
  r.cash[0] -= r.paid
  assert.match(markerLabel({ players: [] }, r), /−300,000/)
  assert.match(landingIncome(r), /财务中心 \+160,000/)
  assert.equal(landingIncome({}), '')
  assert.equal(landingIncome({ who: 0, notes: [{ who: 0, source: '__proto__', delta: 1 }] }), '')
})
import { musicProgress, readMix, actionEffect } from './web/sound.js'
import { effects, lines } from './web/sound-cues.js'
import { readFileSync } from 'node:fs'

function ticketFixture() {
  const cat = { ...roomCatalog(), numbers: 99, ticketLimit: 3, drawInterval: 15, districts: ['文创园'] }
  for (const i of [18, 53, 68, 85, 115])
    Object.assign(cat.sites[i], { name: '彩票站', kind: 'lottery', zone: 0 })
  const g = {
    players: [
      { pos: 14, cash: 100000, name: '小明', tickets: [11, 28] },
      { name: '乙', tickets: [12] },
    ],
    plots: cat.sites.map(() => ({ owner: -1 })),
    rules: { lottery: true },
    round: 15,
    rounds: 20,
    phase: 'roll',
    current: 0,
  }
  return { g, cat }
}

test('补贴只在整十期发放，最后一期也照常发放，结局后不再预告', () => {
  const rules = { mayorInterval: 10, mayorCash: 300000, mayorPoints: 3 }
  const g = { phase: 'roll', round: 4, rounds: 20 }
  assert.equal(budgetHint(g, rules), '第 10 期末 · 经营补贴 +300,000、道具点 +3')
  g.round = 10
  assert.match(budgetHint(g, rules), /第 10 期末/)
  g.round = 11
  assert.match(budgetHint(g, rules), /第 20 期末/)
  g.round = 20
  assert.match(budgetHint(g, rules), /第 20 期末/)
  g.round = g.rounds = 25
  assert.match(budgetHint(g, rules), /本局后续没有/)
  g.phase = 'done'
  assert.equal(budgetHint(g, rules), '')
})

test('lottery directions include detours and all roadblocks on a three-cell parcel', () => {
  const { g, cat } = ticketFixture()
  assert.deepEqual(nextStation(g, 0, cat.sites).route, [15, 16, 17, 18])
  g.players[0].pos = 120
  g.players[0].detour = 1
  const returning = nextStation(g, 0, cat.sites)
  assert.deepEqual(returning.route.slice(0, 6), [121, 122, 123, 124, 25, 24])
  assert.equal(returning.pos, 18)
  g.players[0].pos = 12
  g.plots[9] = { owner: 1, meeting: true }
  const behind = nextStation(g, 0, cat.sites)
  assert.deepEqual(behind.block, { pos: 9, steps: 3 })
  assert.equal(behind.pos, 115)
  g.plots[9].owner = 0
  assert.deepEqual(nextStation(g, 0, cat.sites).block, { pos: 9, steps: 3 })
  g.round = 16
  assert.equal(ticketStatus(g, 0, cat).closed, true)
  assert.equal(ticketStatus(g, 0, cat).station, null)
  g.rounds = 30
  assert.equal(ticketStatus(g, 0, cat).next, 30)
})

test('offsite tickets keep the player’s receipt and only offer legal moves', (t) => {
  const saved = { ...S }
  t.after(() => Object.assign(S, saved))
  const { g, cat } = ticketFixture()
  S.cat = cat
  S.rules = g.rules
  S.room = { game: g, members: [{}, {}], hand: ['plan'], you: 0 }
  let html = lotteryWindow('22')[1]
  assert.match(html, /下一站还有 <b>4/)
  assert.match(html, /step:4/)
  assert.match(html, /我的票根 · 2 注/)
  assert.doesNotMatch(html, /buyTicket|lotto-ball|机选/)
  g.plots[15] = { meeting: true, owner: 1, meetingBy: 0 }
  assert.doesNotMatch(lotteryWindow()[1], /step:4|路障|route-block/)
  assert.equal(ticketStatus(g, 0, cat).label, '下一站 4 格')
  g.players[0].pos = 5
  assert.doesNotMatch(lotteryWindow()[1], /路障|route-block/)
  assert.match(lotteryWindow()[1], /下一站还有 <b>13/)
  g.players[0].pos = 14
  g.plots[15].meeting = false
  g.plots[18] = { meeting: true, meetingBy: 1 }
  assert.match(lotteryWindow()[1], /step:4/)
  g.plots[18] = { hazard: 'pit' }
  assert.doesNotMatch(lotteryWindow()[1], /step:4/)
  assert.doesNotMatch(lotteryWindow()[1], /地雷|route-block/)
  S.room.hand.push('proof')
  g.used = true
  assert.match(lotteryWindow()[1], /step:4/)
  g.phase = 'lottery'
  g.players[0].pos = 18
  html = lotteryWindow('12,33,45')[1]
  assert.match(html, /已选 33、45/)
  assert.match(html, /确认购买 · ¥ 30,000/)
  assert.equal((html.match(/class="lotto-ball[ "]/g) || []).length, 99)
  assert.match(html, /data-a="ticket:12"[^>]*disabled/)
  g.players[0].cash = 500
  assert.match(lotteryWindow('13')[1], /data-a="buyTicket" disabled/)
})

test('the player recap spans a reshuffled first seat, keeps extras separate and escapes names', (t) => {
  const saved = { ...S }
  t.after(() => Object.assign(S, saved))
  const { g, cat } = ticketFixture()
  S.cat = cat
  S.room = { game: g, members: [{}, {}, {}, {}], you: 0 }
  g.players = [{ name: '我' }, { name: '<乙>' }, { name: '丙' }, { name: '丁' }]
  const move = (who, id) => ({
    id,
    round: id < 5 ? 1 : 2,
    turn: true,
    who,
    pos: 18,
    kind: 'move',
    text: '到达',
    other: -1,
    steps: 2,
    cash: [0, 0, 0, 0],
  })
  const own = { ...move(0, 1), after: [{ who: 0, delta: -80000, text: '后续房费' }], cash: [-10000, 0, 0, 0] }
  g.activity = [own, ...[1, 2, 3, 3, 1, 2].map((who, i) => move(who, i + 2))]
  Object.assign(g.activity[1], {
    kind: 'rent',
    other: 0,
    paid: 96000,
    cash: [96000, -96000, 0, 0],
    street: 20,
    hot: true,
    park: 10,
  })
  const row = g.activity[1]
  assert.equal(sinceLastTurn(g, 0).moves, 6)
  assert.equal(sinceLastTurn(g, 0).delta, 16000)
  assert.deepEqual(
    sinceLastTurn(g, 0).impacts.map((r) => r.id),
    [2, 1],
  )
  assert.equal(premiums(row).length, 3)
  assert.equal(premiums({ ...row, cityRent: 8000 }).at(-1), '巷口灯会 +8,000')
  assert.match(markerLabel(g, row), /−96,000 → 我  \+96,000/)
  assert.match(shortResult(g, row, 0, cat.sites), /付给你租金 96,000/)
  const book = recapWindow(g, 0)[1]
  assert.doesNotMatch(book, /<乙>/)
  assert.match(book, /&lt;乙&gt;/)
  assert.match(book, /同街 \+20%/)
  g.activity.push(move(0, 8))
  assert.equal(sinceLastTurn(g, 0).moves, 0)
  assert.equal(sinceLastTurn(g, 0).delta, 0)
  Object.assign(g.activity.at(-1), { kind: 'buy', cash: [-140000, 0, 0, 0], paid: 140000 })
  const ownSummary = recapWindow(g, 0)[1].split('</section>')[0]
  assert.match(ownSummary, /本次买地/)
  assert.match(ownSummary, /-140,000/)
  assert.doesNotMatch(ownSummary, /0 次移动/)
})

test('bail prompt shows the real bill, shortage and role-specific reaction', () => {
  const old = S.room
  try {
    const game = {
      current: 0, phase: 'bail', players: [{ cash: 50000 }],
      bail: { kind: 'hospital', days: 3, fee: 50000, rent: 0, passes: 0, total: 50000 },
    }
    S.room = { you: 0, members: [{}], game }
    let [title, content] = bailWindow()
    assert.equal(title, '保释卡可用')
    assert.match(content, /已转移至中心医院/)
    assert.match(content, /保释 · 支付 ¥ 50,000/)
    assert.match(content, /留卡 · 停 3 天/)
    assert.doesNotMatch(content, /disabled|房费/)
    game.bail.kind = 'jail'
    game.bail.atStart = true
    assert.match(bailWindow()[1], /园区监狱.*本回合可掷骰/)
    game.bail = { ...game.bail, kind: 'hotel', atStart: false, passes: 1, rent: 60000, total: 110000 }
    game.visit = { waived: true }
    content = bailWindow()[1]
    assert.match(content, /入住房费.*已用免租卡抵扣/)
    assert.match(content, /剩余 2 天房费（免租卡抵 1 天）/)
    assert.match(content, /现金还差 ¥ 60,000/)
    assert.match(content, /data-a="bailUse"[^>]*disabled/)
    assert.doesNotMatch(content, /data-a="bailKeep"[^>]*disabled/)
    assert.equal(actionEffect({kind: 'bail'}), 'pass')
    assert.ok(readFileSync(new URL('./web/audio/voice-bail.mp3', import.meta.url)).length > 10000)
    for (let who = 0; who < 4; who++) {
      const [clip] = reactionChoices(who, 'bail')
      assert.equal(clip.file, 'voice-bail')
      assert.ok(clip.range[0] >= who * 2.45 && clip.range[0] + clip.range[1] <= (who + 1) * 2.45)
      assert.match(clip.range[2], /好险|保释成功/)
      assert.deepEqual(resultVoices({ kind: 'bail', who }), [[who, 'bail']])
    }
  } finally {
    S.room = old
  }
})

test('offline sound defaults to on, respects explicit mute and silent channels, clamps bad preferences and has complete cue sheets', () => {
  assert.deepEqual(readMix((key, fallback) => fallback), { enabled: true, music: 26, effect: 55, voice: 72 })
  assert.deepEqual(readMix((key) => ({ sound: '0', 'volume.effect': '0' })[key]),
    { enabled: false, music: 26, effect: 0, voice: 72 })
  assert.deepEqual(readMix((key) => ({ 'volume.music': '0', 'volume.voice': '0' })[key]),
    { enabled: true, music: 0, effect: 55, voice: 0 })
  assert.deepEqual(
    readMix(
      (key) => ({ sound: '1', 'volume.music': 'NaN', 'volume.effect': '220', 'volume.voice': '-1' })[key],
    ),
    { enabled: true, music: 26, effect: 100, voice: 0 },
  )
  assert.equal(actionEffect({ kind: 'card', card: 'reverse' }), 'reverse')
  assert.equal(actionEffect({ kind: 'card', card: 'lower' }), 'damage')
  assert.equal(actionEffect({ kind: 'event' }), undefined)
  assert.equal(lines.length, 4)
  for (const row of lines) {
    assert.equal(row.length, 12)
    assert.ok(row.every(([, , line]) => line.length > 1))
  }
  for (const clips of [Object.values(effects), ...lines]) {
    let stop = 0
    for (const [start, duration] of clips) {
      assert.ok(start > stop && duration > 0 && duration < 3)
      stop = start + duration
    }
  }
  for (const file of ['effects', 'tea', 'voice-0', 'voice-1', 'voice-2', 'voice-3']) {
    const clip = readFileSync(new URL('./web/audio/' + file + '.mp3', import.meta.url))
    assert.ok(clip.length > 10000)
    assert.equal(clip.subarray(0, 3).toString(), 'ID3')
  }
})

import {
  cityArt,
  cityMarkup,
  freshIssues,
  highlights,
  issueArchive,
  issueLink,
  monthMarkup,
} from './web/newspaper.js'
import { drawLine, drawMarkup, freshDraws, freshStays, stayMarkup } from './web/bulletins.js'
import { sections as manualSections, paragraphs, parkExample } from './web/manual.js'
import { reactionChoices, nextReaction } from './web/sound.js'
import { extras as voiceExtras } from './web/reactions.js'

test('月报按期末资产排名，每月净赚单独评比，并列不漏人，回看能对账', () => {
  const players = [{ name: '甲' }, { name: '乙' }, { name: '<丙>' }, { name: '丁' }]
  const rows = [1, 2, 0, 3].map((who, i) => ({
    who,
    worth: 1600000 - i * 100000,
    profit: [-60000, 90000, 90000, -23000][i],
    cash: 630000,
    delta: -170000,
    rent: 20400,
    small: i,
    large: 1,
  }))
  const month = { from: 31, round: 60, serial: 237, rows }
  const { first, last, most, least } = highlights(month)
  assert.equal(first.who, 1)
  assert.equal(last.who, 3)
  assert.deepEqual(
    most.map((r) => r.who),
    [2, 0],
  )
  assert.equal(least[0].who, 1)
  const card = monthMarkup({ month, players, ms: 7200 })
  assert.match(card, /第 31 – 60 期/)
  assert.match(card, /&lt;丙&gt;、甲/)
  assert.doesNotMatch(card, /末位鼓励金/)
  const awarded = monthMarkup({
    month: { ...month, rows: rows.map((r, i) => (i === 3 ? { ...r, bonus: 50000 } : r)) },
    players,
    ms: 7200,
  })
  assert.match(awarded, /month-piece cheer" data-seat="1"/)
  assert.match(awarded, /month-piece sad" data-seat="3"/)
  assert.match(awarded, /末位鼓励金.*丁 \+50,000/)
  assert.match(card, /全员道具点 \+3/)
  assert.match(card, /data-a="closeMonth"/)
  assert.doesNotMatch(card, /<丙>|undefined|NaN|class="month-balances"/)
  const archive = monthMarkup({ month: { ...month, partial: true }, players })
  assert.match(archive, /从存档恢复时开始统计/)
  assert.match(archive, /800,000 → 630,000/)
  assert.match(archive, /1,660,000 → 1,600,000/)
  assert.doesNotMatch(archive, /closeMonth|story-clock/)
  const tied = monthMarkup({ month: { ...month, rows: rows.map((r) => ({ ...r, profit: 0 })) }, players })
  assert.match(tied, /全员并列/)
  assert.doesNotMatch(tied, /净赚最多|净赚最少/)
  const game = { round: 61, rounds: 120, serial: 240, players, months: [month], rules: { cityNews: true } }
  assert.match(issueLink(game), /新闻 63 期 · 月报 90 期/)
  assert.match(issueLink({ ...game, round: 63 }), /新闻 本期末/)
  assert.match(issueLink({ ...game, round: 120 }), /月报 本期末/)
  assert.doesNotMatch(issueLink({ ...game, rules: { cityNews: false } }), /新闻/)
  const old = { room: S.room, cat: S.cat }
  try {
    S.room = { game }
    S.cat = { cityBook: [] }
    assert.match(issueArchive()[1], /data-month="60"/)
    game.rules.cityNews = false
    game.months = []
    assert.match(issueArchive()[1], /每满 30 期/)
  } finally {
    Object.assign(S, old)
  }
})

test('本地收起月报不截断摇号，不影响其他客户端，结算只接续一次', () => {
  const make = () => {
    let shown
    const tasks = new Map()
    const clock = {
      setTimeout(fn, ms) {
        tasks.set(ms, fn)
        return ms
      },
      clearTimeout(k) {
        tasks.delete(k)
      },
    }
    const queue = makeEventQueue(
      (item) => {
        shown = item
      },
      () => {
        shown = undefined
      },
      clock,
    )
    const sequence = [
      { draw: { round: 30 }, ms: 4200 },
      { month: { round: 30 }, ms: 7200 },
    ]
    queue.enqueue(sequence)
    let count = 0
    queue.after(() => {
      count++
    })
    return {
      queue,
      advance(ms) {
        const fn = tasks.get(ms)
        tasks.delete(ms)
        fn()
      },
      tasks,
      current: () => shown,
      count: () => count,
    }
  }
  const host = make(),
    peer = make()
  host.queue.closeMonth()
  assert.ok(host.current().draw)
  for (const ui of [host, peer]) {
    ui.advance(4200)
    assert.ok(ui.queue.busy() && ui.current().month)
  }
  host.queue.closeMonth()
  host.queue.closeMonth()
  assert.equal(host.count(), 1)
  assert.equal(host.tasks.size, 0)
  assert.equal(peer.count(), 0)
  peer.advance(7200)
  assert.equal(peer.count(), 1)
  assert.equal(peer.queue.busy(), false)
})

test('新闻图集逐格取图，快讯、月报只显示新记录，旧房间和恢复连接不重播', () => {
  const cityBook = Array.from({ length: 12 }, (_, art) => ({
    art,
    id: 'n' + art,
    title: '<公告>',
    lead: '正文',
    good: art < 8,
  }))
  assert.equal(new Set(cityBook.map(cityArt)).size, 12)
  assert.match(cityArt(cityBook[0]), /--cx:0%;--cy:0%/)
  assert.match(cityArt(cityBook[11]), /--cx:100%;--cy:100%/)
  const first = { id: 'n3', serial: 10, round: 12, result: '<测试>' }
  const cat = { cityBook, showTimes: { city: 4000, month: 7200 }, mayorPoints: 3 }
  const g = { serial: 98, players: [], months: [{ round: 30 }], city: [first] }
  for (const p of [undefined, { serial: 100 }, { phase: 'done' }, g]) {
    assert.deepEqual(freshIssues(g, p, cat), [])
  }
  const all = freshIssues(g, { serial: 1 }, cat)
  assert.deepEqual(
    all.map((i) => i.ms),
    [4000, 7200],
  )
  assert.match(cityMarkup(all[0]), /&lt;测试&gt;/)
  assert.doesNotMatch(cityMarkup(all[0]), /<公告>|<测试>/)
  assert.equal(freshIssues(g, { serial: 89, city: [first] }, cat).length, 1)
  assert.equal(freshIssues(g, g, cat).length, 0)
})

test('01–99 逐号核对滚轮落点、独占奖金、滚存和最终期', () => {
  const players = [{ name: '林晓' }, { name: '<同事>' }]
  const d = {
    round: 30,
    serial: 104,
    guarantee: 200000,
    stakes: 110000,
    pool: 310000,
    hits: [0, 0],
    number: 7,
  }
  for (let n = 1; n <= 99; n++) {
    const html = drawMarkup({ draw: { ...d, number: n }, players, rounds: 150, ms: 4200 })
    const digits = Array.from(html.matchAll(/--land:-(\d+)em">(.+?)<\/b>/g), ([, land, strip]) => {
      const values = Array.from(strip.matchAll(/<i>(\d)<\/i>/g), (v) => v[1])
      assert.equal(values.length, Number(land) + 1)
      return values[Number(land)]
    })
    assert.equal(digits.join(''), String(n).padStart(2, '0'))
    assert.match(html, /410,000/)
    assert.match(html, /号码和票款保留/)
  }
  const g = { serial: 104, round: 31, rounds: 120, players, draws: [{ ...d, round: 15 }, d] }
  assert.deepEqual(freshDraws(g, { serial: 101, drawResult: { round: 15 } }), [d])
  assert.deepEqual(freshDraws(g, null), [])
  assert.deepEqual(freshDraws(g, g), [])
  assert.match(drawLine({ ...g, rounds: 40 }, d), /本局开奖结束/)
  assert.match(drawLine({ ...g, round: 30, phase: 'done' }, d), /本局开奖结束/)
  const winner = drawMarkup({ draw: { ...d, hits: [0, 1], winners: 1 }, players, rounds: 150, ms: 4200 })
  assert.match(winner, /&lt;同事&gt; 独得/)
  assert.doesNotMatch(winner, /下期奖池|<同事>/)
})

test('宾馆分开显示转盘与每次停留，拆除和公园分成提示使用实际数字', () => {
  const players = [{ name: '甲' }, { name: '乙' }]
  const first = { serial: 55, id: 70, round: 22, who: 1, kind: 'hotel', pos: 9, stayDays: 2, paid: 68000 }
  const g = { serial: 55, players, activity: [first] }
  const old = { serial: 54, activity: [{ id: 69 }] }
  assert.deepEqual(freshStays(g, old, 1), [])
  assert.equal(freshStays(g, old, 0)[0].days, 2)
  const latest = {
    ...g,
    activity: [
      first,
      { id: 71, serial: 56, staySteps: [{ who: 1, days: 2, day: 1, round: 23, anchor: 9, paid: 68000 }] },
    ],
  }
  const [s] = freshStays(latest, g, 1)
  const render = (stay) => stayMarkup({ stay, place: '青禾', actor: '乙', ms: 2600 })
  assert.match(render(s), /停留 1\/2 天 · 跳过行动/)
  assert.match(render({ ...s, day: 2 }), /下次可正常行动/)
  assert.match(render({ ...s, early: true }), /提前退房/)
  assert.match(markerLabel(g, { kind: 'buy', building: 'hotel', paid: 520000 }), /新建宾馆/)
  assert.match(markerLabel(g, { kind: 'upgrade', building: 'hotel', level: 1 }), /新建宾馆 1 级/)
  assert.match(
    markerLabel(g, { kind: 'rent', paid: 65000, parkShares: [{ amount: 1500 }] }),
    /房东 \+63,500 · 公园分成 \+1,500/,
  )
})

test('说明书共用离线文字，公园每级加租，分成封顶，渲染不解析原始 HTML', () => {
  const md = readFileSync(new URL('./web/manual.md', import.meta.url), 'utf8')
  const chapters = manualSections(md)
  assert.equal(chapters.length, 13)
  assert.match(chapters.find((c) => c.id === 'errors').body, /DT-G602/)
  assert.ok(chapters.find((c) => c.id === 'garden' && c.title === '公园'))
  assert.match(chapters.find((c) => c.id === 'issues').body, /30、60、90、120、150/)
  assert.match(chapters.find((c) => c.id === 'issues').body, /末位鼓励金.*5 万/)
  assert.match(chapters.find((c) => c.id === 'lab').body, /三级产 3 点/)
  assert.match(paragraphs(chapters.find((c) => c.id === 'garden').body), /<table>/)
  assert.doesNotMatch(paragraphs('**<script>**\n\n<img src=x>'), /<script>|<img/)
  assert.deepEqual(parkExample(43200, 2), [56160, 54864, 1296])
  assert.deepEqual(parkExample(68000, 3), [98600, 96600, 2000])
  for (const level of [1, 2, 3]) {
    const [paid, landlord, owner] = parkExample(57600, level)
    assert.equal(paid, 57600 + 8640 * level)
    assert.equal(landlord + owner, paid)
    assert.ok(owner <= 2000)
  }
})

test('四个角色各场景独立轮换，补充语音不串角色、片段不重叠', () => {
  const kinds = 'stay leave buy upgrade collect pay street card ticket win good bad gas'.split(' ')
  for (const [who, more] of voiceExtras.entries()) {
    let lastEnd = 0
    for (const [start, duration, text] of Object.values(more)) {
      assert.ok(start >= lastEnd && duration > 0 && text.length > 1)
      lastEnd = start + duration
    }
    if (lastEnd) {
      const clip = readFileSync(new URL('./web/audio/voice-more-' + who + '.mp3', import.meta.url))
      assert.ok(clip.length > 10000)
      assert.equal(clip.subarray(0, 3).toString(), 'ID3')
    }
    for (const kind of kinds) {
      const choices = reactionChoices(who, kind)
      assert.ok(choices.length >= 2)
      assert.ok(choices.every((c) => c.file.endsWith('-' + who)))
      assert.equal(new Set(choices.map((c) => c.range[2])).size, choices.length)
      const take = nextReaction(who, kind)
      assert.notEqual(take.range, nextReaction(who, kind).range)
    }
  }
  assert.deepEqual(reactionChoices(8, 'stay'), [])
})

test('one-use road markers clear on the exact square and reveal its original service icon', () => {
  const g = { players: [{ name: '甲' }], plots: road.map(() => ({ owner: -1, level: 0 })) }
  const c = { sites: road.map(() => ({ kind: 'road' })) }
  c.sites[18].kind = 'lottery'
  updatePlan(g, c)
  for (const obstacle of [{ meeting: true }, { hazard: 'pit' }]) {
    g.returnRoad = { 123: obstacle, 129: obstacle }
    for (const pos of [8, 9, 10, 18]) Object.assign(g.plots[pos], obstacle)
    updatePlan(g, c)
    for (const pos of [9, 8, 10, 18, 123, 129]) {
      assert.equal(marks[pos], obstacle.meeting ? 'meeting' : 'pit')
      if (pos < 120) g.plots[pos] = { owner: -1, level: 0 }
      else delete g.returnRoad[pos]
      const d = updatePlan(g, c)
      assert.deepEqual([...d.tiles], [pos])
      assert.equal(d.icons, true)
      assert.equal(marks[pos], pos === 18 ? 'lottery' : undefined)
      assert.equal(updatePlan(g, c).tiles.size, 0)
    }
  }
})

import { gardenFloor, gardenPieces } from './web/diorama.js'
import { districtBrief, duePeriod } from './web/newspaper.js'
import { shopOffer, storeWindow, stockWindow } from './web/commerce.js'
import { fuelRange, homeRent, facilityOutput } from './web/tariffs.js'
import { resultVoices, eventVoices } from './web/sound.js'

test('日程从实际期数取整，跨结算和关闭彩票时不承诺未来奖励', () => {
  const players = [
    { name: '<甲>', wait: 2, status: 'hospital' },
    { name: '乙', detour: 1 },
  ]
  const g = {
    round: 77,
    rounds: 120,
    players,
    phase: 'roll',
    rules: { lottery: true },
    pot: 250000,
    city: [
      { id: 'relay', round: 42, result: '甲 +2' },
      { id: 'printer', round: 55, result: '<乙> -1' },
    ],
    expensive: 'A&B街',
    until: 78,
    events: [{ id: 'price', who: 0 }],
  }
  const cat = {
    cityBook: [
      { id: 'relay', art: 4, title: '接力' },
      { id: 'printer', art: 11, title: '修理' },
    ],
  }
  const card = districtBrief(g, cat)[1]
  assert.match(card, /彩票开奖.*还有 13 期.*90 期末 · 奖池 250,000/s)
  assert.match(card, /经营补贴.*还有 3 期.*第 80 期末 · \+300,000 · \+3 道具点/s)
  assert.match(card, /园区盘点.*还有 13 期.*鼓励金 50,000/s)
  assert.match(card, /购价 \+30% · 租金不变/)
  assert.match(card, /A&amp;B街/)
  assert.match(card, /住院 2 天/)
  assert.ok(card.indexOf('修理') < card.indexOf('接力'))
  assert.doesNotMatch(card, /<甲>|<乙>|undefined|NaN/)
  g.round = 90
  assert.equal(duePeriod(g, 30).label, '本期末')
  assert.doesNotMatch(districtBrief(g, cat)[1], /A&amp;B街/)
  g.rules.lottery = false
  assert.doesNotMatch(districtBrief(g, cat)[1], /data-a="ticket"/)
  g.rounds = 95
  g.round = 91
  assert.equal(duePeriod(g, 10).round, 0)
  g.phase = 'done'
  assert.doesNotMatch(districtBrief(g, cat)[1], /还有 [0-9]+ 期|待发放|住院 2 天/)
})

test('持续事件按本局状态标注来源，同街合并并移除已解除的玩家', () => {
  const src = { id: 'flu', round: 21, who: 0 }
  const players = [
    { name: '<甲>', wait: 2, status: 'hospital', waitSource: src },
    {
      name: '乙',
      wait: 1,
      status: 'hospital',
      waitSource: src,
      detour: 1,
      reverseSource: { who: 1, id: 'detour', round: 9 },
    },
  ]
  const cat = {
    events: [
      { id: 'flu', title: '整条街打喷嚏' },
      { id: 'detour', title: '导航吃醋了' },
      { id: 'downturn', title: '合同被碎纸机吃了' },
    ],
  }
  const game = {
    round: 22,
    rounds: 80,
    players,
    phase: 'roll',
    rules: { stocks: true },
    shockRound: [0, 0, 22, 0],
    events: [{ who: 0, id: 'downturn', round: 22, result: '<股价> -7%' }],
  }
  const draw = () => districtBrief(game, cat)[1]
  assert.equal(draw().split('整条街打喷嚏').length, 2)
  assert.match(draw(), /甲&gt; 住院 2 天 · 乙 住院 1 天/)
  assert.match(draw(), /导航吃醋了.*乙 反向至再次转向/s)
  assert.match(draw(), /合同被碎纸机吃了.*&lt;股价&gt; -7%/s)
  assert.doesNotMatch(draw(), /<甲>|<股价>/)
  game.round++
  players[1].wait = 0
  players[1].detour = 0
  assert.doesNotMatch(draw(), /导航吃醋了|乙 住院|合同被碎纸机吃了/)
  assert.match(draw(), /整条街打喷嚏/)
  players[0].wait = 0
  assert.doesNotMatch(draw(), /整条街打喷嚏/)
})

test('开奖使用封存的四席票根，仅中奖者变换姿势，历史回看不更改新一期', () => {
  const players = ['<甲>', '乙', '丙', '丁'].map((name) => ({ name, tickets: [97] }))
  const draw = {
    round: 15,
    serial: 16,
    number: 8,
    guarantee: 100000,
    stakes: 20000,
    pool: 120000,
    winners: 1,
    hits: [0, 1, 0, 0],
    seats: [{ tickets: [5] }, { tickets: [8] }, {}, { out: true }],
  }
  const html = drawMarkup({ draw, players, rounds: 120, ms: 5600, replay: true })
  assert.equal((html.match(/data-draw-seat=/g) || []).length, 4)
  assert.match(html, /lotto-seat won" data-draw-seat="1"/)
  assert.match(html, /class="lotto-hit">08/)
  assert.match(html, /开奖回看/)
  assert.doesNotMatch(html, /<甲>|>97<|undefined/)
  assert.ok(players.every((p) => p.tickets[0] === 97))
})

test('商店逐件加价并锁定已购款，住宅租金、油费与资产页均使用房间配置', () => {
  const cat = {
    shopLimit: 3,
    pointPrices: { bike: 2, meet: 4, pit: 5 },
    rentRates: [0, 100, 120, 140, 160, 180],
    fuelStep: 2000,
  }
  const offer = (id, sold, n = 9, full = false) => shopOffer(id, sold, n, full, cat)
  assert.deepEqual(offer('bike', []), { cost: 2, reason: '', sold: false })
  assert.deepEqual(offer('bike', ['bike']), { cost: 2, reason: '已购', sold: true })
  assert.equal(offer('meet', ['bike']).cost, 5)
  assert.equal(offer('pit', ['bike', 'meet']).cost, 7)
  assert.equal(offer('pit', ['bike', 'meet'], 5).reason, '差 2 点')
  assert.equal(offer('pit', [], 9, true).reason, '背包满')
  assert.equal(homeRent(cat, 220000, 5, 240), 134640)
  assert.equal(homeRent(cat, 180000, 2, 20), 25920)
  assert.equal(fuelRange(cat, 58000), '6.0–7.0 万')
  assert.equal(facilityOutput('lab', 3), '3 道具点')
  const budget = budgetHint(
    { phase: 'roll', round: 35, rounds: 80 },
    { mayorInterval: 10, mayorPoints: 3, mayorCash: 300000 },
  )
  assert.match(budget, /第 40 期末.*300,000.*道具点 \+3/)
  assert.doesNotMatch(budget, /周转补贴|住宅补贴|预算/)
})

test('成对语音保留双方身份，防拆、免租和同人触雷按真实结果响应', () => {
  const r = { who: 2, other: 0, paid: 30000, pos: 9 }
  const play = (kind, over = {}) => resultVoices({ ...r, kind, ...over })
  assert.deepEqual(play('rent'), [
    [2, 'pay'],
    [0, 'collect'],
  ])
  assert.deepEqual(play('hotel'), [
    [2, 'stay'],
    [0, 'collect'],
  ])
  assert.deepEqual(play('gas'), [
    [2, 'gas'],
    [0, 'good'],
  ])
  assert.deepEqual(play('hotel', { paid: 0, waived: true }), [[2, 'waived'], [0, 'bad']])
  assert.deepEqual(play('closed', { paid: 0 }), [])
  assert.deepEqual(play('waived'), [
    [2, 'waived'],
    [0, 'bad'],
  ])
  assert.deepEqual(play('card', { card: 'wreck', changes: [{ pos: 9, before: 3, level: 0 }] }), [
    [2, 'card'],
    [0, 'bad'],
  ])
  assert.deepEqual(play('card', { card: 'wreck' }), [
    [2, 'bad'],
    [0, 'good'],
  ])
  assert.deepEqual(play('move', { trap: { by: 2 } }), [[2, 'bad']])
  assert.deepEqual(play('move', { trap: { by: 0, protected: true } }), [
    [2, 'good'],
    [0, 'bad'],
  ])
  assert.deepEqual(eventVoices({ who: 0, pending: true }, false), [])
  assert.deepEqual(eventVoices({ duel: { winner: 1, loser: 0 } }, true), [
    [1, 'good'],
    [0, 'bad'],
  ])
})

test('园景的实体几何不侵占产权地块和可走路面', () => {
  const b = new Batch()
  gardenFloor(b)
  gardenPieces((draw) => draw(b))
  assert.ok(b.pos.length > 10000)
  const floors = [
    ...sites.map((p) => [p.x, p.y, p.big ? 0.84 : 0.47, 'plot' + p.id]),
    ...roadCells.map((c) => [...c.pos, 0.47, 'road' + c.id]),
  ]
  const occupied = new Set()
  for (let i = 0; i < b.pos.length; i += 3) {
    const x = b.pos[i],
      z = b.pos[i + 2]
    for (const [u, v, w, id] of floors) if (Math.abs(x - u) < w && Math.abs(z - v) < w) occupied.add(id)
  }
  assert.deepEqual([...occupied], [])
})

test('股票新闻按事发持仓、涨跌和正确席位配音，未持股时明确说明没买', () => {
  for (let who = 0; who < 4; who++) {
    const ranges = []
    for (const [id, up, city] of [['news', true, false], ['downturn', false, false], ['liftoff', true, true], ['typo', false, true]]) {
      for (const held of [true, false]) {
        const holders = Array(4).fill(!held)
        holders[who] = held
        const item = { id, stock: { ticker: 1, holders } }
        if (!city) item.who = who
        const scene = held ? (up ? 'stockUp' : 'stockDown') : up ? 'missedRise' : 'avoidedLoss'
        assert.deepEqual(eventVoices(item, !up, city ? who : (who + 1) % 4), [[who, scene]])
        const voices = reactionChoices(who, scene)
        assert.ok(voices.length)
        for (const voice of voices) {
          assert.equal(voice.file, 'voice-market-' + who)
          if (!city) ranges.push(voice.range)
          const line = voice.range[2]
          assert.match(line, held ? (up ? /涨|买对/ : /跌|亏/) : (up ? /可惜/ : /幸好|还好/))
          if (!held) assert.match(line, /没买/)
        }
      }
    }
    const clip = readFileSync(new URL('./web/audio/voice-market-' + who + '.mp3', import.meta.url))
    assert.equal(clip.subarray(0,3).toString(), 'ID3')
    let last = 0
    for (const [at, duration] of ranges.sort((a,b) => a[0]-b[0])) {
      assert.ok(at > last && duration > .65)
      last = at + duration
    }
    assert.ok(clip.length / 10000 >= last)
  }
  assert.deepEqual(eventVoices({ id: 'news', who: 1 }, false), [])
})

test('商店即购与只读价目表、三选一免费补给互不串用', () => {
  const before = { cat: S.cat, room: S.room, rules: S.rules }
  try {
    S.rules = { hospital: true, jail: true, damage: true }
    const ids = storeCards(S.rules)
    const g = { phase: 'shop', current: 0, round: 4, offered: ids, shopBought: ['plan'], players: [{ points: 9, pos: 7 }] }
    S.room = { hand: ['plan', 'bike'], game: g, members: [{}], you: 0 }
    S.cat = { tools: Object.fromEntries(ids.map(k => [k, { name:k, help:k + '详情' }])),
       pointPrices: Object.fromEntries(ids.map(k => [k, k === 'wreck' ? 9 : 3])), handLimit:6, shopBonus:3, shopLimit:3 }
    const shop = storeWindow()[1]
    assert.match(shop, /shopBuy:plan"[^>]*disabled/)
    assert.match(shop, /shopBuy:bike"[^>]*点击购买，4 点"\s*>/)
    assert.match(shop, /shopBuy:wreck"[^>]*disabled/)
    assert.doesNotMatch(shop,/加入清单|buyCards|basket|undefined/)
    g.phase = 'supply'
    g.offered = ['bike','plan','car']
    assert.match(storeWindow('car')[1], /data-a="accept:2"/)
    assert.doesNotMatch(storeWindow()[1], /shopBuy/)
    g.phase = 'done'
    assert.doesNotMatch(storeWindow()[1], /shopBuy|data-a="accept/)
  } finally { Object.assign(S, before) }
})

import { importablePreferences } from './web/preferences.js'
import { palette, setRoles, roleFor, colors } from './web/roles.js'
import { characterPicker, panelHeading } from './web/panel.js'
import { journal, journalText } from './web/journal.js'
import { drawLines, soundWindow } from './web/sound.js'
import { salaryStep, salaryMessage } from './web/movement-notice.js'
import { sculpt } from './web/tokens.js'

test('旧版浏览器设置仅导入有效的缺失项，跳过登录凭据和异常数据', () => {
  const prior = {
    name: '阿晓', role: '3', shortcut: 'F7', 'volume.music': '66', 'volume.voice': '-3',
    motionSpeed: '1.5', lastSeat: 'credential', recentSeats: 'also private', night: 'yes', favorite: '1',
  }
  assert.deepEqual(importablePreferences({ name: '阿青', role: '0' }, (k) => prior[k]), {
    shortcut: 'F7', 'volume.music': '66', motionSpeed: '1.5', favorite: '1',
  })
})

test('新旧买房记录只链接明确地名，玩家文字转义，历史可以按期和玩家过滤', () => {
  const lots = [{}, { name: '南园路 1 号', anchor: 1, price: 210000 }]
  for (const plot of [1, undefined]) {
    const text = journalText({ text: '购入南园路 1 号，建成住宅 <img>', plot }, lots)
    assert.match(text, /data-a="journalPlot:1"/)
    assert.match(text, /南园路 1 号<\/button>/)
    assert.match(text, /&lt;img&gt;/)
    assert.doesNotMatch(text, /<img>/)
  }
  assert.doesNotMatch(journalText({ text: '南园路 1 号使用道具' }, lots), /button/)
  const snapshot = { feedRound: S.feedRound, feedLimit: S.feedLimit }
  try {
    const g = { round: 150, players: [{ name: '<甲>' }, { name: '乙' }],
      log: Array.from({ length: 300 }, (_, i) => ({ who: i % 2, round: 1 + Math.floor(i / 2), text: '消息' + i + '号' })) }
    S.feedRound = 0
    S.feedLimit = 60
    assert.match(journal(g, -1), /还有 240 条/)
    S.feedRound = 1
    const html = journal(g, 0)
    assert.match(html, /&lt;甲&gt;/)
    assert.match(html, /消息0号/)
    assert.doesNotMatch(html, /消息1号|消息298号|<甲>/)
    assert.match(html, /data-a="feedRound:2"/)
  } finally { Object.assign(S, snapshot) }
})

test('两人局也可选紫色，房主和访客都有直接退出入口，选角与座次相互独立', () => {
  const room = { members: [{ role: 3 }, { role: 1 }], host: 0, you: 0 }
  const picker = characterPicker(room)
  assert.match(picker, /data-a="role:1"[^>]*disabled/)
  assert.match(picker, /data-a="role:3"[^>]*aria-pressed="true"/)
  assert.match(picker, /3D 预览与试听/)
  try {
    setRoles(room.members)
    assert.equal(roleFor(0), 3)
    assert.equal(colors[0], palette[3])
    assert.equal(new Set(colors).size, 4)
    room.game = { phase:'roll',players:[{},{}] }
    const controls = panelHeading(room)
    for (const action of ['auto:1','pause','roomMenu','leave']) assert.ok(controls.includes('data-a="' + action + '"'))
    room.you = 1
    assert.doesNotMatch(panelHeading(room), /data-a="pause"/)
    assert.match(panelHeading(room), /data-a="leave"/)
  } finally { setRoles() }
  assert.deepEqual(colors, palette)
})

test('试听直接使用角色编号，交换座位不会串音，选角提示转义玩家名', () => {
  const previous = S.room
  try {
    const members = [{ role: 3, name: '小满' }, { role: 0, name: '小<禾>' }]
    S.room = { you: 0, members, game: { players: members } }
    setRoles(members)
    const picker = characterPicker(S.room)
    assert.match(picker, /小&lt;禾&gt;已选/)
    assert.doesNotMatch(picker, /小<禾>/)
    const html = soundWindow()[1]
    assert.ok(html.indexOf('sample:voice:3') < html.indexOf('sample:voice:0'))
    assert.match(html, /sample:draw/)
    for (const id of ['salary', 'hospital', 'jail', 'waived']) assert.ok(html.includes('value="' + id + '"'))
  } finally {
    S.room = previous
    setRoles()
  }
})

test('新模型保持角色比例和绘制批次，顶点与法线有效', () => {
  const mat = new T.MeshStandardMaterial({vertexColors:true})
  for (let id=0; id<4; id++) {
    const model = sculpt(new T.Scene(),mat,id)
    let meshes = 0, triangles = 0
    model.root.traverse((m) => {
      if (!m.geometry) return
      meshes++
      triangles += m.geometry.index.count / 3
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
      assert.equal(m.geometry.attributes.position.count, m.geometry.attributes.normal.count)
      assert.equal(m.geometry.attributes.position.count, m.geometry.attributes.color.count)
    })
    assert.ok(meshes <= 17 && triangles < 29000)
    const bounds = new T.Box3().setFromObject(model.head).getSize(new T.Vector3())
    assert.ok(bounds.x >= 0.6 && bounds.x < 0.95 && bounds.y >= 0.5 && bounds.y < 0.86)
    disposeGeo(model.root)
  }
  mat.dispose()
})

test('财务中心正反向只在实际经过时播放语音，路障不豁免放置者', () => {
  assert.equal(salaryStep({ path:[119,0,1],steps:3 }),2)
  assert.equal(salaryStep({ path:[1,0,119],steps:-3,salary:50000 }),2)
  assert.equal(salaryStep({ path:[1,0,119],steps:-3 }),0, 'no new award on a legacy reverse replay')
  assert.equal(salaryStep({ path:[],steps:0 }),0)
  assert.equal(salaryStep({ path:[119],steps:1 }),0)
  const g = { plots: [{meeting:true,meetingBy:0}] }
  const cat = { sites:[{name:'道具商店'}] }
  for (const who of [0,1]) {
    const hint = mapHint(0,false,g,cat,who)
    assert.equal(hint.name,'道具商店')
    assert.match(hint.detail,/包含放置者/)
  }
})

test('开奖语音覆盖 01 到 99、中奖、滚存与末期，免租和停留播报都按角色取音', () => {
  const digits = '零一二三四五六七八九'
  for (let number=1; number<=99; number++) {
    const cue = drawLines({ draw:{number,round:15},rounds:150 })
    assert.equal(cue.length,4)
    assert.equal(cue[1].range[2],digits[Math.floor(number/10)])
    assert.equal(cue[2].range[2],digits[number%10]+'号')
    assert.match(cue[3].range[2],/累积/)
    assert.ok(cue.every(c=>c.file==='voice-draw' && c.range[0]+c.range[1]<24.35))
  }
  assert.match(drawLines({ draw:{number:3,winners:1,round:15},rounds:150 })[3].range[2],/恭喜中奖/)
  assert.doesNotMatch(drawLines({ draw:{number:5,round:150},rounds:150 })[3].range[2],/累积/)
  assert.deepEqual(drawLines({ draw:{number:100}}),[])
  for (let id=0;id<4;id++) {
    for(const key of ['waived','salary','hospital','jail']){
      const options = reactionChoices(id,key)
      assert.equal(options.length, key==='waived'?2:1)
      assert.ok(options.every(l=>l.file==='voice-special-'+id && l.range[0]+l.range[1]<=12))
    }
    assert.ok(readFileSync(new URL('./web/audio/voice-special-'+id+'.mp3',import.meta.url)).length>10000)
  }
  assert.deepEqual(resultVoices({ kind:'hotel',waived:true,who:0,other:1 }),[[0,'waived'],[1,'bad']])
  assert.deepEqual(resultVoices({ kind:'move',who:2,detained:[2],detention:'jail' }),[[2,'jail']])
  assert.deepEqual(eventVoices({id:'ill',detained:[3],detention:'hospital'},false),[[3,'hospital']])
})

test('动态把偷窃卡记成一次使用，双方都能看到自己的实收实付，兼容旧存档', () => {
  const before = { ...S }
  try {
    const players = [{ name: '甲<一>' }, { name: '乙' }, { name: '丙' }]
    Object.assign(S, { feedRound: 0, feedPlayer: 0, feedOpen: false, sub: 'events', room: { you: 0, comments: [] } })
    for (const log of [[
      { who: 0, round: 2, card: 'steal', text: '被 乙 用偷窃卡偷走现金', delta: -12345 },
      { who: 1, round: 2, card: 'steal', text: '使用偷窃卡，从 甲<一> 处偷得现金', delta: 12345 },
    ], [
      { who: 0, round: 2, text: '偷窃卡 · 被 乙 偷走现金', delta: -12345 },
      { who: 1, round: 2, text: '偷窃卡 · 从 甲<一> 处偷得现金', delta: 12345 },
    ]]) {
      const g = { players, round: 3, log }
      const original = JSON.stringify(g)
      S.feedType = 'card'
      const publicFeed = journal(g, -1)
      assert.equal(publicFeed.match(/class="entry"/g).length, 1)
      assert.match(publicFeed, /乙<\/b>.*使用偷窃卡.*甲&lt;一&gt;.*\+12,345/s)
      assert.doesNotMatch(publicFeed, /-12,345|<一>/)
      assert.match(feed(g), /feedToggle/)
      assert.match(feed(g), /失窃.*乙.*-12,345/s)
      assert.doesNotMatch(journal(g, 0), /\+12,345/)
      assert.match(journal(g, 1), /\+12,345/)
      assert.doesNotMatch(journal(g, 2), /12,345/)
      S.feedType = 'cash'
      assert.match(journal(g, -1), /\+12,345.*-12,345/s)
      assert.doesNotMatch(journal(g, 1), /-12,345/)
      S.feedType = 'event'
      assert.doesNotMatch(journal(g, -1), /12,345/)
      assert.equal(JSON.stringify(g), original)
    }
  } finally { Object.assign(S, before) }
})

test('按玩家查看非现金影响，历史事件只展示一次结果，回看不触发结算', () => {
  const before = { ...S }
  try {
    const event = { id: 'chooseJail', title: '指定入狱', story: '故事<甲>' }
    const players = [{ name: '甲' }, { name: '乙<人>' }, { name: '丙' }]
    const pending = { id: event.id, round: 5, who: 1, pending: true }
    const g = { round: 5, players, events: [pending], log: [
      { who: 0, round: 1, text: '指定入狱', delta: 0 },
      { who: 0, round: 2, text: '指定入狱 · 旧版结果' },
      { who: 1, round: 4, card: 'reverse', related: 1, text: '使用反向卡' },
      { who: 1, round: 5, event: event.id, topic: 'choice', text: '指定入狱 · 等待选人' },
    ] }
    Object.assign(S, { cat: { events: [event] }, feedRound: 0, feedType: 'card' })
    assert.match(journal(g, 0), /使用反向卡/)
    assert.doesNotMatch(journal(g, 2), /使用反向卡/)
    S.feedType = 'event'
    assert.match(journal(g, -1), /等待选人/)
    g.log.push({ who: 1, related: 1, round: 5, event: event.id, text: '指定入狱 · 甲免罚 <img>' })
    g.events = []
    g.log.push({ who: 0, round: 5, text: '指定入狱 · 4 道具点' })
    const original = JSON.stringify(g)
    const view = journal(g, 0)
    assert.deepEqual(view.match(/journalEvent:\d+/g), ['journalEvent:4', 'journalEvent:1'])
    assert.doesNotMatch(view, /等待选人|使用反向卡|<img>/)
    assert.doesNotMatch(journal(g, 2), /甲免罚/)
    assert.match(journalEvent(g, 1)[1], /旧版结果/)
    assert.match(journalEvent(g, 4)[1], /乙&lt;人&gt;.*第 5 期.*甲免罚 &lt;img&gt;/s)
    assert.match(journalEvent(g, 99)[1], /找不到/)
    assert.equal(JSON.stringify(g), original)
  } finally { Object.assign(S, before) }
})

test('新闻、月报和开奖按原期次回看，旧月报只补索引，现金筛选不混入公告', () => {
  const before = { ...S }
  try {
    const game = { round: 60, players: [{ name: '甲' }, { name: '乙' }],
      city: [{ id: 'market', round: 7, result: '第一期结果' }, { id: 'market', round: 14, result: '第二期结果' }],
      months: [{ round: 30, from: 1 }, { round: 60, from: 31 }], draws: [{ round: 15 }],
      log: [
        { round: 7, who: -1, text: '园区新闻 · 市集 · 第一期结果' },
        { round: 14, who: -1, topic: 'news', text: '园区新闻 · 市集 · 第二期结果' },
        { round: 15, who: -1, topic: 'draw', text: '彩票开出 20 号' },
        { round: 30, who: 0, text: '园区月报 · 第 30 期末位鼓励金', delta: 50000 },
        { round: 60, who: -1, topic: 'month', text: '园区月报 · 第 31–60 期资产与收支已汇总' },
        { round: 60, who: 1, topic: 'grant', text: '十期经营补贴', delta: 300000 },
      ] }
    Object.assign(S, { room: { game }, feedRound: 0, feedType: 'news',
      cat: { cityBook: [{ id: 'market', title: '市集', art: 1, rule: '规则', lead: '开市' }] } })
    const snapshot = JSON.stringify(game)
    assert.deepEqual(journal(game, 0).match(/issues:news:\d+/g), ['issues:news:14', 'issues:news:7'])
    assert.match(issueArchive('news', 7)[1], /第一期结果/)
    assert.doesNotMatch(issueArchive('news', 7)[1], /第二期结果/)
    S.feedRound = 14
    assert.doesNotMatch(journal(game, 0), /第一期结果/)
    S.feedType = 'period'
    S.feedRound = 0
    const ending = journal(game, 1)
    assert.deepEqual(ending.match(/issues:months:\d+/g), ['issues:months:60', 'issues:months:30'])
    assert.match(ending, /replayDraw:15/)
    assert.match(ending, /\+300,000/)
    assert.doesNotMatch(ending, /末位鼓励金/)
    S.feedType = 'cash'
    const cash = journal(game, 0)
    assert.match(cash, /\+50,000/)
    assert.doesNotMatch(cash, /issues:|replayDraw:|300,000/)
    assert.equal(JSON.stringify(game), snapshot)
    // Some imported rooms only have the archived issue. It is safe to
    // reconstruct its link, never the winner's missing account entry.
    const imported = { ...game, draws: [{ round: 15, number: 7 }], log: [] }
    S.feedType = 'all'
    const recovered = journal(imported, 1)
    assert.deepEqual(recovered.match(/issues:news:\d+/g), ['issues:news:14', 'issues:news:7'])
    assert.match(recovered, /replayDraw:15.*彩票开出 07 号/s)
    assert.doesNotMatch(recovered, /class="delta/)
    assert.deepEqual(imported.log, [])
  } finally { Object.assign(S, before) }
})

test('指定升级选地不自动定位，其他卡保持原有路径预览', () => {
  const list = [{ pos: 1 }, { pos: 61 }, { pos: 108 }]
  for (const zoom of [100, 112, 113, 275, 1000]) {
    for (const small of [true, false])
      assert.equal(aimFocus('build', list, 105, zoom, small), null)
  }
  assert.deepEqual(aimFocus('plan', list, 105, 100, true), { pos: 105, zoom: true, stops: [1, 61, 108] })
  assert.equal(aimFocus('plan', list, 105, 100, false), null)
  assert.deepEqual(aimFocus('pit', [{ pos: 104, offset: 1 }], 105, 180, false), { pos: 105, zoom: false })
})

test('反向指定步数始终止于第一处路障，经过支路出口也一样', () => {
  const plots = Array.from({ length: 120 }, () => ({}))
  for (const meetingBy of [0, 1]) {
    plots[119] = plots[118] = plots[24] = { meeting: true, meetingBy }
    assert.deepEqual(pathChoices({ pos: 1, detour: 1 }, plots), [{ pos: 0, arg: 1 }, { pos: 119, arg: 2 }])
    assert.deepEqual(pathChoices({ pos: 123, detour: 1 }, plots).map(({ pos }) => pos), [124, 25, 24])
  }
})

test('财务中心按实收只报一档，反向没有道具点，截停按停下结算', () => {
  for (const [steps, to, salary, text] of [
    [2, 1, 80000, '正向经过财务中心 +8 万 · 道具点 +2'],
    [-2, 119, 50000, '反向经过财务中心 +5 万'],
    [1, 0, 150000, '停在财务中心 +15 万 · 道具点 +2'],
    [-1, 0, 150000, '停在财务中心 +15 万'],
  ]) {
    const m = { path: to ? [0, to] : [0], steps, to, salary, blocked: !to }
    assert.equal(salaryMessage(m), text)
    const notice = landingText({ pos: to }, m, to ? 'small' : 'pay', '财务中心')
    assert.equal(notice.split('财务中心').length, 2)
    assert.ok(notice.includes(text))
    assert.equal(notice.includes('路障'), !to)
  }
  assert.equal(salaryMessage({ path: [1, 2], steps: 2 }), '')
})

test('连用清洁卡看当前目标，清扫记录仅关联使用者和陷阱放置者', t => {
  const old = { ...S }
  t.after(() => Object.assign(S, old))
  const g = {
    players: [{ name: '甲' }, { name: '乙' }, { name: '丙' }],
    round: 2, current: 0, used: true, phase: 'roll', plots: [],
    log: [{ who: 0, round: 1, card: 'clean', related: 2, text: '使用清洁卡，反向清扫前方 15 格 · 地雷 ×1、礼包 ×1', delta: 0 }],
  }
  Object.assign(S, {
    feedRound: 1, feedType: 'card', rules: {},
    cat: { tools: Object.fromEntries(storeCards({}).map(id => [
      id, id === 'clean' ? { name: '清洁卡', target: 'sweep' } : { name: id },
    ])), handLimit: 6 },
    room: { you: 0, members: [{}, {}, {}], hand: ['clean', 'clean'], game: g },
  })
  assert.ok(!toolReady('clean'))
  assert.match(bagPage(0)[1], /前方无可清理物品/)
  g.cleanTargets = [{ step: 15, item: 'pit', pos: 22 }]
  assert.ok(toolReady('clean'))
  assert.equal(aimChoices('clean').length, 0)
  assert.match(bagPage(0)[1], /tool:clean.*清洁卡.*可使用/s)
  for (const seat of [-1, 0, 1]) assert.match(journal(g, seat), /甲.*清洁卡.*地雷 ×1、礼包 ×1/s)
  assert.doesNotMatch(journal(g, 2), /清洁卡/)
  g.phase = 'buy'
  assert.ok(!toolReady('clean'))
})

test('股票按只锁定，买卖数量从 10 股到 100 股', () => {
  const before = { room: S.room, cat: S.cat }
  try {
    S.cat = { stocks: ['甲股', '乙股'], districts: ['甲区', '乙区'], lot: 10, maxOrder: 100, shareLimit: 15, priceLimit: 3, shockLimit: 8 }
    S.room = { you: 0, members: [{}], game: {
      current: 0, phase: 'roll', traded: true, tradedStocks: [true, false],
      prices: [1000, 1200], history: [[980, 1000], [1250, 1200]],
      players: [{ cash: 4780000, worth: 5000000, shares: [100, 100] }],
    } }
    const locked = stockWindow(0, 100)[1]
    assert.match(locked, /这只股票本回合已交易/)
    for (const n of [100, -100]) assert.match(locked, new RegExp('data-a="order:0:' + n + '"[^>]*disabled'))
    const free = stockWindow(1, 100)[1]
    assert.match(free, /本笔可买 100 股/)
    for (const n of [100, -100]) assert.doesNotMatch(free, new RegExp('data-a="order:1:' + n + '"[^>]*disabled'))
    assert.equal((free.match(/data-a="trade:1:\d+"/g) || []).length, 11)
    assert.deepEqual(resultVoices({ kind: 'card', who: 0, other: 1, card: 'steal', notes: [{ card: 'bodyguard' }] }), [[0, 'bad'], [1, 'good']])
  } finally { Object.assign(S, before) }
})
