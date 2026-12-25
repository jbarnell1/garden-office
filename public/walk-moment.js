// The small things a visitor does with their own hands: a cup of coffee, a
// seat, a moment with the cat. They last as long as the visit. Nobody at a
// desk moves, changes or hears about any of it.
const { max, min, PI, sin } = Math
const smooth = (t) => t * t * (3 - 2 * t)
const clamp = (t) => max(0, min(1, t))

export const sips = 5
/** With the fur, then up and back to the start: how far along, how firmly. */
function along(t) {
  const beat = clamp((t - 0.17) / 0.66) * 3
  const part = beat >= 3 ? 1 : beat % 1
  return part < 0.72 ? { along: smooth(part / 0.72), press: 1 } : { along: 1 - smooth((part - 0.72) / 0.28), press: 1 - sin(((part - 0.72) / 0.28) * PI) }
}
const sitting = 0.6
const sipping = 1.7
const stroking = 3.8
/** How close somebody may come before the visitor gives up a seat. */
export const elbow = 0.55

/** @param {() => boolean} motion */
export function walkMoments(motion) {
  let rest, cup, stroke
  const over = (seconds) => (motion() ? seconds : 1e-6)
  return {
    get seat() {
      return rest && !rest.up ? rest.seat.id : undefined
    },
    get resting() {
      return !!rest
    },
    get holding() {
      return !!cup && !cup.away
    },
    get left() {
      return this.holding ? cup.left : 0
    },
    get petting() {
      return !!stroke
    },
    clear() {
      rest = cup = stroke = undefined
    },
    /** Take a seat. Standing up again returns to where the feet were. */
    sit(seat, { x, y, z, yaw, pitch }) {
      if (rest) return false
      const turn = Math.atan2(sin(seat.yaw - yaw), Math.cos(seat.yaw - yaw))
      rest = { seat, from: { x, y, z, yaw, pitch, turn }, t: 0 }
      return true
    },
    stand() {
      if (!rest || rest.up) return false
      rest.up = true
      return true
    },
    /** The same seat, wherever it is now. Getting up lands on ground that is clear. */
    keepSeat(seat, clear) {
      if (!rest) return
      const x = rest.from.x + seat.x - rest.seat.x, z = rest.from.z + seat.z - rest.seat.z
      const [nx, nz] = clear(x, z) ?? [x, z]
      Object.assign(rest.from, { x: nx, z: nz })
      rest.seat = seat
    },
    /** The seat is gone, or the visitor is elsewhere now. */
    leaveSeat() {
      rest = undefined
    },
    pour() {
      cup = { left: sips, shown: 0 }
    },
    putDown() {
      if (cup) cup.away = true
    },
    sip() {
      if (!this.holding || cup.sip !== undefined || !cup.left) return false
      cup.sip = 0
      return true
    },
    pet() {
      stroke = { t: 0 }
    },
    /** One frame. True while something is still moving. */
    step(dt) {
      let moving = false
      if (rest) {
        const to = rest.up ? 0 : 1
        if (rest.t !== to) {
          const by = dt / over(sitting)
          rest.t = rest.up ? max(0, rest.t - by) : min(1, rest.t + by)
          moving = true
        }
      }
      if (cup) {
        const to = cup.away ? 0 : 1
        if (cup.shown !== to) {
          const by = dt / over(0.4)
          cup.shown = cup.away ? max(0, cup.shown - by) : min(1, cup.shown + by)
          moving = true
        }
        if (cup.sip !== undefined) {
          cup.sip += dt / over(sipping)
          moving = true
          if (cup.sip >= 1) {
            cup.sip = undefined
            cup.left--
          }
        }
        if (cup.away && !cup.shown) cup = undefined
      }
      if (stroke) {
        stroke.t += dt / over(stroking)
        moving = true
        if (stroke.t >= 1) stroke = undefined
      }
      return moving
    },
    /** Where the eyes are while seated or getting up, or nothing on foot. */
    eyes() {
      if (!rest) return
      const f = smooth(rest.t)
      const { from, seat } = rest
      const at = { x: from.x + (seat.x - from.x) * f, y: from.y + (seat.eye - from.y) * f, z: from.z + (seat.z - from.z) * f }
      // Turn to the view on the way down. After that, look where you like.
      if (!rest.up && !rest.settled) Object.assign(at, { yaw: from.yaw + from.turn * f, pitch: from.pitch * (1 - f) - 0.05 * f })
      if (rest.t === 1) rest.settled = true
      if (rest.up && !rest.t) rest = undefined
      return at
    },
    /** Hands for the scene to draw, and how far the visitor leans down. */
    hands() {
      const sip = cup?.sip === undefined ? 0 : smooth(clamp(sin(PI * clamp(cup.sip)) * 1.6))
      const reach = stroke ? smooth(clamp(sin(PI * clamp(stroke.t)) * 2.2)) : 0
      if (!cup && !reach) return
      return {
        cup: cup ? smooth(cup.shown) : 0,
        sip,
        full: cup ? (cup.left - (cup.sip ?? 0)) / sips : 0,
        reach,
        ...(stroke ? along(stroke.t) : { along: 0, press: 0 }),
      }
    },
    lean: () => (stroke ? smooth(clamp(sin(PI * clamp(stroke.t)) * 1.8)) : 0),
  }
}
