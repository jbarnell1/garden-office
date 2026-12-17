// A visit owns one lift. Prepare the fixed rooms a batch at a time when
// the browser is idle. Leave live project layouts to their own renderer.
export function departmentLift(canvas, root, warm, plans, initial) {
  const queue = plans.slice(initial + 1).concat(plans.slice(0, initial))
  let idle, print, arrival, direction
  const schedule = () => {
    if (idle !== undefined || !queue.length || !root.isConnected) return
    idle = window.requestIdleCallback?.(prepare, { timeout: 360 }) ?? setTimeout(prepare, 80)
  }
  function prepare() {
    idle = undefined
    if (!root.isConnected) return
    if (print) return
    if (warm(queue[0])) queue.shift()
    schedule()
  }
  schedule()

  function finish() {
    arrival?.cancel()
    arrival = undefined
    print?.remove()
    print = undefined
  }
  return {
    depart(up, motion) {
      finish()
      if (!motion) return schedule()
      direction = up ? 1 : -1
      // Capture the outgoing frame while WebGL still owns the drawing buffer.
      // Keep the scenery opaque throughout. Only the upper layer fades.
      print = document.createElement('canvas')
      print.className = 'hq-depart'
      print.width = canvas.clientWidth
      print.height = canvas.clientHeight
      print.getContext('2d').drawImage(canvas, 0, 0, print.width, print.height)
      canvas.after(print)
    },
    land(tag, motion) {
      if (!print) return
      if (!motion) {
        finish()
        schedule()
        return
      }
      if (arrival) return
      const timing = { duration: 355, easing: 'cubic-bezier(.25,.68,.27,1)' }
      const move = (n) => 'translateY(' + direction * n + '%)'
      print.animate([{ opacity: 1 }, { opacity: 0, transform: move(5) }], timing)
      arrival = canvas.animate([{ transform: move(-4) }, { transform: 'none' }], timing)
      const name = tag.animate([{ opacity: 0 }, { opacity: 1 }], timing)
      arrival.oncancel = () => name.cancel()
      const trip = arrival
      arrival.onfinish = () => {
        if (arrival !== trip) return
        finish()
        schedule()
      }
    },
    stop() {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle)
      else clearTimeout(idle)
      finish()
    },
  }
}
