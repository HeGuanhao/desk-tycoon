// Small sculpted parts shared between the board, parks and residential lots.
import { PI, brass, ivory, white, graphite, mix } from './solid.js'
export const aqua = '#6ad4d4',
  grass = '#9ac577',
  leaf = '#579d76',
  mint = '#75bc80',
  clay = '#ce865e'

export function tree(b, x, y, z, size = 1, kind = 0) {
  b.at(
    x,
    y,
    z,
    0,
    () => {
      const wood = '#916447'
      b.drum(0, 0.2, 0, 0.044, 0.39, wood, 8, 0.03)
      if (kind === 1) {
        for (let i = 0; i < 3; i++) {
          const r = 0.27 - i * 0.047
          b.drum(0, 0.425 + i * 0.191, 0, r, 0.42, ['#41866a', '#52a17b', '#76b67d'][i], 9, 0.035)
        }
      } else {
        const base = [leaf, mint, '#7eb575', '#b8cb67', '#e99872'][kind] || mint
        b.rod([0, 0.17, 0], [0.115, 0.38, -0.03], 0.021, wood, 6, 0.012)
        b.rod([0, 0.22, 0], [-0.09, 0.38, 0.08], 0.022, wood, 6, 0.012)
        b.ball(0.045, 0.435, 0, 0.248, 0.255, 0.24, base, 9)
        b.ball(-0.093, 0.535, -0.02, 0.19, 0.232, 0.207, mix(base, '#fffac0', 0.13), 9)
        b.ball(-0.088, 0.438, 0.112, 0.121, 0.121, 0.132, mix(base, '#e4fb8e', 0.09), 7)
        if (kind === 4)
          for (let i = 0; i < 3; i++)
            b.ball(-0.075 + 0.08 * i, 0.49 + i * 0.04, 0.205 - i * 0.02, 0.028, 0.031, 0.03, '#ffcd8d', 6)
      }
    },
    size,
  )
}
export function bench(b, x, y, z, a = 0, s = 1) {
  b.at(
    x,
    y,
    z,
    a,
    () => {
      for (const dx of [-0.209, 0.209]) {
        for (const dz of [-0.062, 0.062]) b.box(dx, 0.076, dz, 0.032, 0.153, 0.032, graphite)
        b.box(dx, 0.23, -0.075, 0.027, 0.205, 0.029, graphite)
      }
      for (let j = 0; j < 3; j++)
        b.box(0, 0.155, 0.055 * (j - 1), 0.569, 0.035, 0.049, j === 1 ? '#cc8b57' : '#e0a970', 0.008)
      for (let j = 0; j < 2; j++) b.box(0, 0.23 + 0.07 * j, -0.099, 0.568, 0.057, 0.025, '#dfa568', 0.007)
    },
    s,
  )
}
export function lamp(b, x, y, z, s = 1) {
  b.at(
    x,
    y,
    z,
    0,
    () => {
      b.drum(0, 0.043, 0, 0.064, 0.086, graphite, 9, 0.049)
      b.drum(0, 0.354, 0, 0.024, 0.61, '#52646a', 9, 0.018)
      b.drum(0, 0.578, 0, 0.036, 0.036, brass, 9)
      b.drum(0, 0.63, 0, 0.056, 0.044, graphite, 10, 0.063)
      b.lit(3, () => b.ball(0, 0.73, 0, 0.093, 0.109, 0.093, '#fff2b2', 10))
      b.glow(0, 0.745, 0, 1.42, 0xffba56)
      b.drum(0, 0.82, 0, 0.075, 0.041, graphite, 10, 0.024)
    },
    s,
  )
}

export function blooms(b, x, y, z, w = 0.3, s = 1) {
  b.at(
    x,
    y,
    z,
    0,
    () => {
      b.box(0, 0.026, 0, w, 0.052, 0.094, ivory, 0.01)
      b.box(0, 0.06, 0, w * 0.96, 0.045, 0.079, '#59a16b', 0.018)
      const n = Math.max(3, Math.round(w * 13))
      for (let i = 0; i < n; i++)
        b.ball(
          (i - (n - 1) / 2) * (w / n),
          0.082 + 0.012 * (i % 3),
          i % 2 ? 0.018 : -0.007,
          0.029,
          0.029,
          0.033,
          ['#ffd65a', '#ff947a', white][i % 3],
          6,
        )
    },
    s,
  )
}
export function fountain(b, x, y, z, s = 1) {
  b.at(
    x,
    y,
    z,
    0,
    () => {
      b.drum(0, 0.052, 0, 0.447, 0.106, '#ddd5bf', 36)
      b.ring(0, 0.108, 0, 0.403, 0.042, white, undefined, 36)
      b.lit(2, () => b.drum(0, 0.109, 0, 0.38, 0.018, '#58cfe2', 36))
      b.drum(0, 0.206, 0, 0.104, 0.203, ivory, 16, 0.046)
      b.drum(0, 0.303, 0, 0.094, 0.07, '#e3dbc5', 20, 0.227)
      b.ring(0, 0.338, 0, 0.21, 0.026, white)
      b.lit(2, () => b.drum(0, 0.339, 0, 0.195, 0.021, aqua, 20))
      b.glow(0, 0.303, 0, 1.24, 0x41d6ff)
      b.drum(0, 0.406, 0, 0.045, 0.14, ivory, 12, 0.032)
      b.lit(3, () => b.ball(0, 0.498, 0, 0.052, 0.047, 0.052, brass, 12))
      for (let n = 0; n < 8; n++)
        b.at(0, 0, 0, (n * PI) / 4, () => {
          b.sweep(
            [
              [0, 0.478, 0],
              [0, 0.55, 0.07],
              [0, 0.49, 0.15],
              [0, 0.354, 0.174],
            ],
            0.009,
            '#a7eef3',
            6,
            5,
          )
          b.sweep(
            [
              [0, 0.356, 0.166],
              [0, 0.34, 0.235],
              [0, 0.226, 0.293],
              [0, 0.135, 0.31],
            ],
            0.014,
            '#a2f4fa',
            6,
            5,
          )
          b.ball(0, 0.129, 0.318, 0.035, 0.015, 0.052, '#e4ffff', 7)
        })
    },
    s,
  )
}
// A little parked hatchback. Moving vehicles use independently rigged wheels.
export function parked(b, x, y, z, tone, angle = 0, s = 1) {
  b.at(
    x,
    y,
    z,
    angle,
    () => {
      b.box(0, 0.128, 0, 0.383, 0.14, 0.703, tone, 0.045)
      b.box(0, 0.222, -0.026, 0.33, 0.14, 0.432, '#365468', 0.045)
      b.box(0, 0.292, -0.048, 0.314, 0.033, 0.332, tone, 0.014)
      for (const i of [-1, 1]) {
        b.box(i * 0.168, 0.22, -0.026, 0.013, 0.139, 0.027, tone)
        for (const j of [-1, 1]) {
          b.drum(i * 0.18, 0.084, j * 0.211, 0.079, 0.043, graphite, 12, 0.079, [0, 0, PI / 2])
          b.drum(i * 0.205, 0.084, j * 0.211, 0.043, 0.012, '#c1cbd1', 12, 0.043, [0, 0, PI / 2])
          b.box(i * 0.119, 0.145, j * 0.35, 0.073, 0.038, 0.018, j > 0 ? '#ffefbe' : '#ee5743')
        }
      }
      b.box(0, 0.092, 0.347, 0.137, 0.031, 0.016, graphite)
    },
    s,
  )
}
