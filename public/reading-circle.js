import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'

// A pair of sling chairs and a low side table, clear of the lift landing.
export function readingCircle([x, z]) {
  const { block, ovoid, spindle, add, cloth, bake } = atelierKit()
  const honey = 0xc28b55,
    parchment = 0xffebcc,
    leaf = 0x88a592,
    coral = 0xd68266
  const rug = (radius, y, color) =>
    add(new T.CircleGeometry(radius, 72).scale(1.22, 1, 1), color, 0, y, 0, -Math.PI / 2)
  cloth(true)
  rug(1.24, 0.009, 0xba7658)
  rug(1.19, 0.012, parchment)
  rug(1.125, 0.014, 0xeab192)
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    block(
      0.087,
      0.008,
      0.087,
      0.005,
      i % 2 ? coral : parchment,
      1.25 * Math.sin(a),
      0.018,
      1.026 * Math.cos(a),
      0,
      a + 0.78,
    )
  }
  cloth(false)
  for (const s of [-1, 1]) {
    const angle = -s * 0.48
    const at = (u, y, v) => [
      s * 0.79 + u * Math.cos(angle) + v * Math.sin(angle),
      y,
      v * Math.cos(angle) - u * Math.sin(angle),
    ]
    const fabric = s < 0 ? leaf : 0xdd8a67
    for (const side of [-1, 1]) {
      for (const front of [-1, 1]) spindle(0.03, 0.022, 0.39, honey, ...at(0.294 * side, 0.21, 0.28 * front))
      block(0.06, 0.29, 0.54, 0.027, honey, ...at(0.351 * side, 0.443, 0), 0, angle)
      block(0.087, 0.07, 0.59, 0.028, 0xe2b684, ...at(0.352 * side, 0.59, 0), 0, angle)
    }
    block(0.68, 0.104, 0.64, 0.05, honey, ...at(0, 0.342, 0), 0, angle)
    cloth(true)
    block(0.67, 0.18, 0.63, 0.084, fabric, ...at(0, 0.456, 0.024), 0, angle)
    block(0.746, 0.61, 0.175, 0.086, fabric, ...at(0, 0.627, -0.305), -0.17, angle)
    block(0.408, 0.268, 0.109, 0.051, parchment, ...at(0, 0.662, -0.142), -0.22, angle)
    cloth(false)
  }
  spindle(0.192, 0.236, 0.064, honey, 0, 0.062, 0.336)
  spindle(0.068, 0.116, 0.404, 0xb78149, 0, 0.26, 0.336)
  spindle(0.312, 0.29, 0.059, 0xecbd8c, 0, 0.483, 0.336)
  for (const s of [-1, 1]) {
    block(0.117, 0.024, 0.181, 0.008, 0x786957, s * 0.059, 0.529, 0.336, 0, 0, s * 0.115)
    block(0.105, 0.027, 0.168, 0.005, parchment, s * 0.057, 0.54, 0.336, 0, 0, s * 0.115)
    for (let k = 0; k < 4; k++)
      block(0.073, 0.004, 0.005, 0.001, 0xba9774, s * 0.057, 0.556, 0.292 + k * 0.015, 0, 0, s * 0.115)
  }
  // Pleated standard lamp, with a pull chain.
  spindle(0.163, 0.179, 0.046, honey, 0, 0.044, -0.626)
  spindle(0.014, 0.017, 1.48, 0xa67241, 0, 0.751, -0.626)
  spindle(0.14, 0.254, 0.309, parchment, 0, 1.433, -0.626)
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16
    block(
      0.012,
      0.321,
      0.013,
      0.004,
      0xe4c49b,
      0.196 * Math.sin(a),
      1.433,
      -0.626 + 0.196 * Math.cos(a),
      -0.34,
      a,
    )
  }
  ovoid(0.032, 0.044, 0.032, honey, 0, 1.599, -0.626)
  spindle(0.002, 0.002, 0.221, honey, 0.124, 1.196, -0.6)
  ovoid(0.012, 0.023, 0.012, honey, 0.124, 1.085, -0.6)
  const piece = bake()
  piece.position.set(x, 0, z)
  return piece
}
