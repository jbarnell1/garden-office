import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
const { sin, cos, PI } = Math
const bone = 0xfff5db,
  ink = 0x252f3b
// Each animal is baked by joint. Local +Z faces forward. A motionless
// garden samples the same pose on every visit without a wall-clock timer.
function swimmer(i) {
  const { add, bake } = atelierKit()
  const red = [0xef5934, 0xffad33, 0xed5828][i]
  const outline = [
    [0, -0.19],
    [0.021, -0.14],
    [0.045, -0.09],
    [0.066, 0],
    [0.057, 0.076],
    [0.042, 0.117],
    [0, 0.143],
  ]
  add(
    new T.LatheGeometry(
      outline.map((p) => new T.Vector2(...p)),
      14,
    ).scale(1, 1, 0.76),
    i === 1 ? red : bone,
    0,
    0,
    0,
    PI / 2,
  )
  const detail = (x, y, z, w, h, d, c, a = 0) =>
    add(new T.SphereGeometry(1, 10, 7).scale(w, h, d), c, x, y, z, 0, a)
  detail(0, 0.031, 0.066, 0.048, 0.019, 0.046, i === 1 ? bone : red)
  detail(0.012, 0.034, -0.033, 0.047, 0.017, 0.043, i === 2 ? ink : red)
  for (const s of [-1, 1]) {
    detail(0.039 * s, 0.019, 0.099, 0.01, 0.01, 0.01, ink)
    detail(0.07 * s, 0, -0.012, 0.027, 0.009, 0.058, bone, -0.64 * s)
  }
  const fish = bake()
  const fin = atelierKit()
  for (const s of [-1, 1])
    fin.add(
      new T.SphereGeometry(1, 10, 6).scale(0.022, 0.009, 0.062),
      red,
      0.025 * s,
      0.001,
      -0.038,
      0,
      -0.51 * s,
    )
  const tail = fin.bake()
  tail.position.z = -0.147
  fish.add(tail)
  return {
    model: fish,
    pose(t) {
      const a = t * (0.39 + 0.061 * i) + i * 2.094
      const r = 0.71 + i * 0.066
      fish.position.set(0.16 + r * cos(a), 0.052 + 0.008 * sin(a * 3), 0.08 + 0.396 * sin(a))
      fish.rotation.y = Math.atan2(-r * sin(a), 0.396 * cos(a)) + 0.086 * sin(5 * t + i)
      tail.rotation.y = 0.52 * sin(5 * t + i - 0.9)
    },
  }
}

function shoreBird(south, i) {
  const kit = atelierKit()
  const plumage = south ? ink : 0xf8f5e7,
    feet = south ? 0x8f6662 : 0xed9854
  const soft = (k, c, x, y, z, w, h, d, a = 0, b = 0) =>
    k.add(new T.SphereGeometry(1, 14, 10).scale(w, h, d), c, x, y, z, a, 0, b)
  const tilt = south ? 0.13 : 1.17
  soft(kit, plumage, 0, 0.24, 0, 0.133, 0.225, 0.127, tilt)
  soft(kit, bone, 0, 0.215, 0.045, 0.115, 0.182, 0.11, tilt)
  for (const side of [-1, 1]) {
    soft(
      kit,
      south ? ink : 0x8795a1,
      side * 0.129,
      0.243,
      -0.03,
      0.034,
      0.172,
      0.058,
      tilt + 0.13,
      side * 0.16,
    )
    kit.add(new T.CylinderGeometry(0.013, 0.017, 0.13, 8), feet, 0.066 * side, 0.068, 0)
    soft(kit, feet, 0.066 * side, 0.017, 0.04, 0.039, 0.016, 0.068)
  }
  const model = kit.bake()
  const face = atelierKit()
  soft(face, plumage, 0, 0.016, 0, 0.117, 0.116, 0.122)
  for (const s of [-1, 1]) {
    if (south) {
      soft(face, bone, 0.07 * s, 0.009, 0.033, 0.056, 0.093, 0.086)
      soft(face, ink, 0.082 * s, 0.02, 0.045, 0.05, 0.066, 0.078)
    }
    soft(face, south ? 0xefb49d : ink, 0.095 * s, 0.04, 0.071, 0.022, 0.019, 0.021)
    soft(face, ink, 0.098 * s, 0.039, 0.078, 0.016, 0.016, 0.018)
    soft(face, 0xffffff, 0.106 * s, 0.046, 0.091, 0.005, 0.005, 0.005)
  }
  face.add(
    new T.ConeGeometry(0.043, south ? 0.105 : 0.138, 12),
    south ? ink : 0xf5af49,
    0,
    -0.005,
    0.149,
    PI / 2,
  )
  const head = face.bake()
  model.add(head)
  head.position.set(0, south ? 0.43 : 0.343, south ? 0.047 : 0.139)
  model.scale.setScalar(south ? 1.19 : 0.72)
  return {
    model,
    pose(t) {
      const a = t * 0.48 + i * 3.1
      const step = Math.max(0, sin(a)) ** 3
      const x = (i ? 0.75 : -0.76) + 0.16 * step
      model.position.set(x, (south ? 0.18 : 0.119) + step * 0.016 * Math.abs(sin(10 * t)), south ? 0.31 : 0.7)
      model.rotation.set(0.04, (i ? -1 : 1) * (0.6 + 0.23 * cos(a)), step * 0.105 * sin(10 * t))
      head.rotation.set(
        0.11 + 0.27 * Math.max(0, sin(a * 1.8)) ** 5,
        sin(a * 1.25) * 0.46 - (i ? -1 : 1) * 0.29,
        0.074 * cos(a),
      )
    },
  }
}
export function gardenAnimals(root, region) {
  const animals =
    region === 'kyoto' ? [0, 1, 2].map(swimmer) : [0, 1].map((i) => shoreBird(region === 'cape', i))
  for (const animal of animals) root.add(animal.model)
  return (time) => {
    for (const animal of animals) animal.pose(time)
  }
}
