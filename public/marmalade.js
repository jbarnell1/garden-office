import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { pulse } from './gesture-beats.js'

const { sin, cos, abs, PI } = Math
const { smoothstep } = T.MathUtils
const honey = new T.Color(0xf3a15a)
const marmalade = new T.Color(0xe68040)
const stripe = new T.Color(0xa84b2b)
const cream = new T.Color(0xffe7c1)
const cocoa = 0x4e2d30

// Paint in the rounded surface's own coordinates. The colour bands follow
// the silhouette, even at the grazing angle from across the studio.
function coat(shape, paint) {
  const { position } = shape.attributes
  const rgb = new Float32Array(position.count * 3)
  const c = new T.Color()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    paint(c, x, y, z, i)
    c.toArray(rgb, 3 * i)
  }
  shape.setAttribute('color', new T.BufferAttribute(rgb, 3))
  return shape
}

function torso() {
  const kit = atelierKit()
  const body = coat(new T.SphereGeometry(1, 64, 42), (c, x, y, z) => {
    c.copy(honey).lerp(marmalade, smoothstep(y, -0.5, 0.8))
    const back = smoothstep(y - z * 0.52, 0.05, 0.92)
    for (const k of [-1, 0, 1, 2]) {
      const curve = k * 0.32 - 0.12 + 0.1 * z + 0.11 * z * z
      const width = back * (0.08 + 0.025 * cos(3 * k))
      c.lerp(stripe, back * (1 - smoothstep(abs(x - curve), 0.28 * width, width + 0.061)))
    }
    c.lerp(cream, smoothstep(-y + 0.28 * z, 0.31, 0.75))
  })
  // Round the haunch, tuck the shoulders and flatten the resting underside.
  const p = body.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    p.setXYZ(i, 0.228 * x, Math.max(0.002, 0.091 + y * (0.123 + 0.022 * x)), 0.15 * z + 0.042 * x * x - 0.038)
  }
  body.computeVertexNormals()
  kit.add(body, null, 0, 0, 0)
  return kit.bake()
}

function curledTail() {
  const kit = atelierKit()
  const curve = new T.CatmullRomCurve3(
    [
      [0.15, 0.081, -0.048],
      [0.224, 0.064, 0.003],
      [0.218, 0.052, 0.098],
      [0.14, 0.048, 0.153],
      [0.055, 0.044, 0.161],
      [-0.005, 0.042, 0.143],
      [-0.032, 0.039, 0.122],
    ].map((p) => new T.Vector3(...p)),
  )
  const steps = 64,
    sides = 12
  const tube = new T.TubeGeometry(curve, steps, 1, sides, false)
  const p = tube.attributes.position
  const center = new T.Vector3()
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    curve.getPointAt(t, center)
    const end = Math.max(0, (t - 0.92) / 0.08)
    const r = (0.041 - 0.01 * t) * Math.sqrt(Math.max(0, 1 - end * end))
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      p.setXYZ(
        k,
        center.x + (p.getX(k) - center.x) * r,
        center.y + (p.getY(k) - center.y) * r,
        center.z + (p.getZ(k) - center.z) * r,
      )
    }
  }
  coat(tube, (c, x, y, z, i) => {
    const t = Math.floor(i / (sides + 1)) / steps
    c.copy(marmalade)
      .lerp(stripe, smoothstep(cos(t * PI * 10), 0.07, 0.74))
      .lerp(cream, smoothstep(t, 0.77, 0.81))
  })
  tube.computeVertexNormals()
  kit.add(tube, null, -0.15, -0.081, 0.048)
  const tail = kit.bake()
  tail.position.set(0.15, 0.081, -0.048)
  return tail
}

function ear(side) {
  const kit = atelierKit()
  const outline = new T.Shape()
  outline.moveTo(-0.042, 0)
  outline.quadraticCurveTo(-0.033, 0.045, 0.002, 0.079)
  outline.quadraticCurveTo(0.014, 0.09, 0.023, 0.071)
  outline.quadraticCurveTo(0.041, 0.033, 0.04, 0)
  outline.closePath()
  const shell = new T.ExtrudeGeometry(outline, {
    depth: 0.009,
    bevelThickness: 0.009,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 7,
  })
  kit.add(shell, 0xe88a48, 0, 0, -0.012)
  kit.add(new T.ShapeGeometry(outline, 7).scale(0.74, 0.77, 1), 0xf4a08a, 0, 0.005, 0.007)
  const pinna = kit.bake()
  pinna.position.set(side * 0.066, 0.047, 0.002)
  pinna.rotation.set(-0.12, side * 0.37, -side * 0.27)
  return pinna
}

function face() {
  const kit = atelierKit()
  const head = coat(new T.SphereGeometry(1, 64, 44), (c, x, y, z) => {
    c.copy(honey).lerp(marmalade, smoothstep(y, -0.2, 0.86))
    const crown = smoothstep(y, 0.24 + abs(x) * 0.46, 0.55 + abs(x) * 0.32)
    for (const k of [-1, 0, 1]) {
      const band = abs(x - k * (0.22 + 0.19 * y))
      c.lerp(stripe, crown * (1 - smoothstep(band, 0.024, 0.16)))
    }
    const cheek = smoothstep(abs(x), 0.65, 0.88)
    c.lerp(stripe, cheek * (1 - smoothstep(abs(abs(y + 0.13) - 0.105), 0.02, 0.09)))
    c.lerp(cream, smoothstep(0.12 - y - 0.9 * abs(x), 0.01, 0.14) * smoothstep(z, 0.2, 0.88))
  })
  head.scale(0.122, 0.102, 0.1)
  kit.add(head, null, 0, 0, 0)
  for (const s of [-1, 1]) {
    kit.cord(
      [
        [s * 0.025, 0.002, 0.099],
        [s * 0.046, -0.005, 0.094],
        [s * 0.066, 0.004, 0.084],
      ],
      0.0042,
      cocoa,
    )
    kit.ovoid(0.03, 0.019, 0.015, cream, s * 0.019, -0.024, 0.096)
    for (let i = 0; i < 2; i++)
      kit.cord(
        [
          [s * 0.042, -0.024 - i * 0.01, 0.099],
          [s * 0.084, -0.022 - i * 0.016, 0.102],
          [s * 0.127, -0.02 - i * 0.026, 0.098],
        ],
        0.0012,
        0xffe9cd,
      )
  }
  kit.ovoid(0.011, 0.007, 0.007, 0x9f4f4c, 0, -0.013, 0.111)
  const muzzle = kit.bake()
  const left = ear(-1),
    right = ear(1)
  muzzle.add(left, right)
  return { muzzle, left, right }
}

export function sleepingCat() {
  const paws = atelierKit()
  for (const s of [-1, 1]) {
    const x = -0.138 + s * 0.044
    paws.ovoid(0.049, 0.034, 0.058, cream, x, 0.032, 0.111)
    for (const d of [-1, 1]) paws.ovoid(0.014, 0.011, 0.01, cream, x + 0.013 * d, 0.026, 0.159)
  }
  const root = paws.bake()
  root.name = 'Marmalade'
  root.position.set(0.366, 0.47, 0.129)
  root.rotation.y = 0.12
  const body = torso(),
    tail = curledTail()
  const { muzzle, left, right } = face()
  root.add(body, tail, muzzle)

  // A tap lives on the wall clock, separate from the reversible story
  // clock. Ignore extra taps during the stroke and a short rest after it.
  const settle = 2.35
  let tapped,
    ready = -Infinity
  function pet(now, quiet = false) {
    if (quiet || !Number.isFinite(now) || now < ready) return false
    tapped = now
    ready = now + 3.4
    return true
  }

  // Use the scene clock for reversible poses when scrubbing. A nearby reader
  // draws a sleepy turn of the head, with the chin settling back onto the paws.
  function update(time, reader = 0, quiet = false, glance = 0, tailCurl = 0, now = time) {
    const t = quiet ? 0 : time
    const notice = quiet ? 0 : glance
    const lift = quiet ? 0 : Math.max(reader, notice)
    const breath = sin(t * 1.95 - 0.31 * sin(t * 1.95))
    const flick = (phase) => Math.exp(-Math.pow(((t % 17) - phase) * 7, 2))
    body.scale.y = 1 + 0.035 * breath
    muzzle.position.set(-0.137, 0.134 + 0.003 * breath + 0.047 * lift + 0.028 * notice, 0.065 - 0.009 * lift)
    muzzle.rotation.set(
      0.05 - 0.22 * lift - 0.18 * notice,
      0.15 - 0.44 * lift - 0.26 * notice,
      -0.075 + 0.13 * lift + 0.086 * notice,
    )
    left.rotation.z = 0.27 + 0.33 * flick(5.7) + 0.12 * flick(6.02) - 0.09 * lift
    right.rotation.z = -0.27 - 0.26 * flick(12.5) - 0.18 * lift
    tail.rotation.x = -0.053 * (1 - cos(t * 0.96)) - 0.14 * lift - (quiet ? 0 : 0.268 * tailCurl)

    if (tapped === undefined) return false
    if (quiet || !Number.isFinite(now) || now < tapped || now >= tapped + settle) {
      tapped = undefined
      return false
    }
    // One ear turns first. Lean a cheek into the stroke with eyes shut,
    // then lower the chin and let the tail unfurl a beat later. Defer
    // to the reader's farewell so the two gestures never stack.
    const age = now - tapped
    const weight = 1 - Math.max(notice, tailCurl)
    const lean = weight * pulse(age, 0.04, 0.62, 1.04, 2.06)
    const cheek = weight * pulse(age, 0.26, 0.87, 1.17, 1.95)
    right.rotation.z -= 0.36 * weight * pulse(age, 0, 0.19, 0.23, 0.54)
    left.rotation.z += 0.16 * weight * pulse(age, 0.12, 0.39, 0.51, 0.88)
    muzzle.position.x += 0.021 * cheek
    muzzle.position.y += (0.082 - 0.046 * lift) * lean
    muzzle.rotation.x -= (0.52 - 0.21 * lift) * lean
    muzzle.rotation.y += 0.23 * lean
    muzzle.rotation.z -= 0.24 * cheek
    tail.rotation.x -= 0.31 * weight * pulse(age, 0.56, 1.16, 1.32, settle)
    return true
  }
  update(0)
  return { root, update, pet }
}
