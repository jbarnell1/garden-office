import { pulse } from './gesture-beats.js'
import { faces, swatches } from './wardrobe.js'

// Only a caller with an actual project visitor can lend the room a look.
// Keep the home ID with the view controller, never on a mesh or in markup.
export function guestAt(candidate, floor) {
  if (
    !candidate ||
    candidate.floor !== floor ||
    typeof candidate.id !== 'string' ||
    !candidate.id.trim() ||
    typeof candidate.name !== 'string' ||
    !candidate.name.trim() ||
    !Number.isInteger(candidate.look) ||
    candidate.look < 0 ||
    candidate.look >= faces * swatches.length
  ) return
  const { id, name, look, reason } = candidate
  return { id, name, look, title: 'Follow ' + name + (reason ? ' · ' + reason : '') }
}

// The far meeting chair is free even while the host goes for coffee.
// Keep a notebook in both hands. Look up, hold for a beat, then nod
// before returning to the page. No speaking, approval or typing signals.
export function guestPose(plan, age = 0, quiet) {
  const t = quiet ? 0 : age % 17
  const glance = pulse(t, 0.62, 1.33, 3.24, 4)
  const nod = pulse(t, 1.7, 1.94, 2.04, 2.39)
  return {
    position: plan.stools[1],
    sit: 1,
    yaw: -1.09,
    look: -0.46 * glance,
    nod: 0.78 * nod,
    reading: 1 - 0.21 * glance,
    incline: -0.47 * glance,
    meetingSlide: 0,
  }
}

// Eyes lead the chair. Maya acknowledges the glance with a smaller,
// slightly later nod. Break choreography keeps control of its own pose.
export function hostPose(pose, age = 0, quiet) {
  const t = quiet ? 0 : age % 17
  const turn = 0.53 * pulse(t, 0.54, 1.58, 3.79, 4.85)
  return {
    ...pose,
    stretch: 0,
    yaw: turn,
    swivel: turn,
    look: 0.72 * pulse(t, 0.24, 0.88, 3.77, 4.49),
    nod: 0.56 * pulse(t, 2.42, 2.72, 2.8, 3.15),
  }
}

// Frame both people in the part of the room left beside the conversation.
// Use their positions, not the full canvas width under the reading panel.
export function guestView([x, z], [u, v]) {
  return {
    at: [(x + u) / 2, 1.04, (z + v) / 2],
    detail: {
      az: 0.19,
      el: 0.31,
      halfHeight: 1.74 + Math.abs(z - v) * 0.18,
      halfWidth: Math.hypot(x - u, z - v) / 2 + 1.44,
    },
  }
}
