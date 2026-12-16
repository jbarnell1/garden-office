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
// A second tap on the far cabinet must not become a power press when
// the camera starts moving and all the touch targets overlap.
export const touchSize = 44
export function separated(spots) {
  if (spots.length !== parts.length) return false
  for (let i = 1; i < spots.length; i++) {
    const a = spots[i]
    for (let j = 0; j < i; j++) {
      const b = spots[j]
      if (Math.hypot(a.x - b.x, a.y - b.y) < touchSize) return false
    }
  }
  return true
}

export function recordSpots(stereo, camera, width, height) {
  if (!stereo || !width || !height) return []
  return parts.map((id) => ({ id, ...project(stereo.getObjectByName(id), camera, width, height) }))
}
