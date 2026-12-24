// Riding by hand: where the buttons are in the car, which one is being looked
// at, and how presses add up to a floor. No drawing and no DOM.
const { abs, max, min, sign } = Math

/** Middle of each button, measured from the middle of the car. */
export const buttons = [
  { id: 'up', x: -0.2, y: 1.43, z: -0.66 },
  { id: 'down', x: -0.2, y: 1.29, z: -0.66 },
  { id: 'list', x: -0.2, y: 1.15, z: -0.66 },
]
/** What to look at to see all of them. */
export const panel = [-0.2, 1.33, -0.68]
const span = 0.075
/** Long enough to press again, short enough not to feel like waiting. */
const patience = 0.9

/** @param {[number, number]} lift @param {{ x: number, z: number }} at */
export const aboard = ([x, z], at) => at.x > x - 0.56 && at.x < x + 0.8 && abs(at.z - z) < 0.8

/** The button on this line of sight. A near miss still counts. */
export function buttonAhead([lx, lz], eye, [dx, dy, dz]) {
  if (dz >= -0.05) return
  const t = (lz + buttons[0].z - eye.z) / dz
  if (t <= 0 || t > 2) return
  const x = eye.x + dx * t - lx, y = eye.y + dy * t
  if (abs(x - buttons[0].x) > span * 2) return
  const near = buttons.reduce((a, b) => (abs(a.y - y) <= abs(b.y - y) ? a : b))
  return abs(near.y - y) <= span * 1.4 ? near.id : undefined
}

/** Presses add up until they stop, and then the car leaves once. */
export function liftCall() {
  let goal, wait = 0
  return {
    /** The floor asked for so far, or nothing. */
    get goal() {
      return goal
    },
    /** @returns {boolean} false at the top or the bottom */
    press(by, level, floors) {
      const next = max(0, min(floors - 1, (goal ?? level) + sign(by)))
      if (next === (goal ?? level)) return false
      goal = next === level ? undefined : next
      wait = patience
      return true
    },
    clear() {
      goal = undefined
    },
    /** One frame. The floor to leave for, once. */
    step(dt) {
      if (goal === undefined || (wait -= dt) > 0) return
      const to = goal
      goal = undefined
      return to
    },
  }
}

/** Which way anyone who is waiting can be found from here. */
export const callers = (waiting, level) => ({
  up: waiting.some((p) => p.level > level),
  down: waiting.some((p) => p.level >= 0 && p.level < level),
})
