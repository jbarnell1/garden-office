import * as T from './three.js'
import { loft, blade } from './garden-craft.js'
import { turn } from './atelier-kit.js'
import { cushion } from './porch-cushion.js'
import { finish } from './architecture.js'

const {
  post: cream,
  rail: navy,
  trim: blue,
  swatches: [red, bone, sea],
} = finish('atlantic')
const brass = 0xc49155,
  pine = 0xe0a16e,
  dark = 0x6e4937
const { PI, sin, cos } = Math

// Fanned back slats on two raked runners. Centre the reading chair on
// its seat so that the back never clips the handrail as the deck scales.
function chair({ add }) {
  const yaw = -0.42
  const place = (g, c, x, y, z, p = 0, a = 0, r = 0) => {
    g.rotateX(p).rotateY(a).rotateZ(r).translate(x, y, z)
    add(g, c, -0.807, 0, 0.3, 0, yaw)
  }
  const board = (c, x, y, z, w, h, d, p = 0, r = 0) => place(new T.BoxGeometry(w, h, d), c, x, y, z, p, 0, r)
  for (const side of [-1, 1]) {
    board(cream, side * 0.327, 0.254, 0.032, 0.086, 0.125, 0.877, 0.343)
    board(cream, side * 0.369, 0.32, -0.246, 0.079, 0.556, 0.105)
    board(cream, side * 0.373, 0.588, 0.014, 0.133, 0.057, 0.716)
    board(pine, side * 0.374, 0.615, 0.017, 0.136, 0.024, 0.725)
    board(navy, side * 0.33, 0.477, 0.281, 0.059, 0.581, 0.061, 0.22)
    for (const y of [0.35, 0.552]) place(new T.SphereGeometry(0.017, 8, 5), brass, side * 0.407, y, -0.244)
  }
  board(blue, 0, 0.374, 0.237, 0.765, 0.095, 0.082, 0.19)
  board(blue, 0, 0.74, 0.329, 0.811, 0.063, 0.067, 0.21)
  for (let i = -3; i <= 3; i++) {
    const h = 0.909 - 0.022 * i * i
    board(cream, 0.102 * i, 0.27 + h * 0.5, 0.21 + h * 0.125, 0.089, h, 0.055, 0.232, -i * 0.044)
    board(i % 2 ? pine : 0xe0b17c, 0, 0.367 - 0.008 * i, 0.084 * i - 0.057, 0.662, 0.037, 0.078, 0.111)
  }
  const k = { add: place }
  cushion(k, sea, 0, 0.454, -0.062, 0.647, 0.154, 0.564, 0, 0.102)
  cushion(k, 0x7297b9, 0, 0.763, 0.17, 0.622, 0.587, 0.18, 0, 0.218)
  cushion(k, 0xea8263, -0.08, 0.668, -0.034, 0.377, 0.346, 0.154, 0.19, 0.294)
  place(new T.SphereGeometry(0.025, 8, 5), bone, -0.086, 0.684, -0.104)
}

// Marine almanacs, with different spine bands and gilded title blocks.
function bookcase(k, side, levels) {
  const { box, add } = k
  const x = side * 1.073,
    z = -0.595,
    top = 0.171 + levels * 0.346
  const trim = side === 1 ? blue : navy
  box(trim, x, 0.047 + top / 2, z - 0.153, 0.803, top, 0.061)
  for (const s of [-1, 1]) {
    box(cream, x + s * 0.384, 0.045 + top / 2, z, 0.062, top, 0.379)
    box(pine, x + s * 0.378, 0.126 + top / 2, z + 0.189, 0.016, top - 0.192, 0.012)
  }
  for (let i = 0; i <= levels; i++) {
    const y = 0.155 + i * 0.346
    box(cream, x, y, z, 0.824, 0.04, 0.381)
    box(side === 1 ? navy : blue, x, y, z + 0.184, 0.743, 0.025, 0.021)
    if (i === levels) break
    for (let j = 0; j < 8; j++) {
      const h = 0.175 + 0.101 * sin(i * 3 + j * 1.99 + side * 0.433) ** 2,
        b = x + (j - 3.5) * 0.083
      const c = [red, sea, 0xf0b566, 0xf8dec2, 0x7094a1, 0x445777, 0xad6160][(j + i * 2 + side + 1) % 7]
      box(c, b, y + 0.018 + h / 2, z + 0.039, 0.076, h, 0.228)
      for (const dh of [0.039, h - 0.009])
        box(j % 3 ? bone : brass, b, y + 0.018 + dh, z + 0.154, 0.073, 0.011, 0.005)
      if (j % 2) box(bone, b, y + h - 0.06, z + 0.155, 0.043, 0.023, 0.005)
    }
  }
  box(blue, x, 0.098, z, 0.776, 0.11, 0.361)
  box(pine, x, top + 0.033, z, 0.876, 0.063, 0.443)
  if (levels === 2) return
  // A shingled pediment and brass porthole clock above the shelves.
  const ridge = top + 0.411
  for (let i = 0; i < 9; i++)
    box(i % 2 ? 0x6b91a3 : 0x819fb0, x, top + 0.085 + i * 0.039, z, 0.818 - i * 0.093, 0.043, 0.373)
  for (const s of [-1, 1]) {
    for (let t = 0; t < 7; t++) {
      const v = t * 0.067
      box(t % 2 ? blue : navy, x + s * v, ridge - 0.767 * v, z, 0.133, 0.045, 0.452, 0, 0, -s * 0.637)
    }
    box(cream, x + s * 0.227, ridge - 0.177, z + 0.224, 0.604, 0.062, 0.056, 0, 0, -s * 0.637)
  }
  const face = (c, r, d) => add(new T.CylinderGeometry(r, r, 0.022, 24), c, x, top + 0.185, z + d, PI / 2)
  face(brass, 0.116, 0.208)
  face(bone, 0.093, 0.225)
  for (const a of [0, PI / 2, PI, PI * 1.5])
    box(navy, x + 0.075 * cos(a), top + 0.185 + 0.075 * sin(a), z + 0.24, 0.012, 0.017, 0.006)
  for (const a of [0.51, -0.923])
    box(navy, x + 0.029 * sin(a), top + 0.185 + 0.029 * cos(a), z + 0.24, 0.011, 0.07, 0.008, 0, 0, -a)
}

// Loft the hull with fine ends and a proud bow. Two light cotton sails
// have a slight belly, painted seams and a scarlet burgee.
function schooner(k) {
  const { box, line, add } = k
  const x = 1.05,
    z = -0.576,
    y = 0.929
  box(dark, x, y + 0.023, z, 0.544, 0.049, 0.172)
  for (const s of [-1, 1]) box(brass, x + 0.146 * s, y + 0.091, z, 0.023, 0.116, 0.051)
  const hull = loft(22, 16, (t, a) => {
    const beam = sin(PI * t) ** 0.66,
      h = sin(a)
    return [
      0.102 * beam * cos(a),
      0.071 * h * beam + 0.034 * (1 - beam),
      0.739 * (t - 0.5),
      new T.Color(h > 0.34 ? pine : h < -0.46 ? red : navy),
    ]
  })
  add(hull, navy, x, y + 0.145, z, 0, PI / 2)
  box(dark, x - 0.023, y + 0.477, z, 0.014, 0.633, 0.014)
  box(pine, x, y + 0.253, z, 0.625, 0.016, 0.017)
  const sail = (c, left, right, base, tip, curve) => {
    const g = new T.PlaneGeometry(1, 1, 8, 7)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5,
        u = p.getX(i) + 0.5
      p.setXYZ(
        i,
        (1 - t) * (left + u * (right - left)) - 0.023 * t,
        base + (tip - base) * t,
        curve * (1 - t) * sin(PI * u),
      )
    }
    g.computeVertexNormals()
    const reverse = g.clone()
    for (let i = 0; i < reverse.index.count; i += 3) {
      const a = reverse.index.getX(i)
      reverse.index.setX(i, reverse.index.getX(i + 1))
      reverse.index.setX(i + 1, a)
    }
    reverse.computeVertexNormals()
    add(g, c, x, y, z + 0.008)
    add(reverse, c, x, y, z - 0.003)
  }
  sail(cream, -0.319, -0.04, 0.274, 0.727, 0.079)
  sail(bone, 0.014, 0.308, 0.273, 0.661, 0.064)
  sail(red, -0.025, 0.122, 0.731, 0.813, 0.017)
  for (const side of [-1, 1]) line(brass, 0.004, [x - 0.023, y + 0.749, z], [x + 0.35 * side, y + 0.21, z])
}

// A journal opened at a ribbon bookmark and a hurricane lamp. The leaves
// curl towards the gutter so the pages catch the sun from either side.
function readingTable(k) {
  const { add, box, pot } = k,
    x = 0.121,
    z = 0.308
  add(
    turn(
      [
        [0, 43, navy],
        [185, 43, navy],
        [191, 66, blue],
        [146, 84, sea],
        [87, 106, blue],
        [73, 138, cream],
        [62, 194, cream],
        [41, 233, cream],
        [43, 392, cream],
        [84, 438, cream],
        [117, 470, brass],
      ],
      20,
    ),
    navy,
    x,
    0,
    z,
  )
  pot(blue, x, 0.477, z, 0.376, 0.351, 0.052, 28)
  pot(pine, x, 0.51, z, 0.382, 0.378, 0.038, 28)
  pot(0xf4bd85, x, 0.532, z, 0.348, 0.343, 0.009, 28)
  const cx = x - 0.057,
    cz = z + 0.042
  for (const s of [-1, 1]) {
    box(blue, cx + s * 0.102, 0.544, cz, 0.218, 0.016, 0.257)
    const g = new T.BoxGeometry(0.198, 0.022, 0.237, 10, 1, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = 0.5 + (s * p.getX(i)) / 0.198
      p.setY(i, p.getY(i) + 0.024 * sin(PI * u) + 0.007 * u)
    }
    g.computeVertexNormals()
    add(g, 0xfff1d4, cx + s * 0.099, 0.561, cz)
    for (let i = 0; i < 6; i++) {
      const w = i % 3 ? 0.116 : 0.083
      box(0xb29e86, cx + s * 0.104, 0.601, cz - 0.071 + i * 0.027, w, 0.002, 0.006)
    }
  }
  box(red, cx, 0.576, cz + 0.03, 0.019, 0.004, 0.302)
  const lamp = x + 0.19,
    lz = z - 0.126
  add(
    turn(
      [
        [0, 536, navy],
        [87, 536, navy],
        [87, 561, blue],
        [67, 589, navy],
        [61, 603, brass],
        [73, 635, 0xffda87],
        [66, 706, 0xffedb3],
        [51, 734, 0xffe2a4],
        [86, 739, brass],
        [68, 758, blue],
        [42, 784, navy],
        [38, 812, navy],
        [0, 823, brass],
      ],
      16,
    ),
    blue,
    lamp,
    0,
    lz,
  )
  for (const side of [-1, 1]) box(blue, lamp + side * 0.074, 0.662, lz, 0.011, 0.167, 0.014)
  add(new T.TorusGeometry(0.084, 0.008, 6, 18, PI), navy, lamp, 0.773, lz)
}

function hydrangeas(k) {
  const { box, add, line } = k
  const x = 1.065,
    z = 0.452
  box(navy, x, 0.227, z, 0.621, 0.355, 0.424)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++)
      box(i % 2 ? 0x648d99 : 0x6f94a3, x - 0.28 + i * 0.08, 0.23, z + s * 0.209, 0.075, 0.348, 0.019)
  }
  for (const y of [0.104, 0.395]) box(cream, x, y, z, 0.674, 0.056, 0.462)
  box(dark, x, 0.424, z, 0.579, 0.026, 0.379)
  const from = k.count()
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4
    blade(
      k,
      [0x49705f, 0x719374, 0x537b61][i % 3],
      x + 0.24 * sin(a),
      0.442,
      z + 0.141 * cos(a),
      0.058,
      0.169 + 0.071 * cos(i * 2.7),
      0.459 + i * 0.048,
      a,
    )
  }
  for (let i = 0; i < 6; i++) {
    const u = x + ((i % 3) - 1) * 0.202,
      v = z + (i < 3 ? -0.089 : 0.097),
      y = 0.642 + 0.069 * sin(i * 2)
    line(0x487352, 0.009, [u, 0.398, v], [u, y, v])
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4,
        r = 0.117 * Math.sqrt(j / 13)
      const c = [0x8ea5df, 0xbba5de, 0xefb0bc, 0xa5b7ec][(i + Number(j % 3 === 0)) % 4]
      const flowerY = y + 0.088 * cos(r * 13),
        fx = u + r * cos(a),
        fz = v + r * sin(a)
      const tilt = r * 8
      for (let n = 0; n < 4; n++) {
        const petal = new T.SphereGeometry(1, 5, 3).scale(0.021, 0.011, 0.031)
        petal
          .rotateX(-0.3)
          .translate(0, 0.001, 0.021)
          .rotateY((n * PI) / 2 + j)
        add(
          petal,
          n % 2 === 0 ? c : new T.Color(c).lerp(new T.Color(0xfff5ed), 0.29),
          fx,
          flowerY,
          fz,
          tilt,
          PI / 2 - a,
        )
      }
      add(new T.SphereGeometry(0.012, 5, 3), 0xf5dbaf, fx, flowerY + 0.007, fz)
      add(new T.CylinderGeometry(0.004, 0.005, 0.082, 4), 0x557359, fx, flowerY - 0.043, fz)
    }
  }
  return [from, k.count()]
}

function railings(k) {
  const { box, line, add, pot } = k
  for (const s of [-1, 1]) {
    const x = s * 1.514
    for (const z of [-0.74, 0.783]) {
      box(cream, x, 0.401, z, 0.087, 0.716, 0.091)
      box(blue, x, 0.731, z, 0.136, 0.047, 0.133)
      pot(brass, x, 0.793, z, 0.043, 0.063, 0.088, 14)
    }
    box(blue, x, 0.688, 0.025, 0.076, 0.055, 1.588)
    box(cream, x, 0.134, 0.025, 0.062, 0.067, 1.577)
    for (let i = 0; i < 7; i++) {
      add(
        turn(
          [
            [22, 0, bone],
            [23, 131, cream],
            [34, 156, cream],
            [16, 197, cream],
            [22, 265, cream],
            [15, 361, cream],
            [26, 435, cream],
            [20, 501, cream],
          ],
          8,
        ),
        cream,
        x,
        0.165,
        -0.585 + 0.198 * i,
      )
    }
  }
  // Slim rope and chain through the forward posts keep the sea in view.
  for (const x of [-0.52, 0.52]) {
    box(cream, x, 0.291, 0.812, 0.074, 0.512, 0.076)
    box(navy, x, 0.551, 0.812, 0.105, 0.053, 0.103)
    pot(brass, x, 0.587, 0.812, 0.032, 0.046, 0.055, 14)
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 1.016
    for (const y of [0.268, 0.48]) {
      line(
        y < 0.3 ? 0xbb8356 : bone,
        0.022,
        ...Array.from({ length: 7 }, (_, j) => {
          const h = (j - 3) / 3
          return [x + 0.498 * h, y - 0.125 * (1 - h * h), 0.834 - 0.033 * h * h]
        }),
      )
    }
  }
}

/** Returns which points are the flowers, so that they can fade with the year. */
export function readingPorch(k) {
  railings(k)
  bookcase(k, -1, 3)
  bookcase(k, 1, 2)
  schooner(k)
  chair(k)
  readingTable(k)
  return hydrangeas(k)
}
