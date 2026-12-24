import { atelierKit } from './atelier-kit.js'
import { mugPoint } from './desk-rhythm.js'
import * as T from './three.js'

function paper() {
  const { block, bake } = atelierKit()
  for (let side of [-1, 1]) {
    const x = side * 0.086
    block(0.167, 0.008, 0.206, 0.004, 0x397575, x, 0, 0)
    block(0.157, 0.005, 0.197, 0.003, 0xfff2d8, x, 0.006, 0)
    for (let j = 0; j < 6; j++) {
      const width = 0.081 + 0.039 * Math.cos(j * 1.73)
      block(
        width,
        0.002,
        0.008,
        0.001,
        j === 0 ? 0xd38865 : 0x739795,
        x - 0.06 + width / 2,
        0.009,
        0.071 - 0.026 * j,
      )
    }
  }
  block(0.008, 0.014, 0.109, 0.003, 0xd46a40, 0.022, 0.008, -0.064)
  return bake()
}

function panel() {
  const { block, bake } = atelierKit()
  // A folding easel rests on the clear strip alongside the journals.
  block(0.157, 0.012, 0.093, 0.005, 0x695448, 0, -0.206, 0)
  block(0.035, 0.11, 0.025, 0.009, 0xb48565, 0, -0.161, 0)
  block(0.292, 0.204, 0.025, 0.012, 0xd3b695, 0, 0, 0)
  for (const s of [-1, 1]) {
    block(0.27, 0.184, 0.008, 0.004, 0x223d50, 0, 0, s * 0.014)
    for (let j = 0; j < 6; j++) {
      const w = 0.049 + 0.147 * (0.5 + 0.5 * Math.sin(j * 4))
      block(w, 0.012, 0.005, 0.002, j % 2 ? 0xeec288 : 0x9adacf, -0.113 + w / 2, 0.068 - j * 0.026, s * 0.02)
    }
  }
  return bake()
}

function can() {
  const { block, cord, spindle, bake } = atelierKit()
  spindle(0.055, 0.066, 0.123, 0x659c87, 0, 0, 0)
  spindle(0.056, 0.056, 0.011, 0xe9b663, 0, 0.056, 0)
  block(0.087, 0.055, 0.037, 0.014, 0x659c87, 0, 0.064, 0)
  cord(
    [
      [0.04, 0.045, 0],
      [0.093, 0.033, 0],
      [0.086, -0.026, 0],
      [0.05, -0.04, 0],
    ],
    0.009,
    0x395d54,
  )
  cord(
    [
      [-0.041, -0.035, 0],
      [-0.103, 0.028, 0],
      [-0.142, 0.035, 0],
    ],
    0.013,
    0x548b79,
  )
  return bake()
}

function water() {
  const { ovoid, bake } = atelierKit()
  for (let i = 0; i < 3; i++) ovoid(0.007, 0.015, 0.007, 0x80c7da, 0, -0.039 * i, 0)
  return bake()
}
function sprout() {
  const { spindle, ovoid, bake } = atelierKit()
  spindle(0.05, 0.037, 0.091, 0xbd7357, 0, 0.046, 0)
  spindle(0.056, 0.055, 0.016, 0xf0c497, 0, 0.084, 0)
  spindle(0.049, 0.048, 0.008, 0x574632, 0, 0.094, 0)
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4
    ovoid(
      0.018,
      0.049,
      0.009,
      i % 2 ? 0x75965b : 0x558771,
      0.026 * Math.cos(a),
      0.127,
      0.026 * Math.sin(a),
      0.55 * Math.sin(a),
      0,
      -0.57 * Math.cos(a),
    )
  }
  return bake()
}

// Build furniture once per station style. The mug stays a separate child
// of the desk, so a hand can pick it up without leaving a second one.
export function stationProps(assembly, stamp) {
  const stone = assembly.getObjectByName('Stoneware')
  stone.removeFromParent()
  const base = stamp(assembly)
  const cup = stamp(stone)
  // stamp bakes the original local transform, so use an animated pivot.
  const pivot = new T.Group()
  pivot.name = 'Drink'
  cup.position.set(-stone.position.x, -stone.position.y, -stone.position.z)
  pivot.position.copy(stone.position)
  pivot.add(cup)
  base.add(pivot)
  const plant = sprout()
  plant.position.set(0.294, 0.741, -0.259)
  base.add(plant)
  for (const [name, make] of [
    ['Folio', paper],
    ['Tests', panel],
    ['Water', can],
    ['Drops', water],
  ]) {
    const obj = make()
    obj.name = name
    obj.visible = false
    base.add(obj)
  }
  return base
}

// Cache the cloned pivots without adding references to serializable userData.
const moving = new WeakMap()
export function arrangeDesk(desk, p, index) {
  if (!moving.has(desk)) {
    const props = ['Drink', 'Folio', 'Tests', 'Drops', 'Water'].map((key) => desk.getObjectByName(key))
    moving.set(desk, props)
  }
  const [cup, notes, aux, drops, pot] = moving.get(desk)
  cup.visible = !p.brew?.carry
  const { habit, reach = 0, handBeat = 0, tilt = 0, document = 0 } = p
  const point = mugPoint(index, habit === 'drink' ? handBeat : 0, habit === 'drink' ? tilt : 0)
  cup.position.set(point.x, point.y, point.z - 0.7)
  cup.rotation.x = habit === 'drink' ? -0.36 * tilt : 0
  const open = habit === 'tidy' ? reach : document
  notes.visible = open > 0.001
  if (notes.visible) {
    notes.position.set(0.129, 0.772 + 0.13 * document, -0.316)
    notes.scale.setScalar(open)
    notes.rotation.set(
      0.51 * document,
      0.08 + 0.11 * Math.sin(handBeat * Math.PI) + 0.14 * (p.compare ?? 0),
      0,
    )
  }
  aux.visible = !!p.console
  if (aux.visible) {
    aux.position.set(0.715, 0.953, -0.158)
    aux.rotation.set(0, 0.78, 0)
  }
  drops.visible = habit === 'water' && handBeat > 0.85
  if (drops.visible) {
    drops.position.set(0.276, 0.961 - 0.024 * tilt, -0.259)
    drops.scale.setScalar((handBeat - 0.85) / 0.15)
  }
  pot.visible = habit === 'water' && reach > 0.001
  if (pot.visible) {
    pot.scale.setScalar(reach)
    pot.position.set(0.398, 1.069, -0.259)
    pot.rotation.z = 0.81 * handBeat
  }
}
