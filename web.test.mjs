// Run with Node.js 22.7+ using `node --test web.test.mjs`. No npm dependencies.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  road,
  large,
  streets,
  sites,
  coordinates,
  miniPlayers,
  nextStop,
  updatePlan,
} from './web/plan-data.js'
import { branches } from './web/facilities.js'
import { graphics } from './web/avenues.js'
import { lot, parcel, structure, tiers } from './web/architecture.js'
import { actor, portrait } from './web/people.js'
import { xy } from './web/town.js'
import { elapsed, S } from './web/ui.js'
import { invitationURLs, invitationBlock, roomLinks } from './web/invite.js'
import { boot, refreshInvites } from './web/client.js'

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
    assert.match(svg, /甲 · 空地 · 可重建/)
    assert.doesNotMatch(svg, /undefined|NaN/)
  }
})

test('disabled facilities, flag visibility and names containing markup', () => {
  const g = {
    players: [{ name: '甲<&>' }],
    plots: road.map((p) => ({ owner: p.plot ? 0 : -1, building: p.plot ? 'house' : '', level: 0 })),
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

test('server addresses survive room changes and invitation retries', async (t) => {
  const saved = { ...S }
  const location = globalThis.location
  globalThis.location = new URL('http://127.0.0.1:8765/')
  t.after(() => {
    Object.assign(S, saved)
    if (location === undefined) delete globalThis.location
    else globalThis.location = location
  })
  const catalog = {
    sites: road.map((p, i) => ({ anchor: p.plot?.id ?? i, price: 0, base: 0 })),
    rules: {},
    buildings: [],
    history: [],
  }
  const origin = 'http://192.168.25.8:8765'
  const paths = []
  let config, result
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(options.cache, 'no-store')
    if (path === '/api/config') return Response.json({ catalog, links: config })
    paths.push(path)
    return result
  })

  for (const [initial, endpoint] of [[null, '/_local/links.js'], [[], '/api/links']]) {
    config = initial
    S.room = null
    paths.length = 0
    await boot(() => {}, () => {})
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
