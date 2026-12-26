// Read the host's tariff table for previews. Settled bills always come from
// the room, including historical receipts that predate the base fuel fee.
export function homeRent(cat, price, level, bonus = 0) {
  const raw = Math.round((Math.floor(price / 10) * cat.rentRates[level] * (100 + bonus)) / 10000)
  return Math.min(raw, cat.rentCaps?.[level] ?? Infinity)
}
export function fuelRange(cat, base) {
  if (!base) return '暂停收费'
  const step = cat.fuelStep || 0
  return `${((base + step) / 10000).toFixed(1)}–${((base + 6 * step) / 10000).toFixed(1)} 万`
}
export function facilityOutput(id, level) {
  if (id === 'lab') return level + ' 道具点'
  if (id === 'gas') return ['', '自行车', '汽车', '汽车和自行车各一张'][level]
  return ''
}
