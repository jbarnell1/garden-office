import * as T from './three.js'
import { mergeGeometries } from './merge.js'
import { leafBrush } from './leaf-shape.js'
import { arch } from './terrace-arcade.js'
import { turn } from './atelier-kit.js'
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
  const greens = [0x40704d, 0x89a947, 0x589257]
  const boughs = mini ? 9 : 19
  const coords = [],
    colors = [],
    leaf = leafBrush(coords, colors, mini ? 3 : 5)
  for (let j = 0; j < boughs; j++) {
    // Boughs reach furthest at the waist, so the head closes into a ball.
    const a = j * 2.4,
      up = (j + 0.5) / boughs,
      r = 0.07 + 0.2 * sin(PI * (0.16 + 0.78 * up)),
      u = x + r * cos(a),
      v = z + r * 1.18 * sin(a),
      h = 0.9 + 0.62 * up
    k.line(0xb57245, 0.0095, [x, 0.74 + j * 0.026, z], [x + 0.55 * (u - x), h - 0.05, z + 0.55 * (v - z)], [u, h, v])
    const tip = new T.Vector3(),
      heart = new T.Vector3(x, h - 0.02, z)
    for (let n = 0; n < (mini ? 5 : 13); n++) {
      const len = 0.13 + 0.05 * sin(1.6 * n + j) ** 2
      const turn = a + n * 2.4
      // Every other leaf sits further back along the bough and fills the middle.
      tip.set(u, h, v).lerp(heart, n % 2 ? 0.34 : 0)
      leaf(tip, turn, len, (n % 4) * 0.034 - 0.03 + 0.07 * up, len * 0.3, 0.02, greens[(n + j) % 3])
    }
    if (j % 2 === 0) {
      const out = 0.045
      const fx = u + out * cos(a),
        fz = v + out * sin(a)
      k.orb(j % 3 ? 0xfa8f23 : gold, fx, h - 0.075, fz, 0.056, 0.058, 0.056)
      k.pot(0x4d7a43, fx, h - 0.016, fz, 0.009, 0.013, 0.012, 5)
    }
  }
  k.add(foliage(coords, colors), greens[0], 0, 0, 0)
}
// Both faces of every leaf, each lit from its own side. A few millimetres
// between them keep a leaf from shading itself.
function foliage(coords, colors) {
  const front = new T.BufferGeometry()
  front.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  front.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const back = front.clone()
  for (const { array } of [back.attributes.position, back.attributes.color])
    for (let i = 0; i < array.length; i += 9)
      for (let n = 0; n < 3; n++) [array[i + 3 + n], array[i + 6 + n]] = [array[i + 6 + n], array[i + 3 + n]]
  for (const [side, lift] of [[front, 0.0025], [back, -0.0025]]) {
    side.computeVertexNormals()
    side.translate(0, lift, 0)
    // The rest of the court shares its corners, and one loose piece would undo that.
    side.setIndex(Array.from({ length: side.attributes.position.count }, (_, i) => i))
  }
  return mergeGeometries([front, back])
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
