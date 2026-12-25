import { T, part, group, graphite, white, ivory, ink, brass, PI, TAU, mix } from './solid.js'
import { sculpt } from './tokens.js'

const sides = [-1, 1],
  tire = '#253545',
  alloy = '#b9cbd4'
const hubAngle = [0, 0, PI / 2],
  axle = [0, PI / 2, 0]
function auto(parent, mat, c) {
  const wheels = []
  part(parent, mat, (b) => {
    b.box(0, 0.146, 0, 0.616, 0.135, 1.102, graphite, 0.043)
    b.box(0, 0.244, 0, 0.671, 0.221, 1.159, c, 0.062)
    b.box(0, 0.357, 0.355, 0.662, 0.135, 0.413, c, 0.046)
    b.box(0, 0.365, -0.466, 0.658, 0.132, 0.192, c, 0.038)
    b.box(0, 0.374, -0.111, 0.549, 0.102, 0.536, '#263640', 0.043)
    b.box(0, 0.432, -0.281, 0.407, 0.226, 0.082, '#ab613f', 0.031, [-0.134, 0, 0])
    b.box(0, 0.52, -0.281, 0.301, 0.123, 0.103, '#d6996a', 0.035)
    for (const d of sides) {
      // bumpers, paint lines, marker lights, mirrors
      b.box(0.304 * d, 0.377, -0.072, 0.061, 0.098, 0.637, c, 0.026)
      b.box(0.333 * d, 0.283, 0.008, 0.016, 0.056, 0.768, white, 0.006)
      b.box(0.344 * d, 0.353, -0.172, 0.016, 0.027, 0.121, alloy, 0.005)
      b.rod([0.281 * d, 0.449, 0.196], [0.353 * d, 0.505, 0.156], 0.016, graphite)
      b.box(0.377 * d, 0.515, 0.158, 0.107, 0.078, 0.076, c, 0.024)
      b.box(0.376 * d, 0.518, 0.118, 0.083, 0.061, 0.01, alloy, 0.003)
      b.box(0.143 * d, 0.435, 0.382, 0.054, 0.017, 0.319, ivory, 0.006)
      b.box(0.136 * d, 0.444, -0.464, 0.058, 0.015, 0.132, ivory, 0.006)
      b.box(0.176 * d, 0.172, -0.582, 0.124, 0.046, 0.023, graphite, 0.008)
      b.box(0.249 * d, 0.288, -0.58, 0.097, 0.075, 0.032, '#fc4d41', 0.012)
      b.box(0.23 * d, 0.286, 0.573, 0.117, 0.079, 0.017, alloy, 0.008)
      b.drum(0.229 * d, 0.292, 0.589, 0.044, 0.026, '#fff3bf', 16, 0.045, [PI / 2, 0, 0])
      b.rod([0.282 * d, 0.422, 0.252], [0.258 * d, 0.574, 0.158], 0.013, alloy, 10)
    }
    b.box(0, 0.499, 0.208, 0.507, 0.155, 0.02, '#8fc5d9', 0.006, [-0.49, 0, 0])
    b.box(0, 0.572, 0.166, 0.535, 0.024, 0.024, alloy, 0.006)
    b.box(0, 0.153, 0.581, 0.472, 0.047, 0.044, alloy, 0.012)
    b.box(0, 0.253, 0.579, 0.288, 0.095, 0.025, graphite, 0.009)
    for (let i = -3; i <= 3; i++) b.box(i * 0.035, 0.253, 0.592, 0.01, 0.075, 0.012, alloy)
    b.box(0, 0.255, -0.581, 0.193, 0.061, 0.022, ivory, 0.005)
    b.box(0, 0.17, -0.571, 0.576, 0.024, 0.053, alloy, 0.012)
    b.ring(0, 0.472, 0.141, 0.13, 0.016, graphite, [-0.38, 0, 0])
    b.rod([0, 0.391, 0.263], [0, 0.469, 0.153], 0.023, graphite)
  })
  for (const side of sides)
    for (const d of sides) {
      const wheel = group(parent, side * 0.321, 0.147, d * 0.354)
      part(wheel, mat, (b) => {
        b.drum(0, 0, 0, 0.146, 0.12, tire, 26, 0.146, hubAngle)
        b.ring(side * 0.057, 0, 0, 0.127, 0.018, tire, axle, 27)
        b.drum(side * 0.064, 0, 0, 0.092, 0.025, alloy, 22, 0.092, hubAngle)
        b.ring(side * 0.075, 0, 0, 0.076, 0.008, white, axle, 22)
        for (let j = 0; j < 5; j++)
          b.at(0, 0, 0, [(TAU * j) / 5, 0, 0], () => {
            b.box(side * 0.08, 0.048, 0, 0.009, 0.041, 0.022, graphite, 0.003)
          })
        b.drum(side * 0.084, 0, 0, 0.031, 0.015, c, 12, 0.031, hubAngle)
      })
      wheels.push(wheel)
    }
  return (distance) => {
    for (const wheel of wheels) wheel.rotation.x = distance / 0.146
  }
}
function cycle(parent, mat, c) {
  const wheels = [],
    cranks = []
  for (const side of sides) {
    const wheel = group(parent, 0, 0.18, 0.354 * side)
    part(wheel, mat, (b) => {
      b.ring(0, 0, 0, 0.158, 0.022, tire, axle, 28)
      b.ring(0, 0, 0, 0.135, 0.008, alloy, axle, 28)
      b.drum(0, 0, 0, 0.031, 0.068, graphite, 14, 0.031, hubAngle)
      for (let j = 0; j < 10; j++)
        b.rod(
          [0.009, 0, 0],
          [0, 0.137 * Math.cos((j * PI) / 5), 0.137 * Math.sin((j * PI) / 5)],
          0.0046,
          alloy,
          5,
        )
    })
    wheels.push(wheel)
    const pedal = group(parent, 0, 0.281, 0.012)
    part(pedal, mat, (b) => {
      b.rod([side * 0.067, 0, 0], [side * 0.067, -0.077 * side, 0], 0.009, alloy)
      b.rod([side * 0.067, -0.077 * side, 0], [side * 0.16, -0.077 * side, 0], 0.016, graphite, 8)
    })
    cranks.push(pedal)
  }
  part(parent, mat, (b) => {
    for (const d of sides) {
      b.rod([d * 0.044, 0.18, -0.354], [d * 0.044, 0.281, 0.01], 0.013, c)
      b.rod([d * 0.044, 0.18, -0.354], [0, 0.487, -0.095], 0.012, c)
      b.rod([d * 0.045, 0.18, 0.354], [0, 0.52, 0.25], 0.016, c)
      b.rod([0.091 * d, 0.668, 0.298], [0.241 * d, 0.688, 0.288], 0.019, tire)
    }
    b.rod([0, 0.281, 0.013], [0, 0.518, 0.253], 0.022, c)
    b.rod([0, 0.473, -0.08], [0, 0.51, 0.25], 0.021, c)
    b.rod([0, 0.281, 0.01], [0, 0.546, -0.09], 0.023, c)
    b.rod([0, 0.45, 0.269], [0, 0.662, 0.22], 0.014, alloy)
    b.rod([-0.181, 0.686, 0.288], [0.181, 0.686, 0.288], 0.014, alloy)
    b.rod([0, 0.65, 0.229], [0, 0.686, 0.288], 0.016, alloy)
    b.box(0, 0.55, -0.092, 0.162, 0.067, 0.201, '#794431', 0.028)
    b.drum(0, 0.281, 0.012, 0.059, 0.127, graphite, 16, 0.059, hubAngle)
    b.ring(0.064, 0.281, 0.012, 0.044, 0.008, alloy, axle)
    b.drum(0, 0.554, 0.317, 0.041, 0.079, brass, 16, 0.042, [PI / 2, 0, 0])
    b.drum(0, 0.554, 0.361, 0.035, 0.016, '#fff3bb', 16, 0.035, [PI / 2, 0, 0])
    for (let j = 0; j < 2; j++)
      b.rod([0.042, 0.18 + j * 0.053, -0.354], [0.061, 0.232 + j * 0.093, 0.013], 0.005, graphite, 5)
  })
  return (distance) => {
    for (const w of wheels) w.rotation.x = distance / 0.18
    for (const p of cranks) p.rotation.x = -distance * PI * 1.62
  }
}

export function figurine(parent, mat, id) {
  const root = group(parent),
    body = sculpt(root, mat, id)
  const stand = part(root, mat, (b) => {
    b.drum(0, 0.028, 0, 0.322, 0.056, ink[id], 35)
    b.ring(0, 0.056, 0, 0.303, 0.018, white, undefined, 36)
    b.drum(0, 0.059, 0, 0.292, 0.017, mix(ink[id], white, 0.19), 36)
  })
  const modes = {}
  function ride(kind) {
    if (!modes[kind]) {
      const shape = group(root)
      const spin = kind === 'car' ? auto(shape, mat, ink[id]) : cycle(shape, mat, ink[id])
      modes[kind] = { shape, spin }
      shape.traverse((n) => {
        n.castShadow = false
        n.receiveShadow = false
      })
    }
    return modes[kind]
  }
  // Contact shading follows the miniature. The static sunlight map should
  // never need a redraw merely because the occupant waved or moved.
  root.traverse((n) => {
    n.castShadow = false
    n.receiveShadow = false
  })
  let last
  function pose(kind = 'walk', distance = 0, amp = 0, action = null, t = 0, look = 0.26, dice = 1) {
    if (last !== kind) {
      stand.visible = kind === 'walk'
      if (kind !== 'walk') ride(kind)
      for (const [type, m] of Object.entries(modes)) m.shape.visible = kind === type
      const car = kind === 'car',
        bike = kind === 'bike'
      body.root.scale.setScalar(car ? 0.836 : 1)
      body.root.position.set(0, car ? 0.144 : bike ? 0.012 : 0.069, car ? -0.095 : bike ? -0.076 : 0)
      last = kind
    }
    modes[kind]?.spin(distance)
    body.act(kind, distance, amp, action, t, look, dice)
  }
  pose()
  return { root, pose, head: body.head, hands: body.hands }
}
