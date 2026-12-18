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
  const body = new T.LatheGeometry(
    [
      [0, 0],
      [0.042, 0.014],
      [0.057, 0.05],
      [0.05, 0.095],
      [0.032, 0.13],
      [0, 0.16],
    ].map(([r, h]) => new T.Vector2(r, h)),
    18,
  )
  add(body, blue, 0, 0.048, -0.079, 1.02)
  ovoid(0.047, 0.041, 0.074, breast, 0, 0.082, -0.003, -0.47)
  ovoid(0.058, 0.056, 0.058, ink, 0, 0.155, 0.046)
  ovoid(0.044, 0.029, 0.033, 0xe79f72, 0, 0.132, 0.077)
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
    ovoid(0.022, 0.011, 0.093, ink, 0.027 * side, 0.061, -0.132, -0.04, -side * 0.17)
  }
  const shell = bake()
  root.add(shell)
  const wings = [-1, 1].map((side) => {
    const kit = atelierKit()
    for (let i = 0; i < 5; i++) {
      const len = 0.084 + 0.009 * i
      kit.ovoid(
        0.019,
        0.012,
        len,
        i % 2 ? blue : ink,
        side * (0.011 + i * 0.007),
        0.006,
        -len + 0.012,
        0.07,
        side * (0.17 - 0.066 * i),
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
