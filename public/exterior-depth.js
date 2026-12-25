// The panorama never writes depth. Layer 0 is the everyday scene, layer 1
// is reserved for inlet reflections. The lift needs only the near solids
// in its two offscreen captures, without rendering the distant skyline.
export const groundLayer = 2
export const veilLayer = 3

function renderLayer(renderer, scene, camera, layer) {
  const previous = camera.layers.mask
  camera.layers.set(layer)
  try {
    renderer.render(scene, camera)
  } finally {
    camera.layers.mask = previous
  }
}

export function seedGround(renderer, camera, exterior) {
  renderLayer(renderer, exterior.scene, camera, groundLayer)
  renderer.clear(true, false, false)
}

// Only the window-masked Studio uses an independent depth space. Keep
// the terrain, stairs and supports in the same depth buffer as the room.
export function renderLandscape(renderer, camera, exterior, hillside) {
  renderer.clear()
  renderer.render(exterior.scene, camera)
  if (!hillside) renderer.clearDepth()
}

export function renderVeil(renderer, camera, exterior) {
  if (exterior.scene.userData.veil) renderLayer(renderer, exterior.scene, camera, veilLayer)
}
import { Box3, Ray, Vector3 } from './three.js'


// A full triangle scan of the hill on each pointer move is expensive.
// These indexed batches are static except for their shared vertical
// offset, tree visibility and slight motion of the meadow grass.
const terrain = new WeakMap()
const point = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3()
const local = new Ray()
const stride = 3 * 128

function ranges(geometry) {
  const { index, attributes: { position } } = geometry
  const spans = []
  const bounds = new Box3()
  for (let i=0; i<index.count; i+=stride) {
    const box = new Box3()
    const end = Math.min(index.count, i + stride)
    for(let j=i;j<end;j++) box.expandByPoint(point.fromBufferAttribute(position, index.array[j]))
    bounds.union(box)
    spans.push({ box, from:i, end })
  }
  return { bounds, spans }
}

export function registerTerrain(scene, ...meshes) {
  terrain.set(scene,meshes.map(mesh=>({mesh,...ranges(mesh.geometry)})))
}

export function terrainBlocks(exterior, ray, distance) {
  const batches = terrain.get(exterior?.scene)
  if (!batches) return false
  const limit = (distance - .001) ** 2
  for(const {mesh,bounds,spans} of batches){
    if(!mesh.visible)continue
    local.copy(ray)
    local.origin.sub(mesh.position)
    if(!local.intersectsBox(bounds)) continue
    const { index, attributes:{position, canopy} }=mesh.geometry
    const ids=index.array
    for(const {box,from,end} of spans) {
      if(!local.intersectsBox(box))continue
      for(let i=from;i<end;i+=3){
        if(canopy && canopy.array[ids[i]] < 140) continue
        a.fromBufferAttribute(position,ids[i])
        b.fromBufferAttribute(position,ids[i+1])
        c.fromBufferAttribute(position,ids[i+2])
        if(local.intersectTriangle(a,b,c,false,point) && point.distanceToSquared(local.origin)<limit) return true
      }
    }
  }
  return false
}
