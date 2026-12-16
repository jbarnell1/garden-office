import * as T from './three.js'
import { records } from './score.js'

// Project real surfaces into the canvas. The close view uses DOM hit targets
// here so a sleeve can be tapped, focused or announced by a screen reader.
const parts = ['power', ...Object.keys(records), 'volume']
const box = new T.Box3()
const point = new T.Vector3()

function project(mesh, camera, width, height) {
  box.setFromObject(mesh)
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        point.set(x, y, z).project(camera)
        const u = (width * (1 + point.x)) / 2
        const v = (height * (1 - point.y)) / 2
        x0 = Math.min(x0, u)
        x1 = Math.max(x1, u)
        y0 = Math.min(y0, v)
        y1 = Math.max(y1, v)
      }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }
}
export function recordSpots(stereo, camera, width, height) {
  if (!stereo || !width || !height) return []
  return parts.map((id) => ({ id, ...project(stereo.getObjectByName(id), camera, width, height) }))
}
export function onStereo(stereo, camera, width, height, x, y) {
  if (!stereo || !width || !height) return false
  const r = project(stereo, camera, width, height)
  return Math.abs(x - r.x) <= Math.max(17, r.w / 2) && Math.abs(y - r.y) <= Math.max(14, r.h / 2)
}
