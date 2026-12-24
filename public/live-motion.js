import { sightline } from './shared-glance.js'
import { faceOf } from './wardrobe.js'
import { boardVisit, dist, mix, passage, smooth } from './blocking.js'
import { mouseBeat, pulse } from './gesture-beats.js'
import { terraceWalk } from './terrace-walk.js'
import { callBack, free, terraceBreaks } from './terrace-breaks.js'

const typing = new Set(['working', 'write', 'plan', 'github', 'test', 'teams'])
const receiptDelay = 0.72,
  gestureEnd = 2.29

// Seated activity also drives standups and the static reduced-motion view.
export function seated(position, state, now, i, speaking, quiet) {
  const beat = (now + i * 12) % 39
  const focus = typing.has(state)
  const reading = state === 'read'
  // Offset each worker's pauses. Once in three, keep the other hand by
  // the keys while the right knuckles come up to support the chin.
  const phase = (now + i * 6.7) % 26.7
  const breakTime = !quiet && focus && !speaking
  const pending = state === 'dependency' && !speaking
  const resting = state === 'idle' && !speaking
  // A teammate's return is pending. Rest a hand at the chin, then turn
  // slightly in the chair. The raised hand is reserved for the user.
  const ponder = pending
    ? quiet
      ? 1
      : pulse(phase, 0.6, 1.6, 6.8, 7.7)
    : breakTime && phase < 8.9
      ? pulse(phase, 5.05, 5.96, 7.16, 8.03)
      : 0
  const glance = pending
    ? quiet
      ? 0.2
      : 0.14 + 0.27 * pulse(phase, 10, 11.1, 13.8, 15)
    : resting && !quiet
      ? 0.3 * pulse(beat, 22, 23.1, 25.2, 26.6)
      : 0
  const turn = glance * (i % 2 ? -1 : 1)
  const check = breakTime && phase >= 8.9 ? pulse(phase % 8.9, 5.2, 5.8, 6.6, 7.1) : 0
  const reach = breakTime && phase > 9 && phase < 14 ? mouseBeat(phase) : null
  const waiting = state === 'waiting'
  return {
    position,
    chair: position,
    yaw: turn * 0.48,
    swivel: turn * 0.48,
    meetingSlide: 0,
    sit: 1,
    wave: waiting ? 1 : 0,
    attention: waiting ? 1 : 0,
    talk: speaking ? 1 : 0,
    stretch: !quiet && resting ? pulse(beat, 5, 6.2, 7.4, 8.65) : 0,
    look: waiting ? 0.31 : reading && !quiet ? Math.sin(1.8 * now + i) * 0.12 : turn - check * 0.09,
    type: focus && !speaking ? 1 - check - ponder : 0,
    // Fingers pause on the keys as the shoulders ease back. Offset the
    // weight transfer across seats, including the little window figures.
    settle: breakTime ? pulse(phase, 16.91, 17.95, 18.76, 20.15) * (i % 2 ? -1 : 1) : 0,
    mouse: reach?.mouse ?? 0,
    glance: (reach?.glance ?? 0) * 0.38,
    ponder,
    listen: reading ? 0.37 : check * 0.3,
  }
}

// A replay only borrows the desks in its cast. Keep every other worker
// on their observed activity, including a request upstairs during a lift ride.
// With no observed feed, use the example's reversible clock for those seats.
export function backgroundDesks(frame, states, time, quiet) {
  for (const [i, current] of frame.actors.entries()) {
    if (frame.participants.includes(i)) continue
    const pose = seated(current.position, states ? states[i] : 'working', time, i, false, quiet)
    frame.actors[i] = pose
    if (quiet || pose.attention) continue
    for (const j of frame.participants) {
      const other = frame.actors[j]
      if (!other?.walk) continue
      const near = (1 - smooth(dist(pose.position, other.position), 0.8, 1.8)) * other.walk
      pose.look += 0.55 * Math.tanh((other.position[0] - pose.position[0]) * 3) * near
      pose.listen = Math.max(pose.listen, 0.65 * near)
      pose.ponder *= 1 - near
    }
  }
}

// A burst can contain several links for one person. Play one coherent pair
// per participant. Never splice a sender from one exchange onto another.
function receipts(events, wall) {
  if (!events?.length) return
  const live = events.filter(
    (e) => e.received <= wall && e.expires > wall && wall - e.received < (receiptDelay + gestureEnd) * 1000,
  )
  if (!live.length) return
  const pairs = new Map()
  live.sort((a, b) => b.received - a.received)
  for (const event of live) {
    const { from, to } = event
    if (!from || !to || from === to || pairs.has(from) || pairs.has(to)) continue
    pairs.set(from, event)
    pairs.set(to, event)
  }
  return pairs
}

// A gesture is tied to the actual participants, even after a desk changes
// hands. A very short task can have a recipient without a seated sender.
function acknowledge(pose, id, event, people, seats, i, wall) {
  const sent = event.from === id
  const peer = people.findIndex((p) => p?.id === (sent ? event.to : event.from))
  const time = (wall - event.received) / 1000 - (sent ? 0 : receiptDelay)
  const gesture = pulse(time, 0, 0.54, 1.54, gestureEnd)
  if (!gesture) return
  const side = peer < 0 ? 1 : Math.sign(seats[peer][0] - seats[i][0]) || 1
  const turn = gesture * side * (peer < 0 ? 0.23 : 0.52)
  pose.yaw = pose.swivel = turn * 0.63
  pose.look = turn
  if (peer >= 0 && seats[peer]) {
    const target = { position: seats[peer], sit: 1 }
    pose.contact = sightline(pose, target, gesture, pulse(time, 0, 0.24, 1.44, gestureEnd))
    pose.contact.smile = 0.6 * gesture
  }
  pose.type *= 1 - gesture
  pose.stretch *= 1 - gesture
  if (pose.ponder) pose.ponder *= 1 - gesture
  // The raised hand is reserved for a host request. A handoff is a lower
  // palm and a glint along the monitor rim, received a beat later.
  if (time < 1.82) pose.glint = (sent ? side : -side) * (time / 1.82)
  if (sent) pose.offer = gesture * side
  else pose.nod = gesture * (0.5 - 0.5 * Math.cos(5.2 * time))
}

// Ease the wrist and gaze targets before the rig solves the elbows. Keep
// attention, route and chair timing independent of the gesture blend.
const gestures = [
  'type',
  'look',
  'listen',
  'wave',
  'stretch',
  'ponder',
  'offer',
  'nod',
  'mouse',
  'glance',
  'settle',
]
export function deskActivity(person) {
  return person?.type === 'idle' && person.dependency ? 'dependency' : person?.type
}
export function transitionGesture(last, person, pose, entering, now) {
  const id = person?.id
  const state = deskActivity(person)
  const same = last && last.id === id
  let blend = same ? last.blend : undefined
  if ((same && (state !== last.state || (last.entering && !entering))) || (pose.departing && last?.id)) {
    const from = last.pose
    const duration =
      from.stretch || pose.stretch
        ? 0.56
        : from.wave || pose.wave
          ? 0.32
          : from.ponder || pose.ponder
            ? 0.46
            : 0.24
    blend = { from, start: now, duration }
  }
  if (blend) {
    const t = smooth(now - blend.start, 0, blend.duration)
    if (t === 1) blend = undefined
    else {
      for (const key of gestures) {
        if (blend.from[key] || pose[key]) pose[key] = mix(blend.from[key] ?? 0, pose[key] ?? 0, t)
      }
      // Settle a receipt's turn without modifying any walking headings.
      if (pose.sit === 1 && blend.from.sit === 1) {
        pose.yaw = mix(blend.from.yaw, pose.yaw, t)
        pose.swivel = mix(blend.from.swivel, pose.swivel, t)
      }
    }
  }
  return { id, state, entering, pose, blend }
}

// Track only the visible room. Opening a floor, resuming a replay or
// reconnecting establishes a baseline, never a queue of imaginary arrivals.
export function liveMotion() {
  let previous, floor
  const tracks = new Map()
  const frames = []
  const breaks = terraceBreaks()
  function reset() {
    previous = null
    breaks.reset()
    tracks.clear()
    frames.length = 0
  }
  // Explicitly accepted local check-ins only. Never stage a remembered desk
  // from another floor, or interrupt a live request, replay or transfer.
  function visitBoard(id) {
    const i = previous?.people.findIndex((p) => p && p.id === id) ?? -1
    if (i < 0 || ['waiting', 'stale', 'end'].includes(previous.people[i].type)) return false
    const arrival = tracks.get(i)
    if ([...tracks.values()].some((t) => t.path && (t !== arrival || !t.enter || t.after))) return false
    try {
      const path = boardVisit(previous.plan, i)
      if (arrival?.enter && arrival.path) arrival.after = path
      else tracks.set(i, { board: true, path, id, start: previous.now })
      return true
    } catch {
      return false
    }
  }
  // Bring someone in as soon as their work, the weather or the view changes.
  // The return reuses the corridor they already hold.
  function terrace(plan, people, now, outside) {
    const resting = breaks.next(people, now)
    const [i, track] = [...tracks].find(([, t]) => t.terrace) ?? []
    if (track) {
      if (track.region !== outside?.region) tracks.delete(i)
      else if (track.called === undefined && (!free(people[i]) || !outside.open)) {
        track.called = now
        track.visit.shorten(now - track.start)
      }
      return
    }
    if (!resting || !outside?.open || tracks.size) return
    const dwell = breaks.begin(resting, now)
    const visit = terraceWalk(plan, outside.region, [resting.index], 'break', dwell)
    if (!visit) return
    const path = {
      get duration() {
        return visit.duration
      },
      sample: (age) => visit.sample(age)[0],
    }
    tracks.set(resting.index, {
      terrace: true,
      board: true,
      region: outside.region,
      visit,
      path,
      id: resting.id,
      start: now,
    })
  }
  function animate(plan, level, people, poses, now, connections, wall = Date.now(), outside) {
    if (level !== floor) reset()
    floor = level
    const changed = previous && (previous.people !== people || previous.plan !== plan)
    if (changed) {
      const ids = new Set(people.filter(Boolean).map((p) => p.id))
      const moved =
        plan !== previous.plan &&
        (plan.glass !== previous.plan.glass ||
          plan.garden !== previous.plan.garden ||
          plan.veranda !== previous.plan.veranda ||
          plan.form !== previous.plan.form ||
          plan.width !== previous.plan.width ||
          plan.depth !== previous.plan.depth ||
          plan.seats.length !== previous.plan.seats.length ||
          plan.seats.some(([x, z], i) => x !== previous.plan.seats[i][0] || z !== previous.plan.seats[i][1]))
      if (moved) frames.length = 0
      frames.length = people.length
      // One walking route at a time keeps simultaneous arrivals out of
      // each other's paths. Other desks greet from their chairs.
      for (const [i, track] of tracks) {
        if (people[i]?.id !== track.id || moved || faceOf(previous.plan.looks[i]) !== faceOf(plan.looks[i])) {
          tracks.delete(i)
        }
      }
      for (const [i, p] of people.entries()) {
        const old = previous.people[i]
        const enter = !!p && !old && !previous.people.some((q) => q?.id === p.id)
        const leave = !p && !!old && !ids.has(old.id) && previous.plan.looks[i] === plan.looks[i]
        if ((!enter && !leave) || p?.type === 'waiting') continue
        const full = !!(enter ? p : old)?.invited
        // A quick Send home can catch someone mid-aisle or at the board.
        // Start the exit at that exact point if they're on their feet.
        const interrupted = leave && frames[i]?.entering && frames[i].pose
        const from =
          full &&
          interrupted &&
          !interrupted.sit &&
          (interrupted.opacity ?? 1) === 1 &&
          dist(interrupted.position, plan.lift) > 0.2
            ? interrupted
            : undefined
        let path
        const active = [...tracks.values()].find((track) => track.path)
        if ((!active || full) && (!interrupted || from)) {
          try {
            path = passage(plan, i, enter, full, from)
          } catch {
            // A crowded or edited aisle may have no collision-free exit.
          }
        }
        if (interrupted && !path) {
          tracks.set(i, { fade: interrupted, start: now })
          continue
        }
        let start = now
        if (path && active && !from)
          for (const t of tracks.values())
            start = Math.max(start, t.start + (t.path?.duration ?? 0) + (t.after?.duration ?? 0))
        tracks.set(i, { enter, id: p?.id, path, start, full })
      }
    }
    previous = { people, plan, now }
    terrace(plan, people, now, outside)
    let dock = 0
    const pairs = receipts(connections, wall)
    for (const [i, pose] of poses.entries()) {
      const p = people[i]
      if (p?.type === 'waiting') {
        // The request is live immediately, even on the walk to the desk.
        const beat = (Math.max(0, wall - (p.at ?? wall)) / 1000) % 8
        pose.wave = 1 - pulse(beat, 2.5, 3.2, 7.2, 8)
        const arrival = tracks.get(i)
        if (arrival?.enter) {
          // A queued entrance cannot leave a waiting desk invisible.
          if (arrival.start > now) tracks.delete(i)
          else arrival.after = undefined
        }
      }
      const track = tracks.get(i)
      let entering = false
      if (track) {
        if (track.after && now >= track.start + track.path.duration) {
          track.start += track.path.duration
          track.board = true
          track.enter = false
          track.path = track.after
          track.after = undefined
        }
        const age = now - track.start
        const { path, enter, fade } = track
        const duration = fade ? 0.4 : (path?.duration ?? 1.65)
        const time = enter ? duration - age : age
        if (fade && age < duration) {
          const t = smooth(age, 0, duration)
          const home = pose.chair
          Object.assign(pose, fade, { departing: true, opacity: (fade.opacity ?? 1) * (1 - t), attention: 0 })
          pose.chair = fade.chair.map((v, axis) => mix(v, home[axis], t))
          dock = Math.max(dock, (fade.lift ?? 0) * (1 - t))
          frames[i] = undefined
          continue
        } else if (track.board && age < duration) {
          entering = true
          Object.assign(pose, path.sample(age))
          pose.type *= 1 - smooth(Math.min(age, duration - age), 0, 0.39)
          pose.stretch = pose.ponder = 0
          if (pose.attention) pose.offer = 0
          if (track.terrace && pose.attention) callBack(pose, now - track.called)
        } else if (age < duration && (enter || age >= 0)) {
          entering = enter
          if (path) Object.assign(pose, path.sample(age))
          else if (p?.type !== 'waiting') pose.offer = pulse(time, 0.12, 0.55, 1.01, 1.62)
          pose.type *= 1 - smooth(time, 0, 0.39)
          pose.stretch = pose.ponder = 0
          pose.opacity ??= 1 - smooth(time, duration - 0.66, duration)
          dock = Math.max(dock, pose.lift ?? 0)
          pose.departing = !enter
          if (!enter && path) {
            pose.offer = pulse(age, 0.05, 0.47, 0.93, 1.43)
            pose.look = pose.offer * 0.35
            // Ease the chair back under the desk as its owner walks away.
            if (!track.full) pose.chair[1] += 0.68 * smooth(age, duration - 1, duration)
          }
        } else if (age < 0) {
          pose.departing = true
        } else tracks.delete(i)
      }
      const event = p && !entering && pairs?.get(p.id)
      if (event && !['stale', 'end', 'waiting'].includes(p.type))
        acknowledge(pose, p.id, event, people, plan.seats, i, wall)
      frames[i] = p || pose.departing ? transitionGesture(frames[i], p, pose, entering, now) : undefined
    }
    return dock
  }
  // Someone already outside finishes their walk before another scene starts.
  const outside = () => [...tracks.values()].some((t) => t.terrace)
  return { reset, animate, visitBoard, outside }
}
