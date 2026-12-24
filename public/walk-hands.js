import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { sculptHand } from './hand-form.js'
import { handRig } from './hand-rig.js'

// The visitor's own hands, drawn just in front of their eyes: one round a
// warm mug, or either one on the cat. The skin is sculpted during the first
// moments of a visit, a sliver of each frame at a time.
const mugRadius = 0.0425

function mug() {
  const k = atelierKit()
  const wall = [[0, -0.05], [0.034, -0.05], [0.0395, -0.046], [0.0415, -0.036], [mugRadius, 0], [0.0428, 0.045], [0.0418, 0.0495], [0.0398, 0.0485], [0.0388, 0.043], [0.0375, -0.038], [0.032, -0.0435], [0, -0.0445]]
  k.add(new T.LatheGeometry(new T.SplineCurve(wall.map(([x, y]) => new T.Vector2(x, y))).getPoints(70), 64), 0xf5e8d3, 0, 0, 0)
  k.add(new T.CylinderGeometry(0.0432, 0.0431, 0.011, 64, 1, true), 0x3f7a5e, 0, 0.029, 0)
  k.cord([[-0.04, 0.03, 0], [-0.061, 0.03, 0], [-0.074, 0.012, 0], [-0.07, -0.014, 0], [-0.054, -0.027, 0], [-0.039, -0.026, 0]], 0.0066, 0xf5e8d3)
  const cup = new T.Group()
  const drink = new T.Mesh(new T.CircleGeometry(0.0385, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x4a2a1c, roughness: 0.28 }))
  drink.name = 'drink'
  cup.add(k.bake(), drink)
  return cup
}

/** Put a hand against the side of an upright mug, fingers round the far side. */
export function gripMug(rig, { turn = 0.12, tilt = 0.2, high = -0.013 } = {}) {
  const out = new T.Vector3(Math.cos(turn), 0, Math.sin(turn))
  const up = new T.Vector3(0, 1, 0)
  const fingers = new T.Vector3(Math.sin(turn), 0, -Math.cos(turn)).multiplyScalar(Math.cos(tilt)).addScaledVector(up, Math.sin(tilt))
  const back = fingers.clone().negate()
  const y = out.clone()
  const x = y.clone().cross(back)
  rig.root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, back))
  // The middle of the palm rests on the glaze.
  const palm = new T.Vector3(0, -0.0165, -0.062).applyQuaternion(rig.root.quaternion)
  rig.root.position.copy(out).multiplyScalar(mugRadius).setY(high).sub(palm)
  const axis = new T.Vector3()
  // The thumb crosses the near side, opposite the fingers.
  rig.bend(4, 0, 0.1, -0.1)
  rig.wrap(axis, up, mugRadius)
  rig.wrap(axis, up, mugRadius, [4], 0.9)
}
/** A relaxed, open hand that follows a round back. */
export function strokePose(rig, press = 0) {
  const curls = [[0.2, 0.26, 0.16], [0.17, 0.24, 0.16], [0.2, 0.27, 0.18], [0.24, 0.32, 0.2]]
  curls.forEach((row, i) => row.forEach((v, j) => rig.bend(i, j, v + press * 0.12, j ? 0 : [0.05, 0, -0.03, -0.07][i])))
  rig.bend(4, 0, 0.02, 0.14)
  rig.bend(4, 1, 0.12)
  rig.bend(4, 2, 0.14)
}
export function walkHands(scene) {
  let root, right, left, cup, holding, work, form, tone
  const spot = new T.Vector3(), away = new T.Quaternion(), tilt = new T.Matrix4(), arm = new T.Vector3(), lift = new T.Vector3()
  function build() {
    root = new T.Group()
    root.name = 'Visitor hands'
    cup = mug()
    holding = new T.Group()
    right = [handRig(form, false), handRig(form, false)]
    left = handRig(form, true)
    gripMug(right[0])
    for (const rig of [right[1], left]) strokePose(rig)
    holding.add(cup, right[0].root)
    root.add(holding, right[1].root, left.root)
    root.traverse((o) => {
      o.castShadow = false
      o.frustumCulled = false
    })
    scene.add(root)
    tone = undefined
  }
  function sculpt(ms) {
    work ??= sculptHand()
    const until = performance.now() + ms
    while (!form && performance.now() < until) {
      const step = work.next()
      if (step.done) form = step.value
    }
    if (form && !root) build()
  }
  /** Follow the camera, after it has taken the visitor's eye. */
  return function hold(pose, camera, stride = 0) {
    if (!pose) {
      if (root) root.visible = false
      return
    }
    const busy = pose.cup > 0 || pose.reach > 0
    if (!root) sculpt(busy ? Infinity : 3)
    if (!root) return
    root.visible = busy
    if (!busy) return
    if (tone !== pose.tone) {
      tone = pose.tone
      for (const rig of [...right, left]) rig.tone(tone)
    }
    holding.visible = pose.cup > 0
    const swing = Math.sin(stride) * 0.005
    holding.position.set(0.15 - pose.sip * 0.135, -0.165 - (1 - pose.cup) * 0.3 + pose.sip * 0.075 + Math.abs(swing), -0.43 + pose.sip * 0.1).applyMatrix4(camera.matrixWorld)
    holding.quaternion.copy(camera.quaternion)
    tilt.makeRotationFromEuler(new T.Euler(0.12 + pose.sip * 0.62, 0, swing * 2 - 0.05))
    holding.quaternion.multiply(away.setFromRotationMatrix(tilt))
    const drink = cup.getObjectByName('drink')
    drink.visible = pose.full > 0.02
    drink.position.y = -0.036 + 0.074 * pose.full
    drink.rotation.x = -pose.sip * 0.3
    // Whichever hand is free does the petting.
    const free = pose.cup > 0 ? left : right[1]
    right[1].root.visible = left.root.visible = false
    if (!pose.reach || !pose.at) return
    free.root.visible = true
    strokePose(free, pose.press)
    // Lay the palm on the fur, with the arm coming from the shoulder.
    const side = free === left ? -1 : 1
    arm.set(side * 0.2, -0.36, 0.12).applyMatrix4(camera.matrixWorld)
    spot.set(pose.at.x, pose.at.y, pose.at.z)
    lift.copy(arm).lerp(spot, pose.reach)
    lift.y += Math.sin(pose.reach * Math.PI) * 0.05 + (1 - pose.press) * 0.035
    const back = arm.clone().sub(spot).setY(0.1 * arm.distanceTo(spot)).normalize()
    const over = new T.Vector3(0, 1, 0).cross(back).normalize()
    free.root.quaternion.setFromRotationMatrix(tilt.makeBasis(over, back.clone().cross(over), back))
    free.root.position.copy(lift).sub(new T.Vector3(0, -0.031, -0.09).applyQuaternion(free.root.quaternion))
  }
}
