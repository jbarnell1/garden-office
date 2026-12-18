import * as T from './three.js'
const V = (...p) => new T.Vector3(...p)
const C = (n) => new T.Color(n)

// The centerpiece and the bonsai share the same folded midrib, curved edges
// and graded tips. Keep leaves in a single buffer for the whole canopy.
export function leafBrush(coords, colors, n = 8) {
  function blade(o, angle, length, lift, width, curl, color) {
    const front = V(Math.cos(angle), 0, Math.sin(angle)),
      side = V(-front.z, 0, front.x)
    const tip = o
      .clone()
      .addScaledVector(front, length)
      .add(V(0, lift, 0))
    const col = C(color)
    function tri(a, b, c, brightness) {
      for (const p of [a, b, c]) {
        coords.push(p.x, p.y, p.z)
        colors.push(col.r * brightness, col.g * brightness, col.b * brightness)
      }
    }
    let center = o,
      left = o,
      right = o
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        w = width * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.77)
      const point = o.clone().lerp(tip, t)
      point.y += curl * 4 * t * (1 - t)
      const L = point.clone().addScaledVector(side, w),
        R = point.clone().addScaledVector(side, -w)
      point.y += w * 0.27
      if (i > 1) {
        tri(left, center, L, 0.61 + t * 0.38)
        tri(center, right, R, 0.68 + t * 0.39)
      }
      if (i < n) {
        tri(center, point, L, 0.6 + t * 0.46)
        tri(R, point, center, 0.65 + t * 0.5)
      }
      left = L
      right = R
      center = point
    }
  }

  return blade
}
