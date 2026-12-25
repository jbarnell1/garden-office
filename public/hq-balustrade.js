import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { liftAxis } from './wing-plan.js'

// From above, Headquarters is drawn with its near sides cut away. Somebody
// standing on an upper floor is a storey or more off the ground there, so on
// foot those edges have a rail. It repeats the arched windows of the building.
const teal = 0x30645d, brass = 0xc18b4d, cream = 0xffefce
export const railTop = 1

/** The open edges, as runs from one corner to the next. The bridge stays clear. */
export function openEdges({ width, depth }) {
  const w = width / 2 - 0.05, d = depth / 2 - 0.05
  return [
    [[-w, d], [w, d]],
    [[w, d], [w, liftAxis + 0.86]],
    [[w, liftAxis - 0.86], [w, -d + 0.16]],
  ]
}

export function balustrade(plan) {
  const kit = atelierKit()
  for (const [[x0, z0], [x1, z1]] of openEdges(plan)) {
    const length = Math.hypot(x1 - x0, z1 - z0),
      turn = Math.atan2(z0 - z1, x1 - x0),
      bays = Math.max(1, Math.round(length / 1.25)),
      bay = length / bays
    const at = (u) => [x0 + ((x1 - x0) * u) / length, z0 + ((z1 - z0) * u) / length]
    // Each piece is made along its run, then turned to face it.
    const put = (geometry, color, u, y) => {
      const [x, z] = at(u)
      kit.add(geometry.rotateY(turn), color, x, y, z)
    }
    const bar = (w, h, t, color, u, y) => put(new T.BoxGeometry(w, h, t), color, u, y)
    bar(length, 0.045, 0.085, brass, length / 2, railTop)
    bar(length, 0.03, 0.05, teal, length / 2, railTop - 0.045)
    bar(length, 0.05, 0.05, teal, length / 2, 0.12)
    for (let i = 0; i <= bays; i++) {
      bar(0.075, railTop, 0.075, teal, i * bay, railTop / 2)
      bar(0.11, 0.09, 0.11, cream, i * bay, 0.045)
      if (i % 2 === 0) put(new T.SphereGeometry(0.055, 12, 8), brass, i * bay, railTop + 0.065)
    }
    const radius = Math.min(bay / 2 - 0.06, 0.6)
    for (let i = 0; i < bays; i++) {
      const u = (i + 0.5) * bay
      put(new T.TorusGeometry(radius, 0.014, 6, 24, Math.PI), brass, u, 0.145)
      for (let n = -3; n <= 3; n++) {
        const k = (n * radius) / 3.6
        // Pickets stop at the arch, like the ribs in a fanlight.
        const tall = Math.sqrt(radius * radius - k * k)
        put(new T.CylinderGeometry(0.009, 0.009, tall, 6).translate(k, tall / 2, 0), teal, u, 0.145)
      }
      for (const s of [-1, 1]) put(new T.TorusGeometry(0.075, 0.011, 6, 18).translate(s * (bay / 2 - 0.13), 0, 0), brass, u, railTop - 0.15)
    }
  }
  const rail = kit.bake()
  rail.name = 'Balustrade'
  rail.castShadow = false
  rail.material.roughness = 0.55
  return rail
}
