import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'
import { finish } from './architecture.js'
import { stoneTread, timberTread } from './ground-detail.js'

const { sin, cos, atan, PI } = Math
export const stride = 0.32
export const rise = 0.153
export const stairs = 16
const count = stairs
export const bend = (t) => -1.59 - 0.19 * t * t
// Continue the tangent into the meadow. The stair and the ground below it
// must share cross sections, even when the footprint changes.
const landing = count * stride
export const trail = (x) => landing + 1.54 * sin((bend(landing) - x) / (1.54 * 0.38 * landing))
export function grade(x, t, terrain) {
  if (t <= 0 || t > 8 || x > 0) return terrain
  const edge = Math.abs(x - bend(t)) / Math.sqrt(1 + (0.38 * t) ** 2)
  const approach =
    (1 - T.MathUtils.smoothstep(edge, 0.56, 1.53)) * (1 - T.MathUtils.smoothstep(t, landing, landing + 1.08))
  const stair = T.MathUtils.lerp(terrain, Math.min(-0.58, -0.26 - 0.488 * t), approach)
  const u = bend(landing) - x
  if (u < -1.2 || u > 3.9) return stair
  const across = Math.abs(t - trail(x))
  const weight =
    T.MathUtils.smoothstep(u, -1.2, 0) *
    (1 - T.MathUtils.smoothstep(u, 2.15, 3.9)) *
    (1 - T.MathUtils.smoothstep(across, 0.82, 1.32))
  return T.MathUtils.lerp(stair, -rise * count - 0.13 - u * 0.177, weight)
}
export function walkPoint(d, t, across = 0) {
  const a = atan(0.38 * t)
  return new T.Vector3(bend(t) + across * cos(a), -rise * (t / stride + 0.5), d + t + across * sin(a))
}

// A gallery one riser below the studio already is the first step.
export function gardenWalk({ add, fit = add, box, region, d, winter, headquarters, first = 0, mark }) {
  const { trim, shade, post, rail } = finish(region)
  const stone =
    region === 'atlantic'
      ? [0xbcb9b2, 0xd4cfc4]
      : region === 'socal'
        ? [0xefbc87, 0xf4d3a5]
        : [0xd9b184, 0xe4c299]
  // Lime and terracotta steps are cut from slabs, the others are sawn.
  const cut = ['atlantic', 'socal', 'venice'].includes(region)
  const timber = region === 'atlantic' ? post : region === 'socal' ? shade : 0x965d38
  function tread(i, low, thickness, width, tone) {
    const shape = new RoundedBoxGeometry(width, thickness, stride + 0.006, 1, 0.018)
    const p = shape.attributes.position
    const places = Array.from({ length: p.count }, (_, j) => [p.getX(j), p.getZ(j)])
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j),
        t = (i + 0.5) * stride + p.getZ(j)
      const a = atan(0.38 * t)
      p.setXYZ(j, bend(t) + u * cos(a), -rise * (i + 1) + low + p.getY(j), d + t + u * sin(a))
    }
    shape.computeVertexNormals()
    mark?.(cut ? stoneTread : timberTread, places)
    add(shape, tone)
  }
  for (let i = first; i < count; i++) {
    tread(i, -0.31, 0.59, 1.28, region === 'socal' ? 0xb9724a : 0x897660)
    tread(i, 0, 0.085, 1.4, stone[i % 2])
  }
  // Individual flagstones bridge the last riser and the gravel lane.
  for (let i = 0; i < 5; i++) {
    const distance = 0.24 + 0.433 * i
    const x = bend(landing) - distance
    const y = -rise * count - 0.13 - distance * 0.177
    const z = d + trail(x)
    const slab = new T.CylinderGeometry(1, 1.05, 0.18, 9).scale(0.253, 1, 0.74 - i * 0.041)
    slab.rotateY(0.45 - 0.035 * i).translate(x, y - 0.034, z)
    add(slab, stone[i % 2], true)
  }
  // Steam-bent cap rails, with brass ferrules at the lantern posts. Both
  // edges follow the stair rather than cutting across the inside treads.
  const start = 0.16 + 0.2 * first
  for (const side of [-1, 1]) {
    const at = (t) => walkPoint(d, t, side * 0.66)
    const along = (dy, r, tint) => {
      const points = Array.from({ length: 21 }, (_, i) => at(start + (0.24 - first * 0.01) * i).add(new T.Vector3(0, dy, 0)))
      fit(new T.TubeGeometry(new T.CatmullRomCurve3(points), 36, r, 7, false), tint)
    }
    along(0.69, 0.051, timber)
    along(0.38, 0.022, rail)
    if (winter) along(0.73, 0.029, 0xf6faff)
    for (let j = 0; j <= 5; j++) {
      const { x, y, z } = at(start + (0.96 - first * 0.04) * j)
      box(x, y + 0.225, z, 0.099, 0.86, 0.099, rail)
      box(x, y + 0.11, z, 0.147, 0.15, 0.147, trim)
      box(x, y + 0.655, z, 0.14, 0.077, 0.14, 0xe2aa5b)
      if (headquarters || (j % 2 && j !== 5)) continue
      add(new T.CylinderGeometry(0.089, 0.076, 0.17, 8).translate(x, y + 0.812, z), 'light')
      add(new T.CylinderGeometry(0.032, 0.134, 0.086, 8).translate(x, y + 0.941, z), trim)
      add(new T.SphereGeometry(0.034, 8, 5).translate(x, y + 1, z), 0xe7aa56)
    }
  }
  if (headquarters) return
  // A miniature letterbox at the turn with an enamel lid. Its flag moves.
  const { x, y, z } = walkPoint(d, 1.51, 1.06)
  const paint = region === 'atlantic' ? 0x395d7c : region === 'socal' ? 0x388f89 : 0xb85238
  box(x, y - 0.05, z, 0.112, 1.78, 0.112, timber)
  box(x, y + 0.8, z, 0.52, 0.07, 0.4, timber, 0.018)
  box(x, y + 0.95, z, 0.43, 0.24, 0.33, paint, 0.036)
  fit(
    new T.CylinderGeometry(0.167, 0.167, 0.43, 14, 1, false, 0, PI).rotateZ(PI / 2).translate(x, y + 1.04, z),
    paint,
  )
  box(x, y + 1.028, z + 0.171, 0.254, 0.053, 0.018, 0x563c32)
  box(x, y + 1.063, z + 0.19, 0.284, 0.023, 0.079, 0xffd593)
}
