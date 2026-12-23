import {canalArcade,graniteWalk} from './waterside.js'
import * as T from './three.js'
import { loft, stone, clump, blade, flower } from './garden-craft.js'
import { waterLevel, shore } from './garden-water.js'
const { sin, cos, PI } = Math
const ivory = 0xffefcf,
  brass = 0xe6ac50,
  enamel = 0x226369,
  iron = 0x254344

// Sweep the rails, deck and planking along the same sheer line. The oar,
// velvet cushions and iron prow ride on the boat's single moving joint.
function gondola(k, root) {
  const { line, orb, box, add } = k
  const beam = (v) => 0.239 * (1 - v * v) ** 0.81
  const rail = (v) => 0.122 + 0.284 * v ** 4 + 0.034 * v
  const hull = loft(42, 16, (u, a) => {
    const v = u * 2 - 1
    return [
      beam(v) * cos(a),
      rail(v) + 0.179 * Math.min(0, sin(a)) + 0.008 * sin(a),
      v * 1.042,
      new T.Color(sin(a) > 0 ? 0x5b4033 : 0x192736),
    ]
  })
  add(hull, 0, 0, 0, 0, 0, PI / 2)
  for (let j = -16; j <= 16; j++) {
    const v = j / 17
    box(
      j % 2 ? 0x955839 : 0xad6f49,
      v * 1.042,
      rail(v) + 0.011,
      0,
      0.057,
      0.018,
      beam(v) * 1.76,
      0,
      0,
      1.06 * v ** 3 + 0.032,
    )
  }
  for (const s of [-1, 1]) {
    const points = Array.from({ length: 23 }, (_, j) => {
      const v = j / 11 - 1
      return [v * 1.042, rail(v) + 0.023, s * beam(v)]
    })
    line(0x192736, 0.03, ...points)
    line(brass, 0.009, ...points.map(([x, y, z]) => [x, y + 0.013, z + s * 0.024]))
    orb(0x982f3e, 0.219 * s, 0.188, 0, 0.118, 0.054, 0.213)
    orb(0x6c2437, -0.297, 0.278, s * 0.164, 0.056, 0.119, 0.054, 0.179)
    orb(brass, -0.303, 0.405, s * 0.164, 0.021, 0.029, 0.021)
    line(brass, 0.014, [-0.307, 0.228, s * 0.174], [-0.202, 0.299, s * 0.191], [-0.133, 0.208, s * 0.199])
  }
  orb(0xb8404b, -0.298, 0.29, 0, 0.064, 0.151, 0.168, 0.22)
  line(brass, 0.012, [-0.312, 0.334, -0.167], [-0.328, 0.441, 0], [-0.312, 0.334, 0.167])
  for (let i = -2; i <= 2; i++) orb(brass, -0.243, 0.31, i * 0.049, 0.011, 0.011, 0.011)
  line(0x8b4c31, 0.017, [-0.964, 0.437, -0.372], [-0.684, 0.246, 0.037], [-0.405, 0.055, 0.446])
  add(new T.SphereGeometry(1, 10, 6).scale(0.059, 0.016, 0.187), 0xb3723e, -0.427, 0.071, 0.416, 0.36, 0.596)
  const silver = 0xddd4c1
  line(
    silver,
    0.022,
    [1.001, 0.351, 0],
    [1.096, 0.458, 0],
    [1.071, 0.622, 0],
    [0.989, 0.669, 0],
    [0.949, 0.634, 0],
  )
  for (let i = 0; i < 6; i++) box(silver, 1.127, 0.42 + i * 0.033, 0, 0.104, 0.016, 0.022)
  orb(silver, 1.047, 0.633, 0, 0.094, 0.04, 0.017, -0.49)
  line(silver, 0.014, [-1.024, 0.31, 0], [-1.089, 0.416, 0], [-1.063, 0.46, 0])
  const boat = k.bake()
  boat.name = 'Gondola'
  root.add(boat)
  return (t) => {
    boat.position.set(0.018 * sin(0.41 * t), waterLevel + 0.008 * sin(1.63 * t), 0.026 * sin(t * 0.64))
    boat.rotation.set(0.038 * sin(1.43 * t), 0.053 + 0.016 * sin(0.66 * t), 0.013 * sin(1.16 * t))
  }
}

export function geranium(k, x, z, s) {
  const y = 0.243
  k.pot(0xb2583d, x, y + 0.125 * s, z, 0.173 * s, 0.115 * s, 0.25 * s)
  k.pot(0xe18c62, x, y + 0.236 * s, z, 0.188 * s, 0.188 * s, 0.054 * s)
  k.pot(ivory, x, y + 0.183 * s, z, 0.16 * s, 0.16 * s, 0.018 * s)
  clump(k, x, y + 0.23 * s, z, 0.293 * s, 17)
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4,
      radius = 0.18 * s * sin(j)
    const u = x + cos(a) * radius,
      v = z + sin(a) * radius,
      h = y + (0.48 + 0.091 * sin(3.7 * j)) * s
    k.line(0x628348, 0.006, [x, y + 0.219 * s, z], [u, h - 0.108 * s, v], [u, h, v])
    flower(k, u, h, v, 0.072 * s, j % 3 === 0 ? 0xff9d8e : 0xe74955)
  }
}

export function venice(k, root, craft) {
  canalArcade(k)
  const { box, pot, orb, line } = k
  for (const s of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      box(j % 3 ? 0xf8dbb6 : 0xf5d0a9, (j - 4.5) * 0.313, 0.171, s * 0.716, 0.309, 0.148, 0.309)
      box(0xc99471, (j - 4.5) * 0.313, 0.204, s * 0.556, 0.307, 0.031, 0.016)
    }
    const x = s * 1.27,
      z = -0.21
    pot(enamel, x, 0.499, z, 0.069, 0.069, 0.86)
    line(
      ivory,
      0.017,
      ...Array.from({ length: 55 }, (_, i) => {
        const a = 0.5 * i
        return [x + 0.066 * cos(a), 0.159 + 0.014 * i, z + 0.066 * sin(a)]
      }),
    )
    for (const y of [0.28, 0.89, 0.935]) pot(brass, x, y, z, 0.079, 0.079, 0.025)
    pot(enamel, x, 1.015, z, 0.01, 0.095, 0.151)
    orb(brass, x, 1.101, z, 0.026, 0.035, 0.026)
    const u = s * 1.431
    pot(iron, u, 0.342, 0.665, 0.039, 0.056, 0.205)
    pot(brass, u, 0.439, 0.665, 0.066, 0.066, 0.027)
    line(0xd9995c, 0.013, [x, 0.667, z], [u, 0.361, 0.217], [u, 0.404, 0.665])
    geranium(k, s * 1.272, -0.669, 0.98)
    geranium(k, s * 0.915, -0.684, 0.748)
  }
  // Venetian lantern, rose glass, gilt flared crown and finial.
  const x = -0.574,
    z = -0.706
  pot(iron, x, 0.39, z, 0.05, 0.104, 0.312)
  pot(iron, x, 0.745, z, 0.029, 0.036, 0.562)
  for (const y of [0.516, 0.559, 0.983]) pot(brass, x, y, z, 0.051, 0.051, 0.025)
  pot(iron, x, 1.038, z, 0.126, 0.037, 0.116, 6)
  pot(0xffbd91, x, 1.23, z, 0.139, 0.101, 0.27, 6)
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3
    line(
      iron,
      0.009,
      [x + 0.101 * sin(a), 1.094, z + 0.101 * cos(a)],
      [x + 0.14 * sin(a), 1.367, z + 0.14 * cos(a)],
    )
  }
  pot(brass, x, 1.37, z, 0.156, 0.156, 0.028, 6)
  pot(iron, x, 1.445, z, 0.036, 0.177, 0.138, 6)
  orb(brass, x, 1.542, z, 0.036, 0.048, 0.036)
  return gondola(craft(), root)
}

const fynbos = [0x436c5e, 0x769b75, 0x8ea98e, 0x4d8778]
export function protea(k, x, z, h, r) {
  const base = 0.197
  k.line(0x556342, 0.018, [x - 0.046, base, z], [x + 0.02, (base + h) * 0.5, z], [x, h, z])
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4
    blade(
      k,
      fynbos[i % 4],
      x,
      h - r * (0.19 + i * 0.106),
      z,
      0.041,
      r * (1.32 + 0.69 * sin(a) ** 2),
      0.78 + 0.42 * sin(i),
      a,
      0.31,
    )
  }
  for (let j = 0; j < 3; j++) {
    const n = 14 - j * 2
    for (let i = 0; i < n; i++) {
      const a = (i * PI * 2) / n + j * 1.7
      blade(
        k,
        [0xdb515e, 0xf88882, 0xffc3ac][j],
        x + 0.465 * r * sin(a),
        h + 0.169 * r * j,
        z + 0.465 * r * cos(a),
        r * 0.256,
        r * (0.981 + 0.094 * j),
        0.892 - 0.317 * j,
        a,
        -0.198,
      )
    }
  }
  k.pot(0xf8b787, x, h + 0.791 * r, z, r * 0.476, r * 0.249, r * 1.097)
  for (let j = 0; j < 13; j++) {
    const a = j * 2.4,
      d = Math.sqrt(j / 13) * 0.411 * r
    k.pot(
      j % 3 ? ivory : brass,
      x + d * sin(a),
      h + 1.314 * r,
      z + d * cos(a),
      r * 0.057,
      r * 0.072,
      r * (0.478 - 0.014 * j),
      5,
    )
  }
}
export function cape(k) {
  graniteWalk(k)
  const granite = [0xb59988, 0xddb894, 0xe7ceb1, 0xbaac9d, 0xf1ddc4]
  for (const s of [-1, 1]) {
    const x = 0.75 * s
    stone(k, x, 0.191, 0.318, 0.457, 0.128, 0.312, 0xe7c39c, x)
    k.orb(0xc19b7d, x, 0.313, 0.331, 0.115, 0.009, 0.089)
    for (let i = 0; i < 20; i++) {
      const t = i * 2.4,
        r = 0.021 + 0.029 * sin(t * 8) ** 2
      const u = s * (0.82 + 0.668 * sin(t)),
        v = 0.716 + 0.089 * cos(t * 6)
      if (shore('cape', u, v) > 1.103) stone(k, u, 0.209, v, r, r * 0.47, 0.91 * r, granite[i % 5], i)
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        x = s * (0.828 + 0.512 * cos(a)),
        z = -0.389 + 0.215 * sin(a)
      const size = 0.268 + 0.112 * cos(i * 4 + s)
      stone(k, x, 0.2, z, size, size * (0.91 - 0.34 * sin(a)), 0.792 * size, granite[i % 5], i * s)
      clump(k, x - 0.139 * s, 0.287, z + 0.163, size * 1.351, 9, fynbos)
    }
    for (const [x, z, r] of [
      [1.398, 0.317, 0.31],
      [1.226, 0.501, 0.216],
      [0.459, 0.025, 0.242],
      [1.419, 0.601, 0.193],
    ]) {
      clump(k, s * x, 0.198, z, r, 13, fynbos)
    }
  }
  for (const coords of [
    [-1.163, -0.249, 0.517, 0.126],
    [-1.364, -0.542, 0.784, 0.183],
    [-0.756, -0.342, 0.52, 0.126],
    [0.554, -0.449, 0.649, 0.149],
    [1.318, -0.54, 0.82, 0.172],
    [1.124, -0.186, 0.487, 0.112],
  ])
    protea(k, ...coords)
  for (const [x, z] of [
    [-1.27, 0.488],
    [0.403, -0.007],
    [1.294, 0.297],
    [-0.505, 0.019],
  ]) {
    for (let j = 0; j < 6; j++) {
      const u = x + 0.107 * sin(j * 2.4),
        v = z + 0.075 * cos(j * 2.4),
        y = 0.327 + 0.051 * cos(j)
      k.pot(0x688962, u, (y + 0.2) * 0.5, v, 0.005, 0.005, y - 0.2, 5)
      flower(k, u, y, v, 0.064, j % 2 ? 0xff934a : ivory, 0x894734)
    }
  }
  for (const [x, z] of [
    [-0.956, 0.652],
    [1.156, 0.642],
  ]) {
    for (let i = 0; i < 5; i++) blade(k, 0xed7846, x, 0.221, z, 0.036, 0.141, 1.24, 1.257 * i + x, 0.338)
  }
}
