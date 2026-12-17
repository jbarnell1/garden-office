// Distances are logarithms of zoom ratios. A mouse notch, fine trackpad
// samples and a pinch can all cross the same boundary without counting events.
export function wheelScale(event, height) {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1
  const speed = event.ctrlKey ? 0.009 : 0.0014
  return Math.exp(Math.max(-0.48, Math.min(0.48, -event.deltaY * unit * speed)))
}

export function zoomBoundary() {
  let previous,
    amount = 0,
    last = 0,
    until = 0,
    direction = 0
  function reset() {
    previous = undefined
    amount = 0
  }
  return {
    reset,
    settling(factor, now = performance.now()) {
      if (Math.sign(factor - 1) !== direction) until = 0
      return now < until
    },
    crossed(factor, now = performance.now()) {
      reset()
      direction = Math.sign(factor - 1)
      until = now + 360
    },
    intent(key, factor, threshold, now = performance.now()) {
      if (key !== previous || now - last > 250) reset()
      previous = key
      last = now
      amount += Math.abs(Math.log(factor))
      if (amount < threshold) return false
      reset()
      return true
    },
  }
}

// Aim is measured in half-heights of the *current* image. Scale the existing
// pan with the lens so the point beneath the cursor stays on the focal plane.
export function zoomAim(aim, ratio, point, width, height) {
  if (!point || !height || ratio === 1) return aim
  const x = (2 * point.x - width) / height
  const y = 1 - (2 * point.y) / height
  return aim.map((v, i) => Math.max(-2.5, Math.min(2.5, v * ratio + (i ? y : x) * (ratio - 1))))
}

export function arrive(element, inward, motion) {
  if (!motion) return
  element.animate(
    [
      { transform: 'scale(' + (inward ? 0.94 : 1.08) + ')', opacity: 0.55 },
      { transform: 'scale(1)', opacity: 1 },
    ],
    { duration: 330, easing: 'cubic-bezier(.22,.72,.24,1)' },
  )
}

// A campus has no free camera. Approach only the island actually beneath
// the gesture. Open water and a stationary hover never navigate.
export function bindCampusZoom(plot, approach) {
  const fingers = new Map()
  const gate = zoomBoundary()
  function zoom(factor, x, y) {
    if (factor <= 1) return gate.reset()
    const pin = document.elementFromPoint(x, y)?.closest('[data-site]')
    if (!pin || !plot.contains(pin)) return gate.reset()
    const index = Number(pin.dataset.site)
    if (gate.intent(index, factor, 0.13)) approach(index)
  }
  plot.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(wheelScale(e, plot.clientHeight), e.clientX, e.clientY)
    },
    { passive: false },
  )
  const distance = () => {
    const [a, b] = [...fingers.values()]
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))
  }
  let pinched = false
  plot.onpointerdown = (e) => {
    if (e.pointerType !== 'touch') return
    if (!fingers.size) pinched = false
    fingers.set(e.pointerId, e)
    if (fingers.size > 1) {
      pinched = true
      for (const id of fingers.keys()) plot.setPointerCapture(id)
    }
  }
  plot.onpointermove = (e) => {
    if (!fingers.has(e.pointerId)) return
    const before = fingers.size === 2 && distance()
    fingers.set(e.pointerId, e)
    if (!before) return
    const [a, b] = [...fingers.values()]
    zoom(distance() / before, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
  }
  plot.onpointerup = plot.onpointercancel = (e) => fingers.delete(e.pointerId)
  plot.addEventListener(
    'click',
    (e) => {
      if (pinched && e.detail) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    true,
  )
}
