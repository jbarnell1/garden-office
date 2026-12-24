// The shape of a hand, worked out once from its bones: a single soft surface,
// how firmly each part follows each bone, and where the creases fall. Metres.
// A right hand, palm down, fingers along -z, thumb toward -x. No scene here.
const { abs, cos, exp, max, min, sin, sqrt } = Math
// Math.hypot guards against overflow that can't happen in a hand, slowly.
const hypot = (x, y, z) => sqrt(x * x + y * y + z * z)
const clamp = (t) => max(0, min(1, t))
const mix = (a, b, t) => a + (b - a) * t
const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const finger = (name, knuckle, fan, lengths, radii) => {
  const way = [sin(fan), 0, -cos(fan)]
  const joints = [knuckle]
  for (const l of lengths) joints.push(joints.at(-1).map((v, i) => v + way[i] * l))
  return { name, joints, radii, way }
}
export const digits = [
  finger('index', [-0.0345, 0.0015, -0.0845], -0.095, [0.041, 0.0245, 0.0185], [0.0112, 0.0103, 0.0095, 0.0081]),
  finger('middle', [-0.0115, 0.0042, -0.0885], -0.018, [0.0445, 0.027, 0.019], [0.0114, 0.0105, 0.0097, 0.0082]),
  finger('ring', [0.0115, 0.0032, -0.0845], 0.062, [0.041, 0.0255, 0.0187], [0.011, 0.01, 0.0092, 0.0079]),
  finger('little', [0.0325, -0.0012, -0.0745], 0.15, [0.0325, 0.0195, 0.0168], [0.0099, 0.0089, 0.0082, 0.0071]),
  {
    name: 'thumb',
    joints: [[-0.021, -0.0075, -0.017], [-0.0445, -0.0125, -0.0475], [-0.0595, -0.0145, -0.0765], [-0.0678, -0.0148, -0.1]],
    radii: [0.0155, 0.0128, 0.0117, 0.0094],
  },
]
/** Bone 0 is the wrist. Then three for every digit, in order. */
export const boneOf = (digit, joint) => 1 + digit * 3 + joint
export const boneCount = 1 + digits.length * 3

const blend = (a, b, k) => {
  const gap = a < b ? b - a : a - b
  const low = a < b ? a : b
  if (gap >= k) return low
  const h = (k - gap) / k
  return low - h * h * k * 0.25
}
function bar(x, y, z, a, b, ra, rb, flat = 1) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const px = x - a[0], py = y - a[1], pz = z - a[2]
  let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const u = px - dx * t, v = (py - dy * t) / flat, w = pz - dz * t
  return sqrt(u * u + v * v + w * w) - ra - (rb - ra) * t
}
const wrist = [0, -0.002, 0.004]
// The forearm ends out of sight, inside the sleeve.
const arm = [0.004, -0.003, 0.036]
const palms = digits.slice(0, 4).map(({ joints: [[x, y, z]] }) => [[x * 0.46, y - 0.003, -0.012], [x, y - 0.001, z]])
const heel = [[0.02, -0.0085, -0.015], [0.026, -0.0075, -0.054]]
const mound = [[-0.015, -0.009, -0.013], [-0.033, -0.0115, -0.043]]
/** Signed distance to the skin, close enough near the surface. */
export function skin(x, y, z) {
  let palm = bar(x, y, z, wrist, arm, 0.0268, 0.0282, 0.74)
  for (let i = 0; i < 4; i++) {
    palm = blend(palm, bar(x, y, z, palms[i][0], palms[i][1], 0.0168, 0.0118), 0.016)
  }
  // The heel of the hand and the pad under the thumb.
  palm = blend(palm, bar(x, y, z, heel[0], heel[1], 0.0145, 0.0115), 0.014)
  palm = blend(palm, bar(x, y, z, mound[0], mound[1], 0.0165, 0.0135), 0.014)
  let near = 1
  // Nothing behind the knuckles needs the fingers.
  for (let i = z > -0.03 ? 4 : 0; i < 4; i++) {
    const { joints, radii } = digits[i]
    for (let j = 0; j < 3; j++) near = blend(near, bar(x, y, z, joints[j], joints[j + 1], radii[j], radii[j + 1]), 0.0014)
    // Knuckles sit a little proud on the back of the finger.
    for (let j = 1; j < 3; j++) near = blend(near, hypot(x - joints[j][0], y - joints[j][1] - 0.0016, z - joints[j][2]) - radii[j] + 0.0009, 0.0035)
  }
  const { joints, radii } = digits[4]
  let thumb = 1
  for (let j = 0; j < 3; j++) thumb = blend(thumb, bar(x, y, z, joints[j], joints[j + 1], radii[j], radii[j + 1]), 0.003)
  return blend(blend(palm, near, 0.0085), thumb, 0.012)
}

/** Where a point falls along one digit: how close, which bone, how far past each joint. */
function along({ joints }, x, y, z) {
  let near = Infinity, at = 0, run = 0
  for (let j = 0; j < 3; j++) {
    const a = joints[j], b = joints[j + 1]
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
    const l = hypot(dx, dy, dz)
    const raw = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (l * l)
    const t = j ? clamp(raw) : min(1, raw)
    const s = max(0, t)
    const off = hypot(x - a[0] - dx * s, y - a[1] - dy * s, z - a[2] - dz * s)
    if (off < near) [near, at] = [off, run + t * l]
    run += l
  }
  return { near, at }
}
const spans = digits.map(({ joints }) => {
  const l = [0, 1, 2].map((j) => hypot(joints[j + 1][0] - joints[j][0], joints[j + 1][1] - joints[j][1], joints[j + 1][2] - joints[j][2]))
  return [0, l[0], l[0] + l[1], l[0] + l[1] + l[2]]
})

/**
 * Sculpt a little at a time, so nobody feels a pause while walking about.
 * @param {number} step size of one cell in metres
 */
export function* sculptHand(step = 0.0021) {
  const lo = [-0.088, -0.04, -0.194], hi = [0.062, 0.03, 0.08]
  const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1)
  const field = new Float32Array(nx * ny * nz).fill(1)
  const block = 5
  const id = (i, j, k) => i + nx * (j + ny * k)
  // Skip whole blocks that are clearly inside or outside.
  const far = step * block * 0.95
  for (let k = 0; k < nz; k += block) for (let j = 0; j < ny; j += block, yield) for (let i = 0; i < nx; i += block) {
    const mid = skin(lo[0] + (i + block / 2) * step, lo[1] + (j + block / 2) * step, lo[2] + (k + block / 2) * step)
    const skip = abs(mid) > far * 1.5
    for (let c = k; c < min(nz, k + block); c++) for (let b = j; b < min(ny, j + block); b++) for (let a = i; a < min(nx, i + block); a++)
      field[id(a, b, c)] = skip ? mid : skin(lo[0] + a * step, lo[1] + b * step, lo[2] + c * step)
  }
  // Surface nets: one point per crossed cell, one square per crossed edge.
  const cell = new Int32Array(field.length).fill(-1)
  const points = [], faces = []
  for (let k = 0; k < nz - 1; k++, yield) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0
    const cut = (a, b, axis, da, db, dc) => {
      if (a < 0 === b < 0) return
      const t = a / (a - b)
      sx += da + (axis === 0 ? t : 0)
      sy += db + (axis === 1 ? t : 0)
      sz += dc + (axis === 2 ? t : 0)
      n++
    }
    const v = (a, b, c) => field[id(i + a, j + b, k + c)]
    for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
      cut(v(0, b, c), v(1, b, c), 0, 0, b, c)
      cut(v(b, 0, c), v(b, 1, c), 1, b, 0, c)
      cut(v(b, c, 0), v(b, c, 1), 2, b, c, 0)
    }
    if (!n) continue
    cell[id(i, j, k)] = points.length / 3
    points.push(lo[0] + (i + sx / n) * step, lo[1] + (j + sy / n) * step, lo[2] + (k + sz / n) * step)
  }
  const square = (a, b, c, d, flip) => (flip ? faces.push(a, c, b, a, d, c) : faces.push(a, b, c, a, c, d))
  for (let k = 1; k < nz - 1; k++, yield) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[id(i, j, k)] < 0
    if (here !== field[id(i + 1, j, k)] < 0) square(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !here)
    if (here !== field[id(i, j + 1, k)] < 0) square(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !here)
    if (here !== field[id(i, j, k + 1)] < 0) square(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !here)
  }
  const count = points.length / 3
  const position = new Float32Array(points), normal = new Float32Array(points.length)
  const e = 0.0006
  for (let n = 0; n < count; n++) {
    if (n % 300 === 0) yield
    let [x, y, z] = position.subarray(n * 3, n * 3 + 3)
    let gx, gy, gz
    // Settle each point exactly on the surface. The slope there is the normal.
    for (let pass = 0; pass < 2; pass++) {
      gx = skin(x + e, y, z) - skin(x - e, y, z)
      gy = skin(x, y + e, z) - skin(x, y - e, z)
      gz = skin(x, y, z + e) - skin(x, y, z - e)
      const l = hypot(gx, gy, gz) || 1
      gx /= l; gy /= l; gz /= l
      const off = max(-step, min(step, skin(x, y, z))) * (pass ? 0 : 0.9)
      x -= gx * off; y -= gy * off; z -= gz * off
    }
    position.set([x, y, z], n * 3)
    normal.set([gx, gy, gz], n * 3)
  }
  const { weights, crease } = yield* follow(position, normal, count)
  yield* relax(weights, faces, count)
  const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4)
  for (let n = 0; n < count; n++) {
    if (n % 500 === 0) yield
    const row = Array.from({ length: boneCount }, (_, b) => [weights[n * boneCount + b], b]).sort((a, b) => b[0] - a[0]).slice(0, 4)
    const sum = row.reduce((s, [w]) => s + w, 0)
    row.forEach(([w, b], i) => {
      skinIndex[n * 4 + i] = b
      skinWeight[n * 4 + i] = w / sum
    })
  }
  return { count, position, normal, index: new Uint32Array(faces), skinIndex, skinWeight, crease }
}

function* follow(position, normal, count) {
  const weights = new Float32Array(count * boneCount)
  // x: distance along from the nearest joint, y: back of the hand 1 to palm -1, z: how much of a crease.
  const crease = new Float32Array(count * 3)
  for (let n = 0; n < count; n++) {
    if (n % 400 === 0) yield
    const [x, y, z] = position.subarray(n * 3, n * 3 + 3)
    const rows = digits.map((digit, i) => ({ i, ...along(digit, x, y, z) })).sort((a, b) => a.near - b.near)
    const second = rows[1].near < rows[0].near * 1.6 ? clamp(1 - (rows[1].near - rows[0].near) / (rows[0].near * 0.6)) * 0.5 : 0
    for (const [row, share] of [[rows[0], 1 - second], [rows[1], second]]) {
      if (!share) continue
      const [, one, two] = spans[row.i]
      const soft = row.i === 4 ? 0.013 : 0.0095
      const a = ease(-soft, soft * 1.05, row.at),
        b = ease(one - 0.0075, one + 0.0075, row.at),
        c = ease(two - 0.0065, two + 0.0065, row.at)
      const at = n * boneCount
      weights[at] += share * (1 - a)
      weights[at + boneOf(row.i, 0)] += share * a * (1 - b)
      weights[at + boneOf(row.i, 1)] += share * a * b * (1 - c)
      weights[at + boneOf(row.i, 2)] += share * a * b * c
    }
    const [row] = rows
    const joints = spans[row.i].slice(0, 3)
    const j = joints.reduce((best, s, k) => (abs(row.at - s) < abs(row.at - joints[best]) ? k : best), 0)
    const s = row.at - joints[j]
    // Fingers crease at both small joints, the thumb at its last two.
    const thumb = row.i === 4
    const firm = (j === 0 ? 0 : j === 1 ? (thumb ? 0.4 : 1) : 0.75) * ease(1.5, 1.12, row.near / digits[row.i].radii[j])
    crease.set([s, normal[n * 3 + 1], firm * exp(-((s / 0.0062) ** 2))], n * 3)
  }
  return { weights, crease }
}

// Spread every joint a little over its neighbours, so a bend stays round.
function* relax(weights, faces, count) {
  const next = new Float32Array(weights.length), links = new Uint16Array(count)
  for (let pass = 0; pass < 4; pass++) {
    next.fill(0)
    links.fill(0)
    for (let f = 0; f < faces.length; f += 3) {
      if (f % 9000 === 0) yield
      for (let e = 0; e < 3; e++) {
        const a = faces[f + e], b = faces[f + ((e + 1) % 3)]
        links[a]++
        for (let w = 0; w < boneCount; w++) next[a * boneCount + w] += weights[b * boneCount + w]
      }
    }
    for (let n = 0; n < count; n++)
      for (let w = 0; w < boneCount; w++) {
        const i = n * boneCount + w
        weights[i] = weights[i] * 0.4 + (next[i] / max(1, links[n])) * 0.6
      }
  }
}

/** The whole thing at once. */
export function handForm(step) {
  const work = sculptHand(step)
  let turn = work.next()
  while (!turn.done) turn = work.next()
  return turn.value
}

/** A nail: rounded at the cuticle, gently curved across, with a soft free edge. */
export function nailForm(width, length) {
  const cols = 14, rows = 12
  const position = [], index = []
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const v = r / rows, u = (c / cols) * 2 - 1
    // Superellipse outline. Its rim sinks into the skin.
    const wide = width * (1 - abs(2 * v - 1) ** 3.4 * 0.42)
    const rim = max(abs(u) ** 6, abs(2 * v - 1) ** 9)
    position.push(u * wide, sqrt(max(0, 1 - (u * 0.8) ** 2)) * width * 0.74 - rim * width * 0.16 - v * v * length * 0.05, -v * length)
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c
    index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1)
  }
  return { position: new Float32Array(position), index }
}
