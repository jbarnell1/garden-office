import { bodyRadius } from './walk-ground.js'

// How a visitor moves. Metres, seconds and radians, with no scene or DOM.
// Yaw follows the people in the room: 0 looks toward the front, along +z.
export const eyeHeight = 1.56
export const pace = { walk: 1.9, fast: 3.3 }
export const lookLimit = 1.35
const personRadius = 0.27
const longestStep = 0.03

const { abs, atan2, cos, exp, hypot, max, min, PI, sin } = Math
export const wrap = (a) => atan2(sin(a), cos(a))
export const ahead = (yaw) => [sin(yaw), cos(yaw)]
/** The line of sight, as a direction. */
export const sightline = ({ yaw, pitch }) => [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)]
export const toward = (from, to) => atan2(to[0] - from[0], to[1] - from[1])

export function visitorAt(field, x, z, yaw = 0) {
  const spot = field.open(x, z) ? [x, z] : field.nearest(x, z)
  if (!spot) return
  return { x: spot[0], z: spot[1], y: field.height(...spot) + eyeHeight, yaw, pitch: 0, vx: 0, vz: 0 }
}

export function look(v, dx, dy, speed = 0.0023) {
  v.yaw = wrap(v.yaw - dx * speed)
  v.pitch = max(-lookLimit, min(lookLimit, v.pitch - dy * speed))
}

/**
 * One frame. A long pause becomes many short steps, so nothing is ever
 * crossed between two pictures. People never wait for a visitor: the visitor
 * is the one who gives way.
 */
export function walkStep(v, intent, dt, field, people = []) {
  const time = min(0.25, max(0, dt))
  const size = max(1, hypot(intent.forward, intent.side))
  const speed = intent.fast ? pace.fast : pace.walk
  const [fx, fz] = ahead(v.yaw)
  const wantX = ((fx * intent.forward - fz * intent.side) / size) * speed,
    wantZ = ((fz * intent.forward + fx * intent.side) / size) * speed
  const ease = 1 - exp(-time * 11)
  v.vx += (wantX - v.vx) * ease
  v.vz += (wantZ - v.vz) * ease
  if (hypot(v.vx, v.vz) < 0.01 && !intent.forward && !intent.side) v.vx = v.vz = 0
  if (!field.stands(v.x, v.z)) settle(v, field)
  const steps = max(1, Math.ceil((hypot(v.vx, v.vz) * time) / longestStep))
  const near = personRadius + bodyRadius
  for (let n = 0; n < steps; n++) {
    let dx = (v.vx * time) / steps,
      dz = (v.vz * time) / steps
    for (const [px, pz] of people) {
      const ox = v.x - px, oz = v.z - pz, d = hypot(ox, oz)
      if (d > near || d < 1e-6) continue
      const inward = (dx * ox + dz * oz) / d
      if (inward < 0) {
        dx -= (inward * ox) / d
        dz -= (inward * oz) / d
      }
      // Someone walking into this spot eases the visitor aside.
      const push = min(near - d, (0.9 * time) / steps)
      dx += (ox / d) * push
      dz += (oz / d) * push
    }
    const from = field.height(v.x, v.z)
    const [x, z] = glide(v, dx, dz, (x, z) => {
      const spot = field.fit(x, z)
      return spot && abs(field.height(...spot) - from) < 0.22 && field.stands(...spot) ? spot : undefined
    })
    const went = [x - v.x, z - v.z]
    // What a wall took from the stride is gone. What runs along it carries on.
    if (time) {
      const along = hypot(dx, dz) ? hypot(...went) / hypot(dx, dz) : 1
      if (along < 0.98) [v.vx, v.vz] = went.map((d) => (d * steps) / time)
    }
    v.x = x
    v.z = z
  }
  const y = field.height(v.x, v.z) + eyeHeight
  v.y = abs(y - v.y) < 0.002 ? y : v.y + (y - v.y) * (1 - exp(-time * 12))
  return v.vx !== 0 || v.vz !== 0 || v.y !== y
}

// Slide along whatever is in the way. A railing met at an angle leads on
// instead of holding, and one met head on still stops.
const turns = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]
function glide(v, dx, dz, free) {
  const size = hypot(dx, dz)
  if (size < 1e-9) return [v.x, v.z]
  for (const turn of turns) {
    const spot = free(v.x + dx * cos(turn) + dz * sin(turn), v.z + dz * cos(turn) - dx * sin(turn))
    if (!spot) continue
    const x = spot[0] - v.x, z = spot[1] - v.z
    const onward = (x * dx + z * dz) / size
    if (onward < size * 0.12) continue
    const gone = hypot(x, z), most = min(size, onward * 1.7)
    if (gone >= most) return [v.x + (x * most) / gone, v.z + (z * most) / gone]
    const more = free(v.x + (x * most) / gone, v.z + (z * most) / gone)
    return more && hypot(more[0] - v.x, more[1] - v.z) <= size * 1.05 ? more : spot
  }
  return [v.x, v.z]
}

/** Where a stride of this length would end. Nothing is crossed on the way. */
export function strideAhead(v, intent, field, people, length = 1.4) {
  const to = { ...v, vx: 0, vz: 0 }
  const gone = () => hypot(to.x - v.x, to.z - v.z)
  for (let i = 0; i < 60 && gone() < length; i++) walkStep(to, intent, 1 / 30, field, people)
  return gone() > 0.12 ? { x: to.x, z: to.z, y: field.height(to.x, to.z) + eyeHeight } : undefined
}

// Furniture moved, a floor changed size or someone sat down right here.
export function settle(v, field) {
  // Somebody joining or a desk moving elsewhere is no reason to be shifted.
  if (field.stands(v.x, v.z)) return true
  const spot = field.nearest(v.x, v.z)
  if (!spot) return false
  ;[v.x, v.z] = spot
  v.vx = v.vz = 0
  return true
}

/** Follow a route from a click. Returns the intent, or nothing on arrival. */
export function followRoute(v, route, field) {
  // Brushing past something can leave the feet between two planned cells.
  const here = field.open(v.x, v.z) ? [v.x, v.z] : field.nearest(v.x, v.z, 0.15) ?? [v.x, v.z]
  const away = () => hypot(route[0][0] - v.x, route[0][1] - v.z)
  while (route.length && (away() < 0.07 || (route.length > 1 && field.line(here, route[1])))) route.shift()
  if (!route.length) return
  // Drifted off the line, or eased aside by someone: find the way again.
  if (!field.line(here, route[0])) {
    const again = field.route(here, route.at(-1))
    if (!again) return
    route.splice(0, route.length, ...again)
    if (route.length > 1) route.shift()
  }
  const turn = wrap(toward(here, route[0]) - v.yaw)
  // Slow into a corner so a tight gap is taken cleanly.
  const speed = min(1, 0.12 + away() * 2.4)
  return { forward: cos(turn) * speed, side: -sin(turn) * speed, fast: false }
}

/** Turn gently to face a point, or just to one side of it. True until there. */
export function face(v, [x, y, z], dt, instant, aside = 0, below = 0) {
  const yaw = wrap(toward([v.x, v.z], [x, z]) + aside - v.yaw)
  const pitch = max(-lookLimit, min(lookLimit, atan2(y - v.y, hypot(x - v.x, z - v.z)) - below)) - v.pitch
  const f = instant ? 1 : 1 - exp(-min(0.1, dt) * 7)
  if (abs(yaw) < 0.002 && abs(pitch) < 0.002) return false
  v.yaw = wrap(v.yaw + yaw * f)
  v.pitch += pitch * f
  return !instant
}

/** A good place to stand and talk: beside the desk, then across it. */
export function besidePerson(field, [px, pz], yaw = 0) {
  const spots = [[1.2, 0.5], [-1.2, 0.5], [1.25, 1.1], [-1.25, 1.1], [0.62, 1.95], [-0.62, 1.95], [0, 2.05], [1.2, -0.3], [-1.2, -0.3], [0, 1.2]]
  let best, least = Infinity
  for (const [i, [side, front]] of spots.entries()) {
    const x = px + side * cos(yaw) + front * sin(yaw),
      z = pz - side * sin(yaw) + front * cos(yaw)
    const spot = field.nearest(x, z, 0.8)
    if (!spot) continue
    const away = hypot(spot[0] - px, spot[1] - pz)
    const cost = hypot(spot[0] - x, spot[1] - z) * 4 + i * 0.12 + (away < 0.8 ? 5 : 0)
    if (cost < least) [best, least] = [spot, cost]
  }
  best ??= field.nearest(px, pz)
  return best && { x: best[0], z: best[1], yaw: toward(best, [px, pz]) }
}

/** The nearest thing in front of the visitor, from people and places. */
export function inFront(v, spots, reach = 2.6, cone = 0.34) {
  let best, least = Infinity
  for (const spot of spots) {
    const d = hypot(spot.x - v.x, spot.z - v.z)
    if (d > (spot.reach ?? reach)) continue
    const yaw = abs(wrap(toward([v.x, v.z], [spot.x, spot.z]) - v.yaw))
    const pitch = abs(atan2(spot.y - v.y, max(0.3, d)) - v.pitch)
    if (yaw > cone + 0.12 / max(0.4, d) || pitch > 0.62) continue
    const cost = yaw + pitch * 0.3 + d * 0.06
    if (cost < least) [best, least] = [spot, cost]
  }
  return best
}

/** Where on the edge of the view an arrow should point, or nothing in view. */
export function edgeArrow(v, x, z, half = 0.5) {
  const turn = -wrap(toward([v.x, v.z], [x, z]) - v.yaw)
  return abs(turn) < half ? undefined : { side: turn > 0 ? 'right' : 'left', turn: min(1, abs(turn) / PI) }
}

/** Where a click lands on walkable ground, following the ray from the eye. */
export function groundAhead(field, v, [dx, dy, dz], limit = 14) {
  if (dy > -0.03) return
  for (let t = 0.3; t < limit; t += 0.04) {
    const x = v.x + dx * t, z = v.z + dz * t
    const floor = field.height(x, z)
    if (v.y + dy * t <= (Number.isNaN(floor) ? -0.7 : floor)) return field.open(x, z) ? [x, z] : field.nearest(x, z, 0.7)
  }
}
