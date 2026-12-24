// A game controller for a visit on foot. Two sticks, one button to use what's
// ahead, and the usual one to go back. Only controllers the browser lays out
// the standard way are read, because on any other the buttons are a guess.
const buttons = { 0: 'KeyE', 1: 'Escape', 2: 'KeyG', 3: 'KeyN', 4: 'KeyB', 9: 'Escape', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }
const names = { KeyE: 'A', Escape: 'B', KeyG: 'X', KeyN: 'Y', KeyB: 'LB' }
const shapes = { KeyE: '✕', Escape: '○', KeyG: '□', KeyN: '△', KeyB: 'L1' }
const slack = 0.16

/** A stick at rest is never quite still. Ease in from where it starts to mean something. */
export function stick(x = 0, y = 0) {
  const far = Math.hypot(x, y)
  if (far < slack) return [0, 0]
  const on = Math.min(1, (far - slack) / (0.96 - slack)) / far
  return [x * on, y * on]
}

/** @param {{ active: () => boolean, press: (code: string) => void, lost: () => void, changed: () => void }} ports */
export function walkPad({ active, press, lost, changed }) {
  let running = false, using = false, pad, down = new Set(), now = {}
  const find = () => [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard')
  function read() {
    running = active()
    const last = pad
    pad = running ? find() : undefined
    if (!pad) {
      running = false
      now = {}
      if (last && active() && using) lost()
      using = active() && using && !last
      return
    }
    const pressed = new Set(Object.keys(buttons).filter((i) => pad.buttons[i]?.pressed))
    const fresh = last ? [...pressed].filter((i) => !down.has(i)) : []
    down = pressed
    const [side, back] = stick(pad.axes[0], pad.axes[1])
    const [turn, tilt] = stick(pad.axes[2], pad.axes[3])
    now = { forward: -back, side, turn: -turn, tilt: -tilt, fast: !!(pad.buttons[10]?.pressed || pad.buttons[6]?.pressed) }
    const moving = !!(side || back || turn || tilt)
    if ((moving || fresh.length) && !using) using = true
    for (const i of fresh) press(buttons[i])
    if (moving || fresh.length) changed()
    requestAnimationFrame(read)
  }
  function start() {
    if (running || !active() || !find()) return
    running = true
    requestAnimationFrame(read)
  }
  window.addEventListener('gamepadconnected', start)
  return {
    start,
    /** Keys or a pointer took over, so their names belong on the labels again. */
    rest: () => (using = false),
    get using() {
      return using
    },
    label: (code) => (/dualsense|dualshock|054c/i.test(pad?.id ?? '') ? shapes : names)[code],
    intent: () => now,
  }
}
