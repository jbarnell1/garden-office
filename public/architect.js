import { courtDepth, planFrontage } from './veranda-plan.js'
import { capacityOf, formOf, wingSlots } from './wing-plan.js'
import { conversation } from './shared-glance.js'
import { roomName } from './floor-names.js'
import { coffeeBreak, handoffBeat, readingBreak } from './gesture-beats.js'
import { preferredDesk, preferredDesks } from './preferred-desks.js'
import { dist, sequence, smooth, turn } from './blocking.js'
import { placeCentre } from './placement.js'
import { tripLength } from './cat-trip.js'
import { terraceWalk } from './terrace-walk.js'
import { onTerrace } from './terrace-talks.js'
export { capacityOf }
export const rideSeconds = 2.6
export const zones = ['intake', 'review', 'studio', 'github', 'planning', 'teams']
export const zoneNames = {
  intake: 'Reception',
  studio: 'Studio',
  github: 'GitHub',
  teams: 'Teams',
  review: 'Review',
  planning: 'Planning',
}
export const sampleRoles = ['intake', 'review', 'github', 'studio', 'planning', 'teams', 'studio', 'github']
// A session in a terminal is still open while it waits for its next message.
// Only its end is a departure, or somebody sending it home. The log forgets a
// silent session after twelve hours, in case its terminal closed without a
// word. A helper leaves soon after it rests.
export const deskHours = 12 * 3600000
// Claude Code itself says this one is still open, however quiet it has been.
export const reported = (p) => !!p.history?.at(-1)?.presence
const quietDesks = 12
export const isActive = (p, now) => {
  if (p.type === 'end' || p.retired || p.handled) return false
  if (p.invited) return p.type !== 'stale'
  if (p.type !== 'idle' && p.type !== 'stale') return true
  if (p.parent) return p.type === 'idle' && (!!p.crew || now - p.at < 120000)
  return reported(p) || now - p.at < deskHours
}
export function inferZone(p) {
  const activity = p?.history
    ?.slice()
    .reverse()
    .find((e) => ['plan', 'teams', 'github', 'test'].includes(e.type))
  return { plan: 'planning', teams: 'teams', github: 'github', test: 'review' }[activity?.type] ?? 'studio'
}
function random(key) {
  let n = 1779033703
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 3432918353)
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}
// Keep seat numbers stable through refreshes. A child tries its parent's floor
// first, then the first open desk. A host reservation outranks automatic seating.
export function allocate(
  sessions,
  previous = {},
  capacity = 4,
  now = Date.now(),
  pins = {},
  reviewSeat,
  homes,
  kept = new Set(),
) {
  // Not every host says goodbye. Keep the latest quiet sessions seated and let
  // older ones go, so a day of short runs doesn't build floor after floor.
  const quiet = sessions
    .filter((p) => !p.invited && !p.crew && !p.seat && !reported(p) && (p.type === 'stale' || (p.type === 'idle' && now - p.at >= 120000)))
    .sort((a, b) => b.at - a.at)
  const left = new Set(quiet.slice(quietDesks))
  const active = sessions.filter(
    (p) => (isActive(p, now) && !left.has(p)) || Object.values(pins).includes(p.id),
  )
  const occupied = new Map(),
    assigned = {}
  const take = (p, n, explicit = false) => {
    if (n === reviewSeat && !explicit) return
    if (!n || n < 1 || occupied.has(n) || assigned[p.id]) return
    occupied.set(n, p)
    assigned[p.id] = n
  }
  for (const [number, id] of Object.entries(pins)) {
    const p = active.find((v) => v.id === id)
    if (p) take(p, +number, true)
  }
  // A numbered host seat is local to a checkout. If two sessions request
  // the same number, keep its existing occupant across changing signal order.
  for (const p of active) if (p.seat && previous[p.id] === p.seat) take(p, p.seat, true)
  for (const p of active) take(p, p.seat, true)
  // An invitation reserves a place in the drawing, never a real hook seat.
  for (const p of active) if (p.invitedDesk) take(p, p.invitedDesk, true)
  for (const p of active) take(p, previous[p.id])
  const arrivals = active
    .filter((p) => !assigned[p.id])
    .sort((a, b) => Number(!!a.parent) - Number(!!b.parent) || a.at - b.at)
  const nearby = (p, desk) => {
    const base = Math.floor((desk - 1) / capacity) * capacity
    for (let i = 1; i <= capacity; i++) if (!kept.has(base + i)) take(p, base + i)
  }
  if (homes) {
    // Keep continuing occupants. Try all exact matches before seating a
    // second worker from the same checkout nearby. An empty home stays free.
    const preferences = preferredDesks(homes)
    const requests = arrivals.map((p) => [p, preferredDesk(p, preferences)]).filter(([, desk]) => desk)
    for (const [p, desk] of requests) take(p, desk)
    for (const [p, desk] of requests) if (!assigned[p.id]) nearby(p, desk)
  }
  for (const p of arrivals) {
    if (assigned[p.id]) continue
    const parent = assigned[p.parent]
    if (parent) nearby(p, parent)
    if (!assigned[p.id]) {
      let n = 1
      // Someone who is away still has their desk. A newcomer sits elsewhere.
      while (occupied.has(n) || n === reviewSeat || kept.has(n)) n++
      take(p, n)
    }
  }
  return { assigned, occupied }
}
export function dimensions(key, level, capacity) {
  const rand = random(key + '-' + level)
  const plus = () => Math.floor(rand() * 5) * 0.2
  return {
    width: [0, 0, 10, 11, 12.4, 14, 16.4][capacity] + plus(),
    depth: (capacity < 3 ? 7.6 : capacity <= 4 ? 10.2 : 11.4) + plus(),
    deskShift: 0,
    glass: level % 2 === 0,
    garden: true,
  }
}
// Preserve placed desks first. On a new plan, linked-folder workers get
// first choice across the court without carrying any checkout identifiers.
export function generate(key, level, roles, config, prior = [], colleagues = [], offsite = []) {
  // "interior" is the depth a person chose. The building adds a garden court.
  const { width, depth: interior, deskShift } = config
  const court = courtDepth(width),
    depth = interior + court
  const capacity = capacityOf(width, interior)
  const form = formOf(capacity, config.linked)
  const w = width / 2,
    d = depth / 2
  if (roles.length > capacity) throw Error('Choose a larger footprint for this team.')
  const rand = random(key + '/' + level)
  const offset = () => rand() * 0.18 - 0.09
  const front = d - court - 2.42 + offset()
  const rear = -d + 2.6 + offset()
  const slots = [
    [-w + 2.69 + deskShift, front],
    [w - 2.35 + offset(), -d + 1.72],
    [-w + 2.64 + offset(), rear],
    [-w + 5.77 + offset(), front + offset()],
    [-w + 5.67 + offset(), rear + 0.46],
    [-w + 8.93 + offset(), front + offset()],
  ].slice(0, capacity)
  wingSlots(slots, { form, width, depth, interior })
  const priorities = {
    intake: [0, 3, 5],
    review: [1, 2, 4],
    planning: [4, 2, 3, 0],
    teams: [2, 5, 0],
    studio: [3, 0, 5, 4],
    github: [5, 3, 4, 0],
  }
  const bays = roles.map(() => -1),
    free = new Set(slots.keys())
  for (let i = 0; i < bays.length; i++) if (free.delete(prior[i])) bays[i] = prior[i]
  const visiting = (i) => Number(form === 'court' && !!offsite[i])
  const order = roles
    .map((_, i) => i)
    .sort((a, b) => visiting(b) - visiting(a) || zones.indexOf(roles[a]) - zones.indexOf(roles[b]))
  for (const i of order) {
    if (bays[i] >= 0) continue
    let top = -Infinity
    for (const slot of free) {
      const rank = priorities[roles[i]].indexOf(slot)
      let score = (rank < 0 ? 0 : 9 - 2 * rank) + rand()
      if (visiting(i) && slots[slot][0] > w) score += 12
      for (let j = 0; j < bays.length; j++) {
        if (i === j || bays[j] < 0) continue
        const linked = colleagues[i] === j || colleagues[j] === i
        const builders = ['studio', 'github']
        const cluster = builders.includes(roles[i]) && builders.includes(roles[j])
        if (linked || cluster) score -= dist(slots[slot], slots[bays[j]]) * (linked ? 1.32 : 0.64)
      }
      if (score > top) {
        bays[i] = slot
        top = score
      }
    }
    free.delete(bays[i])
  }
  const floor = roles.includes('planning') ? 1 : roles.includes('intake') ? 0 : level % 2
  const glass = config.glass && bays.includes(1)
  const name = roomName(roles)
  const stations = bays.map((i) => slots[i])
  const plan = {
    ...config,
    depth,
    interior,
    bed: [0, 0.79 - court / 2],
    form,
    // "floor" selects the room layout. A planning room can be at street level.
    floor,
    storey: level,
    name,
    glass,
    zones: roles,
    bays,
    stations,
    frontage: planFrontage({ ...config, depth, court }, stations, level),
    capacity,
  }
  return { ...plan, bed: placeCentre(plan) }
}

function seatedCast(plan) {
  return plan.seats.map((p) => ({
    position: p,
    chair: p,
    yaw: 0,
    swivel: 0,
    sit: 1,
    type: 1,
    meetingSlide: 0,
  }))
}

// One person takes a break outside, or two talk or look over a change together.
// Without a clear route to the terrace, everyone stays indoors.
function terraceStory(plan, kind, ids, region) {
  const use = { porch: 'review', patio: 'chat' }[kind] ?? 'break'
  const visit = terraceWalk(plan, region, ids, use, use === 'break' ? 10 : 9)
  if (!visit) return
  const { arrival, leave, routes } = visit
  const guest = ids[0] === plan.seats.length
  const duration = visit.duration + (guest ? rideSeconds : 0)
  const chapters = [0, 0.7, arrival, leave, duration - 1.2]
  return {
    kind,
    region,
    chapters,
    duration,
    ids,
    routes,
    sample(t) {
      const actors = seatedCast(plan)
      const poses = visit.sample(Math.min(t, visit.duration))
      const away = smooth(t, 0, 0.4) * (1 - smooth(t, visit.duration - 0.4, visit.duration))
      for (const [j, i] of ids.entries()) actors[i] = { ...poses[j], type: guest && !j ? 0 : 1 - away }
      if (use === 'chat') conversation('visit', actors[ids[0]], actors[ids[1]], t - arrival - 0.4)
      if (guest) actors[ids[0]].yaw = turn(actors[ids[0]].yaw, 0, smooth(t, visit.duration - 0.5, visit.duration))
      return {
        actors,
        participants: ids,
        stage: chapters.filter((at) => t >= at).length - 1,
        ride: guest ? smooth(t, visit.duration, duration) : 0,
      }
    },
  }
}

// All actors share the room. Only the participants leave their assigned desks.
export function choreography(plan, kind, first = 0, second = 1, region = 'cascadia') {
  if (onTerrace(kind)) {
    const pair = kind !== 'terrace' && (plan.seats.length > 1 || first === plan.seats.length)
    return (
      terraceStory(plan, pair ? kind : 'terrace', pair ? [first, second] : [first], region) ??
      choreography(plan, 'coffee', first, second)
    )
  }
  // A solo break still uses the pair path solver. Keep only the real rig
  // when projecting its frames onto a single-seat room.
  if (plan.seats.length === 1 && ['coffee', 'read'].includes(kind)) second = first
  if (kind === 'marmalade') {
    const chapters = [0, 2.2, 9.35, 13.85, 19.8, 24, 27.1]
    return {
      kind,
      chapters,
      duration: tripLength,
      ids: [],
      routes: [],
      sample(t) {
        return {
          actors: seatedCast(plan),
          participants: [],
          stage: chapters.filter((at) => t >= at).length - 1,
        }
      },
    }
  }
  if (
    plan.seats[first] &&
    ['board', 'review'].includes(kind) &&
    plan.seats[first][0] > plan.seats[second][0]
  ) {
    ;[first, second] = [second, first]
  }
  const ids = [first, second]
  const participants = ['lift', 'returnLift', 'read', 'coffee'].includes(kind) ? [first] : ids
  const arrival = first === plan.seats.length
  const a = arrival ? plan.lift : plan.seats[first],
    b = plan.seats[second] ?? a
  const bystanders = plan.seats.flatMap(([x, z], i) => (ids.includes(i) ? [] : [{ x, z, w: 0.3, d: 0.3 }]))
  const action = arrival
    ? 'visit'
    : ({ lift: 'coffee', returnLift: 'coffee', brief: 'visit', deliver: 'visit', read: 'coffee' }[kind] ??
      kind)
  let clip
  for (const dir of [-1, 1]) {
    try {
      const reading =
        kind === 'read' ? { coffee: [plan.nook[0] - 0.55, plan.nook[1] + 0.97], cafe: plan.nook } : {}
      const lift =
        kind === 'lift' || kind === 'returnLift'
          ? { coffee: plan.lift, cafe: [plan.lift[0] - 0.68, plan.lift[1]] }
          : {}
      clip = sequence(
        {
          ...plan,
          ...reading,
          ...lift,
          arrival,
          seats: [a, b],
          visitor: [b[0] + dir * 1.04, b[1] - 0.03],
          bystanders,
        },
        action,
      )
      break
    } catch (e) {
      if (dir === 1) throw e
    }
  }
  const returning = kind === 'returnLift'
  const start = returning ? clip.chapters[3] - 0.22 : 0
  const duration = kind === 'lift' ? clip.chapters[2] + 0.2 + rideSeconds : clip.duration - start
  return {
    ...clip,
    kind,
    ids,
    chapters: returning ? clip.chapters.map((t) => t - start) : clip.chapters,
    duration,
    sample(t) {
      const frame = clip.sample(t + start)
      const actors = seatedCast(plan)
      for (const [j, i] of ids.entries()) {
        if (i === first && j === 1) continue
        actors[i] = frame.actors[j]
      }
      // Travel happens only at the tail of a walk. The next walk starts
      // with the rider already docked, including on the return journey.
      const ride = kind === 'lift' || arrival ? smooth(t, duration - rideSeconds, duration) : 0
      if (kind === 'lift' || returning) actors[first].coffee = 0
      if (kind === 'lift') actors[first].yaw = turn(actors[first].yaw, 0, ride)
      if (arrival)
        actors[first].yaw = turn(
          actors[first].yaw,
          0,
          smooth(t, duration - rideSeconds - 0.5, duration - rideSeconds),
        )
      if (returning) actors[first].yaw = turn(0, actors[first].yaw, smooth(t, 0, 0.35))
      const since = t - clip.chapters[2]
      if (kind === 'coffee') coffeeBreak(actors[first], plan, since)
      if (kind === 'read') readingBreak(actors[first], since, clip.chapters[3] - t)
      const card =
        kind === 'deliver' || kind === 'brief'
          ? handoffBeat(kind, actors[first], actors[second], since)
          : undefined
      if (participants.length === 2) conversation(kind, actors[first], actors[second], since)
      return { actors, stage: frame.stage, participants, ride, card }
    },
  }
}
