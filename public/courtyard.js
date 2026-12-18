import { gardenFootprint } from './veranda-plan.js'
export { gardenFootprint }
import { blade } from './garden-craft.js'
import { upperTerraces } from './upper-terraces.js'
import { venice, cape } from './coastal-gardens.js'
import { kyotoGarden } from './kyoto-garden.js'
import { gardenWater } from './garden-water.js'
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
function craft() {
  const { add, bake } = atelierKit()
  const box = (c, x, y, z, w, h, d, p = 0, a = 0, r = 0) =>
    add(new T.BoxGeometry(w, h, d), c, x, y, z, p, a, r)
  const orb = (c, x, y, z, w, h, d, r = 0, a = 0) =>
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z, 0, a, r)
  const pot = (c, x, y, z, r, b, h, n = 16) => add(new T.CylinderGeometry(r, b, h, n), c, x, y, z)
  function line(c, r, ...points) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    add(
      new T.TubeGeometry(curve, Math.max(3, (points.length - 1) * 2), r, r < 0.01 ? 5 : 7, false),
      c,
      0,
      0,
      0,
    )
  }
  function ring(c, x, y, z, r, scale = 1) {
    add(new T.TorusGeometry(r, 0.008, 5, 28).scale(1, scale, 1), c, x, y, z, PI / 2)
  }
  function planter(x, y, z, s = 1, clay = 0xd27b59) {
    pot(clay, x, y + 0.16 * s, z, 0.22 * s, 0.157 * s, 0.32 * s)
    pot(ivory, x, y + 0.29 * s, z, 0.23 * s, 0.23 * s, 0.041 * s)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      blade(
        { add },
        i % 2 ? green : 0x75a470,
        x,
        y + 0.31 * s,
        z,
        0.061 * s,
        (0.31 + 0.11 * sin(i)) * s,
        0.19 + 0.103 * i,
        a,
      )
    }
  }
  return { add, box, orb, pot, line, ring, planter, bake }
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
  } else if (Object.hasOwn(upperTerraces, region)) {
    upperTerraces[region](k)
  } else if (region === 'socal') {
    for (const x of [-1.368, 1.368]) {
      box(ivory, x, 0.748, -0.56, 0.187, 1.474, 0.196)
      planter(x, 0.05, 0.34, 1)
      line(wood, 0.042, [x, 0.37, 0.34], [x - 0.066, 0.81, 0.34], [x, 1.124, 0.34])
      for (let j = 0; j < 16; j++) {
        const a = j * 2.4
        const r = 0.28 - 0.012 * j
        const u = x + r * cos(a),
          v = 0.34 + r * sin(a),
          h = 0.972 + 0.033 * j
        line(wood, 0.012, [x, 0.807 + j * 0.016, 0.34], [u, h, v])
        for (let n = 0; n < 7; n++) {
          const len = 0.129 + 0.085 * sin(1.6 * n + j) ** 2
          blade(
            k,
            [green, 0x589257, 0x89a947][n % 3],
            u,
            h,
            v,
            len * 0.293,
            len,
            0.48 + 0.213 * n,
            n * 2.4 - a,
          )
        }
      }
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
    const cedar = region === 'cascadia'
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
  const detail = { kyoto: kyotoGarden, venice, cape }[region]
  let pose = () => {}
  for (const u of [-0.94, 0.94]) {
    // Braced into the rim joist, even when the terrain falls away.
    k.box(trim, u, -0.573, -0.808, 0.148, 0.911, 0.166)
    k.box(highlight, u, -0.865, -0.808, 0.17, 0.069, 0.189)
    k.box(shade, u, -0.615, -0.123, 0.107, 1.602, 0.141, 1.109)
  }
  if (detail && !plan.headquarters && !plan.floor) {
    const move = detail(k, root, craft)
    const animate = gardenAnimals(root, region)
    for (const s of [-1, 1]) {
      const wood = region === 'kyoto' ? 0x9e5832 : region === 'venice' ? 0xcfac84 : 0xb19676
      const top = 0.22
      for (const y of [top * 0.25, top * 0.75]) {
        k.box(wood, 0, y, s * 0.877, 3.194, top * 0.54, 0.05)
        k.box(wood, s * 1.58, y, 0, 0.052, top * 0.54, 1.739)
      }
      k.box(highlight, 0, top, s * 0.883, 3.205, 0.022, 0.062)
      k.box(highlight, s * 1.578, top, 0, 0.07, 0.022, 1.716)
      for (const x of [-1.547, -0.778, 0, 0.778, 1.547]) {
        k.box(trim, x, top * 0.44, s * 0.901, 0.071, top, 0.022)
        k.box(0xe8b460, x, top * 0.68, s * 0.919, 0.027, 0.026, 0.012)
      }
    }
    const water = gardenWater(k, root, region)
    pose = (t, dusk) => {
      animate(t)
      move?.(t)
      water(t, dusk)
    }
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
