import { Color, Vector3 } from './three.js'

const { sin, cos, PI } = Math
const gardens = {
  kyoto:{leaves:[0x46694e,0x89a662,0x58825f],bloom:[0xf79f9d,0xffd1c5,0xee969e]},
  venice:{leaves:[0x687b5c,0x8fb475,0x5f746b],bloom:[0xcc604c,0xef855e,0xf5cda8]},
  cape:{leaves:[0x508982,0x93aaa0,0x789761],bloom:[0xfe9e75,0xf57784,0xffd772]},
  cascadia: { leaves: [0x427960, 0x659051, 0x94b964], bloom: [0xa285d7, 0xdeb7ff, 0xf8cda5] },
  socal: { leaves: [0x377875, 0x68a289, 0xa5be76], bloom: [0xfc8444, 0xffbc4e, 0xffe197] },
  atlantic: { leaves: [0x486f75, 0x80a47c, 0x97be83], bloom: [0x8493d4, 0xb0ceff, 0xffa4ac] },
}

// The height of a blade determines how much it moves. All the points on a
// flower head share the sway of its stem, including the turned-back petals.
export function plantBorder({ region, season, height, vertex, ind, stones, clearPath }) {
  const { leaves, bloom } = gardens[region] ?? gardens.cascadia
  const autumn = season === 'Autumn'
  const winter = season === 'Winter'
  const cold = winter || season === 'Dormant'
  const foliage = (
    cold ? [0x375a5a, 0x859e93, 0xe1c399] : autumn ? [0x836b39, 0xb29342, 0xe5af56] : leaves
  ).map((c) => new Color(c))
  const blooms = (autumn ? [0xb93e2b, 0xff9231, 0xffda70] : bloom).map((c) => new Color(c))
  const up = new Vector3(0, 1, 0)
  const sun = new Color(winter ? 0xe2f5ff : 0xffefa5)
  const gold = new Color(0xffba43)
  const weights = []
  function point(x, y, z, c, n, f) {
    weights.push(f)
    return vertex(x, y, z, c, n)
  }
  function fan(x, y, z, h, phase) {
    for (let i = 0; i < 9; i++) {
      const a = phase + i * 2.4,
        dx = cos(a),
        dz = sin(a)
      const reach = h * (0.16 + i * 0.075),
        lift = h * (1 - i * 0.067 + 0.09 * sin(phase + 3 * i))
      const width = h * (region === 'socal' ? 0.14 : 0.082)
      const green = foliage[(i + 1) % 3]
      const n = new Vector3(dx, 0.83, dz).normalize()
      const k = point(x, y - 0.07, z, foliage[0], n, 0)
      for (let j = 0; j < 2; j++) {
        const t = j ? 0.79 : 0.42
        const r = reach * t * t
        const w = width * (j ? 0.84 : 1)
        for (const side of [-1, 1])
          point(x + dx * r + side * dz * w, y + lift * t, z + dz * r - side * dx * w, green, n, h * t * t)
      }
      point(x + dx * reach, y + lift * (1 - i * 0.035), z + dz * reach, green.clone().lerp(sun, 0.4), up, h)
      ind.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4)
    }
  }
  function blossom(x, y, z, h, r, c, phase) {
    const lean = 0.26 * h * cos(phase)
    const stem = foliage[0]
    const k = point(x - 0.012, y, z, stem, up, 0)
    point(x + 0.012, y, z, stem, up, 0)
    point(x + lean - 0.009, y + h, z, stem, up, h)
    point(x + lean + 0.009, y + h, z, stem, up, h)
    ind.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    const spikes = region === 'cascadia' && !autumn
    const tiers = spikes ? (phase % 2 > 1 ? 4 : 5) : region === 'atlantic' ? 2 : 1
    for (let j = 0; j < tiers; j++) {
      const cy = y + h + j * r * 0.7
      const size = r * (1 - j * 0.145)
      const tint = c.clone().lerp(sun, j * 0.074)
      const center = point(x + lean, cy, z, spikes ? tint : gold, up, h)
      const under = point(x + lean, cy - size * 0.71, z, c, up, h)
      for (let m = 0; m < 10; m++) {
        const a = phase + (m * PI) / 5 + j
        const wide = size * (m % 2 ? 1 : 0.67)
        const n = new Vector3(cos(a), 0.84, sin(a)).normalize()
        const b = point(
          x + lean + wide * cos(a),
          cy + size * (m % 2 ? 0.6 : 0.12),
          z + wide * sin(a),
          m % 2 ? tint : c,
          n,
          h,
        )
        const next = m === 9 ? center + 2 : b + 1
        ind.push(center, next, b, under, b, next)
      }
    }
  }
  for (const [i, { x, z, r }] of stones.entries()) {
    // Gaps between drifts make the path and the cliff face legible.
    if (i % 5 === 1) continue
    const phase = i * 2.4,
      patch = 0.22 + 0.78 * r
    for (let j = 0; j < 5; j++) {
      const a = phase + j * 2.4,
        radius = r * 0.82 + 0.133 * j
      const u = x + radius * cos(a),
        v = z + radius * sin(a)
      if (clearPath(u, v)) continue
      const y = height(u, v)
      if (y < -3.5) continue
      const h = patch * (0.81 + 0.23 * Math.sin(j * 7 + phase))
      fan(u, y, v, h * (winter ? 0.68 : 1), a)
      if (cold || i % 4 === 0 || j > 2) continue
      for (let f = 0; f < 3; f++) {
        const b = a + f * 2.1
        const px = u + 0.119 * cos(b),
          pz = v + 0.119 * sin(b)
        blossom(
          px,
          height(px, pz) - 0.025,
          pz,
          h * (1.07 + 0.25 * cos(b)),
          0.058 + 0.07 * r,
          blooms[i % 3],
          b,
        )
      }
    }
  }
  return weights
}
