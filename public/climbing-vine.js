import * as T from './three.js'
import { colonize } from './space-colony.js'

const { sin, cos, PI, sqrt, hypot } = Math
// Spring and summer, autumn, dormant, winter.
const plants = {
  cascadia: { leaf: [[0x4f7f4e, 0xb5522f, 0x7d6a52, 0xdfe8e2], [0x76a155, 0xd98a3b, 0x8f7c5e, 0xf0f5ef]], bloom: [0xf3a657, 0xc8693d, 0x8a7759, 0xf5f8f4], form: 'trumpet' },
  kyoto: { leaf: [[0x5f8f55, 0xc99a3f, 0x86775c, 0xe1e8e4], [0x8fb566, 0xe3bb5c, 0x9a8a6c, 0xf3f6f1]], bloom: [0xa98fd8, 0xc99a3f, 0x86775c, 0xf4f5fb], form: 'raceme' },
  atlantic: { leaf: [[0x44724f, 0xa8593a, 0x76705c, 0xdfe7e4], [0x6d9659, 0xcf8646, 0x8b8069, 0xf2f5f3]], bloom: [0xf4b3b6, 0xd8745a, 0x8b7a66, 0xf8fafa], form: 'rose' },
  socal: { leaf: [[0x4d8450, 0x5f8a4c, 0x6c8453, 0xa9bea2], [0x7fa855, 0x92a856, 0x8ba062, 0xc5d3b9]], bloom: [0xe2447f, 0xd6507a, 0xb9587a, 0xe9b9c8], form: 'bract' },
  venice: { leaf: [[0x4b7d52, 0xa26a3c, 0x7a7259, 0xd8e2db], [0x7ba25a, 0xd09b4d, 0x93886a, 0xeef2ec]], bloom: [0xf07f6a, 0xd98a4d, 0x93836a, 0xf6f4f0], form: 'bract' },
  cape: { leaf: [[0x4c7c5c, 0x7a8a55, 0x6f8062, 0xb9cbbd], [0x80a873, 0xa1a868, 0x8c9b77, 0xd5e0d4]], bloom: [0xfff6e4, 0xf1dfc0, 0xd9cfb6, 0xffffff], form: 'star' },
}

// One folded leaf: two triangles on each side of a raised midrib.
function leaf(size, wide, lift) {
  const g = new T.BufferGeometry()
  const w = size * wide
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, w, size * 0.34, 0, 0, size * 0.42, lift, 0, size, 0, -w, size * 0.34, 0], 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(10), 2))
  g.setIndex([0, 1, 2, 1, 3, 2, 0, 2, 4, 4, 2, 3])
  g.computeVertexNormals()
  return g
}

/** A blade of a border plant, folded along its middle and arching over at the tip. */
export function blade(tall, wide, bend) {
  const g = new T.BufferGeometry()
  const points = [0, 0, 0]
  for (const [t, w] of [[0.34, 1], [0.72, 0.74]]) {
    const y = tall * (t - 0.22 * bend * t * t),
      z = tall * bend * 0.8 * t * t
    points.push(-w * wide, y, z, 0, y + wide * 0.1, z - w * wide * 0.5, w * wide, y, z)
  }
  points.push(0, tall * (1 - 0.34 * bend), tall * bend * 0.86)
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(16), 2))
  g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4, 2, 3, 6, 2, 6, 5, 4, 5, 7, 5, 6, 7])
  g.computeVertexNormals()
  return g
}

// Follow a line of the building at `offset` metres outside it. Everything
// joins the seasonal batches of the room, so its length never adds a draw.
export function climber(trace, region, { from, to, foot, top, root, seed, density }, { place, clay, leaf: thin = clay }) {
  const plant = plants[region] ?? plants.cascadia
  const nodes = colonize({ width: to - from, foot, top, root, seed, density })
  const at = (u, v, out = 0) => {
    const { x, z, dx, dz } = trace.at(from + u)
    return new T.Vector3(x + dz * out, v, z - dx * out)
  }
  const wood = [0x7a5b43, 0x7a5b43, 0x7a5b43, 0xc9c4bc]
  const up = new T.Vector3(0, 1, 0),
    axis = new T.Vector3()
  // Two short steps read as one straight piece of stem. Keep every fork.
  const forks = new Map()
  for (const n of nodes) {
    n.depth = n.parent ? n.parent.depth + 1 : 0
    forks.set(n.parent, (forks.get(n.parent) ?? 0) + 1)
  }
  const keep = (n) => !n.parent || n.tip || forks.get(n) > 1 || n.depth % 2 === 0
  for (const n of nodes) {
    if (!n.parent || !keep(n)) continue
    const from = keep(n.parent) ? n.parent : n.parent.parent
    const a = at(from.u, from.v, 0.012),
      b = at(n.u, n.v, 0.012)
    axis.subVectors(b, a)
    const length = axis.length()
    if (length < 1e-4) continue
    const thick = 0.0026 * sqrt(n.load) + 0.0015
    const stem = new T.CylinderGeometry(thick * 0.85, thick, length * 1.08, 3, 1, true)
    stem.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.divideScalar(length)))
    const mid = a.lerp(b, 0.5)
    place(stem, clay, wood, mid.x, mid.y, mid.z)
  }
  let blooms = 0
  nodes.forEach((n, i) => {
    const { yaw } = trace.at(from + n.u)
    const wave = sin(i * 12.9898 + seed)
    // Young growth is bright and small. Older leaves face the light.
    for (let k = 0; k < (n.tip ? 3 : 1 + (i % 2)); k++) {
      const turn = i * 2.4 + k * 2.1
      const size = 0.092 + 0.028 * sin(turn * 3) - (n.tip ? 0.018 : 0)
      const g = leaf(size * 1.12, 0.33, 0.014)
      g.rotateZ(PI + 0.9 * sin(turn)).rotateX(-0.45 - 0.3 * cos(turn)).rotateY(yaw + PI)
      const p = at(n.u + 0.052 * cos(turn), n.v + 0.045 * sin(turn) + size * 0.4, 0.024 + 0.03 * wave * wave)
      place(g, thin, plant.leaf[(i + k) % 5 < 2 || n.tip ? 1 : 0], p.x, p.y, p.z)
    }
    if (!n.tip || i % 2) return
    blooms++
    const p = at(n.u, n.v, 0.05)
    if (plant.form === 'raceme') {
      for (let j = 0; j < 9; j++) {
        const t = j / 9,
          r = 0.026 * (1 - t) + 0.006
        const bud = new T.TetrahedronGeometry(0.019 * (1.1 - 0.6 * t)).rotateY(j * 2.4)
        place(bud, clay, plant.bloom, p.x + r * cos(j * 2.4), p.y - 0.02 - 0.15 * t, p.z + r * sin(j * 2.4))
      }
    } else if (plant.form === 'rose' || plant.form === 'trumpet') {
      const g = plant.form === 'rose' ? new T.IcosahedronGeometry(0.027, 0) : new T.ConeGeometry(0.017, 0.055, 5).rotateX(-1.2).rotateY(yaw)
      place(g, clay, plant.bloom, p.x, p.y, p.z)
    } else {
      const petals = plant.form === 'star' ? 5 : 3
      for (let j = 0; j < petals; j++) {
        const g = leaf(petals === 5 ? 0.026 : 0.045, petals === 5 ? 0.3 : 0.5, 0.012)
        g.rotateZ((j * 2 * PI) / petals + wave).rotateX(-0.25).rotateY(yaw + PI)
        place(g, thin, plant.bloom, p.x, p.y, p.z)
      }
    }
  })
  return { nodes: nodes.length, blooms }
}

// The joinery between two posts, drawn from the region's rules. Long
// pieces bend with the line. Upright ones stand square to it.
export function railInfill(trace, pieces, y, { mat, tint, bent }, { place, block }) {
  for (const { name, u, v, w, h, flip } of pieces) {
    if (name === 'gap') continue
    const { x, z, yaw } = trace.at(u + w / 2)
    if (name === 'bar') {
      if (w <= h) block(mat, tint, x, y + v + h / 2, z, w, h, 0.02, yaw)
      else {
        const n = Math.max(1, Math.ceil(w / 0.2))
        const line = Array.from({ length: n + 1 }, (_, i) => {
          const p = trace.at(u + (w * i) / n)
          return [p.x, p.z]
        })
        place(bent(line, y + v + h / 2, h, 0.016), mat, tint, 0, 0, 0)
      }
    } else if (name === 'ring') {
      const r = Math.min(w, h) * 0.46
      place(new T.TorusGeometry(r, 0.0075, 3, 9).rotateY(yaw), mat, tint, x, y + v + h / 2, z)
    } else if (name === 'brace') {
      const length = hypot(w, h)
      const g = new T.BoxGeometry(length, 0.018, 0.016)
      g.rotateZ(Math.atan2(h, w) * (flip ? -1 : 1)).rotateY(yaw)
      place(g, mat, tint, x, y + v + h / 2, z)
    }
  }
}
