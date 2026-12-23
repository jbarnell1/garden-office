import { arch } from './terrace-arcade.js'
import { turn } from './atelier-kit.js'
import { blade } from './garden-craft.js'
import { finish } from './architecture.js'
const { PI, cos, sin } = Math
const {
  shade: clay,
  post: plaster,
  trim: teal,
  swatches: [orange, gold, sea, blue],
} = finish('socal')
const cream = 0xffefcc
function citrus(k, x, mini) {
  const z = 0.32
  k.add(
    turn(
      [
        [0, 44, clay],
        [152, 44, clay],
        [204, 349, orange],
        [222, 351, clay],
        [216, 394, clay],
        [194, 398, cream],
        [183, 367, cream],
        [0, 367, 0x754b37],
      ],
      16,
    ),
    clay,
    x,
    0,
    z,
  )
  k.line(0x995437, 0.043, [x, 0.35, z], [x - 0.064, 0.78, z], [x + 0.03, 1.24, z])
  for (let j = 0; j < (mini ? 9 : 19); j++) {
    const a = j * 2.4,
      r = 0.259 - 0.011 * j,
      u = x + r * cos(a),
      v = z + r * 1.28 * sin(a),
      h = 0.93 + 0.031 * j
    k.line(0xb57245, 0.013, [x, 0.761 + j * 0.019, z], [u, h, v])
    for (let n = 0; n < (mini ? 4 : 7); n++) {
      const len = 0.136 + 0.1 * sin(1.6 * n + j) ** 2
      blade(k, [0x40704d, 0x89a947, 0x589257][n % 3], u, h, v, len * 0.27, len, 0.4 + 0.26 * n, n * 2.4 - a)
    }
    if (j % 2 === 0) {
      k.orb(j % 3 ? 0xfa8f23 : gold, u, h - 0.04, v, 0.075, 0.079, 0.075)
      blade(k, 0x337348, u, h + 0.019, v, 0.029, 0.101, 1.27, a)
    }
  }
}
// Stucco arcade in three courses with a terracotta reveal. Build each
// side of the vault from its spring line to avoid a tubular silhouette.
function arcade(k) {
  for (const side of [-1, 1]) {
    const x = side * 1.37
    k.box(plaster, x, 0.753, -0.682, 0.243, 1.433, 0.291)
    for (const [y, w, h, tint] of [
      [0.14, 0.332, 0.19, clay],
      [0.251, 0.304, 0.044, cream],
      [1.37, 0.299, 0.092, teal],
      [1.455, 0.344, 0.073, cream],
    ])
      k.box(tint, x, y, -0.682, w, h, w + 0.031)
  }
  for (const [r, R, depth, c] of [
    [1.24, 1.51, 0.293, plaster],
    [1.2, 1.245, 0.311, clay],
    [1.48, 1.554, 0.33, orange],
  ]) {
    arch(k, 0, 1.46, -0.682, r, R, 0.62, depth, c)
  }
  for (let i = 0; i < 13; i++) {
    const a = ((i + 1) * PI) / 14
    k.box(
      i % 2 ? teal : gold,
      1.356 * cos(a),
      1.461 + 0.84 * sin(a),
      -0.531,
      0.079,
      0.079,
      0.016,
      0,
      0,
      PI / 4,
    )
  }
}
function fountain(k) {
  const z = 0.174
  const water = 0x7bcccb
  const base = [
    [0, 43, clay],
    [755, 43, clay],
    [752, 65, cream],
    [715, 79, cream],
    [649, 79, blue],
    [629, 119, teal],
    [621, 271, sea],
    [657, 271, cream],
    [657, 317, cream],
    [568, 317, cream],
    [565, 267, sea],
    [0, 267, water],
  ]
  k.add(turn(base, 12), teal, 0, 0, z)
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) * PI) / 6
    const x = sin(a),
      v = cos(a)
    k.box(blue, 0.606 * x, 0.193, z + 0.606 * v, 0.293, 0.118, 0.019, 0, a)
    k.box(cream, 0.621 * x, 0.193, z + 0.621 * v, 0.076, 0.076, 0.013, 0, a, 0)
    for (const u of [-1, 1])
      k.box(
        i % 2 ? orange : gold,
        0.62 * x + 0.094 * u * v,
        0.193,
        z + 0.62 * v - 0.094 * u * x,
        0.028,
        0.083,
        0.014,
        0,
        a,
      )
  }
  k.add(
    turn(
      [
        [0, 269, blue],
        [172, 269, blue],
        [174, 319, teal],
        [97, 367, teal],
        [75, 486, cream],
        [121, 526, cream],
        [114, 563, blue],
        [281, 610, teal],
        [322, 679, teal],
        [331, 703, cream],
        [322, 727, cream],
        [302, 718, sea],
        [281, 698, water],
        [0, 698, water],
      ],
      24,
    ),
    teal,
    0,
    0,
    z,
  )
  k.pot(gold, 0, 0.741, z, 0.048, 0.079, 0.094)
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4
    k.line(
      0xb1efe8,
      0.011,
      ...[0.258, 0.326, 0.384, 0.43, 0.474].map((r, i) => [
        r * sin(a),
        [0.697, 0.738, 0.695, 0.573, 0.275][i],
        z + r * cos(a),
      ]),
    )
    k.ring(0xb6f4eb, 0.474 * sin(a), 0.27, z + 0.474 * cos(a), 0.049)
  }
}

export function sunCourt(k, mini) {
  arcade(k)
  for (const side of [-1, 1]) {
    const x = 1.538 * side
    k.box(plaster, x, 0.202, 0.099, 0.152, 0.319, 1.491)
    k.box(clay, x, 0.383, 0.099, 0.164, 0.044, 1.514)
    citrus(k, 1.261 * side, mini)
  }
  fountain(k)
}
