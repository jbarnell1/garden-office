// The first picture needs dozens of small programs, and drawing waits for each
// one in turn. On a first visit that froze the page for several seconds. Go
// through the motions of that picture once without drawing it, ask for every
// program together, and let the graphics driver work while the page answers.

/** What a pass was about to draw, once per material and place it goes. */
function rehearse(renderer, frame) {
  const calls = []
  const seen = new Map()
  const draw = renderer.renderBufferDirect
  renderer.renderBufferDirect = (camera, scene, _geometry, material, object) => {
    // Shadow passes have no scene and only a few shared programs.
    if (!scene) return
    const target = renderer.getRenderTarget()
    const kind = [object.type, !!object.receiveShadow, !!object.instanceColor, target?.uuid].join()
    const kinds = seen.get(material) ?? new Set()
    if (kinds.has(kind)) return
    seen.set(material, kinds.add(kind))
    calls.push({ camera, scene, object, target, toneMapping: renderer.toneMapping })
  }
  try {
    frame()
  } finally {
    renderer.renderBufferDirect = draw
  }
  return calls
}

/**
 * @param {{ renderBufferDirect: Function, compile: Function }} renderer
 * @param {() => void} frame draws one whole picture
 * @param {{ limit?: number, pause?: () => Promise<void>, now?: () => number }} [options]
 */
export async function readyPrograms(
  renderer,
  frame,
  {
    limit = 12000,
    pause = () => new Promise((done) => setTimeout(done, 16)),
    now = () => performance.now(),
  } = {},
) {
  const { toneMapping } = renderer
  const target = renderer.getRenderTarget()
  try {
    for (const call of rehearse(renderer, frame)) {
      renderer.setRenderTarget(call.target)
      renderer.toneMapping = call.toneMapping
      renderer.compile(call.object, call.camera, call.scene)
    }
  } finally {
    renderer.setRenderTarget(target)
    renderer.toneMapping = toneMapping
  }
  // Never hold the office back for long. Drawing still works without this.
  const end = now() + limit
  while (now() < end && !renderer.info.programs.every((program) => program.isReady())) await pause()
}
