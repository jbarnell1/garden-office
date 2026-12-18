import { bearing, dist } from './blocking.js'
import { pulse } from './gesture-beats.js'

const clamp = (x, limit = 1) => Math.max(-limit, Math.min(limit, x))

// The story borrows only the seated poses. Desk transforms and addresses
// stay fixed. Live work and reduced motion never depend on this clock.
export function seatTable(plan, actors, visit, age, quiet) {
  if (!visit || plan.headquarters || visit.indices.some((i) => !actors[i] || actors[i].attention)) return false
  const paired = visit.indices.length > 1
  const [a, b] = visit.indices.map((i, side) => {
    const pose = actors[i]
    const talking = i === visit.speaker
    actors[i] = {
      position: plan.stools[side],
      yaw: (side ? -1 : 1) * (paired ? Math.PI / 2 : 1.12),
      chair: pose.chair,
      swivel: 0,
      meetingSlide: 0,
      sit: 1,
      talk: !quiet && talking ? 0.8 : 0,
      listen: talking ? 0 : 1,
      reading: paired ? 0 : 0.64,
    }
    return actors[i]
  })
  const first = visit.speaker === visit.indices[0]
  if (b && !quiet) conversation('review', first ? a : b, first ? b : a, age)
  return true
}

// The actor faces local +Z. Aim at the other person's eyes, accounting for
// the chair and the turn already supplied by the path. Keep head turns small
// when the partner is behind the actor (e.g. two distant desks).
export function sightline(actor, peer, weight, eyes = weight) {
  const delta = bearing(actor.position, peer.position) - actor.yaw
  // An exactly rearward desk has no preferred side. Keep the swivel
  // chosen by the receipt instead of snapping through a half turn.
  const angle =
    Math.abs(Math.sin(delta)) < 1e-6 && Math.cos(delta) < 0
      ? Math.sign(actor.look ?? 0) * Math.PI
      : Math.atan2(Math.sin(delta), Math.cos(delta))
  const yaw = clamp(angle, 0.76)
  const pitch = Math.atan2(
    0.347 * (peer.sit - actor.sit),
    Math.max(0.45, dist(actor.position, peer.position)),
  )
  return {
    yaw: (yaw - (actor.look ?? 0)) * weight,
    pitch: (pitch + 0.05 * (1 - actor.sit)) * weight,
    eyes,
    across: clamp((angle - yaw) * 2.5 + yaw * 0.5) * eyes,
    down: clamp(pitch * 2) * eyes,
  }
}

// A listener answers once as the speaker finishes. A short shared look at
// the notes breaks eye contact before the second speaker takes the floor.
// Every beat is sampled directly so a rewind has no hidden timers.
export function conversation(kind, a, b, t) {
  if (!a || !b || a === b || t < -0.32 || t > 6.4) return
  const board = kind === 'board'
  const passing = kind === 'deliver' || kind === 'brief'
  for (const [actor, peer, second] of [
    [a, b, false],
    [b, a, true],
  ]) {
    const offset = second ? 0.14 : 0
    const glance = pulse(t - offset, 1.6, 2.13, 2.43, 2.92)
    const shared = board ? 0.7 : kind === 'review' ? 0.87 : 0.18
    const free = passing ? pulse(t, 1.95, 2.79, 5.81, 6.36) : 1
    const weight = free * pulse(t, -0.18, 0.47, 5.77, 6.37) * (1 - shared * glance)
    const eyes =
      free * pulse(t, -0.32, 0.11, 5.57, 6.14) * (1 - shared * pulse(t - offset, 1.49, 1.74, 2.39, 2.65))
    const contact = sightline(actor, peer, weight, eyes)
    const nod = pulse(t - (second ? 0 : 3.55), 0.91, 1.14, 1.2, 1.65)
    contact.pitch += free * (glance * (kind === 'review' ? 0.38 : board ? 0.025 : 0.038) + 0.129 * nod)
    contact.down += free * glance * (kind === 'review' ? 0.94 : 0.15)
    contact.smile = free * (second ? pulse(t, 0.56, 1.03, 1.68, 2.35) : pulse(t, 3.78, 4.48, 5.31, 6.17))
    contact.tilt =
      free * (second ? -0.07 * pulse(t, 0.34, 0.92, 1.8, 2.49) : 0.054 * pulse(t, 3.25, 4.2, 4.97, 5.8))
    contact.listen = free * actor.listen * pulse(t, 0.09, 0.44, 5.83, 6.31)
    actor.contact = contact
  }
}
