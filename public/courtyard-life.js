import { shore } from './garden-water.js'
import { shoreRig, birdFace } from './shore-motion.js'
import { loft } from './garden-craft.js'
import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
const { sin, cos, PI } = Math
const bone = 0xfff5db,
  ink = 0x252f3b
// Each animal is baked by joint. Local +Z faces forward. A motionless
// garden samples the same pose on every visit without a wall-clock timer.
// A forked tail and a travelling wave from shoulder to tail. All markings
// are in the skin's vertex colours so they stay attached during a turn.
function swimmer(i) {
  const kit = atelierKit()
  const red = new T.Color([0xef5823, 0xffa132, 0xe63c1c][i]),
    white = new T.Color(bone),
    black = new T.Color(ink)
  const body = loft(23, 18, (u, a) => {
    const z = 0.367 * u - 0.204
    const w = 0.066 * Math.sin(PI * u) ** 0.394 * (0.18 + 1.045 * u)
    const color = i === 1 ? red.clone().lerp(white, 0.58 * (1 - sin(a)) * 0.5) : white.clone()
    const d = u + 0.042 * cos(3 * a + i)
    if (i !== 1 && ((d > 0.736 && d < 0.925) || (d > 0.426 && d < 0.621) || d < 0.26) && sin(a) > -0.13)
      color.copy(red)
    if (i === 2 && ((d > 0.29 && d < 0.42) || (d > 0.607 && d < 0.694)) && sin(a) > 0.06) color.copy(black)
    color.multiplyScalar(0.947 + 0.136 * cos(a * 5 + u * 17))
    return [w * cos(a), w * sin(a) * 0.71, z, color]
  })
  kit.add(body, 0, 0, 0, 0)
  for (const side of [-1, 1]) {
    kit.add(new T.SphereGeometry(1, 8, 5).scale(0.01, 0.01, 0.011), ink, 0.042 * side, 0.017, 0.115)
    kit.add(
      new T.SphereGeometry(1, 7, 5).scale(0.027, 0.006, 0.068),
      0xffe6cd,
      0.073 * side,
      0.002,
      0.003,
      0,
      -side * 0.667,
    )
    kit.add(
      new T.SphereGeometry(1, 9, 5).scale(0.022, 0.006, 0.07),
      i === 1 ? 0xfac364 : 0xffdec1,
      0.024 * side,
      0,
      -0.223,
      0,
      -side * 0.422,
    )
  }
  kit.add(
    new T.SphereGeometry(1, 9, 5).scale(0.009, 0.013, 0.068),
    i === 1 ? 0xffcc69 : bone,
    0,
    0.034,
    0.009,
  )
  const fish = kit.bake()
  fish.name = 'Koi'
  fish.scale.setScalar([1, 0.874, 1.063][i])
  const p = fish.geometry.attributes.position
  const normals = fish.geometry.attributes.normal
  const rest = p.array.slice(),
    directions = normals.array.slice()
  // Twelve short spine spans from the gills to the fork. Integrating unit
  // tangents keeps the tail from stretching as the fish rounds a tight bank.
  const spans = 12,
    start = 0.082,
    step = 0.385 / spans
  const spine = Array.from({ length: spans + 1 }, () => ({ x: 0, z: start, s: 0, c: 1 }))
  const joints = Array.from({ length: p.count }, (_, j) => {
    const x = p.getX(j),
      z = p.getZ(j)
    const offset = Math.max(0, (start - z) / step)
    const index = Math.min(spans - 1, Math.floor(offset))
    const fin = Math.abs(z) < 0.069 ? T.MathUtils.smoothstep(Math.abs(x), 0.054, 0.113) : 0
    return { index, mix: offset - index, fin }
  })
  fish.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 0.36)
  let last
  // The three lanes share a mean pace. Offsets breathe so two koi can
  // approach, but cannot overtake one another and occupy the same space.
  function path(t, delta = 0) {
    const now = t + delta
    const phase = 0.344 * now + 2.094 * i + 0.247 * sin(now * 0.4 + i)
    // Slow around each end, ranging farther on alternate circuits.
    const a = phase - 0.148 * sin(2 * phase)
    const r = 0.758 + 0.107 * sin(now * 0.36 + i) + 0.101 * cos(phase * 0.5 + i)
    const x = 0.126 + r * cos(a),
      z = 0.347 * sin(a) + 0.056 * cos(a * 2 + i)
    const bank = shore('kyoto', x, z)
    const retreat = T.MathUtils.smoothstep(bank, 0.68, 0.93)
    return [x * (1 - 0.137 * retreat), z * (1 - 0.12 * retreat), retreat]
  }
  return {
    model: fish,
    pose(t) {
      if (last === t) return
      last = t
      const [x, z, retreat] = path(t),
        [u, v] = path(t, 0.013)
      fish.position.set(x, 0.086 + 0.016 * retreat + 0.011 * sin(t * 0.81 + i), z)
      fish.rotation.y = Math.atan2(u - x, v - z)
      fish.rotation.z = 0.099 * sin(t * 1.42 + i)
      const [backX, backZ] = path(t, -0.53)
      const turn = fish.rotation.y - Math.atan2(x - backX, z - backZ)
      const phase = 4.67 * t + i + 1.23 * sin(t * 0.91 + i)
      const pace = 0.264 + 0.271 * T.MathUtils.smoothstep(Math.hypot(u - x, v - z), 0.0013, 0.0048)
      for (let k = 1; k <= spans; k++) {
        const f = k / spans,
          here = spine[k],
          prev = spine[k - 1]
        const angle = f * (pace * sin(phase - f * 4.3) - 1.43 * sin(turn))
        here.s = sin(angle)
        here.c = cos(angle)
        here.x = prev.x - step * (here.s + prev.s) * 0.5
        here.z = prev.z - step * (here.c + prev.c) * 0.5
      }
      for (let j = 0; j < p.count; j++) {
        const { index, mix, fin } = joints[j]
        if (!index && !mix) continue
        const a = spine[index],
          b = spine[index + 1]
        const c = a.c + mix * (b.c - a.c),
          s = a.s + mix * (b.s - a.s)
        const n = j * 3,
          x0 = rest[n],
          stroke = fin * sin(phase + Math.sign(x0) * 0.31)
        p.setXYZ(
          j,
          a.x + mix * (b.x - a.x) + x0 * c,
          rest[n + 1] + 0.019 * stroke,
          a.z + mix * (b.z - a.z) - x0 * s + 0.008 * stroke,
        )
        normals.setXYZ(
          j,
          c * directions[n] + s * directions[n + 2],
          directions[n + 1],
          c * directions[n + 2] - s * directions[n],
        )
      }
      normals.needsUpdate = true
      p.needsUpdate = true
    },
  }
}

function shoreBird(south, i) {
  const kit = shoreRig(south),
    face = birdFace()
  const feet = south ? 0x855353 : 0xf39a41
  const soft = (k, c, x, y, z, w, h, d, a = 0, b = 0) =>
    k.add(new T.SphereGeometry(1, 9, 6).scale(w, h, d), c, x, y, z, a, 0, b)
  if (south) {
    const body = loft(22, 26, (t, a) => {
      const girth = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) * (1.24 - 0.51 * t)
      const front = -sin(a)
      const bib = t > 0.583 - 0.105 * front && t < 0.702 - 0.122 * front
      const white = front > 0.38 && t < 0.823 && !bib
      return [
        0.143 * girth * cos(a),
        0.137 * girth * sin(a) - 0.047 * t,
        0.032 + 0.436 * t,
        new T.Color(white ? bone : ink),
      ]
    })
    kit.add(body, ink, 0, 0, 0, -PI / 2)
    for (const [x, y, z] of [
      [-0.039, 0.176, 0.148],
      [0.024, 0.152, 0.148],
      [0.044, 0.174, 0.146],
    ])
      soft(kit, ink, x, y, z, 0.007, 0.008, 0.009)
  } else {
    soft(kit, bone, 0, 0.226, 0, 0.125, 0.111, 0.226, -0.23)
    soft(kit, 0xe6e3d3, 0, 0.243, -0.18, 0.075, 0.023, 0.133, 0.305)
  }
  for (const s of [-1, 1]) {
    kit.wing(s)
    if (south) {
      soft(kit, ink, 0.151 * s, 0.243, 0.004, 0.034, 0.144, 0.059, 0.312, s * 0.286)
    } else {
      soft(kit, 0x8b9eaf, 0.093 * s, 0.259, -0.062, 0.047, 0.078, 0.171, 0.233)
      soft(kit, ink, 0.082 * s, 0.283, -0.197, 0.044, 0.037, 0.079, 0.29)
      // Layer primary flight feathers behind the slate mantle.
      for (let n = 0; n < 5; n++) {
        kit.add(
          new T.SphereGeometry(1, 6, 3).scale(0.012, 0.014, 0.132 - n * 0.009),
          n === 4 ? bone : 0x425366,
          (0.069 + n * 0.012) * s,
          0.257 + n * 0.009,
          -0.21 + n * 0.014,
          0.185,
        )
      }
      soft(kit, bone, 0.084 * s, 0.309, -0.24, 0.027, 0.018, 0.031)
    }
    kit.foot(s)
    kit.add(new T.CylinderGeometry(0.012, 0.015, 0.153, 7), feet, s * 0.06, 0.084, 0)
    soft(kit, feet, 0.06 * s, 0.017, 0.045, 0.048, 0.016, 0.077)
  }
  const plumage = south ? ink : 0xfff8e8
  face.add(new T.SphereGeometry(1, 18, 12).scale(0.125, 0.118, 0.122), plumage, 0, 0.016, 0)
  for (const s of [-1, 1]) {
    if (south) {
      const arc = [
        [0.037, 0.115, 0.048],
        [0.103, 0.078, 0.046],
        [0.117, 0.002, 0.035],
        [0.084, -0.05, 0.057],
        [0.031, -0.079, 0.069],
      ]
      face.add(
        new T.TubeGeometry(
          new T.CatmullRomCurve3(arc.map(([x, y, z]) => new T.Vector3(x * s, y, z))),
          13,
          0.016,
          6,
        ),
        bone,
        0,
        0,
        0,
      )
      soft(face, 0xff9b89, 0.082 * s, 0.063, 0.079, 0.028, 0.021, 0.019)
    }
    face.lids(true)
    soft(face, south ? 0xf3be8b : 0xe48c36, 0.073 * s, 0.041, 0.098, 0.025, 0.026, 0.022)
    soft(face, 0x172029, 0.076 * s, 0.041, 0.104, 0.021, 0.023, 0.022)
    soft(face, 0xffffff, 0.079 * s, 0.05, 0.122, 0.007, 0.007, 0.007)
    face.lids(false)
  }
  soft(face, south ? 0x2d3240 : 0xf69e39, 0, 0.003, 0.146, 0.037, 0.025, 0.07, -0.064)
  soft(face, south ? 0x685055 : 0xef7932, 0, -0.014, 0.145, 0.032, 0.017, 0.058, 0.051)
  const head = face.bake()
  const model = kit.bake(head)
  model.name = south ? 'Penguin' : 'Gull'
  model.scale.setScalar(south ? (i ? 1.087 : 1.227) : 0.732)
  const s = i ? 1 : -1
  model.position.set(0.75 * s, south ? 0.317 : 0.246, south ? 0.31 : 0.7)
  model.rotation.y = -s * (i ? 0.83 : 0.621)
  return {
    model,
    pose(t) {
      kit.pose(head, i, t, model)
    },
  }
}
export function gardenAnimals(root, region) {
  const animals =
    region === 'kyoto' ? [0, 1, 2].map(swimmer) : [0, 1].map((i) => shoreBird(region === 'cape', i))
  for (const { model } of animals) {
    if (region !== 'kyoto') model.scale.x /= root.scale.x
    root.add(model)
  }
  return (time) => {
    for (const animal of animals) animal.pose(time)
  }
}
