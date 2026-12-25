// Coordinates in board units, shared by the WebGL table and SVG map.
export const lampSites = [
  [5.751, 5.991],
  [8.644, 5.322],
  [13.606, 5.264],
  [18.782, 2.948],
  [12.258, 7.149],
  [23.314, 8.119],
  [13.361, 12.976],
  [3.922, 13.125],
  [11.227, 12.818],
  [15.704, 8.188],
  [6.94, 4.49],
  [11.52, 5.27],
  [16.09, 3.46],
  [21.54, 3.16],
  [3.96, 8.3],
  [6.96, 12.33],
  [8.05, 15.98],
  [19.13, 13.93],
  [23.86, 14.07],
  [20.56, 8.56],
]

// Keep studs on the outer seam, across the lane from ownership stripes.
// Stagger distances to avoid a continuous garland around the board.
export function curbLights(route) {
  return route.flatMap(({ pos: [x, z], id, sx, sy, corner, plot }) => {
    if (corner || ![0, 2, 5].includes(id % 7)) return []
    const normalX = -sy,
      normalZ = sx
    const toward = plot ? Math.sign((plot.x - x) * normalX + (plot.y - z) * normalZ) : 0
    const side = toward ? -toward : id % 2 ? 1 : -1
    return [[x + 0.451 * normalX * side, z + 0.451 * normalZ * side]]
  })
}
