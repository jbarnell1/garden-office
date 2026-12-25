// The skeleton under a sleeve or a trouser leg. Five joints: the upper limb,
// the lower limb, one between them that shares the bend, and one that shares
// the bend between the limb and the body it is sewn to. Cloth near the body
// stays with the body, so a raised arm lifts from a shoulder and a seated
// thigh folds at the hip.
import * as THREE from './three.js'
import { add, cloth, Tailor } from './tailor.js'

const { sin, cos, sqrt, exp, abs, max, min, PI } = Math
const TAU = PI * 2
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const blend = (a, b, t) => a + (b - a) * t
const clamp = (t) => min(1, max(0, t))
const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))
const bones = ['upper', 'hinge', 'lower', 'socket']
const [upper, hinge, lower, socket, body] = [0, 1, 2, 3, 4]

// How each limb hangs while it is being cut, measured from straight down.
const spread = { arm: 0.56, leg: 0.03 }

/** Rows between rows, on one smooth curve, so a few measurements make a shape. */
export function fair(rows, times) {
  const out = []
  const at = (i) => rows[min(rows.length - 1, max(0, i))]
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < times; k++) {
      const t = k / times
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      out.push(b.map((_, j) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3),
      ))
    }
  out.push(rows.at(-1))
  return out
}

// From inside the torso, out over the shoulder and down into the sleeve:
// [tilt, out, up, half-height, half-depth, share of the body, share of the socket]
// in the chest's own space. The last row is a plain ring round the arm.
const shoulder = [
  [0, 0.096, 0.398, 0.083, 0.094, 1, 0],
  [0.1, 0.122, 0.401, 0.0835, 0.093, 1, 0],
  [0.34, 0.146, 0.401, 0.081, 0.087, 0.72, 0.28],
  [0.62, 0.169, 0.392, 0.077, 0.08, 0.3, 0.62],
  [PI / 2 - spread.arm, 0.1919, 0.3809, 0.0735, 0.0745, 0.04, 0.62],
  [PI / 2 - spread.arm, 0.2158, 0.3428, 0.071, 0.0715, 0, 0.2],
  [PI / 2 - spread.arm, 0.2424, 0.3004, 0.0685, 0.069, 0, 0],
]
const sleeve = [
  [0.14, 0.0685, 0.069],
  [0.18, 0.066, 0.0665],
  [0.225, 0.0625, 0.0635],
  [0.255, 0.064, 0.0645],
  [0.272, 0.065, 0.065],
  [0.286, 0.0605, 0.061],
  [0.298, 0.061, 0.0615],
  [0.313, 0.062, 0.062],
  [0.334, 0.059, 0.059],
  [0.353, 0.062, 0.062],
  [0.417, 0.059, 0.059],
  [0.452, 0.057, 0.057],
  [0.466, 0.061, 0.061],
  [0.478, 0.06, 0.06],
  [0.494, 0.054, 0.054],
  [0.503, 0.047, 0.047],
  [0.507, 0.04, 0.04],
]
// The same for a hip, straight down through the leg of the trousers. Each row
// is [down, half-width, half-depth, forward, share of the body, share of the socket].
const hip = [
  [-0.1, 0.079, 0.098, 0, 1, 0],
  [-0.06, 0.088, 0.106, 0, 1, 0],
  [-0.02, 0.0945, 0.11, -0.003, 0.72, 0.28],
  [0.025, 0.0975, 0.111, -0.005, 0.3, 0.6],
  [0.07, 0.0995, 0.11, -0.003, 0.05, 0.55],
  [0.12, 0.098, 0.106, 0, 0, 0.18],
  [0.165, 0.096, 0.1035, 0, 0, 0],
]
const trouser = [
  [0.165, 0.096, 0.1035],
  [0.215, 0.0935, 0.101],
  [0.26, 0.0905, 0.098],
  [0.31, 0.088, 0.095],
  [0.346, 0.085, 0.092],
  [0.375, 0.085, 0.092],
  [0.391, 0.08, 0.087],
  [0.406, 0.084, 0.091],
  [0.42, 0.086, 0.093],
  [0.436, 0.084, 0.09],
  [0.462, 0.078, 0.084],
  [0.478, 0.082, 0.088],
  [0.493, 0.078, 0.084],
  [0.542, 0.079, 0.085],
  [0.623, 0.076, 0.081],
  [0.706, 0.071, 0.076],
  [0.743, 0.072, 0.077],
  [0.756, 0.067, 0.072],
  [0.764, 0.063, 0.068],
]

/**
 * @param {THREE.Object3D} root the person
 * @param {{ arm: boolean, theo: boolean, side: number, trunk: THREE.Object3D, anchor: THREE.Vector3 }} build
 *   trunk is the chest or pelvis the limb is sewn to, anchor the joint in its space
 */
export function makeLimb(root, p, { arm, theo, side, trunk, anchor }) {
  const part = new Tailor(p)
  const a = arm ? 0.297 : 0.42,
    b = arm ? 0.267 : 0.413
  const tilt = arm ? spread.arm : spread.leg
  // The limb is cut along its own +Y, with +X out and up from the body.
  const along = v(side * sin(tilt), -cos(tilt), 0)
  const out = v(-along.y, along.x, 0)
  const cut = new THREE.Matrix4().makeBasis(out, along, v().crossVectors(out, along)).setPosition(anchor)
  const toCloth = cut.clone().invert()
  const point = v()
  const index = [],
    weight = []
  const sewn = (whole, shared) => {
    index.push(body, socket, upper, 0)
    weight.push(whole, shared, 1 - whole - shared, 0)
  }
  // Share the bend at the elbow or knee between the two halves.
  const hinged = (y) => {
    const from = y - a,
      share = ease(abs(from) / (arm ? 0.094 : 0.125))
    index.push(from < 0 ? upper : lower, hinge, 0, 0)
    weight.push(share, 1 - share, 0, 0)
  }
  /** One tube of cloth through rows, each drawn by its own rule at angle k. */
  function tube(rows, color, draw, n = 28) {
    part.surface(n, rows.length - 1, color, (u, t) => draw(rows[Math.round(t * (rows.length - 1))], u * TAU), true, true)
  }
  const plain = ([y, w, d = w], k) => (hinged(y), [sin(k) * w, y, cos(k) * d])
  const ribs = (row, k) => [...plain(row, k), 0.88 + 0.12 * cos(20 * k)]
  const fine = p.miniature ? 1 : 2
  if (arm) {
    // The set-in sleeve is drawn on the chest and carried over to the limb.
    const reach = abs(anchor.x) - 0.168
    const cap = fair(shoulder, fine).map((row) => ({ row }))
    tube([...cap, ...sleeve.slice(1)], p.knit, (row, k) => {
      if (row.row) {
        const [lean, x, y, h, d, whole, shared] = row.row
        sewn(clamp(whole), clamp(shared))
        const up = side * sin(k) * h
        const wide = x + reach * ease((x - 0.09) / 0.08)
        return point.set(side * (wide + sin(lean) * up), y + cos(lean) * up, -cos(k) * d).applyMatrix4(toCloth).toArray()
      }
      const [x, y, z] = plain(row, k)
      const fold = 0.002 * sin(8 * k + 51 * y) * ease((y - 0.14) / 0.06)
      return [x + fold * sin(k), y, z + fold * cos(k)]
    })
    tube([[0.497, 0.043], [0.502, 0.047], [0.55, 0.039], [0.553, 0.027]], p.rib, ribs, 40)
    // In a window the hand has no wrist of its own.
    if (p.miniature) tube([[0.54, 0.032], [0.564, 0.031], [0.576, 0.027], [0.584, 0.019], [0.587, 0]], p.skin, plain)
  } else {
    tube([...fair(hip, fine), ...trouser.slice(1)], p.pants, (row, k) => {
      const [y, w, d, forward = 0, whole, shared] = row
      if (whole === undefined) hinged(y)
      else sewn(clamp(whole), clamp(shared))
      const taper = clamp((y - 0.12) / 0.65)
      const fold = 0.002 * sin(8 * k + 5 * sin(16 * y)) * ease((y - 0.1) / 0.1)
      return [
        sin(k) * (w * (1 + taper * (theo ? -0.13 : 0.1)) + fold),
        y,
        cos(k) * (d * (1 + taper * (theo ? -0.14 : 0)) + fold) - forward,
        1 + 0.02 * sin(k * 18),
      ]
    })
    const r = theo ? 0.071 : 0.083
    tube([[0.731, r], [0.735, r + 0.003], [0.768, r + 0.002], [0.772, r], [0.772, 0.042]], p.hem, plain)
    tube([[0.74, 0.042], [0.801, 0.044], [0.854, 0.039]], p.sock, plain)
  }
  const g = part.geometry()
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4))
  const mesh = add(root, new THREE.SkinnedMesh(g, cloth), arm ? 'Sleeve' : 'Trouser leg')
  mesh.frustumCulled = false
  const joints = bones.map((name) => add(mesh, new THREE.Bone(), name))
  const rest = [0, a, a, 0].map((y) => new THREE.Matrix4().makeTranslation(0, -y, 0))
  mesh.bind(new THREE.Skeleton([...joints, trunk], [...rest, cut]), new THREE.Matrix4())

  const axis = v(),
    pole = v(),
    joint = v(),
    first = v(),
    second = v(),
    natural = v()
  const hang = new THREE.Quaternion(),
    turn = new THREE.Quaternion(),
    whole = new THREE.Quaternion(),
    none = new THREE.Quaternion(),
    sewnAt = new THREE.Quaternion().setFromRotationMatrix(cut)
  return (start, end, bend, sit) => {
    // A shoulder blade slides up and in once the hand passes it.
    const lift = arm ? ease((end.y - start.y + 0.12) / 0.6) : 0
    if (arm) {
      start.y += 0.032 * lift
      start.x -= side * 0.014 * lift
    }
    const length = max(0.01, axis.subVectors(end, start).length())
    axis.normalize()
    // A projected pole fixes the bending plane without sliding the target.
    pole.copy(bend).addScaledVector(axis, -bend.dot(axis)).normalize()
    const shin = b + (arm ? 0 : 0.034 * sit)
    // Near full extension a tiny change in ankle height would otherwise
    // snap the knee straight in one frame. Ease the final centimetre.
    const slack = a + shin - length
    const reach = !arm && slack < 0.012 ? a + shin - 0.012 * exp(slack / 0.012 - 1) : length
    const near = min(reach * 0.985, (a * a - shin * shin + reach * reach) / (2 * reach))
    joint
      .copy(start)
      .addScaledVector(axis, near)
      .addScaledVector(pole, sqrt(max(0.00008, a * a - near * near)))
    first.subVectors(joint, start)
    second.subVectors(end, joint)
    const [thigh, knee, calf, root] = joints
    thigh.scale.y = root.scale.y = first.length() / a
    calf.scale.y = second.length() / b
    first.normalize()
    second.normalize()
    // Carry the cloth from the body to the upper limb and on to the lower one
    // by the shortest turn each time, so nothing between them is ever wrung.
    whole.copy(trunk.quaternion)
    if (arm) whole.premultiply(trunk.parent.quaternion)
    natural.copy(along).applyQuaternion(whole)
    hang.multiplyQuaternions(whole, sewnAt)
    turn.setFromUnitVectors(natural, first)
    thigh.quaternion.multiplyQuaternions(turn, hang)
    root.quaternion.slerpQuaternions(none, turn, 0.5).multiply(hang)
    calf.quaternion.setFromUnitVectors(first, second).multiply(thigh.quaternion)
    knee.quaternion.slerpQuaternions(thigh.quaternion, calf.quaternion, 0.5)
    thigh.position.copy(start)
    root.position.copy(start)
    knee.position.copy(joint)
    calf.position.copy(joint)
    return lift
  }
}
