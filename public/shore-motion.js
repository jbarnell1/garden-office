import { waddle, gullFlight } from './shore-travel.js'
import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'

const { sin, cos, PI } = Math
const smooth = (t, a, b) => T.MathUtils.smoothstep(t, a, b)
const beat = (t, a, b, c, d) => smooth(t, a, b) * (1 - smooth(t, c, d))
const sides = [-1, 1]

// Tag the vertices while making each piece, before the atelier merges it.
// Both feet move independently of the breast. Blend only the lower leg
// between them, leaving each webbed foot rigid against the stone.
export function shoreRig(penguin) {
  const kit = atelierKit()
  const weights = [],
    indices = [],
    bones = []
  function bone(name, parent, x, y, z) {
    const joint = new T.Bone()
    joint.name = name
    joint.position.set(x, y, z)
    parent?.add(joint)
    bones.push(joint)
    return joint
  }
  const breast = bone('Breast', null, 0, 0.146, 0)
  const wings = sides.map((s) =>
    bone(
      'Wing ' + s,
      breast,
      s * (penguin ? 0.123 : 0.086),
      penguin ? 0.213 : 0.113,
      penguin ? 0.047 : 0.069,
    ),
  )
  const feet = sides.map((s) => bone('Foot ' + s, null, s * 0.06, 0, 0))
  let joint = breast
  function add(g, ...args) {
    kit.add(g, ...args)
    const p = g.attributes.position,
      idx = bones.indexOf(joint)
    for (let j = 0; j < p.count; j++) {
      const w = idx >= 3 ? 1 - smooth(p.getY(j), 0.038, 0.151) : 1
      indices.push(idx, 0, 0, 0)
      weights.push(w, 1 - w, 0, 0)
    }
  }
  function bake(head) {
    const { geometry, material } = kit.bake()
    geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    const model = new T.SkinnedMesh(geometry, material)
    model.castShadow = model.receiveShadow = true
    model.add(breast, ...feet)
    head.name = 'Head'
    breast.add(head)
    head.position.set(0, (penguin ? 0.438 : 0.355) - 0.146, penguin ? 0.062 : 0.139)
    model.updateMatrixWorld(true)
    model.bind(new T.Skeleton(bones))
    return model
  }
  function pose(head, i, time, model) {
    const s = i ? 1 : -1
    const t = (time + i * 8.29) % (penguin ? 22.3 : 19.1)
    const walk = penguin && t > 15.45 && t < 20.7 ? waddle(t, s) : null
    const flight = penguin ? null : gullFlight(t, s)
    if (flight) {
      model.position.set(0.75 * s + flight.x, 0.246 + flight.y, 0.7 + flight.z)
      model.rotation.set(0, -s * (i ? 0.83 : 0.621) + flight.yaw, flight.bank, 'YXZ')
    }
    const breath = sin(time * 2.18 + i * 2)
    const stretch = beat(t, 2.5, 3.6, 4.21, 5.46)
    const groom = beat(t, 11.3, 12.41, 14.07, 15.32)
    const peck = beat(t, 7.13, 7.96, 8.17, 9.08)
    const follow = beat(t, 15.5, 16.6, 17.34, 18.34)
    // Shift onto the supporting foot before lifting the near one, then
    // settle back. Only the free foot moves during the little toe tuck.
    const balance = beat(t, 6.41, 7.18, 8.85, 9.61)
    const lift = beat(t, 7.16, 7.63, 8.49, 8.91)
    breast.position.set(
      -s * 0.03 * balance,
      0.146 + 0.003 * breath + 0.011 * stretch - 0.011 * peck,
      0.009 * peck,
    )
    breast.rotation.set(
      0.024 * breath - 0.074 * stretch + 0.141 * peck,
      s * (0.126 * groom - 0.074 * follow),
      s * (0.068 * balance - 0.071 * groom),
    )
    if (walk) {
      breast.position.x += walk.x
      breast.position.y += walk.y
      breast.position.z += walk.z
      breast.rotation.z += walk.roll
      breast.rotation.x += walk.pitch
    } else if (flight) {
      breast.rotation.x += flight.pitch
      breast.position.y += flight.sink
    }
    for (let j = 0; j < 2; j++) {
      const side = sides[j],
        free = side === s
      feet[j].position.set(side * 0.06, free ? 0.031 * lift : 0, free ? 0.028 * lift : 0)
      feet[j].rotation.x = free ? -0.22 * lift : 0
      if (walk) {
        const [x, y, z, angle] = walk.feet[j]
        feet[j].position.set(side * 0.06 + x, y, z)
        feet[j].rotation.x = angle
      } else if (flight) {
        feet[j].position.y += 0.085 * flight.tuck
        feet[j].position.z -= 0.106 * flight.tuck
        feet[j].rotation.x += 0.78 * flight.tuck
      }
      const unfurl =
        (walk?.spread ?? 0) +
        stretch * (0.94 + 0.06 * side * sin(3 * t)) +
        (free ? 0.25 * groom : 0.093 * balance)
      wings[j].rotation.set(
        -0.143 * unfurl,
        (penguin ? -0.17 : -0.97) * side * unfurl - side * 1.47 * (flight?.spread ?? 0),
        (penguin ? 0.812 : 0.4) * side * unfurl + side * (flight?.stroke ?? 0),
        'ZYX',
      )
    }
    const a = 0.473 * time + 3.1 * i
    const nod = 0.119 * sin(10 * t) * groom
    head.rotation.set(
      -0.079 + 0.445 * peck + 0.36 * groom + nod - 0.19 * stretch + 0.056 * cos(a * 1.8),
      (1 - groom) * (0.428 * sin(a * 1.22) + s * 0.218) - s * 0.516 * follow + s * 1.475 * groom,
      0.081 * cos(a) + s * (0.22 * groom - 0.088 * balance),
    )
    if (walk) head.rotation.x += walk.nod
    if (flight) {
      head.rotation.z -= flight.bank
      head.rotation.y *= 1 - flight.spread
    }
    const blink = (time + 1.87 * i) % (4.36 + i * 0.45)
    head.morphTargetInfluences[0] = beat(blink, 1.05, 1.136, 1.153, 1.269)
  }
  return {
    add,
    bake,
    pose,
    wing(s) {
      joint = wings[s > 0 ? 1 : 0]
    },
    foot(s) {
      joint = feet[s > 0 ? 1 : 0]
    },
  }
}

// Collapse the eye surfaces towards their lid line. The cheek stripe and
// bill share the same mesh but remain unchanged.
export function birdFace() {
  const kit = atelierKit()
  const closed = []
  let eyes = false
  return {
    lids(on) {
      eyes = on
    },
    add(g, ...args) {
      kit.add(g, ...args)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i)
        closed.push(p.getX(i), eyes ? 0.041 + (y - 0.041) * 0.071 : y, p.getZ(i))
      }
    },
    bake() {
      const head = kit.bake()
      head.geometry.morphAttributes.position = [new T.Float32BufferAttribute(closed, 3)]
      head.updateMorphTargets()
      return head
    },
  }
}
