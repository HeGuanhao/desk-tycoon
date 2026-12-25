// Miniature convertible. Model axes point toward the bonnet, near door,
// and roof. Draw the far axle first and the two near wheels last.
import { shade, round } from './town.js'

export function roadster(t, driver, bearing = 0.52) {
  const a = Math.cos(bearing),
    b = Math.sin(bearing)
  const point = (x, y, z) => [round(x * a - y * b), round(0.54 * (x * b + y * a) - 0.88 * z - 14)]
  const face = (vertices, c, edge = c, w = 1) =>
    `<polygon points="${vertices.map((p) => point(...p).join(',')).join(' ')}" fill="${c}" stroke="${edge}" stroke-width="${w}"/>`
  const line = (vertices, c, w = 2) =>
    `<polyline points="${vertices.map((p) => point(...p).join(',')).join(' ')}" stroke="${c}" fill="none" stroke-width="${w}"/>`
  const tyre = (x, y) => {
    const [u, v] = point(x, y, 12)
    return `<g transform="matrix(${a} ${b * 0.54} 0 .92 ${u} ${v})">
      <circle r="14.5" cx="${(6 * b) / a}" cy="-3" fill="#212f37"/>
      <circle r="14.6" fill="#2d3943" stroke="#15232c" stroke-width="1.5"/>
      <circle r="9.2" fill="#aebec4" stroke="#46575e" stroke-width="1.8"/>
      <g class="rim" stroke="#f4fafc" stroke-width="2.5">
        <path d="M-7 0H7M0-7V7M-5-5 5 5M5-5-5 5"/>
        <circle r="3.6" fill="#637783" stroke="none"/>
      </g>
    </g>`
  }
  const paint = t.coat,
    side = shade(paint, -0.15),
    bright = shade(paint, 0.39)
  const rear = b < 0
  const seat = `    ${face(
    [
      [-35, -17, 31],
      [-35, -17, 59],
      [-35, 15, 59],
      [-35, 15, 31],
    ],
    '#566e79',
    '#35464d',
    3,
  )}
    ${line(
      [
        [-36, -16, 59],
        [-36, 14, 59],
      ],
      '#a0b4bb',
      3,
    )}
`
  const windshield = `    ${face(
    [
      [26, -20, 37],
      [14, -19, 57],
      [14, 19, 57],
      [26, 20, 37],
    ],
    '#afd9e0a0',
    '#e4f7f9',
    2,
  )}
    ${line(
      [
        [27, 20, 37],
        [14, 19, 57],
        [14, -19, 57],
        [27, -20, 37],
      ],
      t.edge,
      3,
    )}
    ${line(
      [
        [17, -9, 55],
        [24, -1, 41],
      ],
      '#efffff',
      3,
    )}
    ${face(
      [
        [24, -22, 39],
        [54, -21, 34],
        [59, -16, 31],
        [59, 17, 31],
        [54, 22, 34],
        [24, 22, 39],
      ],
      bright,
    )}
    ${line(
      [
        [30, 13, 39],
        [51, 13, 35],
      ],
      '#ffffffb5',
      2.3,
    )}
`
  const grille = `    ${face(
    [
      [58, -21, 11],
      [58, -21, 31],
      [58, 21, 31],
      [58, 21, 11],
    ],
    side,
    t.edge,
    2,
  )}
    ${face(
      [
        [59, -9, 13],
        [59, -11, 23],
        [59, 11, 23],
        [59, 9, 13],
      ],
      '#354955',
    )}
    ${line(
      [
        [60, -18, 11],
        [60, 18, 11],
      ],
      '#e2e8e9',
      4,
    )}
    ${[-15, 15].map((y) => `<ellipse transform="translate(${point(59, y, 25).join(' ')})" rx="4.5" ry="5.4" fill="#fff9d1" stroke="#fbfffc" stroke-width="2"/>`).join('')}
`
  const trunk = `<g class="rear">
    ${face(
      [
        [-57, -21, 10],
        [-57, -21, 32],
        [-57, 21, 32],
        [-57, 21, 10],
      ],
      side,
      t.edge,
      2,
    )}
    ${face(
      [
        [-57, -21, 32],
        [-48, -21, 39],
        [-48, 21, 39],
        [-57, 21, 32],
      ],
      bright,
    )}
    ${line(
      [
        [-58, -19, 11],
        [-58, 19, 11],
      ],
      '#d1dbdd',
      4,
    )}
    ${line(
      [
        [-58, -18, 27],
        [-58, -11, 27],
      ],
      '#ff8567',
      5,
    )}
    ${line(
      [
        [-58, 11, 27],
        [-58, 18, 27],
      ],
      '#ff8567',
      5,
    )}
    ${line(
      [
        [-58, -6, 21],
        [-58, 6, 21],
      ],
      '#fff2cc',
      6,
    )}
    </g>`
  const [dx, dy] = point(-5, 6, 67)
  return `<g stroke-linecap="round" stroke-linejoin="round">
    ${tyre(-33, -21)}${tyre(35, -21)}
    ${face(
      [
        [-55, -20, 9],
        [55, -20, 9],
        [55, 20, 9],
        [-55, 20, 9],
      ],
      '#334451',
    )}
    ${face(
      [
        [-56, -22, 12],
        [-56, -22, 36],
        [-41, -22, 39],
        [21, -22, 39],
        [57, -22, 31],
        [58, -22, 12],
      ],
      t.ink,
      t.edge,
      2,
    )}
    ${face(
      [
        [-56, -22, 36],
        [-43, -22, 39],
        [-43, 22, 39],
        [-56, 22, 36],
      ],
      bright,
    )}
    ${face(
      [
        [-42, -20, 38],
        [23, -20, 38],
        [23, 20, 38],
        [-42, 20, 38],
      ],
      '#365361',
      t.edge,
      2,
    )}
    ${rear ? windshield : seat}
    <g transform="translate(${dx} ${dy}) scale(.78)">${driver}</g>
    ${rear ? seat : windshield}
    ${face(
      [
        [-56, 22, 12],
        [-57, 22, 32],
        [-48, 22, 38],
        [-29, 22, 38],
        [-21, 22, 34],
        [18, 22, 34],
        [26, 22, 39],
        [52, 22, 34],
        [59, 20, 30],
        [59, 20, 12],
      ],
      paint,
      t.edge,
      2.1,
    )}
    ${face(
      [
        [-56, 22, 13],
        [-55, 22, 21],
        [58, 22, 21],
        [58, 22, 12],
      ],
      side,
    )}
    ${line(
      [
        [-54, 23, 12],
        [56, 23, 12],
      ],
      t.edge,
      4,
    )}
    ${line(
      [
        [-19, 23, 34],
        [-18, 23, 19],
        [15, 23, 19],
        [19, 23, 34],
      ],
      side,
      1.8,
    )}
    ${line(
      [
        [-13, 23, 30],
        [-5, 23, 30],
      ],
      '#f6fdff',
      3.3,
    )}
    ${line(
      [
        [-51, 23, 34],
        [-31, 23, 34],
      ],
      bright,
      3,
    )}
    ${line(
      [
        [-54, 23, 29],
        [-49, 23, 29],
      ],
      '#ed8563',
      5,
    )}
    ${rear ? trunk : grille}
    ${tyre(-33, 24)}${tyre(35, 24)}
    ${line(
      [
        [19, 22, 37],
        [14, 29, 41],
      ],
      '#394951',
      3,
    )}
    ${line(
      [
        [12, 29, 42],
        [19, 29, 42],
      ],
      bright,
      5,
    )}
  </g>`
}

// Model the bicycle in the same frame as the convertible. Each pedal
// describes a circle in the plane of its wheel. Solve the rider's knee
// as the intersection of the thigh and shin arcs in that plane.
const project = (bearing, x, y, z) => {
  const a = Math.cos(bearing),
    b = Math.sin(bearing)
  return [round(x * a - y * b), round(0.54 * (x * b + y * a) - 0.92 * z - 9)]
}
export function pedalPose(bearing, phase, near) {
  const side = near ? 1 : -1
  const foot = [-2 + side * 9 * Math.cos(phase), side * 7, 25 - side * 9 * Math.sin(phase)]
  const hip = [-14, side * 6, 51]
  const dx = foot[0] - hip[0],
    dz = foot[2] - hip[2],
    d = Math.hypot(dx, dz)
  const bend = Math.sqrt(Math.max(0, 20.5 ** 2 - (d / 2) ** 2))
  const knee = [hip[0] + dx / 2 - (dz / d) * bend, side * 7, hip[2] + dz / 2 + (dx / d) * bend]
  const pt = (p) => project(bearing, ...p).join(' ')
  return {
    leg: `M${pt(hip)}L${pt(knee)}L${pt(foot)}`,
    pedal: `M${pt([-2, side * 4, 21])}L${pt([foot[0], foot[1], foot[2] - 4])}`,
    boot: `translate(${pt(foot)})`,
  }
}
export function bicycle(t, rider, bearing) {
  const a = Math.cos(bearing),
    b = Math.sin(bearing)
  const pt = (x, y, z) => project(bearing, x, y, z).join(' ')
  const rod = (points, c, w) =>
    `<polyline points="${points.map((p) => pt(...p)).join(' ')}" stroke="${c}" stroke-width="${w}"/>`
  const face = (points, c) =>
    `<polygon points="${points.map((p) => pt(...p)).join(' ')}" fill="${c}" stroke="#8a6242" stroke-width="1.5"/>`
  const wheel = (x) => `<g transform="matrix(${a} ${b * 0.54} 0 .92 ${pt(x, 0, 21)})">
    <circle r="20" cx="${(3 * b) / a}" cy="-1.5" fill="#e9f5f34d" stroke="#23323c" stroke-width="5.5"/>
    <circle r="20" stroke="#485c68" stroke-width="4.3"/>
    <circle r="17.3" stroke="#f6ffff" stroke-width="1.7"/>
    <g class="rim" stroke="#7995a0" stroke-width="1.35">
      <path d="M0-16v32M-16 0h32M-11-11 11 11M-11 11 11-11"/>
      <path d="M-13-10l5-4" stroke="#ffa341" stroke-width="3"/>
    </g>
    <circle r="4" fill="#3d5161" stroke="#d0dce0" stroke-width="1.6"/>
  </g>`
  const leg = (near) => {
    const pose = pedalPose(bearing, 0.65, near)
    return `<g class="pedal-leg">
      <path d="${pose.pedal}" stroke="#536774" stroke-width="3.4"/>
      <path d="${pose.leg}" stroke="${near ? '#435c70' : '#2c4257'}" stroke-width="10"/>
      <g transform="${pose.boot}">
        <path d="M-4 0h11" stroke="#263b4d" stroke-width="7"/>
        <path d="M-5 3h13" stroke="white" stroke-width="2.4"/>
        <path d="M-4 6H6" stroke="#354756" stroke-width="2.8"/>
      </g></g>`
  }
  const frame = [
    [-37, 0, 21],
    [-2, 0, 21],
    [21, 0, 46],
    [-13, 0, 46],
    [-37, 0, 21],
  ]
  const fork = [
    [37, 0, 21],
    [21, 0, 46],
    [18, 0, 57],
  ]
  const arm = (near) => {
    const s = near ? 1 : -1
    const path = [
      [-8, s * 9, 65],
      [2, s * 11, 57],
      [18, s * 11, 59],
    ]
    return (
      rod(path, t.edge, 10.6) +
      rod(path, near ? t.coat : t.ink, 7.4) +
      `<circle transform="translate(${pt(18, s * 11, 59)})" r="4.5" stroke="${t.edge}" stroke-width="1.6" fill="${t.skin}"/>`
    )
  }
  const basket =
    face(
      [
        [29, -9, 52],
        [45, -9, 52],
        [45, 9, 52],
        [29, 9, 52],
      ],
      '#fddeb0',
    ) +
    face(
      [
        [29, 9, 52],
        [45, 9, 52],
        [42, 8, 40],
        [32, 8, 40],
      ],
      '#c99b6e',
    ) +
    (b > 0
      ? face(
          [
            [45, -9, 52],
            [45, 9, 52],
            [42, 8, 40],
            [42, -8, 40],
          ],
          '#ac774f',
        )
      : '') +
    rod(
      [
        [32, 9, 48],
        [42, 9, 48],
      ],
      '#f5dab6',
      1.8,
    ) +
    rod(
      [
        [33, 9, 44],
        [41, 9, 44],
      ],
      '#f5dab6',
      1.7,
    )
  return `<g data-bearing="${bearing}" stroke-linejoin="round" stroke-linecap="round" fill="none">
    ${arm(false)}${leg(false)}
    ${wheel(-37)}${wheel(37)}
    ${rod(
      [
        [-46, 0, 43],
        [-30, 0, 43],
      ],
      '#334852',
      3.6,
    )}
    ${rod(
      [
        [-44, 0, 43],
        [-37, 0, 21],
      ],
      '#426577',
      2.2,
    )}
    ${rod(
      [
        [-37, 2, 18],
        [-2, 2, 15],
        [-2, 2, 27],
        [-37, 2, 24],
      ],
      '#465a66',
      1.5,
    )}
    ${[
      frame,
      fork,
      [
        [-2, 0, 21],
        [-16, 0, 54],
      ],
    ]
      .map((path) => rod(path, t.edge, 7) + rod(path, t.coat, 4))
      .join('')}
    ${rod(
      [
        [-13, 0, 47],
        [21, 0, 47],
      ],
      '#ffffffb5',
      1.5,
    )}
    ${rod(
      [
        [-23, 0, 53],
        [-7, 0, 53],
      ],
      '#354d5b',
      6.5,
    )}
    ${rod(
      [
        [18, -13, 59],
        [18, 13, 59],
      ],
      '#354651',
      4,
    )}
    <circle transform="translate(${pt(-2, 3, 21)})" r="6" fill="#d6dfe4" stroke="#506271" stroke-width="2.5"/>
    ${b < 0 ? basket : ''}
    <g transform="translate(${pt(-13, 0, 32)})">${rider}</g>
    ${leg(true)}${arm(true)}${b > 0 ? basket : ''}
  </g>`
}
