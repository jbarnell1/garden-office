import * as T from './three.js'
import { turn } from './atelier-kit.js'
import { cushion } from './porch-cushion.js'
import { clump, blade } from './garden-craft.js'
import { billet, fire } from './hearth-fire.js'

const cedar = 0xb46d49,
  honey = 0xe3a26d,
  iron = 0x354a46,
  copper = 0xc48150
const { sin, cos, PI } = Math

function windowSeat(k, s, mini) {
  const { box, add } = k
  box(iron, s * 1.136, 0.112, 0.022, 0.632, 0.21, 1.432)
  for (let j = 0; j < 3; j++)
    box(j === 2 ? honey : cedar, s * 1.12, 0.139 + j * 0.058, 0.022, 0.722, 0.053, 1.512)
  for (const end of [-1, 1]) {
    box(cedar, s * 1.123, 0.34, end * 0.718 + 0.016, 0.684, 0.354, 0.056)
    box(honey, s * 1.125, 0.509, end * 0.719 + 0.016, 0.705, 0.049, 0.085)
    box(iron, s * 1.123, 0.469, end * 0.75 + 0.016, 0.615, 0.017, 0.013)
  }
  // Slatted wind screen continues into the arm caps.
  for (let j = 0; j < 11; j++)
    box(j % 2 ? cedar : 0xce8551, s * 1.456, 0.505, -0.667 + 0.135 * j, 0.057, 0.707, 0.103)
  box(iron, s * 1.455, 0.838, 0.018, 0.101, 0.062, 1.512)
  box(honey, s * 1.451, 0.875, 0.018, 0.113, 0.02, 1.52)
  for (const j of [-1, 1]) {
    cushion(k, 0x8cafa0, s * 1.085, 0.354, j * 0.342 + 0.016, 0.667, 0.165, 0.693)
    cushion(k, 0x749d8c, s * 1.314, 0.599, j * 0.342 + 0.016, 0.183, 0.5, 0.695, -s * 0.148)
  }
  cushion(k, s === 1 ? 0xe9a36d : 0xf0cc87, s * 1.058, 0.602, -0.402, 0.207, 0.368, 0.407, -s * 0.341, 0.21)
  if (!mini) {
    cushion(k, 0xfee5be, s * 1.079, 0.553, -0.101, 0.143, 0.286, 0.316, -s * 0.505, -0.27)
    add(new T.SphereGeometry(0.027, 8, 6), copper, s * 1.003, 0.591, -0.099)
  }
}

// Woven camp blanket. Follow the arm cap in section with an
// indexed cloth grid. The last fold carries the fringe, even at oblique angles.
function blanket(k) {
  const stripe = [0xb4513b, 0xe7a457, 0xffebc6, 0x35625c, 0x35625c, 0xffebc6, 0xe8a75c, 0xac493d]
  const contour = [
    [0.12, 0.426],
    [0.24, 0.445],
    [0.52, 0.442],
    [0.63, 0.457],
    [0.68, 0.518],
    [0.703, 0.538],
    [0.754, 0.54],
    [0.777, 0.529],
    [0.793, 0.501],
    [0.8, 0.449],
    [0.811, 0.398],
    [0.813, 0.359],
    [0.82, 0.318],
    [0.822, 0.287],
    [0.827, 0.246],
    [0.823, 0.228],
    [0.829, 0.177],
  ]
  const positions = [],
    colors = [],
    indices = []
  const point = (i, j) => {
    const [z, y] = contour[j],
      fold = sin(0.72 * i + j * 0.26)
    return [
      -1.106 + 0.017 * i + 0.013 * sin(j * 0.267),
      y + 0.008 * fold + 0.003 * sin(1.4 * i),
      z + 0.006 * fold,
    ]
  }
  const cols = 18
  for (let j = 0; j < contour.length; j++)
    for (let i = 0; i <= cols; i++) {
      positions.push(...point(i, j))
      const yarn = new T.Color(stripe[(j + 2) % stripe.length])
      const tint =
        i === 2 || i === 4 || i === 14 || i === 16 ? 0xf4ce96 : i === 1 || i === 17 ? 0x3a5349 : 0xecd294
      yarn.lerp(new T.Color(tint), i < 5 || i > 13 ? 0.6 : 0.12)
      colors.push(...yarn)
      const a = j * (cols + 1) + i
      if (i < cols && j < contour.length - 1)
        indices.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2)
      if (j === contour.length - 1 && i % 2 === 0) {
        const [x, y, z] = point(i, j)
        k.line(
          0xf6d799,
          0.007,
          [x, y, z],
          [x + 0.006, y - 0.031, z + 0.002],
          [x - 0.003, y - 0.052 - 0.008 * sin(i), z],
        )
      }
    }
  const textile = new T.BufferGeometry()
  textile.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  textile.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  textile.setIndex(indices)
  textile.computeVertexNormals()
  k.add(textile, 0, 0, 0, 0)
}

function coffeeTray(k) {
  const { box, add, pot } = k
  box(0x884d30, 1.077, 0.545, 0.694, 0.511, 0.037, 0.265)
  box(honey, 1.077, 0.56, 0.694, 0.495, 0.018, 0.254)
  for (const [i, c] of [0x466563, 0xffefce, 0x466563].entries())
    box(c, 1.169, 0.575 + i * 0.019, 0.695, 0.179, i === 1 ? 0.035 : 0.008, 0.218, 0, -0.053)
  add(
    turn(
      [
        [0, 0, iron],
        [56, 0, iron],
        [64, 9, 0xe9bc75],
        [68, 109, 0xffe9c8],
        [63, 114, 0xf3cd8a],
        [58, 111, 0x9f6047],
        [54, 4, 0x9d6754],
      ],
      16,
    ),
    iron,
    0.932,
    0.569,
    0.701,
  )
  pot(0x563122, 0.932, 0.661, 0.701, 0.059, 0.059, 0.006)
  add(new T.TorusGeometry(0.041, 0.011, 6, 14), 0xf6d99d, 0.859, 0.628, 0.701)
}
function arbor(k, s, mini) {
  const { box, pot, add, line } = k
  const x = s * 1.42
  box(cedar, x, 0.96, -0.744, 0.107, 1.92, 0.112)
  for (const y of [0.2, 1.62, 1.847]) box(iron, x, y, -0.744, 0.124, 0.088, 0.124)
  box(cedar, s * 1.157, 1.837, -0.739, 0.84, 0.098, 0.11)
  box(cedar, x, 1.837, -0.439, 0.096, 0.102, 0.878)
  box(honey, x, 1.594, -0.506, 0.068, 0.68, 0.07, PI / 4)
  for (let i = 0; i < 5; i++)
    box(i % 2 ? honey : 0xd8955d, s * 1.171, 1.915, -0.787 + i * 0.155, 0.764, 0.062, 0.094)
  // A turned enamel shade over a fluted warm-glass pendant.
  const lx = s * 0.97,
    z = -0.477
  box(iron, lx, 1.905, -0.474, 0.049, 0.079, 0.765)
  pot(iron, lx, 1.765, z, 0.009, 0.009, 0.31, 6)
  pot(copper, lx, 1.599, z, 0.038, 0.038, 0.062)
  pot(iron, lx, 1.548, z, 0.047, 0.14, 0.073)
  pot(copper, lx, 1.509, z, 0.143, 0.144, 0.012)
  pot(0xffdd92, lx, 1.427, z, 0.089, 0.081, 0.166, 12)
  pot(iron, lx, 1.337, z, 0.093, 0.069, 0.033)
  if (!mini) {
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2
      box(iron, lx + 0.083 * cos(a), 1.423, z + 0.083 * sin(a), 0.011, 0.177, 0.011)
    }
    box(iron, s * 1.167, 1.975, -0.764, 0.593, 0.11, 0.144)
    for (let i = 0; i < 4; i++) clump(k, s * (0.945 + i * 0.141), 2.016, -0.745, 0.213, 7)
    for (let j = 0; j < 2; j++) {
      const sx = s * (0.9 + j * 0.13),
        sz = -0.658
      line(
        0x497454,
        0.009,
        [sx, 2.056, -0.762],
        [sx, 2.111, sz],
        [sx - s * 0.068, 2.016, sz + 0.012],
        [sx - s * 0.105, 1.87 - j * 0.132, sz],
      )
      for (let i = 0; i < 6 + j * 3; i++) {
        const t = i / (5 + j * 3)
        blade(
          k,
          [0x698a4b, 0x406b53, 0x90aa5b][i % 3],
          sx - s * (0.066 + 0.039 * t),
          2.021 - t * (0.151 + j * 0.132),
          sz + 0.013,
          0.044 - 0.011 * t,
          0.114 - 0.028 * t,
          1.833 + 0.239 * t,
          i % 2 ? -0.91 : 1.19,
        )
      }
    }
    line(iron, 0.011, [x, 1.874, -0.775], [s * 0.509, 1.643, -0.753], [0, 1.623, -0.761])
    for (let i = 0; i < 4; i++) {
      const px = 0.161 + i * 0.342,
        py = 1.62 + 0.251 * (px / 1.42) ** 2
      pot(iron, s * px, py - 0.023, -0.753, 0.019, 0.019, 0.053, 6)
      add(new T.SphereGeometry(0.039, 8, 6), 0xffda8c, s * px, py - 0.076, -0.753)
    }
  }
}

// Upstairs the same pair of benches gathers around a turned cedar tea
// table. Glaze and fine gold rims follow the profile of each vessel.
function teaService({ add, box, pot, line, ring }) {
  const glaze = 0x467b73,
    celadon = 0x82b59e,
    porcelain = 0xffeed0,
    gold = 0xf1b351
  const z = 0.134,
    y = 0.437
  pot(iron, 0, 0.023, z, 0.337, 0.356, 0.046, 28)
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6
    box(i % 2 ? cedar : 0xc37b47, 0.266 * sin(a), 0.219, z + 0.266 * cos(a), 0.136, 0.351, 0.05, 0, a)
  }
  pot(iron, 0, 0.361, z, 0.299, 0.28, 0.048, 28)
  pot(cedar, 0, 0.393, z, 0.48, 0.433, 0.057, 32)
  pot(honey, 0, 0.426, z, 0.486, 0.496, 0.022, 32)
  ring(copper, 0, y, z, 0.45)
  const pz = z - 0.106
  add(
    turn(
      [
        [0, 0, iron],
        [104, 0, iron],
        [115, 13, copper],
        [116, 27, copper],
        [154, 57, glaze],
        [169, 109, glaze],
        [168, 147, celadon],
        [150, 198, celadon],
        [102, 237, glaze],
        [98, 249, gold],
        [108, 254, glaze],
        [94, 271, glaze],
        [35, 294, celadon],
        [24, 305, gold],
        [31, 319, gold],
        [26, 336, copper],
        [0, 341, copper],
      ],
      28,
    ),
    glaze,
    0,
    y,
    pz,
  )
  line(
    glaze,
    0.023,
    [-0.126, y + 0.052, pz],
    [-0.211, y + 0.081, pz],
    [-0.245, y + 0.179, pz],
    [-0.209, y + 0.224, pz],
    [-0.106, y + 0.211, pz],
  )
  const spout = new T.CatmullRomCurve3(
    [
      [0.119, 0.092],
      [0.195, 0.133],
      [0.24, 0.202],
      [0.279, 0.257],
    ].map(([x, h]) => new T.Vector3(x, y + h, pz)),
  )
  const tube = new T.TubeGeometry(spout, 12, 1, 12)
  const points = tube.attributes.position
  // Draw the tip into a narrow lip without flattening the bend.
  for (let i = 0; i < points.count; i++) {
    const t = tube.attributes.uv.getX(i)
    const v = new T.Vector3().fromBufferAttribute(points, i)
    const center = spout.getPointAt(t)
    v.sub(center)
      .multiplyScalar(0.079 - 0.052 * t)
      .add(center)
    points.setXYZ(i, ...v)
  }
  tube.computeVertexNormals()
  add(tube, glaze, 0, 0, 0)
  add(new T.CylinderGeometry(0.029, 0.031, 0.016, 12), gold, 0.279, y + 0.257, pz, 0, 0, -0.59)
  add(new T.CylinderGeometry(0.021, 0.021, 0.003, 12), iron, 0.284, y + 0.264, pz, 0, 0, -0.59)
  for (const s of [-1, 1]) {
    const x = 0.26 * s,
      sz = z + 0.102
    const tint = s === 1 ? glaze : 0xb8593f
    add(
      turn(
        [
          [0, 0, porcelain],
          [117, 0, porcelain],
          [131, 12, gold],
          [132, 19, porcelain],
          [75, 11, porcelain],
          [47, 14, tint],
          [51, 33, tint],
          [79, 71, porcelain],
          [84, 112, gold],
          [76, 112, porcelain],
          [68, 77, porcelain],
          [0, 77, porcelain],
        ],
        20,
      ),
      porcelain,
      x,
      y,
      sz,
    )
    pot(0x984f20, x, y + 0.093, sz, 0.073, 0.07, 0.004)
    add(new T.TorusGeometry(0.034, 0.009, 6, 14), porcelain, x + s * 0.087, y + 0.069, sz)
  }
  pot(porcelain, 0, y + 0.012, z + 0.257, 0.116, 0.094, 0.024)
  for (let i = 0; i < 3; i++)
    pot(
      i === 2 ? 0xe6af66 : 0xbf7845,
      (i - 1) * 0.024,
      y + 0.038 + i * 0.023,
      z + 0.257,
      0.071,
      0.073,
      0.024,
      14,
    )
}

export function cedarLounge(k, root, mini, upstairs = false) {
  const { add, pot } = k
  for (const s of [-1, 1]) {
    windowSeat(k, s, mini)
    arbor(k, s, mini)
  }
  if (!mini) {
    blanket(k)
    if (!upstairs) coffeeTray(k)
  }
  if (upstairs) {
    teaService(k)
    return () => {}
  }
  // A spun blackened-steel bowl on a ring of chamfered hearthstones.
  const z = 0.14
  pot(0x545653, 0, 0.022, z, 0.545, 0.564, 0.043, 36)
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6
    const slab = new T.LatheGeometry(
      [
        [0.335, 0.04],
        [0.54, 0.04],
        [0.527, 0.073],
        [0.509, 0.087],
        [0.335, 0.087],
      ].map((v) => new T.Vector2(...v)),
      4,
      a,
      0.509,
    )
    add(slab, [0xa99e8c, 0xb9ad9b, 0xc7b7a0, 0xada38f][i % 4], 0, 0, z)
  }
  add(
    turn(
      [
        [0, 65, iron],
        [269, 65, iron],
        [278, 98, iron],
        [270, 116, copper],
        [263, 126, copper],
        [317, 151, iron],
        [387, 249, iron],
        [399, 283, iron],
        [399, 294, copper],
        [384, 307, copper],
        [366, 298, iron],
        [309, 228, 0x392c31],
        [0, 223, 0x392c31],
      ],
      36,
    ),
    iron,
    0,
    0,
    z,
  )
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4,
      dx = cos(a) * 0.248,
      dz = sin(a) * 0.248
    billet(add, [dx, 0.258, z + dz], [-dx * 0.85, 0.31 + i * 0.026, z - dz * 0.85], 0.052)
  }
  return fire({ x: 0, y: 0.281, z, width: 0.742, height: 0.766 })
}
