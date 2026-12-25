import * as T from './three.js'
const V = (...p) => new T.Vector3(...p)

// The centerpiece and the bonsai share the same folded midrib, curved edges
// and graded tips. Keep leaves in a single buffer for the whole canopy.
// Light and colour run smoothly along each half and break only at the midrib.
export function leafBrush(coords, colors, n = 8) {
  const normals = []
  const tint = new T.Color()
  function blade(o, angle, length, lift, width, curl, color) {
    const front = V(Math.cos(angle), 0, Math.sin(angle)),
      side = V(-front.z, 0, front.x)
    tint.set(color)
    const at = (i) => {
      // A large leaf spends its spare points where it turns over at the tip.
      const t = n > 5 ? 1 - (1 - i / n) ** 1.5 : i / n,
        w = i % n ? width * Math.sin(Math.PI * t) ** 0.77 : 0
      const rib = o.clone().addScaledVector(front, length * t)
      rib.y += lift * t + curl * 4 * t * (1 - t)
      const left = rib.clone().addScaledVector(side, w),
        right = rib.clone().addScaledVector(side, -w)
      if (i % n) rib.y += w * 0.27
      return { t, w, rib, left, right }
    }
    const row = Array.from({ length: n + 1 }, (_, i) => at(i))
    for (const [i, p] of row.entries()) {
      const along = row[Math.min(n, i + 1)].rib.clone().sub(row[Math.max(0, i - 1)].rib)
      // Both ends come to a point. They lie the way the leaf does beside them.
      const wide = p.w ? p : row[i ? n - 1 : 1]
      const out = wide.left.clone().sub(wide.rib)
      p.leftward = along.clone().cross(out).normalize()
      out.copy(wide.right).sub(wide.rib)
      p.rightward = out.cross(along).normalize()
      // Side veins show as a faint ripple along the edge.
      p.edge = 0.58 + p.t * 0.42 + (n > 5 ? 0.05 * Math.sin(i * 2.4) : 0)
      p.middle = 0.72 + p.t * 0.4
    }
    const put = (p, half, edge) => {
      const point = edge ? p[half] : p.rib,
        normal = half === 'left' ? p.leftward : p.rightward
      const light = (edge ? p.edge : p.middle) + (half === 'left' ? 0 : 0.07)
      coords.push(point.x, point.y, point.z)
      normals.push(normal.x, normal.y, normal.z)
      colors.push(tint.r * light, tint.g * light, tint.b * light)
    }
    for (let i = 1; i <= n; i++) {
      const a = row[i - 1],
        b = row[i]
      if (i > 1) {
        put(a, 'left', true), put(a, 'left'), put(b, 'left', true)
        put(a, 'right'), put(a, 'right', true), put(b, 'right', true)
      }
      if (i < n) {
        put(a, 'left'), put(b, 'left'), put(b, 'left', true)
        put(b, 'right', true), put(b, 'right'), put(a, 'right')
      }
    }
  }
  /** Everything painted so far, ready for a mesh. */
  blade.geometry = () => {
    const g = new T.BufferGeometry()
    for (const [name, values] of [['position', coords], ['normal', normals], ['color', colors]])
      g.setAttribute(name, new T.Float32BufferAttribute(values, 3))
    return g
  }
  return blade
}
