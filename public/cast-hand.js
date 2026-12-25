// Everybody's hands, from the same bones as the visitor's own. The skin is
// sculpted once and bent into the few shapes an office needs, so a hand stays
// one still mesh that turns between them.
import * as THREE from './three.js'
import { boneCount, boneOf, digits, handForm, nailForm } from './hand-form.js'
import { paint } from './hand-rig.js'

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
// A little shorter and rounder than life, like the people they belong to.
const size = [0.98, 1.06, 0.87]
// Palms rest on desks, keys and paper at this height above the wrist.
const rise = 0.0032
// How far each joint folds: [knuckle, middle, tip] for the four fingers, then the thumb.
const relaxed = [[0.06, 0.18, 0.12], [0.08, 0.2, 0.13], [0.11, 0.22, 0.14], [0.13, 0.24, 0.15], [0.02, 0.1, 0.08]]
const shapes = [
  // Two fingers that press keys on their own.
  relaxed.map((bend, i) => (i === 0 ? [0.225, 0.24, 0.13] : bend)),
  relaxed.map((bend, i) => (i === 1 ? [0.245, 0.26, 0.14] : bend)),
  // Round a handle, with the thumb across the top.
  [[0.95, 1.3, 0.7], [0.98, 1.34, 0.72], [1.02, 1.34, 0.72], [1.06, 1.3, 0.7], [0.3, 0.42, 0.4]],
  // One finger out. The thumb rests on the others.
  [[-0.04, 0.05, 0.04], [1.15, 1.5, 0.8], [1.2, 1.5, 0.8], [1.24, 1.45, 0.8], [0.42, 0.5, 0.45]],
  // Hanging at someone's side: fingers together, each a little more curled than the last.
  [[0.2, 0.36, 0.22], [0.27, 0.42, 0.25], [0.34, 0.48, 0.28], [0.4, 0.52, 0.3], [0.1, 0.2, 0.16]],
]
const hanging = shapes.at(-1)

const joints = digits.map(({ joints }) => joints.map((p) => v(...p)))
const sideways = digits.map(({ joints }, i) => {
  const back = v(...joints[0]).sub(v(...joints[1])).normalize()
  // The thumb faces across the palm, so it folds toward the fingers.
  const top = i === 4 ? v(-0.62, 0.78, 0) : v(0, 1, 0)
  return top.cross(back).normalize()
})
// How far each finger swings in to lie against the middle one, and the thumb along the palm.
const gather = [-0.14, 0, 0.13, 0.29, -0.3]
/** Where every bone takes a point, once each joint has folded by its own angle. */
function skeleton(bends, gathered) {
  const bones = Array.from({ length: boneCount }, () => new THREE.Matrix4())
  const turn = new THREE.Matrix4(),
    there = new THREE.Matrix4(),
    back = new THREE.Matrix4()
  bends.forEach((folds, i) => {
    const whole = new THREE.Matrix4()
    if (gathered) {
      const { x, y, z } = joints[i][0]
      whole.makeTranslation(x, y, z).multiply(turn.makeRotationY(gather[i])).multiply(back.makeTranslation(-x, -y, -z))
    }
    folds.forEach((angle, j) => {
      const { x, y, z } = joints[i][j]
      there.makeTranslation(x, y, z)
      back.makeTranslation(-x, -y, -z)
      whole.multiply(there).multiply(turn.makeRotationAxis(sideways[i], -angle)).multiply(back)
      bones[boneOf(i, j)].copy(whole)
    })
  })
  return bones
}

let plain
/** The right hand and its nails in one piece, in every shape. */
function sculpted() {
  if (plain) return plain
  const form = handForm(0.0053)
  const position = [...form.position],
    normal = [...form.normal],
    index = [...form.index],
    skinIndex = [...form.skinIndex],
    skinWeight = [...form.skinWeight]
  const nails = form.count
  digits.forEach(({ radii, joints }, i) => {
    const wide = radii[3] * 0.72,
      long = radii[3] * 1.35
    const nail = nailForm(wide, long, 6, 5)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(nail.position, 3))
    g.setIndex(nail.index)
    const [from, to] = [v(...joints[2]), v(...joints[3])]
    const back = from.clone().sub(to).normalize()
    const side = sideways[i]
    const top = back.clone().cross(side)
    const root = to.clone().addScaledVector(back, long - radii[3] * 0.7).addScaledVector(top, radii[3] * 0.64)
    g.rotateX(-0.16).applyMatrix4(new THREE.Matrix4().makeBasis(side, top, back).setPosition(root))
    g.computeVertexNormals()
    const at = position.length / 3
    position.push(...g.attributes.position.array)
    normal.push(...g.attributes.normal.array)
    index.push(...nail.index.map((n) => n + at))
    for (let n = 0; n < nail.position.length / 3; n++) {
      skinIndex.push(boneOf(i, 2), 0, 0, 0)
      skinWeight.push(1, 0, 0, 0)
    }
  })
  const count = position.length / 3
  const from = v(),
    way = v(),
    p = v(),
    n = v(),
    moved = v()
  const bent = [relaxed, ...shapes].map((bends) => {
    const bones = skeleton(bends, bends === hanging)
    const at = new Float32Array(count * 3),
      facing = new Float32Array(count * 3)
    for (let k = 0; k < count; k++) {
      from.fromArray(position, k * 3)
      way.fromArray(normal, k * 3)
      p.set(0, 0, 0)
      n.set(0, 0, 0)
      for (let w = 0; w < 4; w++) {
        const share = skinWeight[k * 4 + w]
        if (!share) continue
        const bone = bones[skinIndex[k * 4 + w]]
        p.addScaledVector(moved.copy(from).applyMatrix4(bone), share)
        n.addScaledVector(moved.copy(way).transformDirection(bone), share)
      }
      // Turned to face forward. The end of the wrist stays short, inside the cuff.
      const z = -p.z * size[2]
      at.set([-p.x * size[0], p.y * size[1] + rise, z < -0.01 ? -0.01 + (z + 0.01) * 0.5 : z], k * 3)
      n.set(-n.x / size[0], n.y / size[1], -n.z / size[2]).normalize().toArray(facing, k * 3)
    }
    return { at, facing }
  })
  return (plain = { form, nails, count, index, bent })
}

const made = new Map()
/** One hand in somebody's own skin tone. Side 1 is the left hand, -1 the right. */
export function castHand(tone, side) {
  const key = tone + '/' + side
  if (made.has(key)) return made.get(key)
  const { form, nails, count, index, bent } = sculpted()
  const mirror = (list) => (side < 0 ? list.slice() : list.map((n, i) => (i % 3 ? n : -n)))
  const [rest, ...others] = bent.map(({ at, facing }) => ({ at: mirror(at), facing: mirror(facing) }))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(rest.at, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(rest.facing, 3))
  g.setIndex(side < 0 ? index : index.map((n, i, all) => (i % 3 ? all[i % 3 === 1 ? i + 1 : i - 1] : n)))
  const color = new Float32Array(count * 3)
  paint(color, form, tone)
  const nail = new THREE.Color(tone).lerp(new THREE.Color(0xffc9bb), 0.22)
  const thread = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    if (i >= nails) nail.toArray(color, i * 3)
    thread[i * 3 + 2] = i < nails ? 5 : 6
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  g.setAttribute('thread', new THREE.BufferAttribute(thread, 3))
  g.morphTargetsRelative = true
  for (const [name, part] of [['position', 'at'], ['normal', 'facing']])
    g.morphAttributes[name] = others.map((shape) => new THREE.BufferAttribute(shape[part].map((n, i) => n - rest[part][i]), 3))
  made.set(key, g)
  return g
}
