import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { mergeVertices } from './merge.js'
import { pulse } from './gesture-beats.js'
import { sofa } from './cat-sites.js'
import { officeCat } from './contracts-cat.js'
import { brush, brushed, catFur, bodyMarkings, faceMarkings, tailMarkings, wearFur } from './cat-fur.js'

const { sin, cos, abs, PI } = Math
const { smoothstep } = T.MathUtils
const cocoa = 0x402a31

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

// Bake the fur and the range of each movement once. Only the weights
// change during playback. The picker and the portrait use the same pose.
function articulate(mesh, ...poses) {
  const g = mesh.geometry
  const p = g.attributes.position
  g.morphTargetsRelative = true
  g.morphAttributes.position = poses.map((pose) => {
    const offset = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    const delta = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      pose(delta, p.getX(i), p.getY(i), p.getZ(i), i)
      offset.setXYZ(i, delta.x, delta.y, delta.z)
    }
    return offset
  })
  mesh.updateMorphTargets()
  return mesh
}

// Matching topology keeps the markings anchored as the folded flank
// opens into a rounded ribcage, tucked waist and fuller hindquarters.
export function tabbyCoat(standing = false, fur = catFur()) {
  const { cream } = fur
  const body = coat(brush(new T.SphereGeometry(1, 80, 50), 'body'), (c, x, y, z) => {
    bodyMarkings(c, fur, x, y, z, standing)
    if (standing) {
      const bib = smoothstep(-x, 0.29, 0.88)
      c.lerp(cream, smoothstep(-y + 0.87 * bib, 0.48, 0.89))
      return
    }
    // Follow the curve of the folded hind leg and lighten the bib.
    const chest = smoothstep(-x, 0.23, 0.76) * smoothstep(z, 0, 0.4)
    c.lerp(cream, smoothstep(-y + 0.28 * z + 0.9 * chest, 0.31, 0.75))
  })
  // Round the haunch, tuck the shoulders and flatten the resting underside.
  const p = body.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const shoulder = smoothstep(-x, 0.12, 0.72)
    const thigh = smoothstep(x, 0.15, 0.62)
    if (standing) {
      const flank = Math.exp(-((x - 0.25) ** 2) / 0.055)
      const bottom = smoothstep(-y, 0.05, 0.9)
      const depth = 0.101 + 0.027 * shoulder + 0.052 * thigh
      p.setXYZ(
        i,
        0.228 * x,
        0.094 + y * depth + bottom * (0.014 * flank - 0.022 * shoulder),
        z * (0.101 + 0.038 * shoulder + 0.048 * thigh - 0.008 * flank),
      )
      continue
    }
    p.setXYZ(
      i,
      0.228 * x,
      Math.max(0.002, 0.091 + y * (0.124 + 0.021 * x) + shoulder * 0.018),
      (0.144 + 0.032 * thigh) * z + 0.049 * shoulder + 0.036 * thigh - 0.038,
    )
  }
  body.computeVertexNormals()
  return body
}

function torso(fur) {
  const kit = atelierKit()
  const flank = tabbyCoat(false, fur)
  kit.add(flank, null, 0, 0, 0)
  return articulate(
    wearFur(kit.bake(), flank.userData.thread),
    // Expand the ribcage, leaving the resting belly and haunch planted.
    (v, x, y, z) => {
      const rib = smoothstep(y, 0.012, 0.144) * (1 - smoothstep(x, 0.05, 0.185))
      v.set(-0.001 * rib, 0.008 * rib, 0.032 * z * rib)
    },
    (v, x, y) => {
      const shoulder = smoothstep(-x, 0, 0.14) * smoothstep(y, 0.016, 0.102)
      v.set(-0.007 * shoulder, 0.036 * shoulder, 0.014 * shoulder)
    },
  )
}

// A continuous shoulder, folded wrist and sock. The last rows fan into
// three lobes at the toes. The two feet remain a single draw.
function forelegs({ honey, stripe, cream }) {
  const kit = atelierKit()
  const path = new T.CatmullRomCurve3([
    new T.Vector3(0, 0.145, -0.014),
    new T.Vector3(0, 0.089, 0.048),
    new T.Vector3(0, 0.039, 0.089),
    new T.Vector3(0, 0.031, 0.134),
    new T.Vector3(0, 0.027, 0.169),
  ])
  const sides = 36,
    rows = 26,
    thread = []
  for (const s of [-1, 1]) {
    const leg = new T.SphereGeometry(1, sides, rows)
    const p = leg.attributes.position
    for (let i = 0; i <= rows; i++) {
      const u = i / rows,
        at = path.getPointAt(u),
        tangent = path.getTangentAt(u)
      const toe = Math.max(0, (u - 0.78) / 0.22)
      const taper = Math.sqrt((1 - toe * toe) * smoothstep(u, 0, 0.14))
      const width = (0.046 - 0.007 * sin(PI * u)) * taper
      const depth = (0.042 - 0.008 * smoothstep(u, 0.34, 0.7)) * taper
      for (let j = 0; j <= sides; j++) {
        const a = (2 * PI * j) / sides
        thread.push(...brushed(a * 0.035, u * 0.27))
        const x = -width * cos(a)
        const fold = smoothstep(u, 0.71, 0.91) * (1 - smoothstep(abs(abs(x) - 0.013), 0, 0.01))
        const r = depth * sin(a) * (1 - 0.065 * fold)
        p.setXYZ(
          i * (sides + 1) + j,
          -0.142 + s * (0.046 + 0.006 * (1 - u)) + x,
          Math.max(0.002, at.y + tangent.z * r),
          at.z - tangent.y * r - 0.0045 * fold,
        )
      }
    }
    leg.computeVertexNormals()
    coat(leg, (c, x, y, z) => {
      const seam = abs(abs(x + 0.142 - 0.046 * s) - 0.013)
      c.copy(honey).lerp(cream, smoothstep(z - y * 0.38, -0.011, 0.044))
      c.lerp(stripe, 0.24 * smoothstep(z, 0.129, 0.161) * (1 - smoothstep(seam, 0.001, 0.006)))
    })
    kit.add(leg, null, 0, 0, 0)
  }
  const press = (side, raised) => (v, x, y, z) => {
    const weight = (x < -0.142 ? -1 : 1) === side ? smoothstep(z, 0.004, 0.112) : 0
    const finger = x + 0.142 - 0.046 * side
    if (raised) v.set(-0.002 * side * weight, 0.026 * weight, -0.008 * weight)
    else v.set((0.12 * finger + 0.004 * side) * weight, -0.16 * y * weight, 0.045 * weight)
  }
  return articulate(wearFur(kit.bake(), thread), press(-1, false), press(-1, true), press(1, false), press(1, true))
}

export function tailPath() {
  return new T.CatmullRomCurve3(
    [
      [0.15, 0.081, -0.048],
      [0.224, 0.064, 0.003],
      [0.218, 0.052, 0.098],
      [0.14, 0.048, 0.153],
      [0.055, 0.044, 0.161],
      [-0.005, 0.042, 0.143],
      [-0.022, 0.039, 0.136],
    ].map((p) => new T.Vector3(...p)),
  )
}

function curledTail(fur) {
  const kit = atelierKit()
  const curve = tailPath()
  const steps = 64,
    sides = 18
  const tube = new T.TubeGeometry(curve, steps, 1, sides, false)
  const p = tube.attributes.position
  const center = new T.Vector3(),
    thread = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    curve.getPointAt(t, center)
    const end = Math.max(0, (t - 0.92) / 0.08)
    const r = fur.tail * (0.041 - 0.01 * t) * Math.sqrt(Math.max(0, 1 - end * end))
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j
      thread.push(...brushed((2 * PI * j * 0.034) / sides, t * 0.5))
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
    tailMarkings(c, fur, t)
  })
  tube.computeVertexNormals()
  kit.add(tube, null, -0.15, -0.081, 0.048)
  const tail = wearFur(kit.bake(), thread)
  tail.position.set(0.15, 0.081, -0.048)
  // The curl travels around the rump first. The pale tip follows it
  // across the cushion a fraction later, without tugging at the root.
  const along = (i) => Math.floor(i / (sides + 1)) / steps
  return articulate(
    tail,
    (v, x, y, z, i) => {
      const f = smoothstep(along(i), 0.08, 0.67)
      v.set(0.002 * f, 0.031 * f, 0.011 * f)
    },
    (v, x, y, z, i) => {
      const f = smoothstep(along(i), 0.58, 1)
      v.set(0.027 * f, 0.035 * f, -0.014 * f)
    },
  )
}

function ear(side, fur) {
  const kit = atelierKit()
  const outline = new T.Shape()
  outline.moveTo(-0.042, 0)
  outline.quadraticCurveTo(-0.033, 0.045, 0.002, 0.079)
  outline.quadraticCurveTo(0.014, 0.09, 0.023, 0.071)
  outline.quadraticCurveTo(0.041, 0.033, 0.04, 0)
  outline.closePath()
  let shell = new T.ExtrudeGeometry(outline, {
    depth: 0.009,
    bevelThickness: 0.009,
    bevelSize: 0.006,
    bevelSegments: 4,
    curveSegments: 12,
  })
  // One skin all the way round, or every facet of the rim shows.
  shell.deleteAttribute('uv')
  shell.deleteAttribute('normal')
  shell = mergeVertices(shell, 1e-5)
  shell.computeVertexNormals()
  const lie = Array.from({ length: shell.attributes.position.count }, (_, i) =>
    brushed(shell.attributes.position.getX(i) + shell.attributes.position.getZ(i), shell.attributes.position.getY(i)),
  ).flat()
  const inset = new T.ShapeGeometry(outline, 12).scale(0.73, 0.75, 1)
  kit.add(shell, side < 0 ? fur.left : fur.right, 0, 0, -0.012)
  coat(inset, (c, x, y) => c.setHex(0xcc7060).lerp(fur.cream, 0.64 * smoothstep(y, 0.01, 0.065)))
  kit.add(inset, null, 0, 0.005, 0.012)
  const pinna = wearFur(kit.bake(), lie)
  const p = pinna.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    p.setZ(i, p.getZ(i) + 8.6 * p.getX(i) ** 2 - 1.04 * y * y + 0.005 * smoothstep(y, 0.06, 0.085))
  }
  pinna.geometry.computeVertexNormals()
  pinna.position.set(side * 0.066, 0.047, 0.002)
  pinna.rotation.set(-0.12, side * 0.37, -side * 0.27)
  return pinna
}

// The lower lash stays curved against the cheek. Lift just the upper
// lid, so the amber glint disappears into the line of a closed eye.
function eyelids(fur) {
  const kit = atelierKit()
  for (const s of [-1, 1]) {
    const eye = new T.PlaneGeometry(2, 1, 24, 10)
    const p = eye.attributes.position
    coat(eye, (c, u, v, z, i) => {
      const x = s * 0.045 + 0.022 * u
      const width = Math.max(0, 1 - u * u) ** 0.21
      const y = 0.009 * u * u - 0.005 + 0.0094 * v * width
      p.setXYZ(i, x, y, 0.102 * Math.sqrt(1 - (x / 0.122) ** 2))
      c.setHex(cocoa)
      const pupil = Math.hypot(u, v * 0.58)
      c.lerp(fur.eyes, 0.68 * smoothstep(pupil, 0.34, 0.67) * (1 - smoothstep(abs(v), 0.21, 0.48)))
      c.lerp(fur.cream, 0.98 * (1 - smoothstep(Math.hypot(u + 0.2, 0.75 * (v - 0.17)), 0.09, 0.19)))
    })
    eye.computeVertexNormals()
    kit.add(eye, null, 0, 0, 0)
  }
  const eyes = kit.bake()
  const iris = eyes.geometry.attributes.color
  const lash = iris.clone()
  const ink = new T.Color(cocoa)
  for (let i = 0; i < iris.count; i++) {
    lash.setXYZ(i, ink.r, ink.g, ink.b)
    iris.setXYZ(i, iris.getX(i) - ink.r, iris.getY(i) - ink.g, iris.getZ(i) - ink.b)
  }
  eyes.geometry.setAttribute('color', lash)
  eyes.geometry.morphAttributes.color = [iris]
  return articulate(eyes, (delta, x, y, z, i) => {
    const u = (abs(x) - 0.045) / 0.022
    const row = (Math.floor(i / 25) % 11) / 10
    delta.set(0, (0.024 - 0.027 * row) * (1 - u * u), 0)
  })
}

// Neutral gaze follows +Z. The origin sits at the centre of the skull,
// so either the resting shoulders or a neck can carry the same face.
export function tabbyHead(fur = catFur()) {
  const kit = atelierKit()
  const head = coat(brush(new T.SphereGeometry(1, 64, 44), 'head'), (c, x, y, z) => faceMarkings(c, fur, x, y, z))
  head.scale(0.122, 0.102, 0.1)
  kit.add(head, null, 0, 0, 0)
  for (const s of [-1, 1]) {
    kit.ovoid(0.03, 0.019, 0.015, fur.cream, s * 0.019, -0.024, 0.096)
    kit.cord(
      [
        [0, -0.018, 0.109],
        [0, -0.024, 0.109],
        [s * 0.006, -0.03, 0.1095],
        [s * 0.014, -0.03, 0.1105],
      ],
      0.00125,
      0x9b6055,
    )
    for (const [dx, dy] of [
      [0.022, -0.021],
      [0.031, -0.026],
      [0.019, -0.03],
    ])
      kit.add(new T.SphereGeometry(0.0019, 7, 5), 0xbe7050, s * dx, dy, 0.11 - (dx - 0.02) * 0.12)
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
  const nose = new T.SphereGeometry(1, 20, 10)
  const p = nose.attributes.position
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + 0.58 * p.getY(i)))
  nose.scale(0.011, 0.008, 0.007).computeVertexNormals()
  kit.add(nose, 0x9f4f4c, 0, -0.013, 0.111)
  const muzzle = wearFur(kit.bake(), head.userData.thread)
  const left = ear(-1, fur),
    right = ear(1, fur),
    eyes = eyelids(fur)
  muzzle.add(left, right, eyes)
  function pose({ pitch = 0, yaw = 0, roll = 0, leftEar = 0, rightEar = 0, open = 0 } = {}) {
    muzzle.rotation.set(pitch, yaw, roll)
    left.rotation.z = 0.27 + leftEar
    right.rotation.z = -0.27 + rightEar
    eyes.morphTargetInfluences[0] = T.MathUtils.clamp(open, 0, 1)
  }
  return { root: muzzle, pose, left, right, eyes }
}

export function sleepingCat(id) {
  const fur = catFur(id)
  const root = forelegs(fur)
  root.name = officeCat(id).name
  root.position.copy(sofa)
  root.rotation.y = sofa.yaw + PI / 2
  const body = torso(fur),
    tail = curledTail(fur)
  const { root: muzzle, left, right, eyes, pose } = tabbyHead(fur)
  body.userData.catId = officeCat(id).id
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

  function knead(t, freedom) {
    // A few alternating presses, then a long nap. The next bout starts
    // with the other paw. Both paws touch down during the weight transfer.
    const cycle = t % 137
    const first = cycle < 65
    const u = (first ? cycle - 13 : cycle - 87) * (first ? 1 : 0.94)
    const awake = freedom * pulse(u, 0, 0.78, 4.83, 5.96)
    const feet = root.morphTargetInfluences
    if (!awake) {
      feet.fill(0)
      body.rotation.y = 0
      body.morphTargetInfluences[1] = 0
      return 0
    }
    const work = awake * pulse(u, 0.46, 1.16, 4.07, 4.98)
    const phase = (u - 0.8) * PI * 1.62 + (first ? 0 : PI)
    const rock = cos(phase)
    // Reach forward before landing. Hold the toes still under load.
    const reach = cos(phase + 0.19)
    feet[0] = work * (1 - smoothstep(-reach, 0.21, 1))
    feet[1] = work * smoothstep(-rock, 0.04, 1)
    feet[2] = work * (1 - smoothstep(reach, 0.21, 1))
    feet[3] = work * smoothstep(rock, 0.04, 1)
    const shift = work * cos(phase - 0.44)
    body.rotation.y = shift * 0.057
    body.morphTargetInfluences[1] = 0.88 * awake - 0.19 * shift * shift
    muzzle.position.x -= 0.014 * shift
    muzzle.position.y += 0.064 * awake - 0.009 * shift * shift
    muzzle.position.z += 0.021 * awake
    muzzle.rotation.x -= 0.23 * awake
    muzzle.rotation.z += 0.088 * shift
    const peek = pulse(u, 0.29, 0.92, 2.62, 3.54)
    eyes.morphTargetInfluences[0] = freedom * peek * (1 - pulse(u, 1.06, 1.55, 1.79, 2.24))
    return awake
  }

  // A sound by the window. One ear swivels first, then the gaze tracks
  // something overhead and lingers for a slow blink. The paws stay planted.
  function listen(t, freedom) {
    const u = t % 137
    const side = u < 70 ? 1 : -1
    const age = u - (side > 0 ? 34 : 109)
    if (age < 0 || age >= 6 || !freedom) return 0
    const alert = pulse(age, 0.24, 1.25, 3.68, 5.81) * freedom
    const turn = side * (smoothstep(age, 1.55, 2.37) - 0.37)
    const peek = pulse(age, 0.14, 0.75, 3.59, 5.12)
    const blink = pulse(age, 2.78, 3.13, 3.36, 3.91)
    eyes.morphTargetInfluences[0] = freedom * peek * (1 - blink)
    const swivel = pulse(age, 0, 0.18, 0.32, 0.86) * freedom
    left.rotation.z += side > 0 ? 0.28 * swivel : -0.09 * alert
    right.rotation.z -= side < 0 ? 0.28 * swivel : -0.09 * alert
    body.morphTargetInfluences[1] += 0.56 * alert
    muzzle.position.x += 0.024 * alert * turn
    muzzle.position.y += 0.069 * alert
    muzzle.rotation.y += 0.64 * alert * turn
    muzzle.rotation.x -= (0.24 + 0.12 * pulse(age, 1.27, 2.16, 2.44, 3.45)) * alert
    muzzle.rotation.z += 0.16 * alert * turn
    return pulse(age, 1.53, 2.57, 3.14, 6) * freedom
  }

  // Use the scene clock for reversible poses when scrubbing. A nearby reader
  // draws a sleepy turn of the head, with the chin settling back onto the paws.
  function update(time, reader = 0, quiet = false, glance = 0, tailCurl = 0, now = time, reply, flock) {
    const t = quiet ? 0 : time
    const notice = quiet ? 0 : glance
    const lift = quiet ? 0 : Math.max(reader, notice)
    const phase = t * 1.96 + 0.31 * sin(t * 0.37) + 0.16 * sin(t * 0.72)
    const breath = sin(phase - 0.31 * sin(phase))
    const flick = (phase) => Math.exp(-Math.pow(((t % 17) - phase) * 7, 2))
    body.morphTargetInfluences[0] = breath
    muzzle.position.set(-0.137, 0.134 + 0.003 * breath + 0.047 * lift + 0.028 * notice, 0.065 - 0.009 * lift)
    pose({
      pitch: 0.05 - 0.22 * lift - 0.18 * notice,
      yaw: 0.15 - 0.44 * lift - 0.26 * notice,
      roll: -0.075 + 0.13 * lift + 0.086 * notice,
      leftEar: 0.33 * flick(5.7) + 0.12 * flick(6.02) - 0.09 * lift,
      rightEar: -0.26 * flick(12.5) - 0.18 * lift,
    })
    if (tapped !== undefined && (quiet || !Number.isFinite(now) || now < tapped || now >= tapped + settle))
      tapped = undefined
    const age = tapped === undefined ? 0 : now - tapped
    const farewell = quiet ? 0 : tailCurl
    const freedom = (1 - Math.max(lift, farewell)) * (1 - pulse(age, 0, 0.36, 1.44, settle))
    const awake = knead(t, freedom)
    const watching = listen(t, freedom)
    if (flock && freedom && !quiet && !watching && !awake) {
      const pass = t % 62
      const track = pulse(pass, 1.45, 2.31, 6.12, 7.08) * freedom
      if (track) {
        muzzle.position.y += 0.06 * track
        muzzle.rotation.y += track * (0.93 * smoothstep(pass, 2, 6) - 0.54)
        muzzle.rotation.x -= 0.48 * track
        right.rotation.z -= 0.18 * track
        eyes.morphTargetInfluences[0] = 0.91 * track
      }
    }
    body.morphTargetInfluences[1] += 0.35 * lift
    const curl = tail.morphTargetInfluences
    curl[0] = 0.28 * lift + 0.55 * farewell + 0.18 * awake
    curl[1] = 0.07 * (1 - cos(0.85 * t)) + 0.67 * farewell + 0.31 * awake + 0.53 * watching
    if (reply && (reply.ear || reply.peek || reply.lean) && !quiet && tapped === undefined) {
      right.rotation.z -= 0.28 * reply.ear
      muzzle.rotation.x -= 0.24 * reply.lean
      muzzle.rotation.y -= 0.21 * reply.lean
      muzzle.position.y += 0.032 * reply.lean
      eyes.morphTargetInfluences[0] = 0.85 * reply.peek
      curl[0] += 0.34 * reply.lean
    }
    if (tapped === undefined) return false
    // One ear turns first. Lean a cheek into the stroke with eyes shut,
    // then lower the chin and let the tail unfurl a beat later. Defer
    // to the reader's farewell so the two gestures never stack.
    const weight = 1 - Math.max(notice, farewell)
    const lean = weight * pulse(age, 0.04, 0.62, 1.04, 2.06)
    const cheek = weight * pulse(age, 0.26, 0.87, 1.17, 1.95)
    right.rotation.z -= 0.36 * weight * pulse(age, 0, 0.19, 0.23, 0.54)
    left.rotation.z += 0.16 * weight * pulse(age, 0.12, 0.39, 0.51, 0.88)
    body.morphTargetInfluences[1] += 0.63 * lean
    eyes.morphTargetInfluences[0] += 0.79 * weight * pulse(age, 0.04, 0.31, 0.37, 0.78)
    muzzle.position.x += 0.021 * cheek
    muzzle.position.y += (0.082 - 0.046 * lift) * lean
    muzzle.rotation.x -= (0.52 - 0.21 * lift) * lean
    muzzle.rotation.y += 0.23 * lean
    muzzle.rotation.z -= 0.24 * cheek
    curl[0] += 0.73 * weight * pulse(age, 0.48, 0.96, 1.19, 2.02)
    curl[1] += 0.87 * weight * pulse(age, 0.71, 1.24, 1.45, settle)
    return true
  }
  update(0)
  return { root, update, pet, body, tail, muzzle }
}
