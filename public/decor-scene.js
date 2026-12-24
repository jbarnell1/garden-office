import * as T from './three.js'
import { groundHeight } from './levels.js'
import { galleryEdge } from './architecture.js'
import { decorChoices } from './decor.js'
import { meetingRug } from './decor-textiles.js'
import { galleryObject, pictureStand, planterObject } from './decor-objects.js'

// World coordinates are derived exclusively from the active floor plan.
// Each point sits on an existing surface. Pins and camera targets follow
// the same origin as the actual decoration when the footprint changes.
function surfaces(plan) {
  const d = plan.depth / 2
  const [bedX, bedZ] = plan.frontage?.bed ?? [.24, d-.29]
  return {
    gallery: new T.Vector3(galleryEdge(plan.width, plan.glass) - 0.49, 0.519, -d + 0.295),
    planter: new T.Vector3(bedX, 0.27 + groundHeight(plan, bedX, bedZ), bedZ),
    rug: new T.Vector3(plan.table[0], 0.005 + groundHeight(plan, ...plan.table), plan.table[1]),
    nook: new T.Vector3(plan.nook[0], 0, plan.nook[1]),
  }
}

const views = {
  picture: { az: 0.22, el: 0.27, height: 0.191, halfWidth: 0.415, halfHeight: 0.323 },
  gallery: { az: 0.195, el: 0.447, height: 0.246, halfWidth: 0.847, halfHeight: 0.594 },
  planter: { az: 0.377, el: 0.366, height: 0.24, halfWidth: 1.289, halfHeight: 0.755 },
  rug: { az: 0.29, el: 1.195, height: 0.115, halfWidth: 1.86, halfHeight: 1.59 },
  nook: { az: 0.79, el: 0.704, height: 0.645, halfWidth: 1.624, halfHeight: 1.154 },
}
export function decorView(plan, id) {
  if (!plan || !Object.hasOwn(views, id)) return
  const spec = views[id]
  const at = surfaces(plan)[id === 'picture' ? 'gallery' : id]
  at.y += spec.height
  return { ...spec, at }
}

export function decorSpots(plan, camera, width, height) {
  if (!plan || !width || !height) return []
  const locations = surfaces(plan)
  // The tabletop would hide a marker at the geometrical centre.
  locations.rug.z += 1.032
  locations.gallery.y += 0.24
  locations.planter.y += 0.39
  locations.nook.y += 0.66
  return Object.keys(decorChoices).map((id) => {
    const v = locations[id].project(camera)
    return { id, left: ((1 + v.x) * width) / 2, top: ((1 - v.y) * height) / 2 }
  })
}

// Each studio lazily bakes its finite set of patterns. Templates stay on
// the CPU. The floor and its lift landing own independently disposable
// geometry and material, even when they show exactly the same pieces.
export function decorateRooms(prepare, dispose) {
  const templates = new Map()
  function copy(slot, make, kind, version) {
    const key = [slot, kind, version].join('/')
    if (!templates.has(key)) templates.set(key, make(kind, version))
    const mesh = templates.get(key).clone()
    mesh.traverse((part) => {
      part.geometry = part.geometry.clone()
      part.material = part.material.clone()
    })
    return mesh
  }
  return (plan, room, nook) => roomDecor(plan, room, nook, prepare, dispose, copy)
}

// Only the selected prop changes. Never rebuild desks, the garden, the
// room's shell or a passenger already bound to a prepared lift landing.
function roomDecor(plan, room, nook, prepare, dispose, copy) {
  const slots = surfaces(plan)
  const current = {}
  let previous, style, lamp, picture
  function swap(id, mesh) {
    const old = current[id]
    if (old) {
      old.removeFromParent()
      dispose(old)
    }
    current[id] = mesh
    if (!mesh) return
    mesh.name = 'Decor ' + id
    mesh.position.copy(slots[id])
    // A shorter bed on a narrow floor keeps its ornaments inside the rim.
    if (id === 'planter') mesh.scale.x = (plan.frontage?.bedLength ?? 1.92) / 1.92
    prepare(mesh)
    room.add(mesh)
  }
  return {
    apply(next, region, image) {
      const finish = !next.gallery || next.gallery === 'model' ? region : undefined
      if (
        image !== picture ||
        (!image && (!previous || previous.gallery !== next.gallery || finish !== style))
      ) {
        swap('gallery', image ? pictureStand(image) : copy('gallery', galleryObject, next.gallery, finish))
        picture = image
      }
      if (!previous || previous.rug !== next.rug)
        swap('rug', copy('rug', meetingRug, next.rug, !next.rug && !!plan.floor))
      if (previous?.planter !== next.planter) {
        swap('planter', next.planter && copy('planter', planterObject, next.planter))
        lamp = current.planter?.getObjectByName('Planter lights')?.material
      }
      if (previous?.nook !== next.nook) nook.cover(next.nook)
      style = finish
      previous = next
    },
    lighting(intensity) {
      if (lamp) lamp.emissiveIntensity = T.MathUtils.clamp(intensity, 0, 1) * 1.34
    },
  }
}
