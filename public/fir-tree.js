import { Color, Vector3 } from './three.js'

const { sin, cos, min, round, PI } = Math
const TAU = PI * 2

/**
 * A fir you can stand beside. Every bough is a folded spray with its own
 * droop and upturned tip, over a dark heart that hides the far side. The
 * boughs shorten toward the leader, so the outline still reads from a boat.
 */
export function firTree(vertex, index, { x, y, z, h, radius, lean, base, lit, snowy = false, small = false }) {
  const chance = (n) => {
    const v = sin(n * 12.9898 + x * 78.233 + z * 37.719) * 43758.5453
    return v - Math.floor(v)
  }
  const n = new Vector3()
  const tint = new Color()
  const heart = base.clone().multiplyScalar(0.55)
  // The heart: a dark spindle inside the boughs, up to the leader.
  let below
  for (const [v, r] of [[0.13, 0.16], [0.2, 0.4], [0.55, 0.17], [0.86, 0.05], [1.01, 0]]) {
    const ring = Array.from({ length: 7 }, (_, i) => {
      const a = (i * TAU) / 7
      n.set(cos(a), 0.25, sin(a)).normalize()
      return vertex(x + cos(a) * radius * r + lean * v, y + h * v, z + sin(a) * radius * r, r ? heart : base, n)
    })
    if (below) for (let i = 0; i < 7; i++) {
      const k = (i + 1) % 7
      index(below[i], ring[i], below[k], below[k], ring[i], ring[k])
    }
    below = ring
  }

  const whorls = small ? 8 : h > 3 ? 14 : 12
  const segments = small ? 3 : 4
  for (let k = 0; k < whorls; k++) {
    const t = k / whorls
    const count = round((small ? 7 : 10) - 4.5 * t)
    const spread = radius * 1.2 * (1 - t) ** 0.86 + 0.026 * h
    for (let i = 0; i < count; i++) {
      const id = k * 17 + i
      const a = k * 1.13 + ((i + 0.5 * (chance(id) - 0.5)) * TAU) / count
      const dx = cos(a),
        dz = sin(a)
      const long = spread * (0.78 + 0.36 * chance(id + 300))
      const v = 0.17 + 0.83 * (1 - (1 - t) ** 1.22) + 0.026 * (chance(id + 600) - 0.5)
      // Old boughs hang. The young ones near the leader sit closer together.
      const droop = long * (0.76 + 0.12 * t + 0.2 * chance(id + 900))
      const wide = long * (0.4 + 0.06 * chance(id + 70)) * (small ? 1.15 : 1)
      const shade = 0.88 + 0.22 * chance(id + 40)
      const place = (u, side) => [
        x + lean * v + dx * long * u - dz * side,
        y + h * v - droop * u ** 1.4 + 0.2 * long * u ** 4 - (0.44 + 0.3 * t) * Math.abs(side),
        z + dz * long * u + dx * side,
      ]
      /** Light gathers toward the tips. Snow settles along the middle instead. */
      const point = (u, side, light) => {
        const edge = Math.sign(side)
        tint.copy(base).lerp(lit, min(1, light)).multiplyScalar(shade * (0.4 + 0.6 * min(1, u * 1.35)))
        n.set(dx * 0.42 - dz * edge * 0.5, 0.76, dz * 0.42 + dx * edge * 0.5).normalize()
        return vertex(...place(u, side), tint, n)
      }
      const rib = Array.from({ length: segments + 1 }, (_, j) => point(j / segments, 0, snowy ? 0.35 + 1.4 * (j / segments) : 0.05 + 0.26 * (j / segments) + 0.1 * t))
      for (const s of [-1, 1]) {
        const width = (u) => s * wide * sin(PI * min(1, 0.16 + u * 0.8)) ** 0.8
        let notch = rib[0]
        for (let j = 0; j < segments; j++) {
          // One tooth of the spray, then the notch behind the next.
          const u = (j + 0.9) / segments
          const tooth = point(min(0.96, u + 0.05), width(u - 0.12) * (0.92 + 0.3 * chance(id * 7 + j * 2 + s)), snowy ? 0.22 : 0.2 + 0.34 * u + 0.1 * t)
          const next = j === segments - 1 ? rib[segments] : point((j + 1) / segments, width((j + 1) / segments) * 0.52, snowy ? 0.45 : 0.08 + 0.2 * u)
          const ids = [rib[j], notch, tooth, rib[j], tooth, next, rib[j], next, rib[j + 1]]
          if (s < 0) index(...ids)
          else for (let f = 0; f < 9; f += 3) index(ids[f], ids[f + 2], ids[f + 1])
          notch = next
        }
      }
    }
  }
}
