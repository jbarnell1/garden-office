// A small circuit in metres relative to the window seat. The couch and
// the perch have the same resting orientation, so every joint can settle
// before the long nap. No part of this clock depends on agent activity.
import { mix, ramp, smooth, turn, clear, dist, bearing } from './blocking.js'
import { pulse } from './gesture-beats.js'
import { curledYaw as rest, sofa, perch, dishes } from './cat-sites.js'

const { sin, cos, PI } = Math
const site = (x, y, z, yaw) => ({ x, y, z, yaw })
const edge = site(0.215, 0.478, 0.187, -0.7)
const rug = site(-0.388, 0.022, 0.93, -0.72)
// Back away from the chosen bowl, then spring in a straight line toward
// the post. A common launch point made the food route sidestep 70 cm.
function springboard(x, z) {
  const launch = site(x, 0.022, z, Math.atan2(perch.x - x, perch.z - z))
  return { launch, top: site(perch.x, perch.y, perch.z, launch.yaw) }
}
const fromWater = springboard(0.518, 1.008)
const fromFood = springboard(1.14, 1.247)
const home = site(0.22, edge.y, 0.222, rest)
// Approach the second bowl from the front so both feet clear the water.
function meal(food) {
  const yaw = food ? 2.93 : 2.255
  return site(dishes.x + (food ? 0.16 : -0.16) - 0.345 * sin(yaw), 0.022, dishes.z - 0.345 * cos(yaw), yaw)
}
export const perchLanding = 16.585
export const perchDeparture = 26.11
export const napStart = 20
export const napEnd = 24
export const tripLength = 29.5

// Stagger the hind and fore placements on the same side. The opposite
// pair follows half a stride later. Ground targets live in the room, so
// turning the spine cannot drag a planted paw through a corner.
export const limbs = [
  { front: false, side: -1, phase: 0 },
  { front: true, side: -1, phase: 0.24 },
  { front: false, side: 1, phase: 0.5 },
  { front: true, side: 1, phase: 0.74 },
]
// The runner ends partway through the turn. Place each paw on the
// surface underneath it, allowing a short blend at the woven edge.
export function rugHeight(z) {
  return 0.002 + 0.018 * (1 - smooth(z, 0.88, 0.94))
}
function anchor(p, limb) {
  const x = limb.side * (limb.front ? 0.052 : 0.062),
    z = limb.front ? 0.156 : -0.138
  const at = p.z - sin(p.yaw) * x + cos(p.yaw) * z
  return site(p.x + cos(p.yaw) * x + sin(p.yaw) * z, p.y < 0.04 ? rugHeight(at) : p.y, at, p.yaw)
}
function between(a, b, t) {
  return site(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t), turn(a.yaw, b.yaw, t))
}
function footpath(frame, time, duration, strides, route) {
  // Hold each contact through about two thirds of a cycle. Aim for the
  // middle of its support window and finish on four settled paws.
  const q = time / duration
  const cycle = q * (strides + 1.4) - 0.7
  const reach = (n, limb) => {
    const mid = n <= -0.25 ? 0 : n >= strides + 0.25 ? 1 : (n + 0.7) / (strides + 1.4)
    return anchor(route(mid), limb)
  }
  frame.paws = limbs.map((limb) => {
    const n = Math.floor(cycle - limb.phase) + limb.phase
    const lift = ramp(cycle - n, 0.31, 0.69)
    const a = reach(n, limb),
      b = reach(n + 1, limb)
    // Recover from toe-off with a lifted wrist, then reach and lower onto
    // the next stationary pad. Hind feet follow a slightly flatter arc.
    const swing = lift * lift * (3 - 2 * lift)
    const paw = between(a, b, swing)
    const height = Math.min(1, Math.hypot(a.x - b.x, a.z - b.z) / 0.19)
    const clearance = height * sin(PI * lift) ** 2 * (1.34 - 0.68 * lift)
    // Fold the wrist first, then extend the toes before touchdown.
    paw.flex = clearance * (1 - smooth(lift, 0.22, 0.72))
    paw.y += (limb.front ? 0.044 : 0.031) * clearance
    return paw
  })
  Object.assign(frame, route(q))
  const step = PI * 2 * cycle
  const strength = pulse(q, 0, 0.11, 0.88, 1)
  // Each end of the spine carries weight over the supporting limb.
  // Anticipate turns from the path, even when scrubbing in reverse.
  const look = 0.23 / duration
  const before = route(Math.max(0, q - look))
  const after = route(Math.min(1, q + look))
  frame.bend = strength * sin(after.yaw - before.yaw)
  frame.roll = -cos(step) * strength
  frame.sway = -sin(step) * strength
  // Each shoulder arcs up over its loaded foreleg as the hip drops.
  frame.bob = cos(2 * step - 0.34) * strength
}
// Three joined cubics describe the U turn in the clear strip of rug in
// front of the sofa. The tangent determines the heading through the turn.
function curve(a, b, c, d, u) {
  const v = 1 - u
  const at = (k) => a[k] * v * v * v + 3 * b[k] * v * v * u + 3 * c[k] * v * u * u + d[k] * u * u * u
  const dir = (k) => (b[k] - a[k]) * v * v + 2 * (c[k] - b[k]) * u * v + (d[k] - c[k]) * u * u
  return site(at('x'), mix(a.y, d.y, u), at('z'), Math.atan2(dir('x'), dir('z')))
}
function stroll(stop, q) {
  const pivot = site(-0.856, 0.022, 0.937, -PI)
  const u = q < 0.08 ? (q * q) / 0.1472 : q > 0.92 ? 1 - (1 - q) ** 2 / 0.1472 : (q - 0.04) / 0.92
  if (u < 0.29) return curve(rug, { x: -0.641, z: 1.219 }, { x: -0.856, z: 1.168 }, pivot, u / 0.29)
  if (u < 0.5)
    return curve(
      pivot,
      { x: -0.856, z: 0.782 },
      { x: -0.733, z: 0.695 },
      site(-0.51, 0.022, 0.695, PI / 2),
      (u - 0.29) / 0.21,
    )
  return curve(
    site(-0.51, 0.022, 0.695, PI / 2),
    { x: -0.14, z: 0.695 },
    { x: stop.x - 0.38 * sin(stop.yaw), z: stop.z - 0.38 * cos(stop.yaw) },
    stop,
    (u - 0.5) * 2,
  )
}

// A short gathering crouch precedes a ballistic flight. Forepaws leave
// before the hind legs push off. On landing the elbows and then the hocks
// absorb the load. The body continues forward as those feet take weight.
function leap(frame, t, duration, a, b) {
  const end = duration
  const u = ramp(t, 0, end)
  const ease = 0.075
  const dist =
    (t < 0
      ? (t + ease * 2) ** 2 / (4 * ease)
      : t > end
        ? duration + 2 * ease - (end + ease * 2 - t) ** 2 / (4 * ease)
        : t + ease) /
    (duration + 2 * ease)
  const along = t <= -2 * ease ? 0 : t >= end + 2 * ease ? 1 : dist
  Object.assign(frame, between(a, b, along))
  const flight = 4.905 * duration * duration * u * (1 - u)
  const high = b.y > a.y
  // Sight the landing before springing. Track the target as it drops
  // below the eyes, then release the gaze after the front paws arrive.
  const track = pulse(t, -0.435, -0.19, end + 0.027, end + 0.339)
  frame.sight = track * Math.atan2(frame.y + 0.23 - b.y, 0.26 + Math.hypot(frame.x - b.x, frame.z - b.z))
  frame.y = mix(a.y, b.y, u) + flight
  const gather = pulse(t, -0.41, -0.154, -0.114, 0.007)
  const front = pulse(t, end - 0.032, end + 0.086, end + 0.115, end + 0.405)
  const rear = pulse(t, end + 0.014, end + 0.125, end + 0.172, end + 0.438)
  frame.chest = -0.079 * gather - 0.094 * front
  frame.hip = -0.109 * gather - 0.091 * rear
  const pitch =
    (high ? -0.64 : -0.17) * pulse(t, -0.115, 0.034, 0.085, end * 0.62) +
    (high ? 0.22 : 0.57) * pulse(t, end * 0.34, end * 0.9, end, end + 0.161)
  frame.pitch = pitch
  frame.air = sin(PI * u)
  frame.paws = limbs.map((limb) => {
    const lead = limb.front
    const takeoff = lead ? -0.088 : 0
    const touch = end + (lead ? 0 : 0.084) + 0.009 * limb.side
    const f = ramp(t, takeoff, touch)
    const paw = anchor(frame, limb)
    const fold = pulse(f, 0, 0.24, 0.46, 0.84)
    const reach = lead ? -0.019 * fold + 0.109 * pulse(f, 0.43, 0.78, 0.89, 1) : -0.069 * sin(PI * f)
    paw.x += sin(paw.yaw) * reach
    paw.z += cos(paw.yaw) * reach
    paw.y += (lead ? -0.13 : 0.13) * sin(pitch) + (lead ? 0.09 : 0.061) * fold
    const contact = t < takeoff + 0.095 ? anchor(a, limb) : anchor(b, limb)
    const free = smooth(t, takeoff, takeoff + 0.095) * (1 - smooth(t, touch - 0.083, touch))
    paw.x = mix(contact.x, paw.x, free)
    paw.z = mix(contact.z, paw.z, free)
    paw.y = mix(contact.y, Math.max(frame.y - 0.04, paw.y), free)
    paw.yaw = turn(contact.yaw, paw.yaw, free)
    return paw
  })
}
function unfold(frame, a, b, u) {
  Object.assign(frame, between(a, b, smooth(u, 0.28, 0.94)))
  frame.rise = smooth(u, 0.17, 0.95)
  frame.awake = smooth(u, 0, 0.35)
  frame.stretch = pulse(u, 0.3, 0.55, 0.63, 0.93)
  frame.hip = 0.046 * frame.stretch
  frame.chest = -0.059 * frame.stretch
}

export function catTrip(time, food = false) {
  const t = Math.min(tripLength, Math.max(0, time))
  const stop = meal(food)
  const { launch, top } = food ? fromFood : fromWater
  const frame = {
    time: t,
    rise: 1,
    awake: 1,
    stretch: 0,
    hip: 0,
    chest: 0,
    pitch: 0,
    air: 0,
    sight: 0,
    roll: 0,
    sway: 0,
    bend: 0,
    bob: 0,
    dip: 0,
    lap: 0,
    ripple: 0,
    food,
  }
  if (t < 2.2) unfold(frame, sofa, edge, t / 2.2)
  else if (t < 3.5) leap(frame, t - 2.65, 0.404, edge, rug)
  else if (t < 9.3) footpath(frame, t - 3.5, 5.8, food ? 10.5 : 8.5, (q) => stroll(stop, q))
  else if (t < 13.8) {
    Object.assign(frame, stop)
    const dip = pulse(t, 9.45, 10.18, 12.84, 13.65)
    const lap = pulse(t, 10.2, 10.3, 11.11, 11.25) + pulse(t, 11.68, 11.78, 12.6, 12.71)
    frame.dip = dip
    frame.chest = -0.067 * dip
    frame.hip = -0.018 * dip
    const phase = (t - 10.2) * (food ? 2.5 : 3.8)
    frame.lap = lap * (1 - cos(phase * 2 * PI)) * 0.5
    // A ring travels out from contact, even as the chin moves back up.
    const ripple = phase - 0.46
    if (!food && ((ripple > 0 && ripple < 4) || (ripple > 6 && ripple < 9))) frame.ripple = ripple % 1
  } else if (t < 15.55) footpath(frame, t - 13.8, 1.75, 2.5, (q) => between(stop, launch, smooth(q, 0, 1)))
  else if (t < 17.1) leap(frame, t - 16.02, perchLanding - 16.02, launch, top)
  else if (t < 18.65) footpath(frame, t - 17.1, 1.55, 2.75, (q) => between(top, perch, smooth(q, 0, 1)))
  else if (t < napStart) unfold(frame, perch, perch, (napStart - t) / (napStart - 18.65))
  else if (t < napEnd) unfold(frame, perch, perch, 0)
  else if (t < 25.65) unfold(frame, perch, perch, (t - napEnd) / 1.65)
  else if (t < 27.15) leap(frame, t - perchDeparture, 0.54, perch, home)
  else unfold(frame, sofa, home, (tripLength - t) / (tripLength - 27.15))
  frame.paws ??= limbs.map((limb) => anchor(frame, limb))
  return frame
}

// Optional detour between the couch landing and breakfast. Use the actual
// occupied seats. A narrow aisle or a missing neighbour skips the detour.
export function catVisit(plan, occupied) {
  const [x, z] = plan.nook
  const start = [x + rug.x, z + rug.z]
  const chairs = plan.seats.map(([x, z]) => ({ x, z, w: 0.36, d: 0.35 }))
  const obstacles = [...plan.blocks, ...chairs]
  let best
  for (const [i, seat] of plan.seats.entries()) {
    if (!occupied?.[i]) continue
    for (const side of [-1, 1, 0]) {
      const to = side ? [seat[0] + 0.88 * side, seat[1] - 0.19] : [seat[0], seat[1] - 0.93]
      const length = dist(start, to)
      if (
        to[1] < start[1] - 0.04 ||
        length < 0.51 ||
        length > 5 ||
        length >= (best?.length ?? Infinity) ||
        !clear(start, to, obstacles, 0.285)
      )
        continue
      const outward = bearing(start, to)
      const target = site(to[0] - x, rug.y, to[1] - z, bearing(to, seat))
      const duration = length / 0.69
      const end = 2 * duration + 6.7
      const stops = [
        [0, rug],
        [0.86, { ...rug, yaw: outward }],
        [0.86 + duration, { ...target, yaw: outward }],
        [1.71 + duration, target],
        [4.31 + duration, target],
        [5.68 + duration, { ...target, yaw: outward + PI }],
        [5.68 + 2 * duration, { ...rug, yaw: outward + PI }],
        [end, rug],
      ]
      best = {
        length,
        end,
        index: i,
        sample(age) {
          const t = Math.min(end, Math.max(age, 0))
          const next = stops.findIndex(([at]) => at > t)
          const n = next < 0 ? stops.length - 1 : next
          const [a, from] = stops[n - 1],
            [b, to] = stops[n]
          const f = catTrip(3.5)
          f.time = t + 3.5
          f.watch = pulse(t, 1.5 + duration, 2.18 + duration, 3.86 + duration, 4.44 + duration)
          f.stretch = pulse(t, 2.32 + duration, 2.85 + duration, 3.07 + duration, 3.59 + duration)
          f.chest -= 0.054 * f.stretch
          f.hip += 0.041 * f.stretch
          footpath(f, t - a, b - a, n === 2 || n === 6 ? length / 0.354 : 1.35, (u) =>
            between(from, to, smooth(u, 0, 1)),
          )
          return f
        },
      }
    }
  }
  return best
}
