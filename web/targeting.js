import { estateRate } from './visits.js'
import { S, game, me, rollable, instructions, netFee, posName, kindName } from './ui.js'
import { nextStop } from './plan-data.js'

export function eligible(type, i, b, who, s) {
  if (!s || i !== s.anchor || b.owner < 0) return false
  if (b.owner === who) {
    if (type === 'own') return b.level && !b.meeting && !b.hazard
    if (type === 'upgrade') return b.level < (s.kind === 'small' ? 5 : 3)
    return false
  }
  if (type === 'other') return b.level === 1 && !b.due
  if (type === 'empty') return s.kind === 'small' && !b.meeting && !b.hazard
  if (type === 'occupied') return b.level > 0
  if (type === 'demolish') return b.level > 0 && !b.due
  return false
}

// Enumerate actual steps, including mandatory detours and the first
// opponent roadblock. Each of a large parcel's three stops is distinct.
export function pathChoices(player, who, plots, limit = 6) {
  const route = []
  let pos = player.pos
  for (let step = 1; step <= limit; step++) {
    pos = nextStop(pos, player.detour ? -1 : 1)
    const b = plots[pos]
    route.push({ pos, arg: step })
    if (b?.meeting && b.owner !== who) break
  }
  return route
}
export function stopText(pos) {
  const b = game().plots[pos],
    site = S.cat.sites[pos]
  if (!site) return '回程还需 ' + (5 - (pos % 5)) + ' 步'
  let info = kindName[site.kind]
  if (site.price) {
    if (b.owner < 0) info = '可购买 ' + netFee(b.asking)
    else if (b.owner === S.room.you) info = '自己的地块'
    else info = game().players[b.owner].name + ' · ' + estateRate(b)
  }
  if (b.meeting || b.hazard) info += ' · ' + instructions(pos)
  return info
}
export function landChoices(id) {
  const type = S.cat.tools[id]?.target,
    p = me()
  if (!type || !p) return []
  return game().plots.flatMap((b, pos) => {
    const s = S.cat.sites[pos]
    if (!eligible(type, pos, b, S.room.you, s)) return []
    const cost = id === 'take' ? s.price * 1.5 : 0
    return [{ pos, arg: pos, cost, disabled: cost > p.cash }]
  })
}
export function aimChoices(id = S.aim) {
  if (!id || !rollable() || game().used || !S.room.hand?.includes(id)) return []
  if (id === 'plan') return pathChoices(me(), S.room.you, game().plots)
  if (id === 'wreck' && game().round >= game().rounds) return []
  return landChoices(id).filter((p) => !p.disabled)
}
export function aimResult(pos, isLot = false) {
  const list = aimChoices()
  const anchor = S.cat.sites[pos]?.anchor
  return (
    list.find((c) => c.pos === pos) ||
    (anchor == null || (S.aim === 'plan' && !isLot)
      ? null
      : list.find((c) => S.cat.sites[c.pos]?.anchor === anchor))
  )
}
export function aimLabel(target) {
  return (S.aim === 'plan' ? target.arg + ' 格 · ' : '') + posName(target.pos)
}
