import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { finish } from './architecture.js'
import { gardenAnimals } from './courtyard-life.js'

const { sin, cos, PI } = Math
const gold = 0xe8a350,
  ivory = 0xffefca,
  iron = 0x375459,
  green = 0x416c51,
  wood = 0xb36f47
// Grow outwards from the left corner. Keep both the curved stair and
// right-hand meeting balcony clear, including on narrow generated floors.
export function gardenFootprint(width, depth, floor = 0) {
  const span = Math.min(4.75, 3.18 + Math.max(0, width - 9) * 0.32)
  const right = Math.min(-3.36, -width / 2 + span - 0.47)
  const length = 1.84 + 0.13 * (floor % 3)
  return { span, length, x: right - span / 2, z: depth / 2 + length / 2 - 0.14 }
}

function craft() {
  const { add, bake } = atelierKit()
  const box = (c, x, y, z, w, h, d, p = 0, a = 0, r = 0) =>
    add(new T.BoxGeometry(w, h, d), c, x, y, z, p, a, r)
  const orb = (c, x, y, z, w, h, d, r = 0, a = 0) =>
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z, 0, a, r)
  const pot = (c, x, y, z, r, b, h, n = 16) => add(new T.CylinderGeometry(r, b, h, n), c, x, y, z)
  function line(c, r, ...points) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    add(new T.TubeGeometry(curve, Math.max(8, points.length * 2), r, 7, false), c, 0, 0, 0)
  }
  function ring(c, x, y, z, r, scale = 1) {
    add(new T.TorusGeometry(r, 0.008, 5, 28).scale(1, scale, 1), c, x, y, z, PI / 2)
  }
  function planter(x, y, z, s = 1, clay = 0xd27b59) {
    pot(clay, x, y + 0.16 * s, z, 0.22 * s, 0.157 * s, 0.32 * s)
    pot(ivory, x, y + 0.29 * s, z, 0.23 * s, 0.23 * s, 0.041 * s)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      orb(
        i % 2 ? green : 0x75a470,
        x + 0.124 * s * cos(a),
        y + (0.47 + 0.05 * sin(i)) * s,
        z + 0.13 * s * sin(a),
        0.069 * s,
        0.198 * s,
        0.044 * s,
        -0.66,
        a,
      )
    }
  }
  return { box, orb, pot, line, ring, planter, bake }
}

function pine({ orb, pot, line }, x, y, z, s) {
  const p = (u, v, w = 0) => [x + u * s, y + v * s, z + w * s]
  pot(iron, ...p(0, 0.132), 0.342 * s, 0.266 * s, 0.224 * s)
  pot(gold, ...p(0, 0.203), 0.346 * s, 0.345 * s, 0.029 * s)
  orb(0x869447, ...p(0, 0.24), 0.344 * s, 0.085 * s, 0.318 * s)
  line(0x5a3b33, 0.072 * s, p(0, 0.24), p(-0.075, 0.4), p(0.151, 0.61), p(0.035, 0.826), p(0.15, 1.08))
  for (const [u, v, w, size] of [
    [-0.34, 0.664, 0.045, 0.36],
    [0.488, 0.845, 0.02, 0.34],
    [-0.12, 1, -0.112, 0.25],
    [0.174, 1.23, 0, 0.375],
  ]) {
    line(0x67402e, 0.04 * s, p(0.1, v - 0.21), p(u * 0.88, v - 0.135, w), p(u, v, w))
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4
      orb(
        [0x34604c, 0x548558, 0x71984c][i % 3],
        ...p(u + cos(a) * size * 0.63, v + 0.023 * i, w + sin(a) * 0.126),
        size * 0.69 * s,
        s * 0.103,
        s * 0.166,
      )
    }
  }
}
function kyoto(k) {
  const { orb, pot, line, box, ring } = k
  box(0xebe0bf, 0, 0.007, 0, 3.18, 0.052, 1.74)
  // The stone edge gives the animated fish a free oval channel.
  orb(0x438b87, 0.168, 0.022, 0.08, 1.306, 0.036, 0.703)
  for (let i = 0; i < 27; i++) {
    const a = i * 2.4,
      x = 0.16 + 1.32 * cos(a),
      z = 0.08 + 0.703 * sin(a)
    orb(
      i % 3 ? 0xa0a194 : 0x7e934b,
      x,
      0.062,
      z,
      0.144 + 0.038 * sin(a),
      0.087 + 0.04 * cos(i),
      0.112,
      0.19 * sin(a),
      -a,
    )
  }
  for (let j = 0; j < 4; j++) ring(0xb6e3cc, 0.62, 0.062, -0.11, 0.14 + j * 0.064, 0.64)
  for (const z of [-0.61, -0.18, 0.32, 0.68])
    for (const r of [0.17, 0.21, 0.25]) ring(0xd6c19e, -1.284, 0.034, z, r, 0.6)
  pine(k, -1.198, 0.034, -0.389, 1.062)
  // Kasuga lantern and a shallow red footbridge.
  const x = 1.18,
    z = -0.54
  pot(0x88897d, x, 0.163, z, 0.116, 0.186, 0.296, 8)
  pot(0x696f68, x, 0.327, z, 0.205, 0.164, 0.068, 6)
  pot(0xffca71, x, 0.478, z, 0.132, 0.132, 0.253, 6)
  for (let i = 0; i < 6; i++)
    pot(iron, x + 0.129 * sin((i * PI) / 3), 0.475, z + 0.129 * cos((i * PI) / 3), 0.014, 0.014, 0.244, 6)
  pot(iron, x, 0.679, z, 0.045, 0.285, 0.179, 6)
  orb(gold, x, 0.795, z, 0.053, 0.081, 0.053)
  for (let j = 0; j < 11; j++) {
    const u = (j - 5) / 5
    box(wood, -0.846 + u * 0.403, 0.173 - 0.111 * u * u, 0.409, 0.079, 0.054, 0.5, 0, 0, -0.5 * u)
  }
  for (const edge of [0.185, 0.636]) {
    for (const u of [-1, 0, 1])
      pot(0xb43926, -0.846 + u * 0.4, 0.324 - 0.092 * u * u, edge, 0.025, 0.025, 0.329)
    line(0xc7442b, 0.026, ...[-1, 0, 1].map((u) => [-0.846 + u * 0.4, 0.478 - 0.102 * u * u, edge]))
  }
}
function venice({ box, line, pot, ring, orb, planter }) {
  box(0x419695, 0, 0.007, 0, 3.18, 0.06, 1.72)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++)
      box(j % 2 ? 0xf8d9ab : 0xffebc8, (j - 3.5) * 0.4, 0.072, side * 0.723, 0.394, 0.095, 0.304)
    const x = side * 1.23
    for (let i = 0; i < 10; i++)
      pot(i % 2 ? ivory : 0x478c92, x, 0.073 + i * 0.089, -0.213, 0.067, 0.067, 0.09)
    pot(gold, x, 0.99, -0.213, 0.006, 0.104, 0.174)
    for (let i = 1; i <= 2; i++) ring(0x99d7c3, x, 0.041, -0.213, 0.119 * i, 0.59)
    planter(x, 0.118, -0.665, 0.82)
  }
  // A slender asymmetric hull, brass gunwale and rising prow.
  for (let j = -13; j <= 13; j++) {
    const u = j / 13,
      f = 1 - u * u
    box(0x213138, u * 1.061, 0.122 + 0.285 * u ** 4, 0, 0.092, 0.159, 0.025 + 0.452 * f, 0, 0, 0.74 * u ** 3)
  }
  for (const s of [-1, 1]) {
    line(
      gold,
      0.018,
      ...Array.from({ length: 11 }, (_, j) => {
        const u = j / 5 - 1
        return [u * 1.06, 0.205 + 0.285 * u ** 4, s * 0.23 * (1 - u * u)]
      }),
    )
    box(0x973438, s * 0.25, 0.214, 0, 0.104, 0.054, 0.423)
  }
  box(0xb54d40, -0.225, 0.304, 0, 0.053, 0.208, 0.382, 0, 0, 0.2)
  box(wood, -0.68, 0.274, 0, 0.052, 0.046, 1.09, 0.16, 0.71)
  line(ivory, 0.027, [1, 0.41, 0], [1.106, 0.554, 0], [1.069, 0.69, 0], [0.976, 0.72, 0])
  for (let i = 0; i < 5; i++) box(ivory, 1.129, 0.47 + 0.035 * i, 0, 0.107, 0.016, 0.028)
  for (let i = 0; i < 8; i++) orb(0x90cbba, cos(i * 4), 0.037, 0.443 * sin(i * 4), 0.137, 0.009, 0.023)
}
function cape({ box, orb, pot, planter }) {
  box(0xe9c69c, 0, 0.023, 0, 3.18, 0.061, 1.74)
  for (const side of [-1, 1]) {
    orb(0xbeb6a4, 0.79 * side, 0.06, 0.34, 0.517, 0.127, 0.427)
    for (let i = 0; i < 4; i++)
      orb(
        i % 2 ? 0xa99b8e : 0xd5c8b1,
        side * (0.925 + 0.38 * cos(i * 2.4)),
        0.154,
        -0.402 + 0.18 * sin(i * 2.4),
        0.32,
        0.23 + 0.124 * cos(i),
        0.292,
        i * 0.51,
      )
    for (let i = 0; i < 3; i++) {
      const x = side * (0.32 + 0.51 * i),
        z = -0.32 - 0.26 * sin(i * 2)
      planter(x, 0.117, z, 1, iron)
      for (let m = 0; m < 12; m++) {
        const a = m * 2.4
        orb(
          m % 2 ? 0xee7572 : 0xfa9b89,
          x + 0.093 * cos(a),
          0.778,
          z + 0.093 * sin(a),
          0.049,
          0.154,
          0.042,
          -0.43,
          a,
        )
      }
      pot(0xffd677, x, 0.789, z, 0.082, 0.045, 0.162)
    }
  }
}

// The older studios share the joinery, with their own use for the extra space.
function retreat(k, region, headquarters) {
  const { box, pot, orb, line, planter } = k
  const { trim, post, shade } = finish(region)
  const frame = headquarters ? iron : trim
  for (let i = 0; i < 16; i++)
    box(i % 2 ? 0xdba573 : 0xe7b27a, (i - 7.5) * 0.199, 0.014, 0, 0.192, 0.061, 1.746)
  for (const side of [-1, 1]) {
    const x = side * 1.515
    for (const z of [-0.746, 0.78]) box(frame, x, 0.406, z, 0.086, 0.799, 0.086)
    box(frame, x, 0.773, 0.014, 0.083, 0.089, 1.636)
    for (let j = -3; j < 4; j++) box(post, x, 0.431, j * 0.195, 0.032, 0.627, 0.032)
  }
  if (headquarters) {
    // The winter garden grows into the teal and brass ribs of the atrium.
    for (let i = 0; i <= 4; i++) {
      const x = (i - 2) * 0.746
      line(
        iron,
        0.034,
        [x, 0.09, -0.81],
        [x, 1.43, -0.81],
        [x, 2.07, -0.55],
        [x, 2.209, 0],
        [x, 2.07, 0.55],
        [x, 1.43, 0.81],
        [x, 0.09, 0.81],
      )
      planter(x * 0.86, 0.072, -0.59, 1.18 + 0.48 * cos(i * 3), iron)
      pot(0xffc875, x, 1.427, 0.817, 0.092, 0.092, 0.18)
    }
    for (const s of [-1, 1]) box(gold, 0, 1.563, s * 0.789, 3.111, 0.049, 0.046)
    box(iron, 0, 2.21, 0, 3.119, 0.091, 0.092)
    for (let i = -2; i <= 2; i++) planter(i * 0.51, 0.074, 0.446, 0.94)
  } else if (region === 'socal' || region === 'venice') {
    for (const x of [-1.368, 1.368]) {
      box(ivory, x, 0.748, -0.56, 0.187, 1.474, 0.196)
      planter(x, 0.05, 0.34, 1)
      line(wood, 0.042, [x, 0.37, 0.34], [x - 0.066, 0.81, 0.34], [x, 1.124, 0.34])
      orb(green, x, 1.156, 0.34, 0.352, 0.44, 0.32)
      for (let j = 0; j < 9; j++)
        orb(
          0xf49025,
          x + 0.32 * cos(j * 2.4),
          1.19 + 0.21 * sin(j * 2),
          0.34 + 0.293 * sin(j * 2.4),
          0.077,
          0.083,
          0.079,
        )
    }
    line(
      ivory,
      0.114,
      ...Array.from({ length: 13 }, (_, i) => [
        -1.37 * cos((i * PI) / 12),
        1.464 + 0.78 * sin((i * PI) / 12),
        -0.56,
      ]),
    )
    pot(0x377e81, 0, 0.166, 0.12, 0.627, 0.594, 0.241, 8)
    pot(ivory, 0, 0.286, 0.12, 0.647, 0.647, 0.063, 8)
    pot(0x72cbc0, 0, 0.32, 0.12, 0.573, 0.573, 0.02, 8)
    pot(gold, 0, 0.512, 0.12, 0.084, 0.164, 0.431)
    pot(0x417e88, 0, 0.709, 0.12, 0.334, 0.159, 0.153)
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4
      line(
        0xa4e5dc,
        0.011,
        ...[0.235, 0.337, 0.424, 0.52].map((r, j) => [
          r * sin(a),
          [0.784, 0.793, 0.678, 0.321][j],
          0.12 + r * cos(a),
        ]),
      )
    }
  } else {
    const cedar = region === 'cascadia' || region === 'kyoto'
    // Lowered lounge between two thick cedar cheeks, or a library window seat.
    for (const s of [-1, 1]) {
      const x = s * 1.084
      if (cedar) {
        box(shade, x, 0.204, 0, 0.624, 0.347, 1.51)
        box(0x65876f, x, 0.41, 0, 0.606, 0.094, 1.44)
        box(0x668777, x + s * 0.242, 0.598, 0, 0.167, 0.397, 1.434, 0, 0, -s * 0.149)
        orb(0xf8cc85, x, 0.598, -0.34, 0.158, 0.181, 0.198)
      } else {
        box(trim, x, 0.69, -0.57, 0.723, 1.326, 0.396)
        for (let j = 0; j < 4; j++) {
          box(post, x, 0.102 + 0.319 * j, -0.55, 0.727, 0.039, 0.44)
          for (let l = 0; l < 7; l++) {
            const h = 0.201 + 0.054 * sin(l * 5 + j)
            box(
              [0xba644c, 0xf5ba65, 0x78aba2, 0xf7e1c3][(l + j) % 4],
              x + (l - 3) * 0.088,
              0.119 + 0.319 * j + h * 0.5,
              -0.324,
              0.08,
              h,
              0.185,
            )
          }
        }
        planter(x, 0.058, 0.468, 0.897, trim)
      }
    }
    if (cedar) {
      box(0x8a5435, 0, 0.144, -0.781, 3.188, 0.259, 0.206)
      pot(iron, 0, 0.167, 0.029, 0.482, 0.318, 0.313, 10)
      pot(0x8a5441, 0, 0.325, 0.029, 0.429, 0.429, 0.031, 10)
      for (let i = 0; i < 11; i++)
        orb(
          i % 2 ? 0xffc45f : 0xee7742,
          0.284 * sin(i * 2.4),
          0.374,
          0.24 * cos(i * 2.4),
          0.109,
          0.084,
          0.131,
        )
      for (let i = 0; i < 3; i++) box(0x52372e, 0, 0.445 + 0.057 * i, 0, 0.542, 0.085, 0.103, 0, i * 2)
    } else {
      box(post, 0, 0.221, -0.279, 1.44, 0.358, 0.928)
      box(0x719eaf, 0, 0.44, -0.279, 1.447, 0.111, 0.917)
      for (const s of [-1, 1]) box(0xdf7955, 0.507 * s, 0.646, -0.497, 0.294, 0.35, 0.159, -0.24, 0.301 * s)
      for (let j = -6; j <= 6; j++) box(post, j * 0.219, 0.38, 0.812, 0.037, 0.69, 0.046)
      box(trim, 0, 0.734, 0.806, 3.107, 0.063, 0.078)
    }
  }
}

export function courtyard(plan, region, mini = false) {
  const { span, length, x, z } = gardenFootprint(plan.width, plan.depth, plan.floor)
  const root = new T.Group()
  root.name = 'Corner garden'
  root.position.set(x, 0, z)
  root.scale.set(span / 3.2, 1, length / 1.8)
  const k = craft()
  const { trim, highlight, shade } = finish(region)
  k.box(trim, 0, -0.125, 0, 3.21, 0.25, 1.812)
  k.box(highlight, 0, -0.036, 0, 3.244, 0.048, 1.83)
  for (const u of [-1.35, 0, 1.35]) k.box(shade, u, -0.253, 0, 0.125, 0.116, 1.89)
  const detail = { kyoto, venice, cape }[region]
  let pose = () => {}
  for (const u of [-0.94, 0.94]) {
    // Braced into the rim joist, even when the terrain falls away.
    k.box(trim, u, -0.573, -0.808, 0.148, 0.911, 0.166)
    k.box(highlight, u, -0.865, -0.808, 0.17, 0.069, 0.189)
    k.box(shade, u, -0.615, -0.123, 0.107, 1.602, 0.141, 1.109)
  }
  if (detail && !plan.headquarters && !plan.floor) {
    detail(k)
    pose = gardenAnimals(root, region)
    pose(0)
  } else retreat(k, region, plan.headquarters)
  const garden = k.bake()
  root.add(garden)
  // Whole-building distances only need the still pose.
  if (mini)
    root.traverse((o) => {
      o.castShadow = false
    })
  return { root, pose }
}
