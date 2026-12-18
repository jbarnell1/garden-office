import * as T from './three.js'

const { sin, cos, PI } = Math
const stride = 18

// One dynamic mesh for the entire flight. The room and the building both
// draw over this exterior, so the flock can never fly through an open wall.
export function martins(scene, plan) {
  const g = new T.BufferGeometry()
  const triangles = [],
    colors = []
  for (let i = 0; i < 3; i++) {
    const offset = i * stride
    const face = (...indices) => {
      for (const index of indices) triangles.push(offset + index)
    }
    face(0, 1, 2, 0, 2, 3, 1, 2, 4, 3, 5, 2, 1, 6, 2, 6, 3, 2, 0, 7, 1, 0, 3, 7)
    for (const k of [8, 13]) {
      const root = k === 8 ? 1 : 3
      face(root, k, k + 4, k, k + 1, k + 4, k + 1, k + 3, k + 4, k + 1, k + 2, k + 3)
    }
    for (let j = 0; j < stride; j++)
      new T.Color(
        j === 6 ? 0xffe7bd : j === 7 ? 0xe5a053 : j === 9 || j === 14 ? 0x687887 : 0x38465b,
      ).toArray(colors, (offset + j) * 3)
  }
  const positions = new T.BufferAttribute(new Float32Array(stride * 3 * 3), 3)
  positions.setUsage(T.DynamicDrawUsage)
  g.setIndex(triangles)
  g.setAttribute('position', positions)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    stencilRef: 1,
    stencilFunc: T.EqualStencilFunc,
    stencilWriteMask: 0,
  })
  const birds = new T.Mesh(g, material)
  birds.name = 'Martins over the lake'
  birds.frustumCulled = false
  birds.visible = false
  scene.add(birds)
  return (time, open, enabled, rise = 0) => {
    // Enter from the opposite shore on alternate passes. The nearer bird
    // banks into the turn first. Each wing tip trails its elbow on the upstroke.
    const cycle = (time + 3.4) % 62
    const dir = cycle < 31 ? 1 : -1
    const age = cycle % 31
    const duration = open ? 16 : 12
    birds.visible = enabled && age < duration
    if (!birds.visible) return
    birds.position.y = -rise
    material.stencilWrite = !open
    const u = age / duration
    material.opacity = 0.94 * T.MathUtils.smoothstep(u, 0, 0.13) * (1 - T.MathUtils.smoothstep(u, 0.87, 1))
    const span = plan.width + (open ? 32 : 8)
    for (let i = 0; i < 3; i++) {
      const t = time - i * 0.24
      const p = u - i * (open ? 0.021 : 0.028)
      const arc = 2 * PI * p
      const x = dir * (p - 0.5) * span
      const y = open
        ? (dir > 0 ? 4.9 : 2.76) + 1.29 * sin(arc - 0.9) + 0.35 * i + 0.23 * sin(t * 1.6)
        : 1.37 + 0.22 * sin(t * 0.88) + 0.14 * i
      const z = -plan.depth / 2 - (open ? 5 + 2.1 * cos(arc) + 1.06 * (i % 2) : 1.23 - 0.24 * i)
      const yaw = open ? Math.atan2(dir * 2.1 * 2 * PI * sin(arc), span) : 0
      const bank = 0.32 * cos(arc) + 0.13 * sin(t * 2.12 + i)
      const beat = t * 22.3 + i * 1.22
      const work = T.MathUtils.smoothstep(sin(t * 2.32 + i), -0.25, 0.66)
      const bend = 0.13 + 0.65 * sin(beat) * work
      const tip = 0.04 + 0.98 * sin(beat - 0.65) * work
      const scale = (open ? 1.8 : 1) * (1 - 0.075 * i)
      const put = (index, a, b, c) => {
        const across = c * cos(bank) - b * sin(bank)
        positions.setXYZ(
          stride * i + index,
          x + scale * (dir * a * cos(yaw) - across * sin(yaw)),
          y + scale * (b * cos(bank) + c * sin(bank)),
          z + scale * dir * (a * sin(yaw) + across * cos(yaw)),
        )
      }
      put(0, 0.109, 0.028, 0)
      put(1, 0.019, 0, 0.039)
      put(2, -0.114, 0.004, 0)
      put(3, 0.019, 0, -0.039)
      put(6, 0.045, -0.028, 0)
      put(7, 0.132, 0.012, 0)
      for (const side of [1, -1]) {
        put(side > 0 ? 4 : 5, -0.182, 0.026, side * 0.058)
        const k = side > 0 ? 8 : 13
        const elbow = 0.127 * sin(bend),
          reach = 0.127 * cos(bend)
        put(k, 0.054, 0.01 + elbow * 0.53, side * (0.031 + reach * 0.53))
        put(k + 1, 0.042, 0.01 + elbow, side * (0.031 + reach))
        put(k + 2, -0.108, 0.01 + elbow + 0.16 * sin(tip), side * (0.031 + reach + 0.16 * cos(tip)))
        put(k + 3, -0.064, elbow + 0.056 * sin(tip), side * (0.031 + reach + 0.056 * cos(tip)))
        put(k + 4, -0.062, elbow * 0.44, side * (0.031 + reach * 0.44))
      }
    }
    positions.needsUpdate = true
  }
}
