import { faceOf } from './wardrobe.js'
import { passage, smooth } from './blocking.js'

const typing = new Set(['working', 'write', 'plan', 'github', 'test', 'teams'])
const pulse = (t, a, b, c, d) => smooth(t, a, b) * (1 - smooth(t, c, d))

// Seated activity also drives standups and the static reduced-motion view.
export function seated(position, state, now, i, speaking, quiet) {
  const beat = (now + i * 12) % 39
  const focus = typing.has(state)
  const reading = state === 'read'
  const check = !quiet && focus ? pulse((now + i * 1.7) % 8.9, 5.2, 5.8, 6.6, 7.1) : 0
  const waiting = state === 'waiting'
  return {
    position,
    chair: position,
    yaw: 0,
    swivel: 0,
    meetingSlide: 0,
    sit: 1,
    wave: waiting ? 1 : 0,
    attention: waiting ? 1 : 0,
    talk: speaking ? 1 : 0,
    stretch: !quiet && state === 'idle' && !speaking ? pulse(beat, 5, 6.2, 7.4, 8.65) : 0,
    look: waiting ? 0.31 : reading && !quiet ? Math.sin(1.8 * now + i) * 0.12 : check * -0.09,
    type: focus && !speaking ? 1 - check : 0,
    listen: reading ? 0.37 : check * 0.3,
  }
}

// A gesture is tied to the actual participants, even after a desk changes
// hands. A very short task can have a recipient without a seated sender.
function acknowledge(pose, id, event, people, seats, i, wall) {
  const sent = event.from === id
  const peer = people.findIndex((p) => p?.id === (sent ? event.to : event.from))
  const time = (wall - event.received) / 1000 - (sent ? 0 : 0.72)
  const gesture = pulse(time, 0, 0.54, 1.54, 2.29)
  if (!gesture) return
  const side = peer < 0 ? 1 : Math.sign(seats[peer][0] - seats[i][0]) || 1
  const turn = gesture * side * (peer < 0 ? 0.23 : 0.52)
  pose.yaw = pose.swivel = turn * 0.63
  pose.look = turn
  pose.type *= 1 - gesture
  pose.stretch *= 1 - gesture
  if (sent) pose.wave = gesture
  else pose.nod = gesture * (0.5 - 0.5 * Math.cos(5.2 * time))
}

// Track only the visible room. Opening a floor, resuming a replay or
// reconnecting establishes a baseline, never a queue of imaginary arrivals.
export function liveMotion() {
  let previous, floor
  const tracks = new Map()
  function reset() {
    previous = null
    tracks.clear()
  }
  function animate(plan, level, people, poses, now, connections, wall = Date.now()) {
    if (level !== floor) reset()
    floor = level
    const changed = previous && previous.people !== people
    if (changed) {
      const ids = new Set(people.filter(Boolean).map((p) => p.id))
      const moved =
        plan !== previous.plan &&
        (plan.glass !== previous.plan.glass ||
          plan.garden !== previous.plan.garden ||
          plan.width !== previous.plan.width ||
          plan.depth !== previous.plan.depth ||
          plan.seats.length !== previous.plan.seats.length ||
          plan.seats.some(([x, z], i) => x !== previous.plan.seats[i][0] || z !== previous.plan.seats[i][1]))
      // One walking route at a time keeps simultaneous arrivals out of
      // each other's paths. Other desks greet from their chairs.
      for (const [i, track] of tracks) {
        if (people[i]?.id !== track.id || moved || faceOf(previous.plan.looks[i]) !== faceOf(plan.looks[i]))
          tracks.delete(i)
      }
      for (const [i, p] of people.entries()) {
        const old = previous.people[i]
        const enter = !!p && !old && !previous.people.some((q) => q?.id === p.id)
        const leave = !p && !!old && !ids.has(old.id) && previous.plan.looks[i] === plan.looks[i]
        if ((!enter && !leave) || p?.type === 'waiting') continue
        let path
        if (![...tracks.values()].some((track) => track.path)) {
          try {
            path = passage(plan, i, enter)
          } catch {
            // A crowded or edited aisle may have no collision-free exit.
          }
        }
        tracks.set(i, { enter, id: p?.id, path, start: now })
      }
    }
    if (!previous || changed) previous = { people, plan }
    for (const [i, pose] of poses.entries()) {
      const p = people[i]
      if (p?.type === 'waiting') {
        tracks.delete(i)
        // Raise a hand periodically, settling back between signals.
        const beat = ((wall - p.at) / 1000) % 8
        pose.wave = 1 - pulse(beat, 2.5, 3.2, 7.2, 8)
        continue
      }
      const track = tracks.get(i)
      if (track) {
        const age = now - track.start
        const { path, enter } = track
        const duration = path?.duration ?? 1.65
        const time = enter ? duration - age : age
        if (age < duration) {
          if (path) Object.assign(pose, path.sample(age))
          else pose.wave = pulse(time, 0.12, 0.55, 1.01, 1.62)
          pose.type *= 1 - smooth(time, 0, 0.39)
          pose.stretch = 0
          pose.opacity = 1 - smooth(time, duration - 0.66, duration)
          pose.departing = !enter
          if (!enter && path) {
            pose.wave = pulse(age, 0.05, 0.47, 0.93, 1.43)
            pose.look = pose.wave * 0.35
            // Ease the chair back under the desk as its owner walks away.
            pose.chair[1] += 0.68 * smooth(age, duration - 1, duration)
          }
          continue
        }
        tracks.delete(i)
      }
      if (!p) continue
      const event = connections.find((e) => e.expires > wall && (e.from === p.id || e.to === p.id))
      if (event) acknowledge(pose, p.id, event, people, plan.seats, i, wall)
    }
  }
  return { reset, animate }
}
