import { estateRate, eventLots } from './visits.js'
import { S, game, me, mine, rollable, instructions, netFee, posName, kindName } from './ui.js'
import { nextStop } from './plan-data.js'

// A property decision is issued by the server on a specific move. A
// detail page, map selection or the previous turn's position cannot open it.
export function currentProperty(anchor) {
  if (!mine()) return false
  const g = game(),
    p = me(),
    m = g.last
  return (
    ['buy', 'upgrade', 'take'].includes(g.phase) &&
    m?.who === g.current &&
    m.serial === g.serial &&
    m.to === p.pos &&
    S.cat.sites[p.pos]?.anchor === anchor
  )
}
export function landingCardReady(id) {
  const anchor = S.cat.sites[me()?.pos]?.anchor
  if (anchor == null || !currentProperty(anchor) || !S.room.hand?.includes(id)) return false
  return id === 'take' && game().phase === 'take' && me().cash >= game().cost
}

export function eligible(type, i, b, who, s) {
  if (!s || i !== s.anchor || b.owner < 0) return false
  if (type === 'upgrade') return b.owner === who && b.level > 0 && b.level < (s.kind === 'large' ? 3 : 5)
  if (b.owner === who) return false
  if (type === 'occupied') return b.level > 0
  if (type === 'demolish') return b.level > 0 && !b.due
  return false
}

// Enumerate actual steps, including mandatory detours and the first
// roadblock, even our own. Each of a large parcel's three stops is distinct.
export function pathChoices(player, plots, limit = 6, returnRoad = {}) {
  const route = []
  let pos = player.pos
  for (let step = 1; step <= limit; step++) {
    pos = nextStop(pos, player.detour ? -1 : 1)
    const b = plots[pos] ?? returnRoad[pos]
    route.push({ pos, arg: step })
    if (b?.meeting) break
  }
  return route
}
// Choose physical road cells, not property anchors. The two return
// lanes start at the first road after the building and end on the loop.
export function nearbyRoad(player, plots, returnRoad = {}) {
  const result = []
  const dir = player.detour ? -1 : 1
  let front = player.pos,
    back = player.pos
  function add(pos, offset) {
    const b = plots[pos] ?? returnRoad[pos]
    const blocked = b?.meeting ? '已有路障' : b?.hazard === 'pit' ? '已有地雷' : b?.hazard ? '已有路况' : ''
    result.push({ pos, arg: pos, offset, blocked })
  }
  for (let step = 1; step <= 6; step++) {
    front = nextStop(front, dir)
    add(front, step)
    if (back < 120) back = nextStop(back, -dir)
    else if (back % 5 > 1) back--
    else continue
    add(back, -step)
  }
  return result
}
export const directionLabel = (offset) => (offset > 0 ? '前方 ' : '后方 ') + Math.abs(offset) + ' 格'
export function toolReady(id) {
  if (!mine() || !S.room.hand?.includes(id)) return false
  const g = game()
  if (g.phase === 'debt' || g.phase === 'bail') return false
  if (S.cat?.tools?.[id]?.target === 'passive') return false
  if (id === 'steal') return g.theft?.amount > 0 && ['roll', 'buy', 'upgrade'].includes(g.phase)
  if (id === 'clean') return rollable() && !!g.cleanTargets?.length
  if (id === 'build') return true
  if (id === 'take') return landingCardReady(id)
  return rollable()
}

export function stopText(pos) {
  const b = game().plots[pos],
    site = S.cat.sites[pos]
  if (!site) {
    const lane = game().returnRoad?.[pos]
    return (
      '回程还需 ' + (5 - (pos % 5)) + ' 步' + (lane?.meeting || lane?.hazard ? ' · ' + instructions(pos) : '')
    )
  }
  let info = kindName[site.kind]
  if (site.price) {
    if (b.owner < 0) info = '可购买 ' + netFee(b.asking)
    else if (b.owner === S.room.you) info = '自己的地块'
    else
      info =
        game().players[b.owner].name + ' · ' + (b.building === 'park' ? '公园 · 访客免费' : estateRate(b))
  }
  if (b.meeting || b.hazard) info += ' · ' + instructions(pos)
  return info
}
export function landChoices(id) {
  const type = S.cat.tools[id]?.target,
    p = me()
  if (!type || type === 'landing' || !p) return []
  if (type === 'road') return nearbyRoad(p, game().plots, game().returnRoad).filter((x) => !x.blocked)
  return game().plots.flatMap((b, pos) => {
    const s = S.cat.sites[pos]
    if (!eligible(type, pos, b, S.room.you, s)) return []
    if (id === 'build' && currentProperty(pos)) return []
    return [{ pos, arg: pos }]
  })
}
// These cards resolve with one deliberate click on the board.
export function directTool(id) {
  return ['plan', 'wreck', 'pit', 'meet'].includes(id)
}
export function aimChoices(id = S.aim) {
  if (id === 'eventLot') return mine() ? eventLots(game(), S.cat.sites) : []
  if (!id || id === 'steal' || id === 'clean' || !toolReady(id)) return []
  if (id === 'plan') return pathChoices(me(), game().plots, 6, game().returnRoad)
  return landChoices(id).filter(({ pos }) => id !== 'build' || game().plots[pos].upgradeCost <= me().cash)
}
// An upgrade can target a distant building the player has already framed.
// Only explicit previous/next navigation should move the camera in this mode.
export function aimFocus(id, list, origin, zoom, small) {
  if (id === 'build' || !list.length) return null
  if (id === 'plan' && (small || zoom > 112))
    return { pos: origin, zoom: small, stops: list.map((item) => item.pos) }
  return zoom > 112 ? { pos: list[0].offset ? origin : list[0].pos, zoom: false } : null
}
export function aimResult(pos, isLot = false) {
  if (S.aim === 'wreck' && !isLot) return null
  const list = aimChoices()
  if (S.aim === 'pit' || S.aim === 'meet') return isLot ? null : list.find((c) => c.pos === pos)
  const anchor = S.cat.sites[pos]?.anchor
  if (S.aim === 'plan' && isLot && anchor != null) {
    const matches = list.filter((c) => S.cat.sites[c.pos]?.anchor === anchor)
    return matches.length === 1 ? matches[0] : null
  }
  return (
    list.find((c) => c.pos === pos) ||
    (anchor == null || S.aim === 'plan'
      ? null
      : list.find((c) => S.cat.sites[c.pos]?.anchor === anchor))
  )
}
export function aimLabel(target) {
  if (target.offset) return directionLabel(target.offset) + ' · ' + posName(target.pos)
  return (S.aim === 'plan' ? target.arg + ' 格 · ' : '') + posName(target.pos)
}
