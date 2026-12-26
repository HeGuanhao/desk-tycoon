// Room messages use seat numbers. Translate only at the display/audio boundary.
export const palette = ['#138369', '#4879bd', '#cb7834', '#8c66b1']
const roles = [0, 1, 2, 3]
export const colors = palette.slice()
export const roleFor = (seat) => roles[seat] ?? seat

export function setRoles(members = []) {
  const free = new Set([0, 1, 2, 3])
  for (let seat = 0; seat < 4; seat++) {
    const choice = members[seat]?.role ?? seat
    roles[seat] = free.delete(choice) ? choice : null
  }
  for (let seat = 0; seat < 4; seat++) {
    if (roles[seat] == null) {
      roles[seat] = free.values().next().value
      free.delete(roles[seat])
    }
    colors[seat] = palette[roles[seat]]
  }
}
