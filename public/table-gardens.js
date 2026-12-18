import * as T from './three.js'
import { atelierKit, turn } from './atelier-kit.js'
import { studios } from './regional-interiors.js'

const gold = 0xd8a34e,
  shell = 0xffefd8
function highlands({ add, spindle }) {
  add(new T.SphereGeometry(1, 24, 8).scale(0.093, 0.018, 0.061), 0x86a467, 0, 0.04, 0.018)
  for (const [x, z, s] of [
    [-0.028, -0.024, 1],
    [0.039, -0.037, 0.78],
  ]) {
    const peak = turn(
      [
        [0, 0, shell],
        [72, 0, 0x709b91],
        [37, 85, 0x7c999e],
        [20, 127, 0x8499a9],
        [19, 130, shell],
        [4, 163, shell],
        [0, 165, shell],
      ],
      24,
    )
    const v = peak.attributes.position
    for (let i = 0; i < v.count; i++) {
      const a = Math.atan2(v.getX(i), v.getZ(i))
      const r = 1 + 0.09 * Math.sin(4 * a) + 0.06 * Math.cos(6 * a)
      const snow = i % 7 === 3 || i % 7 === 4
      v.setXYZ(
        i,
        v.getX(i) * r + v.getY(i) * 0.12,
        v.getY(i) + (snow ? 0.009 * Math.cos(5 * a) : 0),
        v.getZ(i) * r * 0.81,
      )
    }
    peak.computeVertexNormals()
    add(peak.scale(s, s, s), null, x, 0.04, z)
  }
  for (const [x, z, h] of [
    [-0.072, 0.039, 0.112],
    [-0.035, 0.061, 0.077],
    [0.047, 0.026, 0.138],
    [0.076, 0.044, 0.093],
  ]) {
    spindle(0.003, 0.005, 0.035, 0x875136, x, 0.053, z)
    const boughs = turn(
      [
        [0, 18, 0x234b44],
        [28, 17, 0x286753],
        [16, 40, 0x518568],
        [23, 39, 0x336b5a],
        [10, 66, 0x5a9371],
        [16, 64, 0x448569],
        [2, 98, 0x8ca678],
        [0, 101, 0x85a875],
      ],
      13,
    )
    add(boughs.scale(h * 9, h * 10, h * 9), null, x, 0.046, z)
  }
}

function desert({ add }) {
  const stone = (x, z, s) => add(new T.SphereGeometry(s, 10, 6).scale(1, 0.54, 0.78), 0xe3b481, x, 0.046, z)
  for (let i = 0; i < 11; i++) stone(0.088 * Math.cos(i * 0.571), 0.088 * Math.sin(i * 0.571), 0.016)
  add(new T.SphereGeometry(1, 16, 8).scale(0.061, 0.032, 0.061), 0x44766c, 0, 0.046, 0)
  // Fleshy, cupped leaves spiral outwards. The inner whorl folds upright.
  for (let i = 0; i < 23; i++) {
    const a = i * 2.39996,
      t = i / 22,
      radius = 0.022 + 0.086 * t
    const leaf = new T.PlaneGeometry(1, 1, 4, 8)
    const v = leaf.attributes.position
    for (let j = 0; j < v.count; j++) {
      const u = v.getX(j) * 2,
        w = v.getY(j) + 0.5
      const width = 0.029 * Math.sin(Math.PI * w) ** 0.68
      v.setXYZ(
        j,
        u * width,
        (0.154 - 0.122 * t) * w + (0.015 * u * u * width) / 0.029 + 0.024 * Math.sin(3.14 * w),
        radius * w ** 1.12,
      )
    }
    leaf.computeVertexNormals()
    add(leaf, [0x56847d, 0x729e93, 0x86b8a5, 0x40756f][i % 4], 0, 0.039, 0, 0, a)
  }
  for (let i = 0; i < 9; i++) {
    const petal = new T.SphereGeometry(1, 8, 6)
      .scale(0.009, 0.022, 0.008)
      .rotateX(0.52)
      .translate(0, 0.012, 0.01)
    add(petal, i % 2 ? 0xef693f : 0xffaf49, 0, 0.173, 0, 0, i * 0.698)
  }
}

function schooner({ add, spindle }) {
  const hull = turn(
    [
      [0, 0, 0x824539],
      [60, 0, 0x824539],
      [87, 15, 0xc15b42],
      [90, 16, shell],
      [92, 20, shell],
      [97, 22, 0x345d7a],
      [99, 27, 0x345d7a],
      [0, 27, 0xbd8253],
    ],
    30,
  )
  add(hull.scale(1, 1, 0.34), null, 0, 0.039, 0)
  spindle(0.002, 0.004, 0.145, gold, 0, 0.135, 0)
  for (const [x, z, length] of [
    [-0.028, 0.06, 0.044],
    [0.03, 0.076, 0.034],
    [0.031, -0.054, 0.05],
    [-0.041, -0.068, 0.031],
  ]) {
    add(new T.SphereGeometry(1, 10, 4).scale(length, 0.0016, 0.0035), shell, x, 0.041, z)
  }
  for (const side of [-1, 1]) {
    const sail = new T.PlaneGeometry(1, 1, 8, 8),
      v = sail.attributes.position
    const h = side > 0 ? 0.097 : 0.116
    for (let i = 0; i < v.count; i++) {
      const w = v.getY(i) + 0.5,
        u = v.getX(i) + 0.5
      const width = 0.079 - 0.079 * w
      v.setXYZ(
        i,
        side * (0.001 + u * width),
        w * h + u * 0.009,
        0.028 * Math.sin(Math.PI * u) * Math.sqrt(1 - w),
      )
    }
    sail.computeVertexNormals()
    add(sail, side > 0 ? 0xffd9a3 : shell, 0, 0.076, 0)
  }
  const flag = new T.PlaneGeometry(1, 1)
  const v = flag.attributes.position
  for (let i = 0; i < v.count; i++)
    v.setXYZ(i, v.getX(i) > 0 ? 0.035 : 0, v.getX(i) > 0 ? 0 : v.getY(i) * 0.019, 0)
  add(flag, 0xdf4537, 0, 0.201, 0)
}

// The exhibit shares the table's existing pick target and takes just one
// draw. On upper floors it sits behind the architect's model.
export function tableGarden(plan, region = 'cascadia') {
  const kit = atelierKit()
  const { enamel, clay } = studios[region]
  const fill = region === 'socal' ? 0xd19060 : 0x5a9ba0
  kit.add(
    turn([
      [0, 0, enamel],
      [75, 0, enamel],
      [86, 4, enamel],
      [88, 10, gold],
      [89, 14, gold],
      [91, 15, enamel],
      [112, 32, enamel],
      [114, 37, clay],
      [115, 40, shell],
      [112, 45, shell],
      [104, 44, shell],
      [103, 41, fill],
      [0, 41, fill],
    ]),
    null,
    0,
    0,
    0,
  )
  const make = ['socal', 'cape'].includes(region)
    ? desert
    : ['atlantic', 'venice'].includes(region)
      ? schooner
      : highlands
  make(kit)
  const model = kit.bake()
  model.name = 'Table garden'
  model.material.side = T.DoubleSide
  model.position.set(plan.table[0], 0.744, plan.table[1] - (plan.floor ? 0.367 : 0.045))
  model.rotation.y = -0.35
  return model
}
