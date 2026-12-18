import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'
import { blade } from './garden-craft.js'
import { geranium, protea } from './coastal-gardens.js'

const cream = 0xffebc5,
  wood = 0x88452b,
  teal = 0x225c56,
  gold = 0xd6954d
const sides = [-1, 1]
const { cos, sin, PI } = Math
function teaRoom(k) {
  const { box, pot, orb, line, add } = k
  // Tatami with dark binding, a view through the centre of two shoji panels.
  for (const s of sides) {
    box(0xd6bd83, s * 0.75, 0.078, 0, 1.48, 0.059, 1.637)
    for (const x of [0.021, 1.452]) box(teal, x * s, 0.109, 0, 0.037, 0.011, 1.639)
    for (let j = -16; j <= 16; j++) box(0xe5cc94, 0.738 * s, 0.108, j * 0.048, 1.383, 0.004, 0.005)
    box(cream, s * 1.03, 0.773, -0.735, 0.893, 1.443, 0.051)
    for (let j = 0; j < 6; j++) box(wood, s * (0.575 + j * 0.183), 0.773, -0.687, 0.033, 1.498, 0.039)
    for (let j = 0; j < 8; j++) box(wood, s * 1.031, 0.108 + j * 0.199, -0.676, 0.957, 0.029, 0.047)
    const x = 0.872 * s
    add(new RoundedBoxGeometry(0.51, 0.139, 0.595, 2, 0.063), s > 0 ? 0xbd5943 : 0x42756c, x, 0.181, 0.127)
    for (const u of sides) box(cream, x + u * 0.18, 0.251, 0.127, 0.012, 0.003, 0.5)
    box(wood, s * 0.287, 0.263, 0.106, 0.095, 0.322, 0.46)
    // Two paper lamps with dark end rings.
    pot(0x754130, s * 1.246, 0.193, 0.57, 0.09, 0.127, 0.159)
    orb(0xffcc86, s * 1.246, 0.489, 0.57, 0.151, 0.251, 0.151)
    for (let j = -4; j <= 4; j++) {
      const r = 0.153 * Math.sqrt(1 - (j * 0.19) ** 2)
      pot(j % 4 ? 0xe7a962 : wood, s * 1.246, 0.489 + j * 0.047, 0.57, r, r, 0.012)
    }
    pot(wood, s * 1.246, 0.733, 0.57, 0.066, 0.066, 0.027)
  }
  box(wood, 0, 1.504, -0.708, 3.081, 0.104, 0.142)
  add(new RoundedBoxGeometry(0.942, 0.089, 0.698, 2, 0.03), 0x914830, 0, 0.428, 0.106)
  for (const s of sides) {
    pot(0x222e30, s * 0.267, 0.481, 0.213, 0.105, 0.089, 0.017)
    pot(cream, s * 0.267, 0.531, 0.213, 0.073, 0.043, 0.09)
    pot(0x88a04e, s * 0.267, 0.577, 0.213, 0.066, 0.066, 0.004)
  }
  orb(teal, 0, 0.568, 0.014, 0.131, 0.1, 0.115)
  pot(gold, 0, 0.665, 0.014, 0.072, 0.091, 0.021)
  orb(wood, 0, 0.698, 0.014, 0.024, 0.029, 0.024)
  line(teal, 0.021, [0.086, 0.554, 0.014], [0.153, 0.581, 0.014], [0.186, 0.63, 0.014])
  line(
    wood,
    0.014,
    [-0.111, 0.587, 0.014],
    [-0.18, 0.61, 0.014],
    [-0.174, 0.516, 0.014],
    [-0.086, 0.534, 0.014],
  )
}
function loggia(k) {
  const { box, pot, orb, line } = k
  for (const s of sides) {
    const x = s * 1.32
    box(wood, x, 0.915, -0.632, 0.089, 1.731, 0.089)
    box(wood, x, 1.741, -0.311, 0.081, 0.083, 0.873)
    line(wood, 0.043, [x, 1.199, -0.634], [x, 1.538, -0.529], [x, 1.72, -0.086])
    box(0xb45a3c, x, 0.139, 0.285, 0.345, 0.208, 0.84)
    for (const z of [0.09, 0.46]) geranium(k, x, z, 0.94)
    pot(teal, s * 0.705, 0.259, 0.137, 0.054, 0.076, 0.399)
    pot(gold, s * 0.705, 0.071, 0.137, 0.19, 0.231, 0.049)
    pot(0xaa3740, s * 0.705, 0.483, 0.137, 0.239, 0.232, 0.11)
    pot(gold, s * 0.705, 0.437, 0.137, 0.241, 0.241, 0.025)
    for (const u of sides)
      line(
        teal,
        0.019,
        [s * 0.89, 0.49, 0.137 + 0.119 * u],
        [s * 0.957, 0.776, 0.137 + 0.194 * u],
        [s * 0.84, 0.796, 0.137 + 0.214 * u],
        [s * 0.701, 0.497, 0.137 + 0.183 * u],
      )
    line(teal, 0.023, [s * 0.92, 0.75, -0.034], [s * 1.006, 0.798, 0.137], [s * 0.92, 0.75, 0.308])
  }
  box(wood, 0, 1.719, 0.06, 2.92, 0.084, 0.093)
  for (let j = 0; j < 19; j++) {
    const x = (j - 9) * 0.152
    box(wood, x, 1.81, -0.31, 0.069, 0.071, 0.968)
    const h = 0.229 + 0.217 * cos(j * 1.64) ** 2
    line(0x4a7741, 0.012, [x, 1.875, -0.33], [x + 0.06, 1.841, 0.175], [x, 1.8 - h, 0.179])
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4
      blade(
        k,
        i < 4 ? 0x729854 : 0x9c78ac,
        x + 0.021,
        1.795 - i * h * 0.1,
        0.181,
        0.043,
        0.154 - 0.009 * i,
        1.909,
        a,
      )
    }
  }
  pot(teal, 0, 0.393, 0.11, 0.056, 0.073, 0.638)
  pot(gold, 0, 0.085, 0.11, 0.201, 0.227, 0.063)
  pot(gold, 0, 0.735, 0.11, 0.393, 0.386, 0.055)
  pot(cream, 0, 0.767, 0.11, 0.387, 0.387, 0.021)
  for (const s of sides) {
    pot(teal, s * 0.188, 0.788, 0.11, 0.104, 0.087, 0.012)
    pot(cream, s * 0.188, 0.844, 0.11, 0.071, 0.051, 0.103)
    pot(wood, s * 0.188, 0.897, 0.11, 0.063, 0.063, 0.004)
    orb(gold, s * 0.258, 0.84, 0.11, 0.025, 0.031, 0.019)
  }
}
function coast(k) {
  const { box, pot, add, line } = k
  // Wind-scooped canvas stretched between three poles overlooking the bay.
  const corners = [
    [-1.392, 1.973, -0.672],
    [1.392, 1.665, -0.672],
    [1.392, 1.945, 0.716],
  ]
  for (const [x, y, z] of corners) pot(wood, x, y * 0.5, z, 0.035, 0.046, y)
  const sail = new T.PlaneGeometry(1, 1, 16, 12)
  const p = sail.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      v = p.getY(i) + 0.5
    const w = [1 - u, u * (1 - v), u * v]
    const q = corners.reduce((a, b, j) => a.addScaledVector(new T.Vector3(...b), w[j]), new T.Vector3())
    q.y -= 0.214 * sin(u * PI) * (0.54 + 0.46 * sin(v * PI))
    p.setXYZ(i, ...q.toArray())
  }
  sail.computeVertexNormals()
  // Stitch a narrow gold border along the front hem.
  const hem = Array.from({ length: 17 }, (_, j) => [p.getX(j), p.getY(j), p.getZ(j)])
  line(gold, 0.013, ...hem)
  add(sail, cream, 0, 0, 0)
  const below = sail.clone(),
    tri = below.index.array
  for (let i = 0; i < tri.length; i += 3) [tri[i], tri[i + 1]] = [tri[i + 1], tri[i]]
  below.computeVertexNormals()
  add(below, 0xf1c480, 0, -0.012, 0)
  for (const s of sides) {
    const x = 1.19 * s
    box(teal, x, 0.129, -0.108, 0.464, 0.228, 0.998)
    for (let i = 0; i < 3; i++) protea(k, x, -0.417 + 0.33 * i, 0.58 + 0.23 * sin(i + s) ** 2, 0.124)
    for (const u of sides) box(wood, s * 0.63, 0.197, 0.04 + u * 0.279, 0.075, 0.321, 0.075)
  }
  add(new RoundedBoxGeometry(1.726, 0.164, 0.907, 2, 0.062), teal, 0, 0.358, 0.04)
  add(new RoundedBoxGeometry(1.714, 0.378, 0.167, 2, 0.073), 0x54a097, 0, 0.572, -0.331, -0.211)
  for (let i = -3; i <= 3; i++)
    box(i % 2 ? 0xe17f66 : cream, i * 0.084 + 0.3, 0.447, 0.113, 0.085, 0.022, 0.764)
  for (const s of sides) {
    add(
      new RoundedBoxGeometry(0.394, 0.351, 0.187, 2, 0.079),
      s > 0 ? 0xefaf5b : cream,
      s * 0.537,
      0.618,
      -0.115,
      -0.172,
      s * 0.256,
      s * 0.169,
    )
  }
  line(wood, 0.021, [-1.392, 1.971, -0.672], [-0.014, 1.705, -0.672], [1.392, 1.665, -0.672])
}
export const upperTerraces = { kyoto: teaRoom, venice: loggia, cape: coast }
