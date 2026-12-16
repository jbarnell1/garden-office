import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { sleepingCat } from './marmalade.js'
import { originalLinen, upholstery } from './decor-textiles.js'

export function readingNook(plan) {
  const { block, ovoid, spindle, add, cord, bake } = atelierKit()
  const maple = 0xaa6d46
  const [linen, trim, leftPillow, rightPillow, stripe, blanket, fringe] = originalLinen(plan.floor)
  const brass = 0xb77b39
  // Upholstered bench, turned feet, bolsters and a folded wool blanket.
  for (const s of [-1, 1])
    for (const j of [-1, 1]) spindle(0.041, 0.026, 0.21, maple, s * 0.809, 0.105, j * 0.285)
  block(1.85, 0.105, 0.748, 0.03, maple, 0, 0.193, 0)
  block(1.89, 0.22, 0.797, 0.075, linen, 0, 0.295, 0)
  block(1.85, 0.51, 0.198, 0.087, linen, 0, 0.558, -0.298, -0.147)
  for (const s of [-1, 1]) {
    block(0.839, 0.149, 0.655, 0.061, trim, s * 0.417, 0.403, 0.064)
    block(0.154, 0.353, 0.786, 0.07, linen, s * 0.873, 0.451, 0)
    block(0.853, 0.457, 0.18, 0.084, trim, s * 0.421, 0.632, -0.188, -0.2)
    for (let i = 0; i < 4; i++) ovoid(0.018, 0.015, 0.01, linen, s * (0.123 + i * 0.189), 0.688, -0.106)
    block(
      0.377,
      0.354,
      0.146,
      0.071,
      s < 0 ? leftPillow : rightPillow,
      s * 0.649,
      0.64,
      -0.018,
      -0.24,
      0.29 * -s,
      -s * 0.21,
    )
  }
  const path = [
    [-0.07, 0.476],
    [0.21, 0.49],
    [0.373, 0.473],
    [0.404, 0.426],
    [0.419, 0.211],
    [0.457, 0.164],
  ]
  for (let i = 0; i <= 34; i++) {
    const x = -0.58 + i * 0.011,
      wave = 0.009 * Math.sin(i * 0.46)
    cord(
      path.map(([z, y]) => [x, y + wave, z + wave]),
      0.008,
      i % 8 < 2 ? stripe : blanket,
    )
    if (!(i % 2))
      cord(
        [
          [x, 0.17, 0.455 + wave],
          [x, 0.146, 0.454 + wave],
          [x + 0.006, 0.134, 0.45 + wave],
        ],
        0.004,
        fringe,
      )
  }
  // Fluted pleated brass reading lamp.
  const X = -1.071,
    Z = 0.025
  spindle(0.16, 0.18, 0.042, brass, X, 0.025, Z)
  spindle(0.016, 0.019, 1.43, brass, X, 0.735, Z)
  spindle(0.054, 0.046, 0.11, brass, X, 1.248, Z)
  const shade = new T.CylinderGeometry(0.154, 0.249, 0.365, 96, 1, true)
  const p = shade.attributes.position
  for (let i = 0; i < p.count; i++) {
    const f = (i % 97) % 2 ? 1.049 : 1
    p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f)
  }
  shade.computeVertexNormals()
  add(shade, 0xffe3ad, X, 1.43, Z)
  spindle(0.153, 0.154, 0.008, 0xfff2c9, X, 1.609, Z)
  ovoid(0.021, 0.024, 0.021, brass, X, 1.641, Z)
  // A woven runner with terracotta and cream borders.
  block(2.38, 0.009, 1.43, 0.004, plan.floor ? 0xc27e5b : 0xc1a071, 0, 0.006, 0.21)
  for (let i = 0; i < 5; i++) {
    block(
      2.36 - i * 0.056,
      0.002,
      1.412 - i * 0.056,
      0.001,
      [0xffe6c7, 0xbd865c, 0xf8dfc0, 0xc69575, plan.floor ? 0xdba27f : 0xe7c6a2][i],
      0,
      0.012 + i * 0.0015,
      0.21,
    )
  }
  for (let i = 0; i < 57; i++)
    for (const s of [-1, 1]) block(0.085, 0.009, 0.009, 0.002, 0xe9c49a, s * 1.203, 0.008, -0.48 + 0.024 * i)
  const root = new T.Group()
  root.position.set(plan.nook[0], 0, plan.nook[1])
  const bench = bake()
  root.add(bench)
  const { root: cat, update, pet } = sleepingCat()
  root.add(cat)
  return { root, cat, update, pet, cover: upholstery(bench, plan.floor) }
}
export function maquette([x, z]) {
  const { block, spindle, ovoid, bake } = atelierKit()
  block(0.235, 0.019, 0.315, 0.005, 0xc0996e, 0, 0.01, 0)
  block(0.222, 0.004, 0.3, 0.002, 0xb7c996, 0, 0.022, 0)
  for (let k = 0; k < 2; k++) {
    const zz = k ? 0.036 : -0.064
    block(0.142, 0.076, 0.082, 0.002, 0xfff3d9, 0, 0.064, zz)
    for (let j = -2; j <= 2; j++) block(0.017, 0.047, 0.085, 0.001, 0x769293, j * 0.026, 0.065, zz)
    for (const s of [-1, 1])
      block(0.086, 0.008, 0.098, 0.002, 0xa57056, s * 0.036, 0.121, zz, 0, 0, -s * 0.55)
  }
  for (const i of [-1, 0, 1]) {
    spindle(0.002, 0.003, 0.042, 0xa0795a, 0.072 * i, 0.041, 0.112)
    ovoid(0.02, 0.031, 0.02, 0x7b9564, 0.072 * i, 0.078, 0.112)
  }
  const model = bake()
  model.position.set(x, 0.744, z - 0.045)
  return model
}
// A tilting drawing board on a maple flat file. Its working footprint is
// shared with the ground floor's tree so either can be routed around.
export function draftingTable([x, z]) {
  const { block, spindle, ovoid, bake } = atelierKit()
  const oak = 0xce915e,
    pine = 0xf2c18d,
    brass = 0xc38d41,
    ink = 0x476e71
  for (const i of [-1, 1])
    for (const j of [-1, 1]) spindle(0.047, 0.036, 0.18, oak, 0.476 * i, 0.093, 0.305 * j)
  block(1.17, 0.57, 0.78, 0.037, oak, 0, 0.44, 0)
  block(1.23, 0.069, 0.852, 0.024, pine, 0, 0.74, 0)
  for (let j = 0; j < 5; j++) {
    const y = 0.222 + j * 0.108
    block(1.085, 0.098, 0.044, 0.011, j === 2 ? 0xefbb87 : 0xe4ad78, 0, y, 0.39)
    for (const i of [-1, 1]) block(0.149, 0.021, 0.034, 0.007, brass, i * 0.28, y, 0.421)
    block(0.121, 0.051, 0.014, 0.004, brass, 0, y, 0.416)
    block(0.103, 0.032, 0.008, 0.002, 0xffefcb, 0, y, 0.425)
  }
  // Brass hinged supports.
  for (const s of [-1, 1]) block(0.038, 0.457, 0.043, 0.006, brass, s * 0.311, 0.956, -0.16, 0.24)
  const board = atelierKit()
  board.block(1.02, 0.055, 0.755, 0.015, oak, 0, 0, 0)
  board.block(0.987, 0.012, 0.713, 0.006, 0x355962, 0, 0.03, 0)
  board.block(0.786, 0.009, 0.6, 0.004, 0xfff4d2, -0.024, 0.042, 0.015)
  board.block(0.694, 0.007, 0.512, 0.003, 0x53849a, -0.041, 0.05, 0.012)
  const line = (a, b, w, d) => board.block(w, 0.003, d, 0.001, 0xf4f3cc, a, 0.059, b)
  for (let i = 0; i < 6; i++) line(-0.35 + i * 0.116, 0, 0.006, 0.382)
  for (let j = 0; j < 3; j++) line(-0.06, -0.19 + j * 0.19, 0.583, 0.006)
  board.block(0.41, 0.016, 0.036, 0.003, 0xffc05b, 0.112, 0.068, 0.107, 0, -0.478)
  for (let i = 0; i < 3; i++)
    board.spindle(
      0.008,
      0.008,
      0.212,
      [0xd0794f, 0x92ac7e, 0xffe195][i],
      0.36 + i * 0.041,
      0.047,
      -0.041,
      Math.PI / 2,
      0.13,
    )
  board.block(0.922, 0.041, 0.03, 0.004, pine, 0, 0.046, 0.35)
  for (const i of [-1, 1]) board.block(0.053, 0.037, 0.069, 0.004, brass, i * 0.309, 0.051, -0.296)
  const surface = board.bake()
  surface.rotation.x = 0.589
  surface.position.set(0, 1.031, 0.012)
  const root = new T.Group()
  root.position.set(x, 0, z)
  root.add(surface)
  // Rolls of tracing paper tucked into a tall, glazed cylinder.
  spindle(0.118, 0.108, 0.448, ink, -0.464, 0.231, -0.536)
  spindle(0.125, 0.121, 0.025, brass, -0.464, 0.458, -0.536)
  for (let j = 0; j < 5; j++) {
    const dx = -0.464 + 0.069 * Math.cos(j * 1.257),
      dz = -0.536 + 0.069 * Math.sin(j * 1.257),
      h = 0.24 + 0.105 * (j % 3)
    spindle(0.035, 0.035, h, 0xffedce, dx, 0.46 + h / 2, dz)
    spindle(0.025, 0.025, 0.005, 0x956341, dx, 0.462 + h, dz)
  }
  // A caddy of gouache jars.
  for (let i = 0; i < 3; i++) {
    spindle(0.049, 0.052, 0.092, [ink, 0xe79157, 0x94a15c][i], 0.53, 0.82, 0.176 - i * 0.139)
    spindle(0.047, 0.055, 0.018, 0xf8ebc3, 0.53, 0.874, 0.176 - i * 0.139)
  }
  root.add(bake())
  return root
}
