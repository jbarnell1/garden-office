import { pulse } from './gesture-beats.js'
import { mix, smooth, dist } from './blocking.js'
import { faceOf } from './wardrobe.js'

// Choose one quiet beat per shared interval. Seats can be empty. A given
// character keeps a preferred gesture across layout changes and replays.
export function deskRhythm(plan, actors, states, time, work, occupied, selected = -1, busy = []) {
  const period = 14
  const slot = Math.floor(time / period)
  const age = time - slot * period
  const seats = plan.seats.length
  for (let i = 0; i < seats; i++) {
    const p = actors[i]
    if (
      busy.includes(i) ||
      !p ||
      (occupied && !occupied[i]) ||
      p.sit !== 1 ||
      p.departing ||
      p.attention ||
      p.wave ||
      p.offer ||
      p.contact ||
      p.talk ||
      p.stretch ||
      p.reading ||
      p.coffee ||
      p.swivel ||
      p.meetingSlide ||
      p.walk ||
      dist(p.position, plan.seats[i]) > 0.02
    )
      continue
    const state = states?.[i]
    if (states && (!state || ['waiting', 'dependency', 'end', 'stale'].includes(state))) continue
    const action = work?.[i]
    const phase = (time + 3.2 * i) % 9
    if (action && ['read', 'search', 'plan', 'test', 'github'].includes(action)) {
      const reviewing = action !== 'test'
      const scan = pulse(phase, 0.14, 0.93, 5.1, 5.88)
      p.document = reviewing ? scan : 0
      p.console = reviewing ? 0 : 1
      p.compare = action === 'github' ? scan : 0
      p.type *= 1 - scan
      p.ponder = 0
      p.mouse = 0
      p.look = (p.look ?? 0) + scan * (reviewing ? 0.115 * Math.sin(2.74 * phase) : 0.46)
      p.incline = (p.incline ?? 0) + scan * (reviewing ? 0.43 : 0.13)
      continue
    }
    if (action === 'teams' || action === 'collab') {
      const reply = pulse(phase, 0.12, 0.92, 3.32, 4.35)
      p.look = (p.look ?? 0) - 0.25 * reply
      p.listen = 0.53 * reply
      p.type *= 1 - reply
      p.mouse = 0
      continue
    }
    if (
      action ||
      i === selected ||
      i !== (slot + (busy.length ? 2 : 0)) % seats ||
      age > 6.5 ||
      (states && state !== 'idle' && !['working', 'write'].includes(state))
    )
      continue
    const face = faceOf(plan.looks[i])
    const turn = (Math.floor(slot / seats) + face) % 3
    const idle = state === 'idle'
    const free = pulse(age, 0.45, 1.27, 5.17, 6.27)
    if (!free) continue
    const rest =
      idle && turn === 2
        ? 'water'
        : (face === 1 || face === 5 || face === 8 || face === 11) && turn === 1
          ? 'glasses'
          : turn === 0
            ? 'drink'
            : 'tidy'
    p.type *= 1 - free
    p.mouse = (p.mouse ?? 0) * (1 - free)
    p.ponder = (p.ponder ?? 0) * (1 - free)
    p.settle = (p.settle ?? 0) * (1 - free)
    p.habit = rest
    p.station = (plan.floor * 2 + i) % 4
    p.reach = pulse(age, 1.11, 1.95, 4.56, 5.21)
    p.handBeat = pulse(age, 1.98, 2.94, 3.71, 4.54)
    p.tilt = pulse(age, 3, 3.26, 3.44, 3.75)
    const sign = rest === 'drink' ? -1 : 1
    p.look = (p.look ?? 0) + sign * 0.38 * free * (1 - p.handBeat)
    p.incline =
      0.23 * free * (1 - p.handBeat) + (rest === 'tidy' ? 0.3 : rest === 'drink' ? -0.12 : 0.04) * p.handBeat
  }
}

// The mug and wrist sample the same lifting arc from the saucer to the lip.
export function mugPoint(index, lift, tilt) {
  const development = index % 4 === 1
  return {
    x: mix(development ? -0.501 : -0.538, -0.02, lift),
    y: 0.748 + 0.32 * lift + 0.053 * Math.sin(Math.PI * lift) + 0.035 * tilt,
    z: mix(development ? 0.452 : 0.532, 0.232, lift) - 0.067 * Math.sin(Math.PI * lift),
  }
}

export function passingGlance(actors, occupied) {
  for (const [i, p] of actors.entries()) {
    if ((occupied && !occupied[i]) || !p?.walk || p.talk || p.coffee || p.attention) continue
    let best = 0
    for (const [j, other] of actors.entries()) {
      if (i === j || (occupied && !occupied[j]) || !other?.sit || other.attention || other.departing) continue
      const dx = other.position[0] - p.position[0],
        dz = other.position[1] - p.position[1]
      const ahead = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)
      const side = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)
      const near = p.walk * (1 - smooth(Math.hypot(dx, dz), 0.82, 1.94)) * smooth(ahead, -0.3, 0.36)
      if (near <= best) continue
      best = near
      p.passing = 0.52 * Math.tanh(side * 3) * near
      if (!other.contact && !other.wave && !other.ponder && !other.talk && !other.habit && !other.document)
        other.passing = -0.36 * Math.tanh(dx * 3) * near
    }
  }
}
