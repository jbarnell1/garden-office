import * as T from './three.js'
import { loft } from './garden-craft.js'

const { sin, cos, PI } = Math

// Soft, seamed upholstery. A compressed superellipse gives the bolster a
// crown and softer corners while preserving a defined seat silhouette.
export function cushion(k, c, x, y, z, w, h, d, roll = 0, angle = 0) {
  const round = (n) => Math.sign(n) * Math.pow(Math.abs(n), 0.42)
  const fabric = new T.Color(c),
    piping = fabric.clone().multiplyScalar(0.73)
  const g = loft(14, 20, (t, a) => {
    const b = PI * (t - 0.5),
      r = round(cos(b))
    return [
      w * round(cos(a)) * r * 0.5,
      h * round(sin(a)) * r * 0.5,
      d * round(sin(b)) * 0.5,
      t === 0.5 ? piping : fabric,
    ]
  })
  k.add(g, c, x, y, z, angle, 0, roll)
}
