import { circulation, liftAxis } from './wing-plan.js'
import { groundHeight } from './levels.js'
import { bayCentre } from './veranda-plan.js'
import { dishes, perch } from './cat-sites.js'

// The gallery light stays in its own bay. On the entry floor a smaller
// board hangs between the window head and the reading perch.
export const lobbyBoard = { x: -1.96, y: 1.795, w: 1.18, h: 0.84 }

// All dimensions in metres, positions in floor (x,z) coordinates. +Z is forward.
export const liftDock = (halfWidth) => [halfWidth + 0.68, liftAxis]
export const mix = (a, b, t) => a + (b - a) * t
export const ramp = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)))
export const ease = (t) => t * t * (3 - 2 * t)
export const smooth = (t, a, b) => ease(ramp(t, a, b))
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
export const bearing = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1])
export const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

export function floorPlan({
  form,
  headquarters = false,
  veranda = false,
  bed = [0, 0.79],
  table,
  draft,
  telescope,
  lounge,
  width = 10,
  depth = 7.6,
  interior = depth,
  deskShift = 0,
  garden = true,
  glass = true,
  floor = 0,
  storey = floor,
  frontage,
  stations,
  zones,
  guest,
  castStart = 2 * floor,
  looks,
} = {}) {
  const w = width / 2,
    d = depth / 2
  const seats = stations ?? [
    [-w + 2.76 + deskShift, d - 2.66 - floor * 0.69],
    [w - 2.35, -d + 1.72],
  ]
  const desks = seats.map(([x, z]) => [x, z + 0.7])
  const cafe = [-w + 0.39, 0.42],
    coffee = [-w + 1.12, 0.48]
  table ??= frontage?.lounge ? [frontage.lounge.x, frontage.lounge.z] : [bayCentre(width), d - (veranda ? 0.52 : 1.76)]
  const stools = [-1, 1].map((s) => [table[0] + s * 0.97, table[1]])
  const host = seats[1] ?? seats[0]
  const visitor = [host[0] - 1.04, host[1] - 0.03]
  // Slide the whole reading bay toward the shelves in narrow rooms.
  // Keep the perch clear of the record cabinet and the board approach.
  const nook = [-w + Math.min(1.84, w - 2.8), -d + 0.55]
  const board = [
    [-1.05, -d + 1.24],
    [0.02, -d + 1.27],
  ]
  const study = { x: w - 4.08, z: -d + 3.37 }
  const passage = circulation({ width, depth, interior, form, headquarters })
  const extension = passage?.extension ?? 0
  const blocks = [...(passage?.voids ?? [])]
  function box(name, x, z, W, D) {
    blocks.push({ name, x, z, w: W / 2, d: D / 2 })
  }
  for (const [i, [x, z]] of desks.entries()) box('desk' + i, x, z, stations ? 2.04 : 1.72, 0.8)
  box('cafe', ...cafe, 0.65, 2.45)
  if (garden) box('planter', ...bed, headquarters ? 1.54 : 1.48, 1.54)
  if (headquarters && floor === 2) box('archive', 3.02, -d + 0.84, 3.29, 1.17)
  if (lounge) box('reading circle', ...lounge, 2.62, 1.67)
  if (draft) box('drafting', ...draft, 1.55, 1.18)
  if (telescope) box('observatory', ...telescope, 3.42, 3.42)
  if (glass) {
    box('left back', study.x, -d + 0.47, 0.07, 0.94)
    box('left front', study.x, -d + 2.92, 0.07, 0.9)
    box('fixed front', study.x + 1.35, study.z, 2.7, 0.07)
  }
  box('meeting table', ...table, 1.38, 1.16)
  box('nook', ...nook, 2.32, 0.86)
  box('cat tree', nook[0] + perch.x, nook[1] + perch.z, 0.68, 0.68)
  box('feeding mat', nook[0] + dishes.x, nook[1] + dishes.z, 0.62, 0.3)
  box('shelves', -w + 0.21, -d + 1.2, 0.42, 2.4)
  box('console', 0, -d + 0.25, 2.22, 0.5)
  const palm = frontage ? frontage.palm : [-w + 0.72, d - 0.66]
  if (palm) box('book palm', ...palm, 0.65, 0.65)
  box('back palm', w - 0.6, -d + 0.63, 0.6, 0.6)
  box('low garden', ...(frontage?.bed ?? [0.24, d - 0.29]), frontage?.bedLength ?? 1.92, 0.56)
  return {
    form,
    passage,
    extension,
    width,
    veranda,
    headquarters,
    draft,
    telescope,
    lounge,
    zones,
    guest,
    castStart,
    looks: seats.map((_, i) => looks?.[i] ?? (castStart + i) % 6),
    lift: liftDock(w + extension),
    floor,
    storey,
    frontage,
    nook,
    board,
    depth,
    interior,
    desks,
    seats,
    cafe,
    coffee,
    table,
    stools,
    visitor,
    bed,
    garden,
    glass,
    study,
    blocks,
  }
}

// Segment against inflated AABBs, including oblique corners. Used for both
// route planning and regression tests. No DOM or rendering dependencies.
export function clear(a, b, boxes, r = 0.255) {
  for (const { x, z, w, d } of boxes) {
    let near = 0,
      far = 1
    for (const [axis, mid, half] of [
      [0, x, w + r],
      [1, z, d + r],
    ]) {
      const v = b[axis] - a[axis]
      if (Math.abs(v) < 1e-8) {
        if (Math.abs(a[axis] - mid) > half) {
          near = 2
          break
        }
      } else {
        const lo = (mid - half - a[axis]) / v,
          hi = (mid + half - a[axis]) / v
        near = Math.max(near, Math.min(lo, hi))
        far = Math.min(far, Math.max(lo, hi))
      }
    }
    if (near <= far) return false
  }
  return true
}

// A visibility graph is small enough to rebuild for every furniture edit.
export function route(plan, from, to, obstacles = [], finish = roundedPath) {
  const boxes = [...plan.blocks, ...obstacles]
  let points = [from, to]
  for (const { x, z, w, d } of boxes)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const corner = [x + i * (w + 0.33), z + j * (d + 0.33)]
        if (
          corner[0] > -plan.width / 2 + 0.27 &&
          corner[0] < plan.width / 2 + (plan.extension ?? 0) - 0.27 &&
          Math.abs(corner[1]) < plan.depth / 2 - 0.27 &&
          clear(corner, corner, boxes)
        )
          points.push(corner)
      }
  const costs = points.map(() => Infinity),
    prev = [],
    seen = new Set()
  costs[0] = 0
  while (true) {
    let a = -1
    for (let i = 0; i < points.length; i++) if (!seen.has(i) && costs[i] < (costs[a] ?? Infinity)) a = i
    if (a < 0) throw Error('No safe aisle to this station')
    if (a === 1) break
    seen.add(a)
    for (let b = 0; b < points.length; b++) {
      if (seen.has(b)) continue
      const cost = costs[a] + dist(points[a], points[b])
      if (cost < costs[b] && clear(points[a], points[b], boxes)) {
        costs[b] = cost
        prev[b] = a
      }
    }
  }
  const path = []
  for (let n = 1; n != null; n = prev[n]) path.unshift(points[n])
  return finish(path, boxes)
}
export function roundedPath(path, boxes) {
  const rounded = [path[0]]
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1],
      b = path[i],
      c = path[i + 1]
    const rad = Math.min(0.24, dist(a, b) * 0.38, dist(b, c) * 0.38)
    const p = between(b, a, rad / dist(a, b)),
      q = between(b, c, rad / dist(b, c))
    const arc = Array.from({ length: 9 }, (_, i) => {
      const f = i / 8
      return between(between(p, b, f), between(b, q, f), f)
    })
    if (arc.every((v, i) => !i || clear(arc[i - 1], v, boxes))) rounded.push(...arc)
    else rounded.push(b)
  }
  rounded.push(path.at(-1))
  return measuredPath(rounded)
}
export function measuredPath(rounded) {
  const from = rounded[0], to = rounded.at(-1)
  const lengths = [0]
  for (let i = 1; i < rounded.length; i++) lengths.push(lengths.at(-1) + dist(rounded[i - 1], rounded[i]))
  const length = lengths.at(-1)
  function at(s) {
    if (s <= 0) return from
    if (s >= length) return to
    const k = lengths.findIndex((n) => n >= s)
    return between(rounded[k - 1], rounded[k], (s - lengths[k - 1]) / (lengths[k] - lengths[k - 1]))
  }
  return { length, points: rounded, at }
}
export function seatBlock([x, z], i) {
  return { name: 'chair' + i, x, z, w: 0.27, d: 0.27 }
}

// Long strides shorten double support. Both feet touch down while weight is
// transferred. The heel and toe pivots themselves are applied by the rig.
export function footfall(phase, side, step = 0.58, path) {
  const beat = phase / Math.PI
  const station = Math.floor((beat + (side < 0 ? 1 : 0)) / 2) * 2 - (side < 0 ? 1 : 0)
  const t = beat - station
  const release = 1.16 - 0.115 * (path?.cruise ?? 0)
  let swing = ramp(t, release, 2)
  const first = path && station < 0
  const last = path && station === path.count - 1
  if (first) swing = path.launch
  if (last) swing = path.settle
  const anchor = (k) =>
    path
      ? path.anchor(k, side)
      : {
          x: side * 0.084,
          z: (0.46 + k - beat) * step,
          yaw: 0,
        }
  const a = anchor(station),
    b = swing ? anchor(station + 2) : a
  const travel = ease(swing)
  const heel = station === 0 && path ? 0 : -0.202 * (1 - smooth(t, 0, 0.2))
  const toe =
    path && station >= path.count ? 0 : 0.64 * smooth(t, 0.72 - 0.13 * (path?.cruise ?? 0), release + 0.045)
  const pitch =
    heel +
    (first ? 0.29 * smooth(swing, 0, 0.25) : toe) * (1 - smooth(swing, 0, 0.67)) -
    (last ? 0 : 0.202 * smooth(swing, 0.58, 0.94))
  const lift =
    Math.sin(Math.PI * swing) ** (2 - 0.83 * (path?.cruise ?? 0)) * (0.05 + 0.026 * Math.cos(Math.PI * swing))
  return {
    x: mix(a.x, b.x, travel),
    z: mix(a.z, b.z, travel),
    yaw: turn(a.yaw, b.yaw, travel),
    lift: a.y === undefined ? lift : mix(a.y, b.y, travel) + lift +
      Math.abs(b.y - a.y) * Math.sin(Math.PI * swing),
    pitch,
  }
}

// Anchor contacts to the route through corners, including during scrubbing.
export function walking(r, back, elapsed, s, x, z, yaw) {
  const count = Math.max(2, Math.round(r.length / 0.58))
  // Shoes land on the actual tread. The hips follow a smoother line.
  const elevation = r.elevation?.(s)
  const step = r.length / count
  const forward = back ? r.length - s : s
  const time = back ? r.duration - elapsed : elapsed
  const stride = (0.46 + forward / step) * Math.PI
  const walk = smooth(time, 0, 0.36) * smooth(r.duration - time, 0, 0.36)
  const anchor = (k, side) => {
    const d = k <= 0 ? 0 : k >= count ? r.length : k * step
    const pos = back ? r.length - d : d
    const heading = bearing(r.at(pos - 0.22), r.at(pos + 0.22)) + (back ? Math.PI : 0)
    const boundary = k <= 0 || k >= count
    const angle = boundary ? turn(yaw, heading, walk) : heading
    const lateral = side * (boundary ? 0.098 : 0.084)
    const rest = boundary ? side * 0.03 : 0
    const point = r.at(pos)
    const dx = point[0] - x + lateral * Math.cos(angle) + rest * Math.sin(angle)
    const dz = point[1] - z - lateral * Math.sin(angle) + rest * Math.cos(angle)
    return {
      x: dx * Math.cos(yaw) - dz * Math.sin(yaw),
      z: dx * Math.sin(yaw) + dz * Math.cos(yaw),
      y: r.surface ? r.surface(point) - elevation : undefined,
      yaw: angle - yaw,
    }
  }
  // First and last swings have only half a step of floor travel. Time them
  // against the route's acceleration ramps to avoid throwing a foot forward.
  const timing = {
    count,
    anchor,
    cruise: smooth(r.length, 1.25, 2.6) * smooth(time, 0.2, 0.45) * smooth(r.duration - time, 0.14, 0.38),
    launch: ramp(time, 0.033, 0.18 + (0.54 * step) / r.speed),
    settle: ramp(time, r.duration - (0.18 + (0.3 * step) / r.speed), r.duration),
  }
  return {
    ...(elevation !== undefined && { elevation }),
    walk,
    stride,
    feet: [-1, 1].map((side) => footfall(stride, side, step, timing)),
  }
}
function journey(plan, index, kind) {
  const from = plan.seats[index],
    dest =
      kind === 'board'
        ? plan.board[index]
        : kind === 'review'
          ? plan.stools[index]
          : kind === 'coffee'
            ? plan.coffee
            : plan.visitor
  const chairs = plan.seats.map(([x, z], i) => seatBlock([x, z - 0.68], i))
  if (plan.arrival) chairs.shift()
  const other = 1 - index
  chairs.push(seatBlock(plan.stools[other], other + 2))
  if (kind !== 'review') chairs.push(seatBlock(plan.stools[index], index + 2))
  else {
    const [sx, sz] = dest
    chairs.push(seatBlock([sx + (index ? 1 : -1) * 0.62, sz], index + 2))
  }
  const path = route(plan, from, dest, [...chairs, ...(plan.bystanders ?? [])])
  const target =
    kind === 'board'
      ? [index ? -0.89 : 0.24, -plan.depth / 2 + 0.52]
      : kind === 'review'
        ? plan.table
        : kind === 'coffee'
          ? plan.cafe
          : plan.seats[1]
  const speed = 1.14 + 0.18 * smooth(path.length, 1.45, 3.5)
  const ground = overGround(path.at, ([x, z]) => groundHeight(plan, x, z), path.length)
  return { ...path, ...ground, dest, speed, yaw: bearing(dest, target), duration: path.length / speed + 0.36 }
}
// The height under each shoe and the height of the hips along one route. The
// hips follow a stride-long average, measured once, so three steps read as
// one even descent in either direction and at any playback speed.
export function overGround(at, surface, length) {
  const step = 0.03,
    span = 14
  let line
  const measure = () => {
    const count = Math.ceil(length / step) + 1
    const raw = Array.from({ length: count + 2 * span }, (_, i) =>
      surface(at(Math.max(0, Math.min(length, (i - span) * step)))),
    )
    return Array.from({ length: count }, (_, i) => {
      let sum = 0
      for (let k = -span + 1; k < span; k++) sum += raw[i + span + k] * (span - Math.abs(k))
      return sum / span ** 2
    })
  }
  const elevation = (s) => {
    line ??= measure()
    const at = Math.max(0, Math.min(line.length - 1, s / step))
    const i = Math.min(line.length - 2, Math.floor(at))
    return i < 0 ? line[0] : mix(line[i], line[i + 1], at - i)
  }
  return { surface, elevation }
}
// Check the two timelines together. If two paths cross, stagger getting
// up from the desks. Both walks can then run at their natural cadence.
export function distanceAlong(route, seconds) {
  const u = Math.max(0, Math.min(route.duration, seconds))
  const accel = (s) => (s < 0.36 ? (s * s) / 0.72 : s - 0.18)
  return u < route.duration / 2
    ? accel(u) * route.speed
    : route.length - accel(route.duration - u) * route.speed
}
// One reversible transfer for the swivel chair, meeting stool and live
// arrivals. Gather the feet, lean over them, then lift the hips. The rig
// uses the same setback as the route to keep both soles on the floor.
export function chairTransfer(phase, travel = 0.29) {
  const sit = 1 - smooth(phase, 0.38, 1)
  const slide = smooth(phase, 0, 0.45)
  const setback = travel * slide * sit
  const fold = smooth(phase, 0.13, 0.49) * (1 - smooth(phase, 0.49, 0.99))
  return { sit, slide, setback, fold, phase }
}

// Live arrivals and check-ins share the same chair transfer and planted
// contacts. Return trips face along the route, never rewind the walk cycle.
function deskRoute(plan, index, dest, obstacles = [], limit = Infinity, from) {
  const seat = plan.seats[index]
  const chairs = plan.seats.map(([x, z], i) => seatBlock([x, z - (index === i ? 0.68 : 0)], i))
  const path = route(plan, from?.position ?? seat, dest, [
    ...chairs,
    ...plan.stools.map(seatBlock),
    ...obstacles,
  ])
  const length = Math.min(path.length, limit)
  const speed = 1.31
  const at = (s) => path.at(Math.min(length, s))
  const ground = overGround(at, ([x, z]) => groundHeight(plan, x, z), length)
  const r = { length, speed, duration: length / speed + 0.36, at, ...ground }
  const stand = from ? 0.38 : 1.73
  const duration = stand + r.duration
  return {
    duration,
    sample(time, entering) {
      const transfer = chairTransfer(from ? 1 : ramp(time, 0.13, 1.26))
      const { sit, slide, setback } = transfer
      const elapsed = Math.max(0, Math.min(time - stand, r.duration))
      const s = distanceAlong(r, elapsed)
      const [x, z] = r.at(s)
      const heading = bearing(r.at(s - 0.34), r.at(s + 0.34)) + (entering ? Math.PI : 0)
      const yaw = turn(from?.yaw ?? 0, heading, smooth(time, from ? 0 : 1.26, stand + 0.15))
      return {
        position: [x, z - setback],
        chair: [seat[0], seat[1] - slide * (0.68 - 0.39 * sit)],
        sit,
        transfer,
        yaw,
        ...walking(r, entering, elapsed, s, x, z, yaw),
      }
    },
  }
}

export function passage(plan, index, entering, full = false, from) {
  // Keep the cab's two guard rails clear, even on the diagonal from the
  // review room. Observed arrivals still get their usual short introduction.
  const rails = full
    ? [-1, 1].map((side) => ({
        x: plan.lift[0] + 0.02,
        z: plan.lift[1] + side * 0.74,
        w: 0.67,
        d: 0.04,
      }))
    : []
  const walk = deskRoute(plan, index, plan.lift, rails, full ? Infinity : 1.88, from)
  const duration = walk.duration + (full ? 1.03 : 0)
  return {
    duration,
    sample(seconds) {
      const time = entering ? duration - seconds : seconds
      const pose = walk.sample(time, entering)
      if (full) {
        const dock = time - walk.duration
        pose.lift = smooth(dock, -2.05, -1.04) * (1 - smooth(dock, 0.52, 1.03))
        pose.opacity = 1 - smooth(dock, -0.04, 0.52)
        if (from) pose.chair[1] = mix(from.chair[1], plan.seats[index][1], smooth(time, 0.23, 1.42))
        else pose.chair[1] += 0.68 * smooth(time, 1.94, 2.98)
      }
      return pose
    },
  }
}

// A visiting worker comes from the glass lift, never from an invented desk.
// Reuse the normal planted feet and meeting-chair transfer on the way in.
export function tableArrival(plan) {
  const [a, b] = plan.stools[1]
  const path = route(plan, plan.lift, plan.stools[1], [
    ...plan.seats.map(seatBlock),
    seatBlock(plan.stools[0], -1),
    seatBlock([a + 0.62, b], -2),
  ])
  const speed = 1.31
  const ground = overGround(path.at, ([x, z]) => groundHeight(plan, x, z), path.length)
  const r = { ...path, ...ground, speed, duration: path.length / speed + 0.36 }
  return {
    duration: r.duration + 1.62,
    sample(seconds) {
      const elapsed = Math.max(0, Math.min(seconds, r.duration))
      const s = distanceAlong(r, elapsed)
      const [x, z] = r.at(s)
      const heading = bearing(r.at(s - 0.34), r.at(s + 0.34))
      const yaw = turn(heading, -1.09, smooth(seconds, r.duration - 0.11, r.duration + 0.42))
      const transfer = chairTransfer(1 - ramp(seconds - r.duration, 0.42, 1.62), 0.26)
      return {
        position: [x + transfer.setback, z],
        yaw,
        transfer,
        sit: transfer.sit,
        ...walking(r, false, elapsed, s, x, z, yaw),
        meetingSlide: transfer.slide,
      }
    },
  }
}

export function boardVisit(plan, index) {
  const dest = plan.board[plan.floor ? 1 : 0]
  const walk = deskRoute(plan, index, dest)
  const facing = bearing(dest, [plan.floor ? 0 : lobbyBoard.x, -plan.depth / 2 + 0.2])
  const duration = walk.duration * 2 + 3.8
  return {
    duration,
    sample(seconds) {
      const time = Math.min(seconds, duration - seconds)
      const pose = walk.sample(time, seconds > duration / 2)
      const pause = time - walk.duration
      pose.yaw = turn(pose.yaw, facing, smooth(pause, -0.14, 0.51))
      pose.look = Math.sin((seconds - walk.duration) * 2.05) * smooth(pause, 0.38, 0.81) * 0.2
      pose.offer = smooth(pause, 0.51, 1.42) * 0.76
      return pose
    },
  }
}

export function departures(routes) {
  const [a, b] = routes
  if (!b) return [0, 0]
  let best = [0, 0],
    gap = 0
  const limit = Math.max(a.duration, b.duration)
  for (let offset = 0; offset <= limit + 0.35; offset += 0.2) {
    for (const [x, y] of [
      [offset, 0],
      [0, offset],
    ]) {
      let closest = Infinity
      for (let t = 0; t <= limit + offset; t += 0.06) {
        const p = a.at(distanceAlong(a, t - x)),
          q = b.at(distanceAlong(b, t - y))
        closest = Math.min(closest, dist(p, q))
        if (closest <= gap) break
      }
      if (closest > 0.65) return [x, y]
      if (closest > gap) {
        gap = closest
        best = [x, y]
      }
    }
  }
  return best
}
export function sequence(plan, kind = 'visit') {
  const meeting = kind === 'review'
  const routes = [journey(plan, 0, kind), meeting || kind === 'board' ? journey(plan, 1, kind) : null]
  const begin = 2.45
  const delays = plan.bystanders ? departures(routes) : [0, 0]
  const reach = begin + Math.max(...routes.map((r, i) => (r ? r.duration + delays[i] : 0)))
  const gather = reach + (meeting ? 1.65 : 0.45)
  const depart = gather + (kind === 'coffee' ? 3.9 : 6.4)
  const home = depart + (meeting ? 1.65 : 0.45)
  const finish = home + reach - begin
  const duration = finish + 3.4
  const chapters = [0, begin - 1.75, gather, depart, duration - 1.85]
  function sample(t) {
    const chatting = smooth(t, gather - 0.35, gather + 0.4) * (1 - smooth(t, depart - 0.45, depart))
    const stage = chapters.filter((n) => t >= n).length - 1
    const actors = routes.map((r, i) => {
      const origin = plan.seats[i]
      const second = smooth(t, gather + 2.6, gather + 3.2)
      const talk = kind === 'coffee' ? 0 : chatting * (i === 0 ? 1 - second : second)
      const listen = kind === 'coffee' ? 0 : chatting - talk
      const base = {
        time: t,
        walk: 0,
        stride: 0,
        sit: 1,
        talk,
        listen,
        type: 0,
        wave: 0,
        coffee: 0,
        look: 0,
        position: origin,
        yaw: 0,
        chair: origin,
        swivel: 0,
        meetingSlide: 0,
      }
      if (!r) {
        const swivel =
          kind === 'visit' ? smooth(t, reach - 1.3, reach + 0.24) - smooth(t, home, home + 1.1) : 0
        return {
          ...base,
          type: 1 - swivel,
          swivel: Math.sign(plan.visitor[0] - origin[0]) * 1.28 * swivel,
          yaw: Math.sign(plan.visitor[0] - origin[0]) * 1.28 * swivel,
          look: Math.sign(plan.visitor[0] - origin[0]) * 0.28 * swivel,
        }
      }
      const back = t > (gather + depart) / 2
      const clock = (back ? begin + finish - t : t) - delays[i]
      const u = clock - begin
      const elapsed = Math.max(0, Math.min(r.duration, u))
      const s = distanceAlong(r, elapsed)
      const travelTime = back ? r.duration - u : u
      const drive = smooth(travelTime, -0.2, 0.13) * (1 - smooth(travelTime, 0.18, 0.53))
      const visitor = plan.arrival && i === 0
      const homeSeat = chairTransfer(visitor ? 1 : ramp(clock, 0.74, 2.01))
      const stool = meeting && chairTransfer(1 - ramp(u - r.duration, 0.42, 1.62), 0.26)
      const transfer = stool && stool.phase < 1 ? stool : homeSeat
      const [x, z] = r.at(s)
      const dir = bearing(r.at(s - 0.34), r.at(s + 0.34)) + (back ? Math.PI : 0)
      const yaw = turn(
        turn(0, dir, smooth(u, -0.44, 0.12)),
        r.yaw,
        smooth(u, r.duration - 0.11, r.duration + 0.42),
      )
      return {
        ...base,
        position: [x + (i ? 1 : -1) * (stool ? stool.setback : 0), z - homeSeat.setback],
        yaw:
          kind === 'board'
            ? turn(yaw, bearing(plan.board[i], plan.board[1 - i]), chatting * (0.56 + 0.22 * Math.sin(t * 2)))
            : yaw,
        look: kind === 'board' ? chatting * (i ? -0.24 : 0.21) : 0,
        chair: [origin[0], origin[1] - homeSeat.slide * (0.68 - 0.39 * homeSeat.sit)],
        sit: transfer.sit,
        transfer,
        type: visitor ? 0 : 1 - smooth(clock, 0.55, 1),
        drive,
        ...walking(r, back, elapsed, s, x, z, yaw),
        meetingSlide: stool ? stool.slide : 0,
        coffee: kind === 'coffee' ? chatting : 0,
      }
    })
    return { actors, stage }
  }
  return { duration, chapters, kind, routes, sample }
}
