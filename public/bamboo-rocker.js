import * as T from './three.js'
const { sin, cos, PI } = Math
const smooth = T.MathUtils.smoothstep
const x = 0.694,
  y = 0.431,
  z = -0.481,
  lip = 0.284
// The pivot, stream and surface ripples sample one clock. No timers or
// accumulated impulses, so a still garden can always return to frame zero.
export function rockerPose(time) {
  const t = T.MathUtils.euclideanModulo(time, 10.4)
  const tip = smooth(t, 6.9, 7.68) - smooth(t, 8.16, 8.55)
  const bounce = smooth(t, 8.54, 8.62) - smooth(t, 8.62, 8.82)
  const angle = -0.53 + 0.09 * smooth(t, 0, 7) + tip * 1.08 + bounce * 0.085
  return {
    angle,
    flow: smooth(t, 7.24, 7.63) - smooth(t, 8, 8.21),
    impact: smooth(t, 7.42, 7.65) - smooth(t, 8.34, 9.32),
    x,
    z: z + lip * cos(angle) + 0.069,
  }
}

export function bambooRocker(k, root, craft, level) {
  const bamboo = 0xd3b56b,
    knot = 0x997244,
    thread = 0x634132
  for (const side of [-1, 1]) {
    const u = x + side * 0.082
    k.pot(0x998543, u, 0.322, z, 0.025, 0.029, 0.352, 9)
    for (const h of [0.267, 0.388, 0.469]) k.pot(thread, u, h, z, 0.029, 0.029, 0.014, 8)
  }
  k.add(new T.CylinderGeometry(0.014, 0.014, 0.263, 8), thread, x, y, z, 0, 0, PI / 2)
  k.pot(0xa8974c, x, 0.486, -0.704, 0.051, 0.056, 0.576, 10)
  for (const h of [0.376, 0.578, 0.733]) k.pot(thread, x, h, -0.704, 0.057, 0.057, 0.022, 10)
  k.add(new T.CylinderGeometry(0.031, 0.043, 0.484, 10), bamboo, x, 0.691, -0.467, PI * 0.526)
  k.add(new T.CylinderGeometry(0.024, 0.024, 0.009, 10), thread, x, 0.671, -0.226, PI * 0.526)
  const kit = craft()
  // Lathed inner wall and a dark recessed interior keep the opening
  // visible as the hollow counterweighted stem tips towards the viewer.
  const profile = [
    [0.001, -0.21],
    [0.05, -0.21],
    [0.054, lip],
    [0.043, lip],
    [0.041, 0.051],
    [0.001, 0.051],
  ]
  kit.add(
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      14,
    ),
    bamboo,
    0,
    0,
    0,
    PI / 2,
  )
  for (const h of [-0.158, -0.027, 0.027, 0.209])
    kit.add(new T.CylinderGeometry(0.056, 0.056, 0.016, 12), h < 0 ? knot : thread, 0, 0, h, PI / 2)
  kit.add(new T.CylinderGeometry(0.043, 0.043, 0.006, 12), thread, 0, 0, 0.196, PI / 2)
  // Both strands share the joint's draw call. Keep their vertical fall
  // in world space while the axis of the bamboo changes.
  const segments = 9,
    radial = 6
  const strand = () => new T.CylinderGeometry(1, 1, 1, radial, segments, true)
  const count = (radial + 1) * (segments + 1)
  for (let i = 0; i < 2; i++) kit.add(strand(), 0xb4e4db, 0, 0, 0)
  const model = kit.bake()
  model.name = 'Bamboo rocker'
  model.position.set(x, y, z)
  root.add(model)
  const p = model.geometry.attributes.position
  return (time) => {
    const { angle, flow } = rockerPose(time)
    const c = cos(angle),
      s = sin(angle)
    model.rotation.x = angle
    const top = lip * c,
      height = -lip * s
    for (let j = 0; j <= segments; j++) {
      const t = j / segments
      for (let m = 0; m <= radial; m++) {
        const a = PI / 2 - (m * 2 * PI) / radial
        const index = p.count - 2 * count + j * (radial + 1) + m
        const drop = (i, u, v, r) => {
          const w = v + r * sin(a)
          p.setXYZ(i, r * cos(a), u * c + w * s, w * c - u * s)
        }
        const full = 0.0085 + 0.0013 * sin(t * 9 - time * 8)
        drop(index, 0.232 + (height - 0.232) * t * t, 0.255 + (top - 0.255) * t, full)
        drop(
          index + count,
          height + (level - y - height) * t * t,
          top + 0.069 * t,
          flow * (0.017 - 0.007 * t),
        )
      }
    }
    p.needsUpdate = true
  }
}
