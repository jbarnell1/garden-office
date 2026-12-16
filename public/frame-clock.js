// Keep scene time separate from activity and absence clocks. A paused
// illustration must never delay an approval cue or age a live request.
export function frameRate({ animated, moving, quiet, focused, campus, reserve }) {
  if (moving) return 60
  if (!animated) return 0
  if (reserve) return 15
  if (!focused || quiet) return 20
  return campus ? 24 : 30
}

export function frameClock(
  draw,
  request = (fn) => requestAnimationFrame(fn),
  cancel = (id) => cancelAnimationFrame(id),
) {
  const holds = new Set()
  let pending,
    last,
    next,
    changed = false
  function schedule() {
    if (!holds.size && pending === undefined) pending = request(step)
  }
  function invalidate() {
    changed = true
    schedule()
  }
  function suspend(reason, on) {
    if (!on) {
      if (holds.delete(reason) && !holds.size) invalidate()
      return
    }
    holds.add(reason)
    if (pending !== undefined) cancel(pending)
    pending = last = next = undefined
  }
  function step(wall) {
    pending = undefined
    if (holds.size) return
    if (!changed && next !== undefined && wall + 0.6 < next) return schedule()
    const dt = last === undefined ? 0 : Math.min(0.08, Math.max(0, wall - last) / 1000)
    const dirty = changed
    changed = false
    const hz = draw(dt, dirty)
    if (!hz || holds.size) {
      // No pending RAF at all for a still view. A change raised during
      // draw (for example, a lift's arrival) keeps its own pending frame.
      next = last = undefined
      return
    }
    const interval = 1000 / hz
    // Preserve cadence on 90/120/144 Hz displays. Drop missed frames
    // after a slow render instead of racing to catch up.
    next =
      !dirty && next !== undefined && Math.abs(next - wall) < interval ? next + interval : wall + interval
    last = wall
    schedule()
  }
  return { invalidate, suspend }
}

export function watchCanvas(canvas, draw) {
  let reserve = false
  const { invalidate, suspend } = frameClock((dt, dirty) => draw(dt, dirty, reserve))
  const native = () => {
    const mode = document.documentElement.dataset.cadence
    reserve = mode === 'reserve'
    suspend('display', mode === 'pause')
  }
  native()
  window.addEventListener('garden-cadence', native)
  window.addEventListener('resize', invalidate)
  const visible = () => suspend('hidden', document.hidden)
  visible()
  document.addEventListener('visibilitychange', visible)
  window.addEventListener('pagehide', () => suspend('away', true))
  window.addEventListener('pageshow', () => {
    visible()
    suspend('away', false)
  })
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => suspend('outside', !entries.at(-1).isIntersecting)).observe(canvas)
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    suspend('context', true)
  })
  canvas.addEventListener('webglcontextrestored', () => suspend('context', false))
  new ResizeObserver(invalidate).observe(canvas)
  invalidate()
  return invalidate
}
