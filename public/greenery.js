// Small planting for ledges, roofs and model gardens. Each stamp is one unit
// across and takes its colour from whoever plants it. Light comes from the
// whole clump, not from every leaf, so a full trough stays soft.
import * as T from './three.js'

const { sin, cos, sqrt, PI, max, min } = Math
const chance = (n) => {
  const x = sin(n * 91.7 + 4.1) * 43758.5453
  return x - Math.floor(x)
}
const golden = PI * (3 - sqrt(5))

function stamp(points, normals, shades, index) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(shades.flatMap((s) => [s, s, s]), 3))
  // Rooms merge plants with panelling, which carries a grain.
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
  g.setIndex(index)
  g.userData.shaded = true
  return g
}

/** How much light each point of a stamp gets, if it is one. */
export const shadeOf = (g) => (g.userData.shaded ? g.attributes.color : undefined)

/** One flat colour for every point, darkened where the plant shades itself. */
export function dyed(g, color) {
  const shade = shadeOf(g)
  const { r, g: green, b } = new T.Color(color)
  const rgb = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < rgb.length; i += 3) {
    const s = shade ? shade.getX(i / 3) : 1
    rgb[i] = r * s
    rgb[i + 1] = green * s
    rgb[i + 2] = b * s
  }
  return rgb
}

/** A handful of folded leaves round a shaded heart. */
export function tuft(leaves = 11) {
  const points = [],
    normals = [],
    shades = [],
    index = []
  const out = new T.Vector3(),
    side = new T.Vector3(),
    p = new T.Vector3(),
    n = new T.Vector3()
  for (let i = 0; i < leaves; i++) {
    const y = 1 - (1.72 * (i + 0.5)) / leaves,
      a = i * golden,
      r = sqrt(1 - y * y)
    out.set(cos(a) * r, y, sin(a) * r)
    side.set(-out.z, 0.25 * (chance(i) - 0.5), out.x).normalize()
    const reach = 0.86 + 0.24 * chance(i + 40),
      wide = (0.26 + 0.09 * chance(i + 80)) * sqrt(17 / leaves)
    const at = points.length / 3
    // Root, two shoulders with a raised fold between them, and a tip that droops.
    for (const [t, w, lift, shade] of [[0.12, 0, 0, 0.55], [0.52, -1, 0, 0.84], [0.56, 0, 0.1, 0.96], [0.52, 1, 0, 0.78], [1, 0, -0.1, 1.1]]) {
      p.copy(out).multiplyScalar(t * reach).addScaledVector(side, w * wide)
      p.y += lift - 0.12 * t * t
      n.copy(out).addScaledVector(side, w * 0.35).normalize()
      points.push(p.x, p.y, p.z)
      normals.push(n.x, n.y, n.z)
      shades.push(shade * (0.86 + 0.14 * out.y))
    }
    // Every leaf faces out, and its neighbours hide the back of it.
    index.push(at, at + 2, at + 1, at, at + 3, at + 2, at + 1, at + 2, at + 4, at + 2, at + 3, at + 4)
  }
  return stamp(points, normals, shades, index)
}

/** The head of a small tree: leaves all the way round, laid like shingles over a soft core. */
export function bower(leaves = 44) {
  const core = lump(9, 6, () => 0.8, (y) => 0.66 + 0.12 * y)
  const { position, normal, color } = core.attributes
  const points = [...position.array],
    normals = [...normal.array],
    shades = Array.from({ length: color.count }, (_, i) => color.getX(i)),
    index = [...core.index.array]
  const out = new T.Vector3(),
    side = new T.Vector3(),
    fall = new T.Vector3()
  for (let i = 0; i < leaves; i++) {
    const y = 1 - (1.86 * (i + 0.5)) / leaves,
      a = i * golden,
      r = sqrt(1 - y * y)
    out.set(cos(a) * r, y, sin(a) * r)
    // Each leaf hangs down the outside of the head, tipped away from it.
    side.set(-sin(a), 0, cos(a)).applyAxisAngle(out, 0.7 * (chance(i) - 0.5))
    fall.crossVectors(side, out)
    if (fall.y > 0) fall.negate()
    const long = 0.5 + 0.16 * chance(i + 40),
      wide = 0.23 + 0.07 * chance(i + 80),
      at = points.length / 3
    for (const [t, w, lift, shade] of [[-0.3, 0, 0.76, 0.72], [0.25, -1, 0.86, 0.94], [0.3, 0, 0.98, 1.04], [0.25, 1, 0.86, 0.88], [0.9, 0, 0.87, 1.14]]) {
      for (const c of ['x', 'y', 'z']) {
        points.push(out[c] * lift + fall[c] * t * long + side[c] * w * wide)
        normals.push(out[c] + side[c] * w * 0.3 + fall[c] * t * 0.3)
      }
      shades.push(shade * (0.88 + 0.14 * y))
    }
    index.push(at, at + 2, at + 1, at, at + 3, at + 2, at + 1, at + 2, at + 4, at + 2, at + 3, at + 4)
  }
  const g = stamp(points, normals, shades, index)
  g.normalizeNormals()
  return g
}

/** A round head of foliage. Its clumps are shallow, so a row of them reads as a hedge. */
export function crown(across = 12, tall = 7) {
  return lump(across, tall, (x, y, z) => {
    let deep = 1
    for (let i = 0; i < 17; i++) {
      const v = 1 - (2 * (i + 0.5)) / 17,
        r = sqrt(1 - v * v)
      const d = x * cos(i * golden) * r + y * v + z * sin(i * golden) * r
      deep = min(deep, 1 - d)
    }
    return 1.03 - 0.95 * min(0.17, deep)
  }, (y, r) => (0.8 + 0.16 * y) * (0.5 + 0.52 * r))
}

/** Settled snow: full above, tucked in below, and never quite even. */
export function drift(across = 12, tall = 7) {
  return lump(across, tall, (x, y, z) => (1 + 0.05 * sin(3 * x + 1) + 0.05 * sin(4 * z + 2 * x)) * (y < 0 ? 1 + 0.16 * y : 1), (y) => 0.93 + 0.07 * max(-0.6, y))
}

/** A plain smooth ball, for finials and fruit. */
export function ball() {
  return lump(14, 9, () => 1, () => 1)
}

function lump(across, tall, radius, shade) {
  const points = [],
    shades = [],
    index = []
  for (let j = 0; j <= tall; j++) {
    const b = PI * (j / tall - 0.5)
    for (let i = 0; i <= across; i++) {
      const a = (i % across) * ((2 * PI) / across)
      const x = cos(b) * sin(a),
        y = sin(b),
        z = cos(b) * cos(a)
      const r = radius(x, y, z)
      points.push(x * r, y * r, z * r)
      shades.push(shade(y, r))
      if (i === across || j === tall) continue
      const k = j * (across + 1) + i
      if (j) index.push(k, k + 1, k + across + 1)
      if (j < tall - 1) index.push(k + 1, k + across + 2, k + across + 1)
    }
  }
  const g = stamp(points, points, shades, index)
  g.computeVertexNormals()
  // The first and last columns are the same line of points.
  const n = g.attributes.normal
  for (let j = 0; j <= tall; j++) {
    const k = j * (across + 1)
    const both = [0, 1, 2].map((c) => n.getComponent(k, c) + n.getComponent(k + across, c))
    const size = Math.hypot(...both) || 1
    for (const at of [k, k + across]) n.setXYZ(at, both[0] / size, both[1] / size, both[2] / size)
  }
  return g
}
