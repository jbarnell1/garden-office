// A thumbstick on the glass for someone who would rather steer than tap.
const span = 38

/** @param {{ changed: () => void }} ports */
export function walkThumb(root, { changed }) {
  const knob = root.firstElementChild
  let finger, x = 0, y = 0
  function set(nx, ny) {
    const far = Math.max(1, Math.hypot(nx, ny) / span)
    x = nx / far
    y = ny / far
    knob.style.transform = `translate(${x}px, ${y}px)`
    changed()
  }
  function drop() {
    if (finger === undefined) return
    finger = undefined
    set(0, 0)
  }
  function follow(e) {
    const box = root.getBoundingClientRect()
    set(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2)
  }
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (finger !== undefined) return
    finger = e.pointerId
    root.setPointerCapture(finger)
    follow(e)
  })
  root.addEventListener('pointermove', (e) => e.pointerId === finger && follow(e))
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'])
    root.addEventListener(end, (e) => e.pointerId === finger && drop())
  return {
    drop,
    intent: () => ({ forward: -y / span, side: x / span }),
  }
}
