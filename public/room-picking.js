import { nearPlace, terracePlaces } from './terrace-seat.js'
import { hasArcades, hasSashes } from './climate.js'
import { Box3, Raycaster, Vector2, Vector3 } from './three.js'
import { sofa } from './cat-sites.js'
import { galleryEdge } from './architecture.js'
import { lobbyBoard } from './blocking.js'
import { fittingSeat } from './zones.js'
import { terrainBlocks } from './exterior-depth.js'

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
  if (hasSashes(region)) return Math.hypot(x, y - 1.614) < Math.min(0.596, w * 0.328) + 0.05
  if (hasArcades(region))
    return y > 0.806 && Math.hypot(x, Math.max(y - 1.551, 0)) < Math.min(0.756, w * 0.385) + 0.05
  return Math.abs(x) < w * 0.438 + 0.05 && Math.abs(y - 1.574) < 0.646
}

// Bounds avoid a full scene raycast on every pointer move. Resolve the
// nearest opaque surface before offering an action, even at low angles.
export function roomPicker({
  plan,
  exhibit,
  table,
  bar,
  nook,
  stereo,
  desks = [],
  chairs = [],
  actors = [],
  lift,
  doors = [],
}) {
  const collection = exhibit && target(exhibit, 0.08)
  const telescope = exhibit && exhibit.getObjectByName('refractor')
  const ray = new Raycaster()
  const point = new Vector2()
  const range = new Box3(
    new Vector3(plan.floor ? -1.2 : lobbyBoard.x - 0.66, 0.75, -plan.depth / 2),
    new Vector3(1.2, 2.47, -plan.depth / 2 + 0.37),
  )
  const player = target(stereo, 0.065)
  const tabletop = target(table)
  const counter = target(bar)
  // Door panels slide in their own plane. Use a wide fast pass and test
  // their actual triangles only after the opaque scene has had first pick.
  const doorway = doors.map((door) => target(door, 1.27))
  const cab = new Box3()
  const cabSize = new Vector3(1.6, 5.1, 1.7)
  // The sleeper and the walking rig trade places. Anchor the cushion's
  // tap padding to the sofa, even if we refresh the room during a nap upstairs.
  const cat = nook.tree
    ? new Box3().setFromCenterAndSize(
        new Vector3(plan.nook[0] + sofa.x, sofa.y + 0.132, plan.nook[1] + sofa.z),
        new Vector3(0.66, 0.4, 0.5),
      )
    : nook.cat && target(nook.cat, 0.069)
  const tree = nook.tree && target(nook.tree)
  const dishes = nook.dishes && target(nook.dishes)
  const rug =
    nook.tree &&
    new Box3(
      new Vector3(plan.nook[0] - 1.38, 0, plan.nook[1] - 0.5),
      new Vector3(plan.nook[0] + 1.87, 1.95, plan.nook[1] + 1.58),
    )
  // Include the curved reception apron and front shelves in the broad
  // pass. The actual triangle decides ownership, never the nearest seat.
  const stations = [...desks.map((desk) => target(desk, 0.35)), ...chairs.map((chair) => target(chair, 0.2))]
  // The cast can move to a neighbour's desk. Only the approximate bounds
  // move with them. The final hit uses their posed clothing and furniture.
  const garden = new Box3()
  const hearth = new Box3().setFromCenterAndSize(
    new Vector3(-plan.width / 2 + 0.48, 0.83, -plan.depth / 2 + 1.225),
    new Vector3(0.64, 1.01, 1.25),
  )
  // The bookcase fills the same corner in every region. Cascadia's fireplace
  // is built into its lower half.
  const shelves = new Box3(),
    corner = new Vector3(),
    end = new Vector3()
  const library = (structure) =>
    shelves.set(
      corner.set(-plan.width / 2 - 0.02, structure.hearthPose ? 1.46 : 0.5, -plan.depth / 2 + 0.19),
      end.set(-plan.width / 2 + 0.44, 2.97, -plan.depth / 2 + 2.29),
    )
  let lastGarden, places
  const person = new Box3()
  function nearPerson({ root }) {
    if (!root.visible) return false
    const { x, z } = root.position
    person.min.set(x - 1, 0, z - 1)
    person.max.set(x + 1, 2.4, z + 1)
    return ray.ray.intersectsBox(person)
  }
  // Everything someone on foot can put a hand on, with the box around it.
  // Checking only these keeps a frame free of a search through the whole room.
  const handy = [
    [player, stereo],
    [tabletop, table],
    [counter, bar],
    ...(tree ? [[tree, nook.tree]] : []),
    ...(dishes ? [[dishes, nook.dishes]] : []),
    ...desks.map((desk, i) => [stations[i], desk]),
    ...chairs.map((chair, i) => [stations[desks.length + i], chair]),
  ]
  const spot = new Vector3()
  /** What the middle of the view rests on, no further away than an arm and a step. */
  function near(structure, camera, reach) {
    ray.far = reach
    ray.setFromCamera(point.set(0, 0), camera)
    const { origin } = ray.ray
    const along = (box) =>
      box.containsPoint(origin) ? 0 : ray.ray.intersectBox(box, spot) ? spot.distanceTo(origin) : Infinity
    let best = Infinity,
      found
    const offer = (distance, what) => {
      if (distance > reach || distance >= best) return
      best = distance
      found = what
    }
    // People move, so a person counts as the space they take up.
    actors.forEach(({ root }, index) => {
      if (!root.visible) return
      const { x, y, z } = root.position
      person.min.set(x - 0.26, y, z - 0.26)
      person.max.set(x + 0.26, y + 1.72, z + 0.26)
      offer(along(person), root.userData.departing ? undefined : { index })
    })
    const close = handy.filter(([box, object]) => object.visible && along(box) <= reach).map(([, object]) => object)
    const hit = close.length && ray.intersectObjects(close, true).find(visible)
    if (hit) offer(hit.distance, belongs(hit))
    // The cat curls up lower than a glance lands, so the cushion counts.
    if (cat && !nook.away?.()) offer(along(cat), 'pet')
    if (lift?.visible) offer(along(cab.setFromCenterAndSize(lift.position, cabSize)), 'lift')
    if (structure.hearthPose) offer(along(hearth), 'tend')
    if (!plan.headquarters) offer(along(library(structure)), 'library')
    // Pictures and boards are flat, so meet the wall itself.
    const wall = (-plan.depth / 2 + 0.24 - origin.z) / ray.ray.direction.z
    if (wall > 0 && wall <= reach) offer(wall, onWall(ray.ray.at(wall, spot), structure.region))
    return found
  }
  // Furniture that answers for itself, wherever the look came from.
  function belongs(hit) {
    const seat = fittingSeat(hit) ?? desks.findIndex((desk) => inside(hit.object, desk))
    if (seat >= 0) return { index: seat }
    const chair = chairs.findIndex((item) => inside(hit.object, item))
    if (chair >= 0) return { index: chair }
    if (inside(hit.object, stereo)) return 'records'
    if (inside(hit.object, table)) return 'gather'
    if (inside(hit.object, bar)) return 'coffee'
    if (tree && inside(hit.object, nook.tree)) return 'marmalade'
    if (dishes && inside(hit.object, nook.dishes))
      return hit.point.x < plan.nook[0] + nook.dishes.position.x ? 'water' : 'food'
  }
  function onWall(at, region) {
    if (
      !plan.floor &&
      Math.abs(at.x - lobbyBoard.x) <= lobbyBoard.w / 2 + 0.032 &&
      Math.abs(at.y - lobbyBoard.y) <= lobbyBoard.h / 2 + 0.054 &&
      at.z + plan.depth / 2 > 0.13 &&
      at.z + plan.depth / 2 < 0.34
    )
      return 'board'
    if (galleryPoint(at, plan, region)) return plan.floor === 1 ? 'board' : 'light'
  }
  function pick(root, structure, camera, width, height, x, y, exterior, reach = Infinity) {
    if (!width || !height) return
    ray.far = reach
    ray.setFromCamera(point.set((2 * x) / width - 1, 1 - (2 * y) / height), camera)
    if (structure.garden && structure.garden !== lastGarden) {
      lastGarden = structure.garden
      places = undefined
      garden.setFromObject(lastGarden).expandByScalar(0.12)
    }
    const records = ray.ray.intersectsBox(player)
    const pet = cat && ray.ray.intersectsBox(cat)
    const dock = lift?.visible && ray.ray.intersectsBox(cab.setFromCenterAndSize(lift.position, cabSize))
    const sliding = doorway.some((box) => ray.ray.intersectsBox(box))
    if (
      !(collection && ray.ray.intersectsBox(collection)) &&
      !ray.ray.intersectsBox(garden) &&
      !(structure.hearthPose && ray.ray.intersectsBox(hearth)) &&
      !(!plan.headquarters && ray.ray.intersectsBox(library(structure))) &&
      !records &&
      !pet &&
      !dock &&
      !sliding &&
      !(rug && ray.ray.intersectsBox(rug)) &&
      !ray.ray.intersectsBox(range) &&
      !ray.ray.intersectsBox(tabletop) &&
      !ray.ray.intersectsBox(counter) &&
      !stations.some((box) => ray.ray.intersectsBox(box)) &&
      !actors.some(nearPerson)
    )
      return
    const hits = dock ? ray.intersectObjects([root, lift], true) : ray.intersectObject(root, true)
    const hit = hits.find(visible)
    function door() {
      if (!sliding && !dock) return
      for (const pane of hits) {
        if (hit && pane.distance > hit.distance) break
        const material = pane.object.material
        if (!material?.visible || material.opacity < 0.06) continue
        // The study's own doors only stand in for a lift that isn't here.
        if (!inside(pane.object, lift) && (lift?.visible || !doors.some((item) => inside(pane.object, item)))) continue
        let node = pane.object
        while (node?.visible) node = node.parent
        if (!node && !terrainBlocks(exterior, ray.ray, pane.distance)) return 'lift'
      }
    }
    if (!hit) return door()
    if (terrainBlocks(exterior, ray.ray, hit.distance)) return door()
    // A monitor still belongs to its assigned seat when the owner is
    // across the room. A visitor in front of it takes priority.
    const index = actors.findIndex((actor) => inside(hit.object, actor.root))
    if (index >= 0) return actors[index].root.userData.departing ? undefined : { index }
    // An empty chair speaks for its desk.
    const own = belongs(hit)
    if (own?.index !== undefined) return own
    if (telescope && inside(hit.object, telescope)) return 'telescope'
    if (exhibit && inside(hit.object, exhibit)) return 'exhibit'
    if (inside(hit.object, lift)) return 'lift'
    if (structure.garden && inside(hit.object, structure.garden)) {
      if (!plan.headquarters && !(plan.storey ?? plan.floor)) {
        const p = structure.garden.worldToLocal(hit.point.clone())
        if (structure.region === 'cascadia' && Math.hypot(p.x, p.z - 0.14) < 0.55) return 'bowl'
        // The transparent water never claims hits through a bridge or boat.
        // Only the exposed pond bed and submerged fish have this height.
        if (
          ['kyoto', 'venice', 'cape'].includes(structure.region) &&
          p.y > 0 &&
          p.y < 0.16 &&
          Math.abs(p.z) < 0.81 &&
          Math.abs(p.x) < 1.51
        )
          return 'pond'
      }
      places ??= terracePlaces(plan, structure.region)
      return nearPlace(places, hit.point.x, hit.point.z) ? 'seat' : 'garden'
    }
    if (inside(hit.object, nook.cat)) return 'pet'
    if (own) return own
    if (pet && inside(hit.object, nook.root) && !nook.away?.()) return 'pet'
    if (tree && inside(hit.object, nook.root) && hit.point.y > 0.2) return 'windowSeat'
    if (!inside(hit.object, structure.root)) return door()
    if (structure.hearthPose && hearth.containsPoint(hit.point)) return 'tend'
    if (!plan.headquarters && library(structure).containsPoint(hit.point)) return 'library'
    const hung = onWall(hit.point, structure.region)
    if (hung) return hung
    if (records && hit.point.y <= 0.9 && hit.point.z + plan.depth / 2 < 0.66) return 'records'
    return door()
  }
  return Object.assign(pick, { near })
}
