import * as T from './three.js'
import { facadeKit } from './architecture.js'
import { headland, garden, inlet } from './campus-scene.js'
import { headquarters } from './headquarters-model.js'
import { exposePrint, printPixels } from './portrait-print.js'

// A keepsake of the building. Borrow the studio renderer for one frame,
// then release the geometry and keep just the print while visiting HQ.
export function hqPrint(renderer) {
  const size = 840
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 110)
  camera.position.set(10, 16, 28)
  camera.lookAt(0, 2.4, 0)
  const sun = new T.DirectionalLight(0xffe2bd, 2.15)
  sun.position.set(-13, 22, 12)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, far: 70 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00019
  sun.shadow.intensity = 0.62
  const water = inlet()
  water.material.uniforms.tide.value[0].set(0, 0)
  scene.add(water, sun, new T.HemisphereLight(0xfffaf2, 0xe0b7ad, 1.95))
  const land = new T.Group()
  scene.add(land)
  try {
    const kit = facadeKit('atlantic', 'Spring')
    headquarters(kit)
    garden(kit, 'atlantic', 2, false)
    kit.finish(land)
    kit.lighting(0.7)
    headland(land, 'atlantic', 2, false)
    printPixels(canvas, exposePrint(renderer, { scene, camera }, size), size)
    return canvas
  } finally {
    scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      o.geometry?.dispose()
      o.material?.dispose()
    })
    sun.shadow.dispose()
  }
}
