import { bearing, mix, smooth } from './blocking.js'

// Work in stage coordinates for objects shared by two hands or resting on
// furniture. Transform into the performer's space just before posing the arm.
function localPoint(actor, x, z) {
  const dx = x - actor.position[0],
    dz = z - actor.position[1]
  const c = Math.cos(actor.yaw),
    s = Math.sin(actor.yaw)
  return { x: c * dx - s * dz, z: s * dx + c * dz }
}

export const pulse = (t, a, b, c, d) => smooth(t, a, b) * (1 - smooth(t, c, d))

// The glance leads the hand on the way out, then returns to the display
// while the wrist is still at the mouse. Both curves settle before typing.
export function mouseBeat(phase) {
  const t = phase - 9
  return {
    mouse: pulse(t, 0.42, 1.04, 3.84, 4.53),
    glance: pulse(t, 0.08, 0.51, 0.78, 1.48),
  }
}

// When a visitor opens a profile, the eyes lead a brief glance up from
// the screen. Approval waves, conversations and physical tasks take priority.
export const greetingLength = 2.36
export function deskGreeting(pose, time, azimuth, elevation) {
  if (!(time >= 0 && time < greetingLength)) return
  const off = azimuth - pose.yaw
  const side = Math.abs(off) > Math.PI ? Math.atan2(Math.sin(off), Math.cos(off)) : off
  // On the way somewhere, a glance to the side. Nobody turns right round.
  const passing = pose.walk > 0 && !(pose.sit > 0) ? 0.85 * (1 - smooth(Math.abs(side), 1.5, 2.2)) : 0
  const free =
    Math.max(smooth(pose.sit, 0.85, 1), passing) *
    (1 -
      Math.max(
        pose.wave ?? 0,
        pose.talk ?? 0,
        pose.attention ?? 0,
        pose.listen ?? 0,
        pose.stretch ?? 0,
        pose.ponder ?? 0,
        pose.reading ?? 0,
        pose.coffee ?? 0,
        Math.abs(pose.offer ?? 0),
      ))
  if (!free) return
  const turn = Math.max(-0.64, Math.min(0.64, side))
  const face = free * pulse(time, 0.08, 0.58, 1.34, greetingLength)
  return {
    weight: face,
    eyes: free * pulse(time, 0, 0.18, 1.24, 1.75),
    yaw: turn * face,
    pitch: -Math.min(elevation, 0.39) * face + 0.071 * free * pulse(time, 0.69, 0.89, 0.92, 1.19),
  }
}

// The mug stays on the marble counter until the fingers close around its
// handle. All beats come from the playhead, including the reverse walk.
export function coffeeBreak(actor, plan, t) {
  const [x, z] = plan.cafe
  const lift = pulse(t, 0.41, 0.99, 2.77, 3.4)
  actor.coffee = pulse(t, -0.05, 0.41, 3.4, 3.8)
  actor.look = -0.46 * pulse(t, 2.22, 2.8, 3.34, 3.85)
  actor.brew = {
    ...localPoint(actor, x + 0.269, z + 0.212),
    yaw: bearing(plan.coffee, plan.cafe) - actor.yaw,
    lift,
    sip: pulse(t, 1.13, 1.62, 1.99, 2.57),
  }
}

// A last glance down at the cushion as the book closes. The tail follows
// the turn of the ears by a few tenths of a second.
export function readingBreak(actor, t, untilLeave) {
  const finish = pulse(-untilLeave, -1.06, -0.56, -0.14, 0.18)
  actor.reading = smooth(t, -0.22, 0.72) * smooth(untilLeave, 0.24, 1.24)
  actor.coffee = 0
  // A pause midway down the page. The reader tips the book down and
  // blinks first. The cat turns an ear and returns the blink a beat later.
  const pause = pulse(t, 0.71, 1.27, 2.16, 2.81)
  actor.pagePause = pause
  actor.softBlink = pulse(t, 1.31, 1.53, 1.66, 1.94)
  actor.catReply = {
    ear: pulse(t, 1.08, 1.32, 1.49, 1.91),
    peek: pulse(t, 1.12, 1.57, 2.46, 2.87) * (1 - pulse(t, 1.76, 2.1, 2.25, 2.66)),
    lean: pulse(t, 1.32, 1.94, 2.34, 2.92),
  }
  actor.glance = finish
  actor.look = -0.36 * finish
  actor.tail = pulse(-untilLeave, -0.72, -0.22, 0.36, 0.91)
}

// One card follows the same curve on either side of the study door. Both
// palms support it briefly in the middle before the visitor lets go.
export function handoffBeat(kind, lead, partner, t) {
  if (!partner || partner === lead || t < 0 || t > 3.1) return
  const [x, z] = lead.position
  const side = Math.sign(partner.position[0] - x) || 1
  const nod = pulse(t, 1.02, 1.4, 1.47, 1.89)
  partner.nod = nod
  lead.incline = 0.29 * pulse(t, 0, 0.46, 2.38, 3.06)
  partner.incline = -0.17 * pulse(t, 0, 0.39, 0.7, 1.23)
  partner.look += 0.13 * Math.sin(t * 2) * pulse(t, 0, 0.33, 2.51, 3.05)
  if (kind === 'brief') {
    lead.offer = -side * pulse(t, 0, 0.42, 1.14, 1.83)
    lead.talk *= 1 - Math.abs(lead.offer)
    return
  }
  const present = smooth(t, 0.32, 1.08),
    take = smooth(t, 1.34, 2.26)
  lead.incline += 0.21 * pulse(t, 0, 0.32, 1.18, 1.68)
  partner.incline += 0.32 * pulse(t, 1.35, 2.06, 2.37, 2.93)
  const travel = 0.25 + 0.27 * present + 0.24 * take
  const y = mix(1, 1.16, present) - 0.22 * take
  const front = z + 0.178
  const hands = (actor, source, weight, reach) => {
    const forward = source ? side : -side
    const point = localPoint(actor, x + side * reach - forward * 0.158, front)
    actor.talk *= 1 - weight
    const angle = (forward * Math.PI) / 2 - actor.yaw
    actor.handoff = {
      weight,
      side: -forward,
      ...point,
      y: y - 0.041,
      yaw: Math.atan2(Math.sin(angle), Math.cos(angle)),
    }
  }
  hands(lead, true, pulse(t, 0, 0.26, 1.35, 1.88), Math.min(0.52, travel))
  hands(partner, false, pulse(t, 0.48, 1, 2.46, 3.05), Math.max(0.52, travel))
  const scale = pulse(t, 0.18, 0.36, 2.19, 2.43)
  if (scale) return { x: x + side * travel, y, z: front, scale }
}
