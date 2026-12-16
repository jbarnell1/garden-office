import { Box3, Raycaster, Vector2, Vector3 } from './three.js'
import { galleryEdge } from './architecture.js'
import { fittingSeat } from './zones.js'

// Give the smallest pieces a fingertip-sized halo. It only applies on
// their own cabinet or cushion, never through a worker, tree or desk.
function target(object, padding = 0) {
  // The nook may have moved to a new bay before the first draw.
  object.updateWorldMatrix(true, false)
  const box = new Box3().setFromObject(object)
  if (padding) box.expandByScalar(padding)
  return box
}

function inside(child, parent) {
  for (let node = child; node; node = node.parent) if (node === parent) return true
  return false
}

function visible(hit) {
  const material = hit.object.material
  if (
    material?.visible === false ||
    (material?.transparent && (material.opacity < 0.55 || !material.depthWrite))
  )
    return false
  for (let node = hit.object; node; node = node.parent) if (!node.visible) return false
  return true
}

// Coordinates in the wall's own plane, matching the framed relief and
// upstairs noticeboard. The glazing and wood share batches with the artwork.
function galleryPoint(point, plan, region) {
  const edge = galleryEdge(plan.width, plan.glass)
  const w = edge + 1.18 - 0.215
  const x = point.x - (edge - 1.18) / 2,
    y = point.y,
    z = point.z + plan.depth / 2
  if (z < 0.13 || z > 0.34) return false
  if (plan.floor === 1) return Math.abs(x) < (w - 0.02) / 2 && Math.abs(y - 1.635) < 0.73
  if (region === 'atlantic') return Math.hypot(x, y - 1.614) < Math.min(0.596, w * 0.328) + 0.05
  if (region === 'socal')
    return y > 0.806 && Math.hypot(x, Math.max(y - 1.551, 0)) < Math.min(0.756, w * 0.385) + 0.05
  return Math.abs(x) < w * 0.438 + 0.05 && Math.abs(y - 1.574) < 0.646
}

// Bounds avoid a full scene raycast on every pointer move. Resolve the
// nearest opaque surface before offering an action, even at low angles.
export function roomPicker({ plan, table, bar, nook, stereo, desks = [], actors = [] }) {
  const ray = new Raycaster()
  const point = new Vector2()
  const range = new Box3(
    new Vector3(-1.2, 0.75, -plan.depth / 2),
    new Vector3(1.2, 2.47, -plan.depth / 2 + 0.37),
  )
  const player = target(stereo, 0.065)
  const tabletop = target(table)
  const counter = target(bar)
  const cat = nook.cat && target(nook.cat, 0.069)
  // Include the curved reception apron and front shelves in the broad
  // pass. The actual triangle decides ownership, never the nearest seat.
  const stations = desks.map((desk) => target(desk, 0.35))
  // The cast can move to a neighbour's desk. Only the approximate bounds
  // move with them. The final hit uses their posed clothing and furniture.
  const person = new Box3()
  function nearPerson({ root }) {
    if (!root.visible) return false
    const { x, z } = root.position
    person.min.set(x - 1, 0, z - 1)
    person.max.set(x + 1, 2.4, z + 1)
    return ray.ray.intersectsBox(person)
  }
  return (root, structure, camera, width, height, x, y) => {
    if (!width || !height) return
    ray.setFromCamera(point.set((2 * x) / width - 1, 1 - (2 * y) / height), camera)
    const records = ray.ray.intersectsBox(player)
    const pet = cat && ray.ray.intersectsBox(cat)
    if (
      !records &&
      !pet &&
      !ray.ray.intersectsBox(range) &&
      !ray.ray.intersectsBox(tabletop) &&
      !ray.ray.intersectsBox(counter) &&
      !stations.some((box) => ray.ray.intersectsBox(box)) &&
      !actors.some(nearPerson)
    )
      return
    const hit = ray.intersectObject(root, true).find(visible)
    if (!hit) return
    // A monitor still belongs to its assigned seat when the owner is
    // across the room. A visitor in front of it takes priority.
    const seat = fittingSeat(hit) ?? desks.findIndex((desk) => inside(hit.object, desk))
    if (seat >= 0) return { index: seat }
    const index = actors.findIndex((actor) => inside(hit.object, actor.root))
    if (index >= 0) return actors[index].root.userData.departing ? undefined : { index }
    if (inside(hit.object, stereo)) return 'records'
    if (inside(hit.object, table)) return 'gather'
    if (inside(hit.object, bar)) return 'coffee'
    if (pet && inside(hit.object, nook.root)) return 'pet'
    if (!inside(hit.object, structure.root)) return
    if (galleryPoint(hit.point, plan, structure.region)) return plan.floor === 1 ? 'layout' : 'light'
    if (records && hit.point.y <= 0.9 && hit.point.z + plan.depth / 2 < 0.66) return 'records'
  }
}
