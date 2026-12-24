import { bearing, dist } from './blocking.js'
import { pulse } from './gesture-beats.js'
import { sightline } from './shared-glance.js'

const { atan2, cos, sin, max, min, hypot } = Math
const clamp = (x, a, b) => max(a, min(b, x))
const between = (actor, peer) => {
  const angle = bearing(actor.position, peer.position) - actor.yaw
  return atan2(sin(angle), cos(angle))
}

// Heights above the ground of a person's hip, in metres, sitting or standing.
const hip = (pose) => (pose.sit ? 0.105 + (pose.cushionHeight ?? 0.46) : 0.912)
export const notebookReach = 0.4
const shoulder = 0.42,
  arm = 0.5

// The open notebook in its holder's own space, where the page is touched.
const page = { y: 0.29, z: notebookReach }

// Aim from the nearer shoulder at the notebook itself. Someone across a fire
// indicates it from their seat. Someone beside it stops short of the paper.
export function pointAt(actor, holder, weight) {
  const share = holder.share?.yaw ?? 0
  const facing = holder.yaw + share
  const at = [
    holder.position[0] + sin(facing) * page.z,
    holder.position[1] + cos(facing) * page.z,
  ]
  const angle = clamp(between(actor, { position: at }), -1.15, 1.15)
  const side = angle < 0 ? -1 : 1
  const away = dist(actor.position, at)
  const x = sin(angle) * away - side * 0.17,
    z = cos(angle) * away
  const y = (holder.elevation ?? 0) + hip(holder) + page.y - (actor.elevation ?? 0) - hip(actor) - shoulder
  const length = hypot(x, y, z)
  // Leave the length of a hand between the wrist and the page.
  const extend = clamp(length - 0.19, 0.24, arm) / length
  return {
    side,
    weight,
    x: side * 0.17 + x * extend,
    y: hip(actor) + shoulder + y * extend,
    z: z * extend,
    yaw: atan2(x, z),
    pitch: -atan2(y, hypot(x, z)),
  }
}

// Two people and one notebook. Its author opens it toward the reviewer and
// explains a page, the reviewer points something out, then both look up and
// agree. The picture never carries words, and it ends with the visit.
export function workingSession(author, reviewer, weight, age) {
  const explain = weight * pulse(age, 0.7, 1.5, 3.5, 4.2)
  const ask = weight * pulse(age, 4.1, 4.9, 6.7, 7.4)
  const agree = weight * pulse(age, 7.2, 7.7, 8.6, 9.2)
  const nod = weight * pulse(age, 7.6, 7.85, 7.95, 8.3)
  const toward = clamp(between(author, reviewer), -1.1, 1.1)
  author.reading = weight
  // The hand on the far side leaves the cover, so the page stays in view.
  author.share = {
    weight: weight * pulse(age, 0.2, 1.1, 8.2, 9),
    yaw: clamp(toward * 0.55, -0.6, 0.6),
    side: toward < 0 ? 1 : -1,
    point: explain,
  }
  author.contact = sightline(author, reviewer, max(0.35 * explain, 0.85 * ask, agree))
  // Lift the reading gaze off the page to meet the other person.
  author.contact.pitch -= 0.18 * explain + 0.32 * ask + 0.6 * agree
  author.contact.listen = author.listen = ask
  author.contact.smile = 0.8 * agree
  author.nod = 0.45 * weight * pulse(age, 5.6, 5.85, 5.95, 6.3) + 0.5 * nod
  author.talk = 0

  reviewer.contact = sightline(reviewer, author, weight)
  // Eyes on the notebook until the last beat brings both heads up.
  reviewer.contact.pitch += 0.24 * weight - 0.24 * agree
  reviewer.contact.down = clamp(reviewer.contact.down + 0.7 * weight - 0.7 * agree, 0, 1)
  reviewer.contact.listen = reviewer.listen = explain
  reviewer.contact.smile = 0.7 * agree
  reviewer.nod = 0.4 * weight * pulse(age, 2.6, 2.85, 2.95, 3.3) + 0.5 * nod
  reviewer.point = pointAt(reviewer, author, ask)
  reviewer.talk = 0
}
