import * as T from './three.js'
import { atelierKit, turn } from './atelier-kit.js'

const birch = 0xe9b97e,
  maple = 0xb47848,
  blond = 0xffdfa3,
  shade = 0x8e573a
const sage = 0x84b3a7,
  moss = 0x517f76,
  sea = 0x37615c,
  flax = 0xffebc9

// Lift the broad turned base just above the fringe of the neighbouring
// rug. A darker recessed foot still sits directly on the floor.
function stand(add) {
  add(
    turn(
      [
        [0, 0, shade],
        [184, 0, shade],
        [193, 4, shade],
        [193, 24, maple],
        [277, 24, shade],
        [296, 28, maple],
        [305, 37, birch],
        [307, 44, blond],
        [305, 51, birch],
        [296, 59, birch],
        [284, 60, blond],
        [281, 60, maple],
        [276, 60, maple],
        [274, 60, birch],
        [150, 60, birch],
        [132, 62, maple],
        [123, 68, birch],
        [113, 79, blond],
        [108, 114, birch],
        [111, 123, maple],
        [111, 144, moss],
        [108, 149, sea],
        [90, 149, shade],
      ],
      48,
    ),
    null,
    0,
    0,
    0,
  )

  // Raise one edge of each winding to meet the start of the next.
  // The two collars conceal the ends of the continuous sisal helix.
  const turns = 23,
    pitch = 20,
    sides = 20
  const rope = []
  for (let i = 0; i < turns; i++) {
    const h = 121 + pitch * i
    rope.push([97, h, 0xae7849], [105, h + 5, 0xddaf72], [106, h + 11, 0xffda97], [104, h + 16, 0xe8b879])
  }
  rope.push([97, 121 + pitch * turns, 0xae7849])
  const sisal = turn(rope, sides)
  const p = sisal.attributes.position
  for (let i = 0; i < p.count; i++)
    p.setY(i, p.getY(i) + ((pitch / 1000) * Math.floor(i / rope.length)) / sides)
  add(sisal, null, 0, 0, 0)

  add(
    turn(
      [
        [90, 568, shade],
        [108, 568, sea],
        [111, 573, moss],
        [112, 592, moss],
        [109, 597, blond],
        [110, 612, birch],
        [120, 639, maple],
        [148, 658, birch],
        [206, 677, maple],
        [287, 688, maple],
        [310, 697, birch],
        [317, 707, blond],
        [319, 718, birch],
        [318, 725, maple],
        [311, 729, shade],
        [0, 729, shade],
      ],
      48,
    ),
    null,
    0,
    0,
    0,
  )
}

function cushion() {
  // The welt rounds down and away from the flat landing surface.
  // No rail or edge rises into Marmalade's jump.
  const profile = [
    [0, 723, sea],
    [297, 723, sea],
    [317, 731, moss],
    [332, 745, moss],
    [337, 761, sage],
    [337, 773, sage],
    [339, 775, flax],
    [340, 780, flax],
    [338, 784, flax],
    [336, 785, moss],
    [331, 801, sage],
    [321, 813, sage],
    [312, 818, 0xa4c8b3],
    [296, 818, sage],
    [293, 818, flax],
    [287, 818, flax],
    [284, 818, sage],
    [252, 818, 0x94beac],
    [0, 818, 0x7aa99e],
  ]
  const pad = turn(profile, 96)
  const { color } = pad.attributes
  const thread = new T.Color(moss)
  for (let i = 0; i < color.count; i++) {
    const k = i % profile.length
    const stitch = Math.floor(i / profile.length)
    if ((k === 14 || k === 15) && stitch % 3 === 0) color.setXYZ(i, thread.r, thread.g, thread.b)
  }
  return pad
}

// A little stuffed version of the fish woven into the supper mat.
function toy(add) {
  const x = 0.244,
    z = 0.058,
    y = 0.446,
    angle = 0.38
  add(new T.CylinderGeometry(0.004, 0.004, 0.221, 8), flax, x, 0.584, z)
  for (const [h, ink] of [
    [0.644, maple],
    [0.619, sage],
    [0.491, blond],
  ])
    add(new T.SphereGeometry(0.013, 10, 6), ink, x, h, z)
  const orange = 0xff9649,
    coral = 0xc55839
  const fish = (shape, ink) => add(shape.rotateY(angle), ink, x, y, z)
  const body = turn(
    [
      [0, -63, coral],
      [13, -56, orange],
      [20, -42, orange],
      [28, -34, flax],
      [34, -22, flax],
      [38, -18, orange],
      [43, 0, orange],
      [42, 12, orange],
      [40, 17, flax],
      [36, 28, flax],
      [33, 31, orange],
      [24, 45, orange],
      [11, 55, orange],
      [0, 58, coral],
    ],
    16,
  )
  fish(body.rotateZ(-Math.PI / 2).scale(1, 1, 0.63), null)
  for (const s of [-1, 1]) {
    fish(
      new T.SphereGeometry(1, 12, 7)
        .scale(0.03, 0.016, 0.012)
        .rotateZ(-s * 0.6)
        .translate(-0.073, s * 0.011, 0),
      coral,
    )
    fish(new T.SphereGeometry(0.006, 10, 6).translate(0.036, 0.007, s * 0.018), 0x4d382d)
  }
}

// A damped pendulum under the cushion. Only the toy moves, so the
// stitched top and the paws above it stay aligned on impact.
function toyMotion(mesh, start) {
  const g = mesh.geometry
  const p = g.attributes.position
  const left = p.clone()
  const right = p.clone()
  const angle = 0.2
  for (let i = start; i < p.count; i++) {
    if (p.getY(i) >= 0.694) continue
    const x = p.getX(i) - 0.244,
      y = p.getY(i) - 0.694
    for (const [target, a] of [
      [left, -angle],
      [right, angle],
    ]) {
      target.setXYZ(
        i,
        0.244 + Math.cos(a) * x - Math.sin(a) * y,
        0.694 + Math.sin(a) * x + Math.cos(a) * y,
        p.getZ(i),
      )
    }
  }
  g.morphAttributes.position = [left, right]
  mesh.updateMorphTargets()
}

export function swingFish(mesh, seconds, force = 1) {
  const swing =
    seconds > 0 && seconds < 3.25 ? force * Math.exp(-1.62 * seconds) * Math.sin(6.32 * seconds) : 0
  mesh.morphTargetInfluences[0] = Math.max(0, -swing)
  mesh.morphTargetInfluences[1] = Math.max(0, swing)
}

export function catTree() {
  const { add, bake } = atelierKit()
  stand(add)
  add(cushion(), null, 0, 0, 0)
  let count = 0
  toy((shape, ...args) => {
    count += shape.attributes.position.count
    add(shape, ...args)
  })
  const root = bake()
  toyMotion(root, root.geometry.attributes.position.count - count)
  root.name = 'Cat tree'
  return root
}
