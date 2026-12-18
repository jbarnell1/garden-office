import { contour, feather } from './plumage.js'
import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { bayCentre, bayDepth } from './veranda-plan.js'
import { smooth } from './blocking.js'
import { pulse } from './gesture-beats.js'

// A single visitor on the central cap rail between passing flocks.
export function railMartin(parent, plan) {
  const root = new T.Group()
  root.name = 'Terrace martin'
  parent.add(root)
  const ink = 0x283650,
    blue = 0x415c75,
    breast = 0xffe6c9
  const { add, ovoid, cord, bake } = atelierKit()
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
      [0.151, 0.054, 0.056, 0.044],
      [0.17, 0.05, 0.053, 0.045],
      [0.189, 0.039, 0.04, 0.043],
      [0.201, 0.023, 0.024, 0.042],
      [0.204, 0, 0, 0.042],
    ],
    24,
    (y, front) => (y > 0.145 ? ink : front > 0.24 ? (y > 0.114 ? 0xe79f72 : breast) : blue),
  )
  add(new T.ConeGeometry(0.017, 0.047, 6), 0xedac54, 0, 0.155, 0.114, Math.PI / 2)
  for (const side of [-1, 1]) {
    ovoid(0.01, 0.012, 0.011, 0x151523, 0.044 * side, 0.163, 0.078)
    ovoid(0.003, 0.003, 0.003, 0xffffff, 0.047 * side, 0.167, 0.086)
    cord(
      [
        [side * 0.015, 0.064, 0],
        [side * 0.018, 0.007, 0.008],
        [side * 0.022, 0.006, 0.032],
      ],
      0.004,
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
  root.add(shell)
  const wings = [-1, 1].map((side) => {
    const kit = atelierKit()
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
    root.add(wing)
    return wing
  })
  return (time, enabled) => {
    const t = (time + 1) % 74
    root.visible = enabled && t > 14 && t < 25
    if (!root.visible) return
    const land = 1 - smooth(t, 14, 16.38),
      leave = smooth(t, 22.46, 25)
    const flight = land + leave
    const hop = pulse(t, 18.45, 18.61, 18.62, 18.79)
    root.position.set(
      bayCentre(plan.width) + 0.118 * smooth(t, 18.45, 18.79) - land * 3.5 + leave * 4,
      0.687 + flight * 2.15 + 0.064 * hop,
      plan.depth / 2 + bayDepth * 0.977 + flight * 3.5,
    )
    root.scale.setScalar(1.12 * pulse(t, 14, 14.45, 24.52, 25))
    root.rotation.y = 2.49 - 1.42 * smooth(t, 21.78, 22.51) + 0.37 * pulse(t, 17, 17.31, 17.89, 18.14)
    root.rotation.x = 0.41 * pulse(t, 19.62, 19.87, 19.95, 20.23) - 0.16 * flight
    const spread = pulse(t, 13.9, 14.3, 16.47, 16.86) + smooth(t, 22.08, 22.39)
    for (const [i, w] of wings.entries()) {
      const side = i ? 1 : -1
      w.rotation.order = 'ZXY'
      w.rotation.y = -side * spread * 1.32
      w.rotation.z = side * spread * (0.28 + 0.78 * Math.sin(24 * t))
    }
  }
}
