import { plumage } from './plumage.js'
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

// Ease into a bend under the bridge, then fan out along the eastern bank.
// Keep the same angular ordering while a visitor draws all three koi toward
// the tea veranda. Fix the turn number at the start so the seam of the
// circle never jumps a fish to a different slot in the middle of a visit.
export function koiPath(i, now, age = -1) {
  const phase = 0.331 * now + (2 * PI * i) / 3

  const smooth = T.MathUtils.smoothstep
  const interest = age > 0 && age < 18 ? sin((age * PI) / 18) ** 2 : 0
  const angle = (p) => p - 0.253 * sin(2 * p) + 0.141 * sin(p)
  let a = angle(phase)
  if (interest > 0) {
    // Monotone quartic Bezier in each half. Limit the entry tangent
    // for the fish already at the veranda, so it never swims backwards.
    const end = age > 9
    const heading = phase + 0.331 * (9 - age)
    const center = 1.502 + 2 * PI * Math.round((heading - 1.502) / (2 * PI))
    const goal = center + 0.333 * (heading - center)
    const sign = end ? 1 : -1
    const p = heading + sign * 0.331 * 9
    const edge = angle(p)
    const u = Math.abs(age - 9) / 9
    const v = 1 - u
    const p1 = goal + sign * 0.083
    const p2 =
      edge -
      sign *
        Math.min(0.22 * Math.abs(edge - goal), ((0.331 * 9) / 4) * (1 - 0.506 * cos(2 * p) + 0.141 * cos(p)))
    a =
      goal * v ** 4 +
      4 * p1 * v ** 3 * u +
      3 * (p1 + p2) * v * v * u * u +
      4 * p2 * v * u ** 3 +
      edge * u ** 4
  }
  const r = 0.788 + 0.057 * sin(a * 1.1 + i) + 0.068 * cos(a * 0.5 + i)
  const x = 0.124 + r * cos(a),
    z = 0.4 * sin(a) + 0.014 * cos(a * 2 + i)
  const bank = shore('kyoto', x, z)
  const retreat = smooth(bank, 0.68, 0.93)
  return [x * (1 - 0.137 * retreat), z * (1 - 0.12 * retreat), retreat, interest]
}

// Markings stay attached to the skin through the travelling wave.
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
    kit.add(new T.SphereGeometry(1, 8, 5).scale(0.011, 0.011, 0.012), ink, 0.046 * side, 0.022, 0.11)
    kit.add(new T.SphereGeometry(0.0042, 6, 4), 0xfff9de, 0.051 * side, 0.029, 0.116)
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
  kit.add(new T.TorusGeometry(0.013, 0.004, 5, 10).scale(1, 0.62, 1), 0xad6550, 0, 0.001, 0.163)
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
  let last, previousAge
  return {
    model: fish,
    pose(t, age = -1) {
      if (last === t && previousAge === age) return
      last = t
      previousAge = age
      const [x, z, retreat, interest] = koiPath(i, t, age),
        [u, v] = koiPath(i, t + 0.013, age + 0.013)
      const rise =
        interest * (0.76 + 0.24 * sin(t * 3 + i)) + (1 - interest) * T.MathUtils.smoothstep(x, 0.666, 0.982)
      fish.position.set(x, 0.082 + 0.027 * rise + 0.013 * retreat + 0.009 * sin(t * 0.81 + i), z)
      fish.rotation.order = 'YXZ'
      fish.rotation.y = Math.atan2(u - x, v - z)
      fish.rotation.z = 0.099 * sin(t * 1.42 + i)
      fish.rotation.x = -0.133 * rise
      const [backX, backZ] = koiPath(i, t - 0.53, age - 0.53)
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
  plumage(kit, face, south)
  const head = face.bake()
  const model = kit.bake(head)
  model.name = south ? 'Penguin' : 'Gull'
  model.scale.setScalar(south ? (i ? 1.087 : 1.227) : 0.732)
  const s = i ? 1 : -1
  model.position.set(0.75 * s, south ? 0.317 : 0.246, south ? 0.31 : 0.7)
  model.rotation.y = -s * (i ? 0.83 : 0.621)
  return {
    model,
    pose(t, age = -1, weather) {
      kit.pose(head, i, t, model)
      // Eyes follow the other bird only while standing on the quay or rock.
      // A visitor's ripple briefly draws both birds down to the water.
      const smooth = T.MathUtils.smoothstep
      const cycle = (t + i * 8.29) % (south ? 22.3 : 19.1)
      const atRest = smooth(cycle, 0, 0.48) * (1 - smooth(cycle, 14.15, 14.95))
      const glance = smooth(age, 0.12 + i * 0.31, 0.65 + i * 0.31) * (1 - smooth(age, 1.86, 3.31))
      const other = (t + (1 - i) * 8.29) % (south ? 22.3 : 19.1)
      const pass = smooth(other, 15.43, 16.61) * (1 - smooth(other, 17.19, 18.93))
      const look = atRest * (glance + (1 - glance) * pass)
      head.rotation.x += look * ((south ? 0.39 : -0.49) * (1 - glance) + 0.41 * glance)
      head.rotation.y += (-s * (south ? 0.44 : 0.89) - head.rotation.y) * look
      if (weather?.rain || weather?.sky === 'rain') head.rotation.z += s * 0.081 * atRest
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
  return (time, dusk, weather, visitAge) => {
    for (const animal of animals) animal.pose(time, visitAge, weather)
  }
}
