import { throwPose, holdArm } from './throw-path.js'
import { T, PI, TAU, ink, mix, group, part, clamp, brass, ivory, white, graphite } from './solid.js'
import { team } from './people.js'

const sole = '#f6f1dd',
  eye = '#302d3d'
const mirror = [-1, 1]
function hair(b, id, h, c) {
  const dark = mix(h, '#0e1121', 0.29)
  b.ball(0, 0.062, -0.064, 0.284, 0.253, 0.233, dark, 24)
  b.ball(0, 0.145, -0.017, 0.293, 0.181, 0.267, h, 32)
  for (const d of mirror) {
    b.ball(0.243 * d, 0.074, 0.028, 0.051, 0.119, 0.122, h, 16, [0.05, 0, 0.16 * d])
    if (id === 1 || id === 3) {
      b.ball(0.249 * d, -0.064, -0.072, 0.056, 0.158, 0.133, dark, 19, [0.12, 0, 0.088 * d])
      b.ball(0.239 * d, 0.045, 0.101, 0.039, 0.111, 0.052, h, 12, [0.17, 0.01, 0.12 * d])
    }
  }
  if (id === 0 || id === 2) {
    // Side part with swept tufts and a small cowlick.
    for (let i = 0; i < 4; i++) {
      b.ball(
        -0.152 + 0.082 * i,
        0.189 + i * 0.016,
        0.136 + i * 0.013,
        0.112,
        0.073,
        0.09,
        h,
        19,
        [0.1, 0, 0.51],
      )
    }
    b.ball(0.174, 0.171, 0.137, 0.119, 0.067, 0.091, h, 18, [-0.25, 0.13, -0.62])
    b.ball(-0.09, 0.267, 0.027, 0.191, 0.069, 0.146, h, 17, [0, 0.17, 0.38])
    b.ball(0.058, 0.309, -0.045, 0.121, 0.033, 0.036, h, 14, [0, 0.2, 0.51])
    if (id === 2) {
      for (let i = 0; i < 4; i++)
        b.ball(
          0.223 - i * 0.094,
          0.222 + 0.032 * Math.sin(i),
          0.059,
          0.092,
          0.087,
          0.141,
          h,
          16,
          [0.16, 0.12, -0.11],
        )
      b.box(0.261, 0.1, -0.047, 0.024, 0.041, 0.189, c, 0.01, [-0.35, 0.08, 0])
    }
    const gloss = mix(h, '#ffffff', 0.052)
    for (const j of [-1, 1]) {
      b.sweep(
        [
          [-0.161, 0.22 + j * 0.009, 0.217],
          [-0.127, 0.246 + j * 0.007, 0.214],
          [-0.074, 0.27 + j * 0.006, 0.202],
        ],
        0.0038,
        gloss,
        9,
      )
    }
    b.sweep(
      [
        [0.109, 0.249, 0.224],
        [0.147, 0.222, 0.231],
        [0.166, 0.199, 0.235],
      ],
      0.003,
      mix(h, white, 0.047),
      8,
    )
  } else if (id === 1) {
    b.ball(0.027, 0.118, -0.294, 0.134, 0.146, 0.12, c, 19)
    b.ball(0.044, 0.056, -0.404, 0.147, 0.237, 0.124, h, 22, [0.38, 0.03, 0.14])
    b.ball(0.137, -0.116, -0.43, 0.087, 0.132, 0.086, dark, 17, [0.51, 0, 0.632])
    for (const d of mirror) {
      b.ball(d * 0.115, 0.175, 0.174, 0.176, 0.067, 0.074, h, 22, [0, d * 0.38, -0.49 * d])
      b.ball(0.21 * d, 0.09, 0.113, 0.037, 0.113, 0.059, h, 16, [0, 0, 0.37 * d])
    }
    b.box(0.206, 0.142, 0.193, 0.019, 0.077, 0.018, brass, 0.008, [0, 0.08, -0.66])
    b.box(0.237, 0.126, 0.174, 0.015, 0.056, 0.016, brass, 0.007, [0, 0.08, -0.66])
  } else {
    for (const d of mirror) {
      b.ball(0.269 * d, 0.081, -0.138, 0.091, 0.1, 0.091, c, 17)
      b.ball(0.34 * d, 0.017, -0.196, 0.104, 0.167, 0.106, h, 19, [0.22, 0.12, 0.46 * d])
      b.ball(0.357 * d, -0.079, -0.232, 0.066, 0.131, 0.072, h, 15, [0.41, 0, -0.19 * d])
      b.ball(0.28 * d, 0.184, -0.131, 0.073, 0.061, 0.033, c, 15, [0, 0.17, 0.72 * d])
      b.ball(0.225 * d, 0.157, -0.082, 0.05, 0.038, 0.048, topRibbon(c), 14)
    }
    for (let i = -2; i <= 2; i++)
      b.ball(i * 0.077, 0.184 - 0.014 * Math.abs(i), 0.207 - 0.019 * i * i, 0.077, 0.071, 0.053, h, 17, [
        0.146,
        0,
        -0.177 * i,
      ])
  }
}
const topRibbon = (c) => mix(c, white, 0.26)
function face(b, id, skin, h, c) {
  const pink = mix(skin, '#ff786e', 0.49)
  b.ball(0, 0, 0, 0.273, 0.246, 0.244, skin, 34)
  b.ball(0, -0.067, 0.025, 0.243, 0.172, 0.214, skin, 30)
  b.ball(0, -0.071, 0.237, 0.024, 0.017, 0.019, mix(skin, '#de7949', 0.16), 15)
  for (const d of mirror) {
    b.ball(d * 0.263, -0.037, 0.014, 0.049, 0.055, 0.034, skin, 16)
    b.ball(d * 0.28, -0.038, 0.037, 0.02, 0.032, 0.012, pink, 10)
    if (id === 1 || id === 3) b.ball(d * 0.279, -0.081, 0.042, 0.014, 0.017, 0.015, brass, 12)
    b.ball(d * 0.159, -0.079, 0.186, 0.043, 0.017, 0.009, pink, 19, [0, d * 0.59, 0.08])
    b.sweep(
      [
        [d * 0.062, 0.078, 0.229],
        [d * 0.1, 0.091, 0.213],
        [d * 0.137, 0.081, 0.194],
      ],
      0.009,
      h,
    )
  }
  b.sweep(
    [
      [-0.045, -0.119, 0.226],
      [-0.024, -0.132, 0.222],
      [0, -0.135, 0.223],
      [0.024, -0.131, 0.224],
      [0.045, -0.117, 0.227],
    ],
    0.008,
    '#843e39',
    13,
  )
  if (id === 0) {
    const rim = '#203d46'
    for (const d of mirror) {
      b.ring(0.105 * d, 0.006, 0.246, 0.09, 0.013, rim, [0, d * 0.225, 0], 32)
      b.rod([d * 0.198, 0.033, 0.22], [d * 0.265, 0.011, 0.028], 0.012, rim, 10)
      b.ball(d * 0.198, 0.012, 0.226, 0.012, 0.011, 0.013, brass, 10)
      b.sweep(
        [
          [d * 0.105 - 0.056, 0.04, 0.259 + 0.012 * d],
          [d * 0.105 - 0.039, 0.057, 0.258 + 0.009 * d],
          [d * 0.105 - 0.023, 0.065, 0.258 + 0.004 * d],
        ],
        0.0034,
        '#c8e3dc',
        8,
        6,
      )
    }
    b.sweep(
      [
        [-0.022, 0.016, 0.262],
        [0, 0.024, 0.262],
        [0.022, 0.016, 0.262],
      ],
      0.012,
      rim,
    )
  }
  hair(b, id, h, c)
}
function eyes(b, id, smile) {
  for (const d of mirror) {
    const x = d * 0.101
    if (smile === true || (smile === 'wink' && d < 0)) {
      b.sweep(
        [
          [d * 0.068, 0, 0.239],
          [x, 0.024, 0.23],
          [d * 0.137, 0.002, 0.208],
        ],
        0.011,
        eye,
      )
      continue
    }
    b.ball(x, 0.002, 0.224, 0.035, 0.049, 0.018, eye, 18, [0, d * 0.362, 0])
    b.ball(x, -0.014, 0.233, 0.026, 0.03, 0.012, '#594032', 15, [0, d * 0.362, 0])
    b.ball(x, 0.006, 0.234, 0.025, 0.034, 0.013, '#232333', 17, [0, d * 0.362, 0])
    b.ball(x - 0.009, 0.023, 0.248 - (d < 0 ? 0.006 : 0), 0.0095, 0.012, 0.008, white, 12)
    b.ball(x + 0.009, -0.021, 0.245 - (d > 0 ? 0.005 : 0), 0.005, 0.005, 0.005, ivory, 10)
    if (id === 1 || id === 3)
      b.sweep(
        [
          [x, 0.04, 0.227],
          [x + d * 0.031, 0.031, 0.213],
          [x + d * 0.048, 0.039, 0.201],
        ],
        0.006,
        eye,
        6,
      )
  }
}

function outfit(b, id, c, skin) {
  const lining = mix(c, graphite, 0.25)
  b.drum(0, 0.35, 0, 0.067, 0.129, skin, 15)
  b.box(0, 0.169, 0, 0.278, 0.327, 0.204, c, 0.057)
  b.box(0, 0.047, 0, 0.281, 0.043, 0.216, lining, 0.017)
  b.box(0, 0.199, 0.103, 0.071, 0.232, 0.017, white, 0.007)
  b.box(0, 0.109, 0.115, 0.094, 0.049, 0.016, graphite, 0.007)
  for (const side of mirror) {
    b.box(0.052 * side, 0.284, 0.105, 0.083, 0.051, 0.026, ivory, 0.006, [0, 0, side * 0.65])
    b.box(0.036 * side, 0.239, 0.116, 0.012, 0.172, 0.012, graphite, 0.003, [0, 0, side * 0.322])
  }
  b.box(0.002, 0.139, 0.121, 0.092, 0.071, 0.022, ivory, 0.008)
  b.box(-0.017, 0.14, 0.135, 0.032, 0.042, 0.012, lining, 0.002)
  for (const dy of [0.126, 0.148]) b.box(0.021, dy, 0.133, 0.023, 0.006, 0.009, graphite)
  b.box(0.083, 0.188, 0.1, 0.058, 0.058, 0.016, lining, 0.006)
  b.box(0.083, 0.213, 0.111, 0.055, 0.009, 0.014, white)
  b.box(0.09, 0.228, 0.109, 0.008, 0.024, 0.009, brass, 0.002)
  b.box(-0.097, 0.234, 0.102, 0.043, 0.021, 0.011, lining, 0.004)
  b.ball(-0.1, 0.235, 0.11, 0.011, 0.011, 0.005, brass, 11)
  b.box(-0.087, 0.088, 0.103, 0.064, 0.014, 0.014, lining, 0.004)
  if (id === 1 || id === 3) {
    b.drum(0, 0.024, 0, 0.169, 0.113, lining, 20, 0.13)
    b.ring(0, 0.075, 0, 0.129, 0.009, brass)
  } else {
    b.box(0, 0.036, -0.002, 0.247, 0.103, 0.19, graphite, 0.033)
    b.box(0.067, 0.18, -0.095, 0.066, 0.196, 0.059, lining, 0.018, [0, 0, 0.13])
    b.box(-0.067, 0.18, -0.095, 0.066, 0.196, 0.059, lining, 0.018, [0, 0, -0.13])
    b.box(0, 0.191, -0.138, 0.197, 0.231, 0.104, mix(lining, graphite, 0.25), 0.039)
    b.box(0, 0.138, -0.199, 0.151, 0.084, 0.041, c, 0.014)
    b.box(0, 0.249, -0.193, 0.097, 0.022, 0.015, brass, 0.005)
    b.sweep(
      [
        [-0.064, 0.141, -0.221],
        [-0.047, 0.17, -0.221],
        [0.047, 0.17, -0.221],
        [0.064, 0.141, -0.221],
      ],
      0.004,
      ivory,
      12,
    )
    b.box(-0.042, 0.154, -0.226, 0.013, 0.028, 0.006, brass, 0.004)
    b.sweep(
      [
        [-0.043, 0.291, -0.14],
        [0, 0.33, -0.14],
        [0.043, 0.291, -0.14],
      ],
      0.013,
      lining,
      12,
    )
  }
}

function limbs(id, parent, torso, mat, side) {
  const c = ink[id],
    skin = team[id].skin,
    pants = id % 2 ? '#37384b' : '#384e60'
  const arm = group(torso, side * 0.152, 0.254, 0)
  const forearm = group(arm, 0, -0.148, 0)
  part(arm, mat, (b) => {
    b.ball(0, 0, 0, 0.066, 0.069, 0.074, c, 13)
    b.drum(0, -0.07, 0, 0.056, 0.137, c, 15, 0.071)
  })
  part(forearm, mat, (b) => {
    b.ball(0, 0, 0, 0.057, 0.056, 0.055, c, 14)
    b.drum(0, -0.05, 0, 0.046, 0.111, c, 14, 0.055)
    b.drum(0, -0.098, 0, 0.05, 0.032, white, 14)
    if (side === 1) {
      b.drum(0, -0.119, 0, 0.052, 0.018, graphite, 14)
      b.drum(0.05, -0.119, 0, 0.023, 0.014, brass, 14, 0.023, [0, 0, PI / 2])
      b.drum(0.059, -0.119, 0, 0.018, 0.004, mix('#44657c', white, 0.21), 14, 0.018, [0, 0, PI / 2])
      b.box(0.063, -0.115, 0.003, 0.003, 0.014, 0.003, ivory)
      b.box(0.063, -0.121, -0.002, 0.003, 0.003, 0.01, ivory)
    }
    b.ball(0, -0.153, 0, 0.05, 0.061, 0.056, skin, 17)
    b.ball(-0.022 * side, -0.143, 0.048, 0.023, 0.034, 0.024, skin, 12, [-0.32, 0, 0])
  })
  const leg = group(parent, side * 0.078, 0, 0),
    calf = group(leg, 0, -0.162, 0),
    shoe = group(calf, 0, -0.16, 0)
  part(leg, mat, (b) => {
    b.drum(0, -0.071, 0, 0.061, 0.178, pants, 13, 0.068)
    b.ball(0, -0.151, 0, 0.061, 0.058, 0.061, pants, 12)
  })
  part(calf, mat, (b) => {
    b.drum(0, -0.076, 0, 0.05, 0.153, pants, 14, 0.059)
    b.drum(0, -0.149, 0, 0.051, 0.049, white, 14)
    b.drum(0, -0.131, 0, 0.052, 0.012, c, 14)
  })
  part(shoe, mat, (b) => {
    b.box(0, -0.022, 0.03, 0.135, 0.084, 0.202, mix(c, graphite, 0.5), 0.036)
    b.box(0, -0.054, 0.028, 0.142, 0.037, 0.214, sole, 0.016)
    b.box(0, -0.015, 0.096, 0.124, 0.047, 0.064, white, 0.02)
    for (const dz of [0.02, 0.05]) b.box(0, 0.019, dz, 0.066, 0.009, 0.013, white, 0.003)
  })
  return { arm, forearm, leg, calf, shoe, side }
}

// Two-joint inverse kinematics. The ankle reaches the pedal or pavement
// while the knee always bends toward the direction of travel.
export function strideAngles(down, forward) {
  const half = Math.acos(clamp(Math.hypot(down, forward) / 0.322, 0, 1))
  const thigh = -Math.atan2(forward, down) - half
  return [thigh, half * 2, -thigh - half * 2]
}
export const gestures = ['wave', 'cheer', 'bow']
export function sculpt(parent, mat, id) {
  const root = group(parent),
    pivot = group(root),
    torso = group(pivot)
  const head = group(torso, 0, 0.584, 0),
    c = ink[id],
    { skin, hair: h } = team[id]
  part(torso, mat, (b) => outfit(b, id, c, skin))
  part(head, mat, (b) => face(b, id, skin, h, c))
  const gaze = part(head, mat, (b) => eyes(b, id, false)),
    laugh = part(head, mat, (b) => eyes(b, id, true))
  const wink = part(head, mat, (b) => eyes(b, id, 'wink'))
  const joints = mirror.map((d) => limbs(id, pivot, torso, mat, d))
  const stars = mirror.map((side, i) => {
    const node = group(root)
    part(
      node,
      mat,
      (b) => {
        for (let j = 0; j < 4; j++)
          b.at(0, 0, 0, [0, 0, (j * PI) / 2], () =>
            b.drum(0, 0.037, 0, 0.037, 0.078, i ? '#ffbd34' : '#ffdc6e', 5, 0.001),
          )
      },
      false,
    )
    return node
  })
  function act(ride = 'walk', progress = 0, intensity = 0, gesture = null, time = 0, look = 0.205, dice = 1) {
    const car = ride === 'car',
      bike = ride === 'bike',
      walk = !bike && !car
    const wave = gesture === 'wave',
      cheer = gesture === 'cheer',
      bow = gesture === 'bow'
    const t = clamp(time, 0, 1)
    const tossing = gesture === 'throw'
    const {
      wind,
      lift: cast,
      ready,
      rebound,
    } = tossing ? throwPose(t) : { wind: 0, lift: 0, ready: 0, rebound: 0 }
    const strain = gesture ? Math.sin(PI * t) ** 0.75 : 0
    const raise = gesture ? Math.min(1, strain * 1.67) : 0
    const stride = progress * PI * 2,
      pedal = progress * PI * 1.62
    const bend = bow ? Math.sin(PI * t) ** 2 : 0
    const jump = cheer ? Math.abs(Math.sin(PI * 2 * t)) * strain : 0
    const bounce = walk
      ? Math.abs(Math.sin(stride)) * 0.024 * intensity
      : bike
        ? Math.sin(pedal * 2) * 0.009 * intensity
        : 0
    const base = car ? 0.302 : bike ? 0.566 : 0.374
    pivot.position.y = base + bounce + 0.218 * jump - 0.047 * bend
    torso.rotation.set(
      (bike ? 0.281 : car ? 0.02 : 0.044 * intensity) + bend * 0.87,
      walk ? 0.084 * Math.cos(stride) * intensity : 0,
      wave ? -0.118 * raise : 0.021 * Math.sin(stride) * intensity,
    )
    head.rotation.set(
      -look - (bike ? 0.34 : 0) - 0.184 * jump + 0.18 * bend,
      (wave ? 0.13 * Math.sin(TAU * t) : 0) + 0.038 * intensity * Math.sin(stride),
      wave ? 0.16 * strain : -0.08 * jump,
    )
    if (tossing) {
      pivot.position.y += -0.063 * wind + 0.025 * cast - 0.026 * rebound
      torso.rotation.x = 0.125 * wind - 0.092 * cast + 0.05 * rebound
      head.rotation.x += 0.24 * ready + 0.09 * wind - 0.45 * cast + 0.175 * rebound
      head.rotation.y = 0.23 * (1 - ready)
      head.rotation.z = -0.04 * wind + 0.045 * rebound
    }
    wink.visible = wave && t > 0.42 && t < 0.586
    laugh.visible = ((cheer || bow) && t > 0.15 && t < 0.8) || (tossing && t > 0.78)
    gaze.visible = !laugh.visible && !wink.visible
    for (const [i, star] of stars.entries()) {
      star.visible = cheer && strain > 0.025
      star.scale.setScalar(strain * (1 + 0.18 * Math.sin(6 * PI * t + i)))
      star.position.set(
        (i ? 0.366 : -0.405) * (1 + 0.3 * t),
        1.02 + 0.348 * jump + 0.166 * i + t * 0.073,
        0.121,
      )
      star.rotation.z = t * PI * 0.61 * (i ? 1 : -1)
    }
    for (const { side: d, arm, forearm, leg, calf, shoe } of joints) {
      const swing = Math.cos(stride) * d * intensity
      const lift = cheer ? raise : wave && d < 0 ? raise : 0
      const wiggle = wave ? Math.sin(t * PI * 7) * 0.396 * lift : 0
      arm.rotation.order = 'ZXY'
      arm.rotation.set(
        car ? -1.27 : bike ? -1.06 : 0.39 * swing - 0.059 - lift * 0.31 - 0.273 * bend,
        0,
        d * (0.17 + (cheer ? 2.18 : 1.71) * lift + wiggle),
      )
      forearm.rotation.set(
        car ? -0.22 : bike ? -0.312 : -0.184 - 0.18 * intensity - 0.21 * lift,
        0,
        d * (0.41 * lift + wiggle),
      )
      if (tossing && ready > 0) {
        const [shoulder, elbow] = holdArm(
          0.238 + 0.042 * cast - 0.021 * wind,
          0.137 - 0.25 * cast + 0.028 * wind,
        )
        arm.rotation.x = arm.rotation.x * (1 - ready) + ready * shoulder
        arm.rotation.z = d * (0.16 + ready * (0.308 + 0.071 * cast + (dice > 1 ? 0.25 : 0)))
        forearm.rotation.x = forearm.rotation.x * (1 - ready) + ready * elbow
        forearm.rotation.z = d * (0.39 + 0.26 * cast + (dice > 1 ? 0.36 : 0)) * ready
      }
      leg.visible = !car
      if (car) continue
      const crank = pedal + (d > 0 ? 0 : PI)
      const down = bike
        ? 0.208 + 0.077 * Math.cos(crank)
        : pivot.position.y - 0.073 - 0.081 * Math.max(0, -Math.sin(stride) * d) * intensity - 0.285 * jump
      const forward = bike ? 0.069 + 0.077 * Math.sin(crank) : swing * 0.129 + 0.045 * jump
      const [a, k, f] = strideAngles(down, forward)
      leg.rotation.x = a
      calf.rotation.x = k
      shoe.rotation.x =
        f + (bike ? 0.058 * Math.sin(crank) : 0.08 * intensity * Math.sin(stride) * d + 0.345 * jump)
      leg.rotation.z = d * (jump * 0.221 + (bike ? 0.077 : 0.021))
    }
  }
  act()
  function hands() {
    root.updateWorldMatrix(true, true)
    const palms = joints.map(({ forearm }) => forearm.localToWorld(new T.Vector3(0, -0.153, 0)))
    return palms[0].lerp(palms[1], 0.5)
  }
  return { root, head, act, hands }
}
