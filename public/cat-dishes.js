import * as T from './three.js'
import { atelierKit, turn } from './atelier-kit.js'

const ivory = 0xffedcf
const clay = 0xb4754b
const water = 0x55adc7

function bowl(edge, glaze, wash) {
  return turn([
    [0, 8, clay],
    [71, 8, clay],
    [74, 10, clay],
    [74, 16, 0xe1a16a],
    [76, 18, edge],
    [86, 20, edge],
    [97, 25, glaze],
    [105, 32, glaze],
    [111, 43, wash],
    [115, 56, wash],
    [116, 62, glaze],
    [116.4, 63, ivory],
    [117, 67, ivory],
    [117.3, 68, edge],
    [118, 73, edge],
    [117, 76, glaze],
    [114, 78, ivory],
    [110, 78, ivory],
    [107, 75, ivory],
    [104, 62, 0xf4d6ae],
    [97, 44, 0xe6bc90],
    [87, 35, 0xc78d5d],
    [72, 30, clay],
    [0, 30, clay],
  ])
}

function placemat(add) {
  // Lay the round braid out along a stadium track. Straight runs and the
  // two semicircular ends have almost identical stitch lengths.
  const sage = 0x597e72
  const trim = 0xecc68e
  const profile = [
    [144, 0.5, 0x42564b],
    [149, 2, 0x42564b],
    [149, 5, sage],
    [146, 8, sage],
    [143, 8, trim],
    [140, 8, trim],
    [139, 8, sage],
    [135, 8, sage],
    [134, 8, ivory],
    [130, 8, ivory],
    [129, 8, sage],
    [118, 8, 0x82a590],
    [90, 8, 0x628873],
    [0, 8, 0x4b7062],
  ]
  const mat = turn(profile, 96)
  const { position, color, normal } = mat.attributes
  const thread = new T.Color(sage)
  for (let i = 0; i < position.count; i++) {
    const k = i % profile.length
    const r = profile[k][0] / 1000
    const stitch = Math.floor(i / profile.length) % 96
    const half = stitch % 48
    const side = stitch < 48 ? 1 : -1
    const angle = (Math.max(0, half - 20) * Math.PI) / 28
    const x = half < 20 ? (half / 10 - 1) * 0.16 : 0.16 + r * Math.sin(angle)
    position.setX(i, side * x)
    position.setZ(i, side * r * Math.cos(angle))
    const width = Math.hypot(normal.getX(i), normal.getZ(i))
    normal.setX(i, side * width * Math.sin(angle))
    normal.setZ(i, side * width * Math.cos(angle))
    if ((k === 8 || k === 9) && stitch % 3 !== 0) color.setXYZ(i, thread.r, thread.g, thread.b)
  }
  add(mat, null, 0, 0, 0)

  // A goldfish woven into the strip between the dishes.
  const fish = new T.Shape()
  fish.moveTo(-0.005, -0.03)
  fish.bezierCurveTo(-0.054, 0.008, -0.012, 0.054, 0, 0.054)
  fish.bezierCurveTo(0.014, 0.054, 0.05, 0.01, 0.005, -0.03)
  fish.quadraticCurveTo(0.021, -0.034, 0.026, -0.062)
  fish.quadraticCurveTo(0, -0.043, -0.026, -0.062)
  fish.quadraticCurveTo(-0.022, -0.036, -0.005, -0.03)
  add(new T.ShapeGeometry(fish, 9), 0xff9c50, 0, 0.0085, 0, -Math.PI / 2)
  add(new T.CircleGeometry(0.004, 10), 0x544238, -0.007, 0.009, -0.033, -Math.PI / 2)
  for (const [x, z, r] of [
    [0.006, -0.071, 0.006],
    [-0.006, -0.087, 0.004],
  ])
    add(new T.RingGeometry(r * 0.5, r, 12), ivory, x, 0.0085, z, -Math.PI / 2)
}

function supper(add) {
  add(
    turn(
      [
        [98, 44, 0x522a20],
        [71, 46, 0x572918],
        [0, 55, 0x743919],
      ],
      32,
    ),
    null,
    0.16,
    0,
    0,
  )
  const biscuit = new T.SphereGeometry(1, 9, 5)
  const p = biscuit.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const edge = 1 + 0.14 * Math.cos(3 * a)
    p.setXYZ(i, p.getX(i) * edge, Math.sin(p.getY(i) * 1.56), p.getZ(i) * edge)
  }
  biscuit.computeVertexNormals()
  const flavours = [0x9d5328, 0x7a371c, 0xd58b40, 0x6c321e, 0xb66835, 0x904325]
  for (let i = 0; i < 40; i++) {
    const angle = i * 2.39996
    const radius = 0.0135 * Math.sqrt(i)
    const size = 0.0137 + 0.002 * Math.sin(3 * i)
    add(
      biscuit.clone().scale(size, 0.009, size),
      flavours[i % flavours.length],
      0.16 + radius * Math.cos(angle),
      0.062 - 0.139 * radius + 0.004 * Math.sin(angle),
      radius * Math.sin(angle),
      0.26 * Math.cos(i),
      angle,
      0.18 * Math.sin(i),
    )
  }
}

export function catDishes() {
  const { add, bake } = atelierKit()
  placemat(add)
  add(bowl(0x317578, 0x529c9c, 0x97cbbb), null, -0.16, 0, 0)
  add(bowl(0x9b402c, 0xd76a49, 0xf1986d), null, 0.16, 0, 0)
  supper(add)
  // Meniscus, reflected sky and a pair of still window glints.
  add(
    turn([
      [106, 66, 0xd9ffff],
      [101, 64, 0x367283],
      [82, 64, water],
      [0, 64, 0x80d3da],
    ]),
    null,
    -0.16,
    0,
    0,
  )
  for (const [start, arc] of [
    [0.53, 0.91],
    [1.53, 0.22],
  ]) {
    add(new T.RingGeometry(0.079, 0.084, 16, 1, start, arc), 0xe3fffc, -0.16, 0.0645, 0, -Math.PI / 2)
  }
  const root = bake()
  root.material.roughness = 0.49
  const ripple = new T.Mesh(
    turn([
      [88, -1, water],
      [84, 2, 0xe3fffc],
      [80, 1.4, 0xb2eeec],
      [74, -1, 0x478a98],
    ]),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.23, transparent: true, depthWrite: false }),
  )
  ripple.position.set(-0.16, 0.064, 0)
  ripple.visible = false
  root.add(ripple)
  function update(lap) {
    ripple.visible = lap > 0 && lap < 1
    if (!ripple.visible) return
    const size = 0.08 + 0.92 * lap
    ripple.material.opacity = Math.sin(Math.PI * lap)
    ripple.scale.set(size, 1, size)
  }
  return { root, update }
}
