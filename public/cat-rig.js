import * as T from './three.js'
import { tabbyHead, tailPath } from './marmalade.js'
import { catSkin, orient } from './cat-skin.js'
import { mix, smooth, turn } from './blocking.js'
import { pulse } from './gesture-beats.js'
import { catFur } from './cat-fur.js'
import { officeCat } from './contracts-cat.js'

const { sin, cos, PI, atan2, hypot } = Math
const v = (...args) => new T.Vector3(...args)
const direction = v(),
  pole = v()

// The foreleg folds toward the ribs. Behind it the stifle folds forwards
// and the hock projects back. Solve in the sagittal plane of each paw.
function hinge(a, b, fore, yaw, out) {
  const length = Math.max(0.0001, direction.subVectors(b, a).length())
  direction.normalize()
  pole.set(sin(yaw), 0, cos(yaw))
  pole.addScaledVector(direction, -pole.dot(direction)).normalize()
  const bone = fore ? 0.115 : 0.121
  const slack = bone * 2 - length
  const reach = slack < 0.021 ? 2 * bone - 0.021 * Math.exp(slack / 0.021 - 1) : length
  const fold = Math.sqrt(Math.max(0.00012, bone * bone - 0.25 * reach * reach))
  out.lerpVectors(a, b, fore ? 0.48 : 0.51).addScaledVector(pole, fore ? -fold : fold)
}

function poseLeg({ leg, front, side }, foot, f) {
  const { rise, stretch } = f
  const base = leg[0].position,
    joint = leg[3].position,
    ankle = leg[6].position,
    pad = leg[8].position
  const yaw = turn(0, foot.yaw - f.yaw, 0.52)
  const dx = foot.x - f.x,
    dz = foot.z - f.z
  const x = dx * cos(f.yaw) - dz * sin(f.yaw)
  const z = dz * cos(f.yaw) + dx * sin(f.yaw)
  const h = foot.y - f.y
  const flex = foot.flex ?? 0
  const sweep = front ? 0.018 - 0.032 * flex : 0.042 + 0.014 * flex
  pad.set(x, h + 0.032, z)
  ankle.set(x - sweep * sin(yaw), h + (front ? 0.082 : 0.116), z - sweep * cos(yaw))
  // Sliding shoulder blades add reach. Shift the hip a little as the
  // opposite paw recovers, keeping the trunk over the supporting feet.
  // Rock back over planted pads during a play bow. Follow the matching
  // shift of the spine so elbows unfold as weight goes onto the haunches.
  const baseZ = (front ? 0.129 : -0.139) - 0.057 * stretch
  const height = (front ? 0.294 + f.chest : 0.303 + f.hip) - sin(f.pitch) * baseZ
  const swing = (z - baseZ) * (front ? 0.39 : 0.19)
  const shift = front ? f.sway : f.roll
  base.set(
    side * (front ? 0.03 : 0.033) + 0.008 * shift + 0.012 * f.bend,
    height + side * 0.009 * shift + (front ? 0.016 : 0.009) * flex,
    baseZ + swing,
  )
  hinge(base, ankle, front, yaw, joint)
  for (const at of [0, 3]) {
    const one = leg[at + 1].position,
      two = leg[at + 2].position
    one.lerpVectors(leg[at].position, leg[at + 3].position, 1 / 3)
    two.lerpVectors(leg[at].position, leg[at + 3].position, 2 / 3)
  }
  // Round the thigh into the calf, keeping the hock above the pad even
  // when the heel comes forward underneath the belly.
  joint.lerp(direction.lerpVectors(leg[2].position, leg[4].position, 0.5), 0.72)
  leg[7].position.lerpVectors(ankle, pad, 0.58)
  leg[7].position.y -= 0.009
  ankle.lerp(direction.lerpVectors(leg[5].position, leg[7].position, 0.5), 0.51)
  const toe = (front ? 0.66 : 0.37) * flex
  for (const i of [9, 10]) {
    const length = (i - 8) * 0.026
    leg[i].position.set(
      x + length * sin(yaw) * cos(toe),
      h + 0.031 - length * sin(toe),
      z + length * cos(yaw) * cos(toe),
    )
  }
  if (rise < 1)
    for (const [i, { position: p }] of leg.entries()) {
      const u = i / 10
      if (front) {
        // Paws point across the body under the chin in the curled pose.
        direction.set(-0.014 + 0.193 * u, 0.031 + 0.112 * (1 - smooth(u, 0, 0.69)), 0.142 - side * 0.048)
      } else direction.set(side * 0.061, 0.088 - 0.045 * u, -0.109 + 0.055 * u)
      p.lerpVectors(direction, p, smooth(rise, 0, front ? 0.97 : 0.8))
    }
  for (const bone of leg) {
    const k = front ? 0.97 + 0.03 * rise : 0.09 + 0.91 * smooth(rise, 0, 0.8)
    bone.scale.set(k, k, 1)
  }
  orient(leg, front ? turn(PI / 2, yaw, smooth(rise, 0, 0.97)) : yaw)
}

function poseBody(spine, f) {
  const { rise: r, pitch, hip, chest, bob, roll, sway, time } = f
  for (const [i, bone] of spine.entries()) {
    const u = i / (spine.length - 1),
      z = (u - 0.5) * 0.456
    const shoulder = smooth(u, 0.29, 0.8)
    const arch = sin(u * PI)
    const shift = mix(roll, sway, shoulder)
    const y = 0.283 + mix(hip, chest, shoulder) + arch * (0.01 + 0.019 * f.stretch)
    bone.position.set(
      r * (0.011 * shift + 0.034 * f.bend * (1 - arch)),
      mix(0.094, y + 0.007 * bob * (1 - 2 * shoulder) - z * sin(pitch), r),
      z * mix(1, 1.04 * cos(pitch), r) - 0.057 * f.stretch * r,
    )
    bone.rotation.set(pitch * r, r * (0.29 * f.bend * (2 * u - 1) + 0.05 * (sway - roll)), 0.065 * shift * r)
    const breath = 0.016 * arch * sin(time * 2.37)
    bone.scale.set(1 + r * breath, 1 + r * breath, 1)
  }
}

function tailMotion(links) {
  const curve = tailPath()
  const curl = links.map((_, i) => {
    const p = curve.getPointAt(i / (links.length - 1))
    return v(p.z, p.y, -p.x)
  })
  const segments = curl.slice(1).map((p, i) => {
    const d = p.clone().sub(curl[i])
    return { yaw: atan2(d.x, d.z), lift: atan2(d.y, hypot(d.x, d.z)), length: d.length() }
  })
  return (f, hip) => {
    const { rise: r, time } = f
    const first = links[0].position
    first
      .copy(hip)
      .add(direction.set(0, 0.048, 0.016))
      .lerp(curl[0], 1 - r)
    for (const [i, bone] of links.entries()) {
      const u = i / (links.length - 1)
      const { yaw, lift, length } = segments[Math.min(i, segments.length - 1)]
      const open = smooth(r + 0.12 * sin(PI * r) * (1 - 2 * u), 0, 1)
      const wave = sin(time * 2.43 - 3.6 * u)
      // Start at the sacrum, carry a curve down the tail and counterbalance
      // the body in flight. The pale tip folds forward as the cat slows.
      // Unwind the entire curl in the same direction, including the tip
      // that turns through more than half a rotation.
      const az = mix(yaw, PI + 0.41 * wave + 0.11 * f.roll - 0.72 * f.bend, open)
      const elevation = mix(lift, 0.49 + 1.97 * u ** 1.4 - 0.91 * f.air - 0.57 * f.dip + 0.21 * wave, open)
      bone.rotation.set(-elevation, az, 0, 'YXZ')
      if (i + 1 < links.length)
        links[i + 1].position.set(0, 0, length).applyQuaternion(bone.quaternion).add(bone.position)
    }
  }
}

// A shallow pink scoop, tucked behind the bib except at the water dish.
// Its tip reaches the water at the lowest part of each dip.
function tongue() {
  const profile = [
    [0, 0],
    [0.007, 0.004],
    [0.009, 0.019],
    [0.007, 0.028],
    [0, 0.032],
  ]
  const g = new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    14,
  )
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const d = p.getY(i)
    p.setXYZ(i, p.getX(i), p.getZ(i) * 0.41 + 0.004 * (d / 0.032) ** 3, d)
  }
  g.computeVertexNormals()
  const tip = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xe78b81, side: T.DoubleSide }))
  tip.position.set(0, -0.041, 0.098)
  return tip
}

export function walkingCat(coat) {
  const root = new T.Group()
  root.name = officeCat(coat.userData.catId).name + ' · out and about'
  const { mesh, spine, neck, paws, tail } = catSkin(coat)
  const head = tabbyHead(catFur(coat.userData.catId))
  head.root.name = 'Cat gaze'
  const swing = tailMotion(tail)
  const tip = tongue()
  head.root.add(tip)
  root.add(mesh, head.root)
  const chin = v()
  const pose = (f, stroke = 0) => {
    const { x, y, z, yaw, rise, awake, air, stretch, sway, dip, lap, time: t } = f
    root.position.set(x, y, z)
    root.rotation.y = yaw
    mesh.morphTargetInfluences[0] = smooth(rise, 0.07, 0.84)
    poseBody(spine, f)
    for (let i = 0; i < paws.length; i++) poseLeg(paws[i], f.paws[i], f)
    swing(f, spine[1].position)
    const notice = awake * (1 - rise)
    // Lead the route with the nose. Pause between sips to glance toward the
    // window before the body starts backing away from the bowl.
    const watch = f.watch ?? pulse(t, 12.96, 13.68, 13.93, 14.54)
    const listen = f.watch === undefined ? pulse(t, 12.97, 13.22, 13.49, 13.94) : watch
    const sight = f.sight ?? 0
    const look = 0.058 * sin(t * 2) + 0.025 * sway + 0.47 * f.bend - 0.34 * watch
    chin.set(
      0.009 * sway + 0.044 * f.bend,
      mix(
        0.36 + f.chest - 0.229 * sin(f.pitch) - 0.033 * stretch - 0.002 * f.bob + 0.013 * watch,
        (f.food ? 0.185 : 0.2) - 0.012 * lap,
        dip,
      ),
      0.254 + 0.022 * air - 0.024 * stretch + 0.026 * dip,
    )
    head.root.position.set(0.065, 0.134 + 0.081 * notice, 0.137).lerp(chin, rise)
    tip.visible = !f.food && lap > 0.18
    tip.scale.z = smooth(lap, 0.18, 1)
    const blink = pulse(t, 5.6, 5.71, 5.74, 5.91) + pulse(t, 11.43, 11.55, 11.62, 11.82)
    head.pose({
      yaw: mix(PI / 2 + 0.15, look * (1 - dip), smooth(awake * 0.31 + 0.69 * rise, 0, 1)),
      pitch: mix(
        0.05 - 0.2 * notice,
        0.062 +
          0.22 * f.pitch +
          0.39 * sight +
          0.82 * dip +
          0.065 * lap -
          (f.watch !== undefined ? 0.69 : 0.21) * watch,
        rise,
      ),
      roll: -0.075 * (1 - rise) + 0.033 * f.roll + 0.17 * stroke + 0.105 * watch,
      open: awake * (1 - blink) * (1 - 0.56 * dip) * (1 - stroke),
      leftEar: 0.042 * sin(4 * t) * awake + 0.29 * stroke + 0.23 * listen,
      rightEar: -0.04 * sin(t * 3.4) * awake - 0.13 * watch,
    })
    // Swivel the leading ear into a turn and fold both back in flight.
    head.left.rotation.y = -0.37 + 0.31 * Math.min(0, f.bend) - 0.26 * air
    head.right.rotation.y = 0.37 + 0.31 * Math.max(0, f.bend) + 0.26 * air
    for (const [i, bone] of neck.entries()) {
      bone.position.lerpVectors(spine[6].position, head.root.position, i / 3)
      bone.scale.setScalar(rise)
    }
    orient(neck)
  }
  return { root, pose }
}
