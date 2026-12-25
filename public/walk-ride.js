// A ride in the glass lift, as times and places. The floors change over while
// the doors are shut and the car is still, so loading a room never shows as a
// stumble in the journey.
const ease = (t) => t * t * (3 - 2 * t)
const clamp = (t) => Math.max(0, Math.min(1, t))
const boarding = 1.15,
  shutting = 0.5,
  leaving = 0.8

/** Long rides are quicker per floor, and none takes more than seven seconds. */
export const rideTime = (floors) => Math.min(7, 1.5 + 0.75 * Math.abs(floors) ** 0.8)

/**
 * @param {{ from: number, to: number, start: { x: number, z: number }, dock: [number, number], aboard?: boolean }} trip
 *   `dock` is the middle of the car on the floor being left. Someone already
 *   `aboard` stays where they stand, and walks out when they like.
 */
export function liftRide({ from, to, start, dock, aboard = false }) {
  const last = aboard ? 'opening' : 'leaving'
  const beside = [start.x - dock[0], start.z - dock[1]]
  let time = 0,
    phase = aboard ? 'shutting' : 'boarding',
    arrival = dock,
    away
  const travel = rideTime(to - from)
  const lengths = { boarding, shutting, changing: Infinity, travelling: travel, opening: shutting, leaving }
  const order = Object.keys(lengths)
  const part = () => clamp(time / lengths[phase])
  return {
    from,
    to,
    get phase() {
      return phase
    },
    get done() {
      return phase === last && part() === 1
    },
    /** The next room is ready. `next` is the middle of the car there, `out` is where to step off. */
    ready(next, out) {
      if (phase !== 'changing') return
      arrival = next
      away = out
      phase = 'travelling'
      time = 0
    },
    step(dt) {
      time += dt
      while (time >= lengths[phase] && phase !== last) {
        time -= lengths[phase]
        phase = order[order.indexOf(phase) + 1]
      }
      return phase
    },
    pose() {
      const gone = order.indexOf(phase)
      const across = gone > 3 ? 1 : gone === 3 ? ease(part()) : 0
      const x = dock[0] + (arrival[0] - dock[0]) * across
      const doors = phase === 'shutting' ? ease(part()) : phase === 'opening' ? 1 - ease(part()) : gone === 2 || gone === 3 ? 1 : 0
      let at = aboard ? [x + beside[0], dock[1] + beside[1]] : [x, dock[1]]
      if (phase === 'boarding') {
        // Round the edge of the doorway, not through it.
        const door = [dock[0] - 1.25, dock[1]]
        const first = Math.hypot(start.x - door[0], start.z - door[1]),
          whole = first + 1.25
        const gone = ease(part()) * whole
        const [a, b, f] = gone < first ? [[start.x, start.z], door, gone / first] : [door, dock, (gone - first) / 1.25]
        at = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
      }
      if (phase === 'leaving' && away) at = [x + (away[0] - x) * ease(part()), at[1] + (away[1] - at[1]) * ease(part())]
      return { x: at[0], z: at[1], car: x, doors, level: from + (to - from) * across }
    },
  }
}
