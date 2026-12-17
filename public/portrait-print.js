import * as T from './three.js'
import { createPerson } from './characters.js'
import { faces, swatches } from './wardrobe.js'
import { portraitBackdrop, portraitRegions } from './portrait-backdrop.js'
import { portraitProps, latte } from './portrait-props.js'
import { officeCat } from './contracts-cat.js'

const poses = {
  wave: { x: 0.094, yaw: 0.328, tilt: 0.048, gesture: { wave: 1, look: -0.51, incline: -0.05 } },
  coffee: {
    x: -0.079,
    yaw: -0.038,
    tilt: 0.093,
    gesture: { look: -0.58, incline: -0.05, coffee: 1, brew: { lift: 1, sip: 0.21, x: 0, z: 0, yaw: 0 } },
  },
  cat: { x: -0.115, yaw: 0.391, tilt: -0.102, gesture: { look: -0.19, incline: 0.126 } },
}
export const portraitPoses = Object.freeze(Object.keys(poses))

export function printOptions(look, { region = 'cascadia', pose = 'wave', size = 1200, cat } = {}) {
  if (!Number.isInteger(look) || look < 0 || look >= faces * swatches.length)
    throw new RangeError('Unknown outfit')
  if (!portraitRegions.includes(region) || !portraitPoses.includes(pose))
    throw new RangeError('Unknown portrait')
  if (!Number.isInteger(size) || size < 320 || size > 1600) throw new RangeError('Invalid portrait size')
  return { look, region, pose, size, ...(pose === 'cat' && cat && { cat: officeCat(cat).id }) }
}

// This miniature set has no reference to the active floor, actor, camera,
// weather or session. Its materials can all be released together.
export function printSet({ look, region, pose, cat }) {
  const scene = new T.Scene()
  const actor = createPerson(look)
  const { x, yaw, tilt, gesture } = poses[pose]
  actor.pose({ still: true, time: 0.14, ...gesture })
  actor.root.position.x = x
  actor.root.rotation.y = yaw
  actor.root.getObjectByName('Head').rotation.z += tilt
  // Character rigs normally share the office cloth material. Give this
  // standalone figure its own finish so disposal can never reach the cast.
  const fabric = actor.root.getObjectByName('Face').material.clone()
  actor.root.traverse((o) => {
    if (o.isMesh) o.material = fabric
  })
  scene.add(actor.root, portraitProps(region, pose, cat))
  if (pose === 'coffee') {
    const cup = actor.root.getObjectByName('Coffee')
    cup.rotation.x = 0.125
    scene.add(latte(cup))
  }
  const camera = new T.OrthographicCamera(-0.516, 0.516, 0.516, -0.516, 0.1, 8)
  camera.position.set(0, 2.12, 4)
  camera.lookAt(0, 1.46, 0)
  scene.add(camera)
  const key = new T.DirectionalLight(0xffe4c7, 2.54)
  key.position.set(-2.73, 3.54, 3.1)
  key.target.position.set(0, 1.427, 0)
  key.castShadow = true
  key.shadow.mapSize.set(512, 512)
  Object.assign(key.shadow.camera, { left: -0.8, right: 0.8, top: 0.82, bottom: -0.82, near: 0.2, far: 6 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = 0.003
  key.shadow.bias = -0.00024
  const rim = new T.DirectionalLight(0xffd195, 3.49)
  rim.position.set(2.85, 2.26, -2.31)
  const bounce = new T.DirectionalLight(0xc9eaff, 0.87)
  bounce.position.set(1.86, 0.15, 2.32)
  scene.add(new T.HemisphereLight(0xfffafa, 0xffdcc4, 1.24), key, key.target, rim, bounce)
  return {
    scene,
    camera,
    dispose() {
      const materials = new Set()
      scene.traverse((o) => {
        o.skeleton?.dispose()
        o.geometry?.dispose()
        if (o.material) materials.add(o.material)
      })
      for (const material of materials) {
        material.map?.dispose()
        material.dispose()
      }
      key.shadow.dispose()
    },
  }
}

// Hold the existing WebGL context only for the synchronous render and
// readback. No browser paint or promise callback can see a half-swapped target.
export function exposePrint(renderer, set, size) {
  const previous = renderer.getRenderTarget()
  const face = renderer.getActiveCubeFace(),
    level = renderer.getActiveMipmapLevel()
  const { autoUpdate, needsUpdate } = renderer.shadowMap
  const pixels = new Uint8Array(size * size * 4)
  const target = new T.WebGLRenderTarget(size, size, {
    samples: Math.min(renderer.capabilities.maxSamples, 4),
    colorSpace: T.SRGBColorSpace,
  })
  try {
    renderer.shadowMap.autoUpdate = true
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(set.scene, set.camera)
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels)
    if (renderer.getContext().isContextLost()) throw new Error('Portrait interrupted')
    // The print fills the frame. A transparent readback indicates a failed
    // framebuffer transfer, even on a driver that did not throw.
    if (!pixels[3]) throw new Error('Portrait unavailable')
    return pixels
  } finally {
    renderer.shadowMap.autoUpdate = autoUpdate
    renderer.shadowMap.needsUpdate = needsUpdate
    renderer.setRenderTarget(previous, face, level)
    target.dispose()
  }
}

// Use the browser's PNG encoder. Keep only image chunks, excluding any
// auxiliary metadata that a particular platform might attach.
export async function imageOnly(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const source = new DataView(bytes.buffer)
  const chunks = [bytes.subarray(0, 8)]
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const end = offset + 12 + source.getUint32(offset)
    if (end > bytes.length) break
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    if (['IHDR', 'PLTE', 'IDAT', 'IEND'].includes(type)) chunks.push(bytes.subarray(offset, end))
    if (type === 'IEND') return new Blob(chunks, { type: 'image/png' })
    offset = end
  }
  throw new Error('Incomplete portrait')
}

export function printPixels(canvas, pixels, size) {
  const ctx = canvas.getContext('2d')
  const frame = ctx.createImageData(size, size)
  const stride = size * 4
  for (let y = 0; y < size; y++)
    frame.data.set(pixels.subarray(y * stride, (y + 1) * stride), (size - 1 - y) * stride)
  ctx.putImageData(frame, 0, 0)
}

export async function portraitPng(renderer, look, options) {
  const request = printOptions(look, options)
  const { region, size } = request
  const canvas = await portraitBackdrop(region, size)
  try {
    if (renderer.getContext().isContextLost()) throw new Error('Portrait unavailable')
    const set = printSet(request)
    let pixels
    try {
      const backdrop = new T.CanvasTexture(canvas)
      backdrop.colorSpace = T.SRGBColorSpace
      backdrop.generateMipmaps = false
      backdrop.minFilter = T.LinearFilter
      // A disposable backdrop avoids leaving the print texture attached
      // to WebGLRenderer's persistent background material.
      const panel = new T.Mesh(
        new T.PlaneGeometry(2 * set.camera.right, 2 * set.camera.top),
        new T.MeshBasicMaterial({ map: backdrop, toneMapped: false, depthWrite: false }),
      )
      panel.position.z = -7
      panel.renderOrder = -1
      set.camera.add(panel)
      pixels = exposePrint(renderer, set, size)
    } finally {
      set.dispose()
    }
    printPixels(canvas, pixels, size)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not encode portrait')
    return imageOnly(blob)
  } finally {
    canvas.width = canvas.height = 1
  }
}
