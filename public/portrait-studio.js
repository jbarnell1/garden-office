import * as T from './three.js'
import { createPerson } from './characters.js'
import { faceOf } from './wardrobe.js'

// Photograph each outfit once. Offscreen renders never resize or reparent
// the active office, even while the editor is open over a paused frame.
export function portraitStudio(renderer, cast, workstations, hemi, fill) {
  const portraits = [],
    elevations = [],
    fittings = [],
    previews = []
  const view = new T.Scene()
  view.add(hemi.clone(), fill.clone())
  const target = new T.WebGLRenderTarget(300, 300, { samples: 4, colorSpace: T.SRGBColorSpace })
  const buffer = new Uint8Array(300 * 300 * 4)
  const scratch = document.createElement('canvas')
  scratch.width = scratch.height = 300
  const ctx = scratch.getContext('2d')
  const pixels = ctx.createImageData(300, 300)
  function take(camera, color, width, height) {
    renderer.setRenderTarget(target)
    renderer.setClearColor(color ?? 0, color == null ? 0 : 1)
    renderer.clear()
    renderer.render(view, camera)
    renderer.readRenderTargetPixels(target, 0, 0, 300, 300, buffer)
    pixels.data.set(buffer)
    ctx.putImageData(pixels, 0, 0)
    const picture = document.createElement('canvas')
    picture.width = width
    picture.height = height
    const pen = picture.getContext('2d')
    pen.translate(0, height)
    pen.scale(1, -1)
    pen.drawImage(scratch, 0, 0, width, height)
    return picture
  }
  function photograph(look, actor, fitting = false) {
    const index = faceOf(look)
    const side = index % 2
    const previous = renderer.getRenderTarget()
    const clear = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha()
    const { root, pose, wear } = actor
    const desk = workstations[index].clone()
    try {
      wear(look)
      view.add(root)
      const r = fitting ? 0.545 : 0.33
      const eye = new T.OrthographicCamera(-r, r, r, -r, 0.01, 10)
      eye.position.set(side ? -1.35 : 1.15, 1.98, 3.5)
      eye.lookAt(0, fitting ? 1.36 : side ? 1.525 : 1.57, 0)
      pose({ still: true, look: side ? -0.24 : 0.24, time: 0.14 })
      const picture = take(eye, side ? 0xdee8dc : 0xefe2e3, 240, 240).toDataURL()
      if (fitting) return picture
      portraits[look] = picture
      desk.position.z = 0.69
      view.add(desk)
      pose({ still: true, sit: 1, time: 0.4 })
      const front = new T.OrthographicCamera(-1.2, 1.2, 0.96, -0.96, 0.1, 10)
      front.position.set(1.25, 1.58, 4)
      front.lookAt(0, 0.84, 0)
      const tex = new T.CanvasTexture(take(front, null, 300, 240))
      tex.colorSpace = T.SRGBColorSpace
      tex.userData.shared = true
      elevations[look] = tex
    } finally {
      view.remove(root, desk)
      renderer.setRenderTarget(previous)
      renderer.setClearColor(clear, alpha)
    }
  }
  cast.forEach((actor, i) => photograph(i, actor))
  // One spare mannequin per face, independent of seated actors and lift guests.
  const model = (look) => (fittings[faceOf(look)] ??= createPerson(faceOf(look)))
  return {
    portraits,
    elevations,
    prepare(floors) {
      for (const { plan } of floors)
        for (const look of plan.looks) if (!portraits[look]) photograph(look, model(look))
    },
    preview(look) {
      return (previews[look] ??= photograph(look, model(look), true))
    },
  }
}
