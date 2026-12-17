import * as T from './three.js'
import { createPerson } from './characters.js'
import { deskGreeting, pulse } from './gesture-beats.js'
import { deskActivity, seated, transitionGesture } from './live-motion.js'
import { faceOf, faces } from './wardrobe.js'

// The directory turns the stations slightly to reveal faces beside the
// monitors. Both the keys and seat remain in the character rig's metres.
function station({ x, y, z, span, seat }) {
  const scale = Math.min(1.18, (span - 0.33) / 2.15)
  const angle = -0.46 + 0.096 * Math.sin(seat * 4)
  return { x: x + 0.21 * scale, y: y + 0.302, z: z - 1.27, scale, angle }
}

// Batch all the furniture with the existing facade. Moving a hand,
// changing a status or zooming in never moves a workstation.
export function windowDesk(kit, bay) {
  const spot = station(bay)
  const { x, y, z, scale: s, angle } = spot
  const u = Math.sin(angle),
    v = Math.cos(angle)
  function part(color, a, b, c, width, height, depth, shape = 'box', roll = 0) {
    kit.part(
      shape,
      color,
      x + s * (v * a + u * c),
      y + b * s,
      z + s * (v * c - u * a),
      width * s,
      height * s,
      depth * s,
      0,
      angle,
      roll,
    )
  }
  const oak = 0xd39e68
  const linen = [0x72a597, 0xcb7960, 0x85a1bd, 0xc79756][bay.seat % 4]
  // Low upholstered swivel chair and contact shadow beneath it.
  part(0x946755, 0, 0.013, 0.33, 0.68, 0.011, 0.67, 'crown')
  part(0x785e50, 0, 0.21, 0, 0.086, 0.4, 0.086)
  part(linen, 0, 0.416, 0, 0.34, 0.065, 0.293, 'crown')
  part(linen, 0, 0.66, -0.232, 0.316, 0.3, 0.069, 'crown')
  part(0xffdeaa, 0, 0.71, 0.67, 1.68, 0.06, 0.74)
  part(oak, 0, 0.656, 0.67, 1.55, 0.078, 0.66)
  for (const side of [-1, 1])
    for (const c of [0.404, 0.93]) part(oak, side * 0.687, 0.33, c, 0.055, 0.66, 0.055, 'box', side * 0.12)
  part(linen, 0, 0.748, 0.5, 0.4, 0.018, 0.14)
  part(0xf4f4ec, -0.302, 0.76, 0.51, 0.036, 0.023, 0.052, 'crown')
  // A taped postcard and a pair of page markers on the display back.
  part(0xb0ada6, 0, 0.917, 0.9, 0.065, 0.341, 0.063)
  part(0xc4c1be, 0, 1.064, 0.843, 0.642, 0.366, 0.041)
  part(0xfffae5, -0.167, 1.092, 0.869, 0.166, 0.135, 0.012, 'box', 0.18)
  part(linen, -0.167, 1.105, 0.877, 0.134, 0.09, 0.009, 'box', 0.18)
  part(0xffd79a, 0.18, 1.169, 0.869, 0.095, 0.09, 0.016, 'box', -0.17)
  part(0xedad91, 0.254, 1.168, 0.875, 0.08, 0.09, 0.016, 'box', 0.09)
  const side = bay.seat % 2 ? 1 : -1
  part(0xd88e68, side * 0.568, 0.809, 0.76, 0.22, 0.165, 0.22, 'stem', Math.PI)
  for (let j = -1; j <= 1; j++)
    part(
      j ? 0x6c9a68 : 0x9bb966,
      side * 0.568 + j * 0.069,
      0.98 - 0.026 * Math.abs(j),
      0.769,
      0.064,
      0.127,
      0.072,
      'crown',
      -j * 0.79,
    )
  for (let j = 0; j < 3; j++)
    part(
      [linen, 0xffe5b5, 0xf9bd94][j],
      -side * 0.55 + j * 0.012,
      0.764 + j * 0.043,
      0.71,
      0.248,
      0.044,
      0.268,
    )
  return spot
}

function windowState(person, disconnected) {
  const type = deskActivity(person)
  return disconnected || type === 'end' || type === 'error' ? 'stale' : type
}

export function windowPose(person, slot, time, quiet, disconnected) {
  const state = windowState(person, disconnected)
  const still = quiet || state === 'stale'
  const clock = still ? 0 : time + 1.17 * slot
  const pose = seated([0, 0], state, clock, slot, false, still)
  if (pose.wave && !still) pose.wave = 1 - pulse(clock % 8, 2.5, 3.2, 7.2, 8)
  return { ...pose, time: clock, still }
}

// A separate set of skeletons stays in the directory. Reuse a seat's rig
// through outfit, weather and layout changes. Retire it when the seat goes.
export function windowActors(scene) {
  const workers = new Map()
  const cloth = new T.MeshLambertMaterial({ vertexColors: true })
  const matrix = new T.Matrix4()
  const frustum = new T.Frustum()
  const volume = new T.Sphere()
  function drop(seat, worker) {
    const { root } = worker.actor
    root.removeFromParent()
    root.traverse((part) => {
      part.geometry?.dispose()
      part.skeleton?.dispose()
    })
    workers.delete(seat)
  }
  function sync(windows, floors) {
    const keep = new Set()
    for (const { station, seat, level, index } of windows) {
      if (!station) continue
      keep.add(seat)
      const look = floors[level].plan.looks?.[index] ?? (seat - 1) % faces
      let worker = workers.get(seat)
      if (worker && worker.face !== faceOf(look)) {
        drop(seat, worker)
        worker = null
      }
      if (!worker) {
        const actor = createPerson(look, { miniature: true })
        actor.root.traverse((part) => {
          if (part.isMesh) part.material = cloth
          part.castShadow = part.receiveShadow = false
        })
        worker = { actor, face: faceOf(look) }
        workers.set(seat, worker)
        scene.add(actor.root)
      }
      worker.actor.wear(look)
      const { x, y, z, scale, angle } = station
      worker.actor.root.position.set(x, y, z)
      worker.actor.root.scale.setScalar(scale)
      Object.assign(worker, { level, index, angle, frame: null })
    }
    for (const [seat, worker] of workers) if (!keep.has(seat)) drop(seat, worker)
  }
  function draw(floors, camera, time, quiet, disconnected, focus) {
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const rate = workers.size > 16 ? 12 : 30
    for (const [seat, worker] of workers) {
      const { actor, level, index, angle } = worker
      const p = floors[level].people[index]
      const root = actor.root
      volume.center.copy(root.position).y += 0.92
      volume.radius = 1.37
      root.visible = frustum.intersectsSphere(volume)
      if (!root.visible) continue
      const state = windowState(p, disconnected)
      const frame = quiet || state === 'stale' ? -1 : Math.floor((time + seat * 0.007) * rate)
      const focused = p.id === focus && frame >= 0
      if (focused && (!worker.focused || worker.id !== p.id)) worker.arrival = time
      if (
        worker.id === p.id &&
        worker.state === state &&
        worker.frame === frame &&
        worker.focused === focused
      )
        continue
      Object.assign(worker, { id: p.id, frame, state, focused })
      const pose = windowPose(p, seat, time, quiet, disconnected)
      worker.motion = pose.still ? undefined : transitionGesture(worker.motion, p, pose, false, time)
      if (focused) pose.visitor = deskGreeting(pose, time - worker.arrival, 0.59, 0.26)
      root.rotation.y = angle + pose.yaw
      actor.pose(pose)
    }
  }
  return { sync, draw }
}
