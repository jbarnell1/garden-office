import { contour, feather } from './plumage.js'
import { loft } from './garden-craft.js'
import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { riser } from './levels.js'
import { bayCentre, bayDepth } from './veranda-plan.js'
import { smooth } from './blocking.js'
import { pulse } from './gesture-beats.js'

// A single visitor on the central cap rail between passing flocks.
export function railMartin(parent, plan) {
  const rail = plan.frontage ? 0.545 - riser : 0.683
  const front = plan.depth / 2 + (plan.frontage ? plan.frontage.reach - 0.055 : bayDepth * 0.977)
  const root = new T.Group()
  root.name = 'Terrace martin'
  parent.add(root)
  const ink = 0x283650,
    blue = 0x415c75,
    breast = 0xffe6c9
  const { add, bake } = atelierKit()
  const feet = atelierKit()
  const crown = atelierKit()
  contour(
    { add },
    [
      [0.044, 0, 0, -0.032],
      [0.053, 0.028, 0.056, -0.022],
      [0.067, 0.043, 0.079, -0.019],
      [0.085, 0.054, 0.085, -0.008],
      [0.102, 0.056, 0.08, 0.007],
      [0.117, 0.05, 0.064, 0.021],
      [0.132, 0.048, 0.054, 0.036],
      [0.152, 0.039, 0.042, 0.04],
      [0.174, 0, 0, 0.04],
    ],
    24,
    (y, front) => (front > 0.24 ? (y > 0.114 ? 0xe79f72 : breast) : blue),
  )
  contour(
    crown,
    [
      [0.116, 0, 0, 0.044],
      [0.128, 0.042, 0.051, 0.044],
      [0.151, 0.054, 0.056, 0.044],
      [0.17, 0.05, 0.053, 0.045],
      [0.189, 0.039, 0.04, 0.043],
      [0.201, 0.023, 0.024, 0.042],
      [0.204, 0, 0, 0.042],
    ],
    24,
    (y, front) => (y < 0.15 && front > 0.23 ? 0xe79f72 : ink),
  )
  crown.add(new T.ConeGeometry(0.016, 0.042, 8).scale(1, 1, 0.65), 0xedac54, 0, 0.155, 0.114, Math.PI / 2)
  for (const side of [-1, 1]) {
    crown.ovoid(0.011, 0.013, 0.012, 0xb47541, 0.041 * side, 0.163, 0.076)
    crown.ovoid(0.01, 0.012, 0.011, 0x151523, 0.044 * side, 0.163, 0.078)
    crown.ovoid(0.003, 0.003, 0.003, 0xffffff, 0.047 * side, 0.167, 0.086)
    feet.cord(
      [
        [side * 0.015, 0.064, 0],
        [side * 0.018, 0.035, -0.009],
        [side * 0.018, 0.007, 0.008],
        [side * 0.022, 0.006, 0.025],
      ],
      0.004,
      ink,
    )
    feet.cord(
      [
        [side * 0.018, 0.011, 0.003],
        [side * 0.02, 0.007, -0.008],
        [side * 0.02, 0.005, -0.016],
      ],
      0.003,
      ink,
    )
    for (let i = 0; i < 3; i++)
      feather(
        { add },
        side * 0.012,
        0.064,
        -0.041,
        0.117 + 0.037 * i,
        0.014,
        side * (0.045 + 0.103 * i),
        0.085,
        i === 1 ? blue : ink,
      )
  }
  const shell = bake()
  const head = crown.bake()
  const legs = feet.bake()
  head.name = 'Martin gaze'
  legs.name = 'Martin feet'
  legs.geometry.translate(0, -0.064, 0)
  root.add(legs, shell)
  // Rotate around the neck, keeping the throat tucked into the breast.
  head.position.set(0, 0.144, 0.042)
  head.geometry.translate(0, -0.144, -0.042)
  shell.add(head)
  const wings = [-1, 1].map((side) => {
    const kit = atelierKit()
    // Coverts round the shoulder and taper over the roots of the primaries.
    const shoulder = loft(12, 12, (u, a) => {
      const r = 2 * Math.sqrt(u * (1 - u))
      return [
        side * (0.012 + 0.005 * r) + 0.019 * r * Math.cos(a),
        0.033 * r * Math.sin(a) - 0.019,
        -0.135 + 0.157 * u,
        new T.Color(blue).lerp(new T.Color(ink), 1 - u),
      ]
    })
    kit.add(shoulder, blue, 0, 0, 0)
    for (let i = 0; i < 8; i++) {
      const len = 0.128 + 0.011 * i
      feather(
        kit,
        side * (0.002 + 0.003 * i),
        0.014 - 0.006 * i,
        0.018,
        len,
        0.018,
        side * (0.24 - 0.044 * i),
        0.026 - 0.021 * i,
        i % 3 ? ink : blue,
      )
    }
    const wing = kit.bake()
    wing.position.set(0.038 * side, 0.12, 0.035)
    shell.add(wing)
    return wing
  })
  return (time, enabled) => {
    const t = (time + 1) % 74
    root.visible = enabled && t > 14 && t < 25
    if (!root.visible) return
    const land = 1 - smooth(t, 14, 16.38),
      leave = smooth(t, 22.46, 25)
    const flight = land + leave
    const u = T.MathUtils.clamp((t - 18.45) / 0.27, 0, 1)
    const hop = 4 * u * (1 - u)
    const load =
      pulse(t, 16.3, 16.46, 16.49, 16.71) +
      pulse(t, 18.19, 18.35, 18.37, 18.45) +
      pulse(t, 18.71, 18.79, 18.82, 19.05) +
      pulse(t, 22.17, 22.32, 22.33, 22.46)
    root.position.set(
      bayCentre(plan.width) + 0.077 + 0.118 * u - land * 3.5 + leave * 4,
      rail + flight * 2.15 + 0.089 * hop,
      front + flight * 3.5,
    )
    root.scale.setScalar(1.12 * pulse(t, 14, 14.45, 24.52, 25))
    // Feet stay planted during the two quick looks. The eyes lead the
    // hop, the wings catch the landing, then the whole bird turns in air.
    const survey = pulse(t, 16.94, 17.1, 17.89, 18.12)
    const peck = pulse(t, 19.62, 19.86, 19.93, 20.23)
    const away = pulse(t, 21.68, 21.92, 22.55, 23.16)
    root.rotation.y = 2.49 - 0.43 * smooth(u, 0, 1) - 1.11 * smooth(t, 22.46, 23.12)
    shell.position.y = -0.016 * load
    shell.rotation.x = 0.22 * peck + 0.12 * load - 0.16 * flight
    legs.scale.y = 1 - 0.23 * load
    legs.position.y = 0.064 * legs.scale.y
    legs.rotation.x = 0.89 * (smooth(flight, 0, 0.18) + 0.37 * hop)
    head.rotation.set(0.45 * peck - 0.16 * survey, 0.63 * survey - 0.77 * away, 0.15 * survey, 'YXZ')
    const spread = pulse(t, 13.9, 14.3, 16.47, 16.86) + 0.22 * hop + smooth(t, 22.08, 22.39)
    for (const [i, w] of wings.entries()) {
      const side = i ? 1 : -1
      w.rotation.order = 'ZXY'
      w.rotation.y = -side * spread * 1.32
      w.rotation.z = side * spread * (0.28 + 0.78 * Math.sin(24 * t))
    }
  }
}
