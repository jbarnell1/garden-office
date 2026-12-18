import { Color, Vector3 } from './three.js'

const { sin, cos } = Math
const frost = new Color(0xf5f6f2)

// A folded, slightly cupped lamina. The tip and heel meet on the midrib.
// Emit into the terrain batch so an entire shrub costs no extra draw.
export function leafSprays(vertex, index, winter) {
  const n = new Vector3()
  const tint = new Color()
  function leaf(x, y, z, a, reach, lift, width, curl, color, light = 1) {
    const u = cos(a),
      v = sin(a)
    const base = winter && lift > 0 ? frost : color
    function point(t, w, h, shade) {
      n.set(-u * lift - w * v * width, reach + 0.25 * width, -v * lift + w * u * width).normalize()
      return vertex(
        x + reach * t * u - v * w * width,
        y + lift * t + h * curl,
        z + reach * t * v + u * w * width,
        tint.copy(base).multiplyScalar(light * shade),
        n,
      )
    }
    const heel = point(0, 0, 0, 0.55),
      rib = point(0.51, 0, 1, 0.98),
      tip = point(1, 0, 0, 1.17)
    for (const s of [-1, 1]) {
      const l = point(0.36, s * 0.91, 0.51, 0.79)
      const r = point(0.69, s * 0.84, 0.38, 0.95)
      index(heel, l, rib, rib, l, r, rib, r, tip)
    }
  }
  // Fans are irregular in height, with a taller heart and trailing outer leaves.
  function rosette(x, y, z, r, color, seed, count = 14) {
    for (let j = 0; j < count; j++) {
      const t = (j + 0.4) / count,
        a = j * 2.39996 + seed
      const h = r * (0.95 + 0.16 * sin(5 * j + seed))
      leaf(
        x,
        y - 0.06 * r,
        z,
        a,
        h * (0.24 + t),
        h * (1.72 - 1.44 * t),
        r * (0.175 + 0.133 * t),
        h * (0.11 + t * 0.29),
        color,
        1.12 - 0.34 * t,
      )
    }
  }
  function bloom(x, y, z, r, base, angle) {
    for (let i = 0; i < 5; i++) {
      const a = angle + i * 1.256637
      leaf(x, y, z, a, r, 0.45 * r + 0.18 * r * sin(3 * a), r * 0.46, -r * 0.12, base, 0.92 + 0.13 * cos(a))
    }
  }
  return { leaf, rosette, bloom }
}
