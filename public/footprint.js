import { entrance, frontSweep, terracePlan } from './veranda-plan.js'
import { loungeLine, studioEdge, tread } from './levels.js'

// One continuous outline for the ground a floor stands on. It leaves the
// right-hand wall, turns the corner of the café bay, sweeps in to the head
// of the stair, wraps the recessed garden and returns to the café wall.
// Slab, boards, trim, handrail, foundation, planting and routes read this.
const { PI, sin, cos, min, max, hypot, ceil, abs } = Math

export const terraceWalkWidth = 0.74
const arc = (x, z, r, from, to, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n
    return [x + r * cos(a), z + r * sin(a)]
  })
function bezier(a, b, c, e, n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      s = 1 - t
    return [0, 1].map((k) => s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * e[k])
  })
}
// Drop repeated points where two pieces of the outline meet.
const joined = (...parts) =>
  parts.flat().filter((p, i, all) => !i || hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 1e-4)

export function footprint(plan, region) {
  const { frontage, width, depth } = plan
  if (!frontage?.lounge) return
  const w = width / 2,
    d = depth / 2
  const { lounge, reach, court } = frontage
  const { bounds } = terracePlan(plan, region)
  const garden = {
    left: bounds.x - bounds.width / 2,
    right: bounds.x + bounds.width / 2,
    rear: bounds.z - bounds.depth / 2,
    front: bounds.z + bounds.depth / 2,
  }
  const edge = frontSweep(frontage)
  const front = (x) => d + edge(x)
  const sweep = (from, to) => {
    const n = max(2, ceil(abs(from - to) / 0.2))
    return Array.from({ length: n + 1 }, (_, i) => {
      const x = from + ((to - from) * i) / n
      return [x, front(x)]
    })
  }

  // The café corner, then the long curve towards the stair.
  const turn = min(1, reach + 0.3)
  const bay = joined([[w, d + reach - turn]], arc(w - turn, d + reach - turn, turn, 0, PI / 2, 9))
  const arrive = [entrance.right, d + entrance.step],
    depart = [entrance.left, d + entrance.step]
  // A narrow lip passes the stair. The walk widens in front of the water.
  const lip = garden.right + 0.15,
    outer = garden.front + terraceWalkWidth,
    west = min(-w - 1.07, garden.left - 0.78),
    side = d - court - 2.65
  const near = min(1.15, (outer - depart[1]) * 0.62),
    far = min(1.35, (outer - side) / 3)
  const around = joined(
    bezier(depart, [depart[0] - 0.5, depart[1]], [lip, depart[1] - 0.1], [lip, outer - near], 9),
    arc(lip - near, outer - near, near, 0, PI / 2, 7),
    arc(west + far, outer - far, far, PI / 2, PI, 10),
    arc(west + 0.5, side + 0.5, 0.5, PI, 1.5 * PI, 5),
    [[-w, side]],
  )
  const parapet = lounge.back - tread
  const cafe = joined([[w, parapet]], bay, sweep(w - turn, entrance.right))
  const steps = Array.from({ length: 41 }, (_, i) => {
    const x = -w + (width * i) / 40
    return [x, studioEdge(frontage, x)]
  })
  const down = (distance) => loungeLine(lounge, distance, w, front(lounge.left - distance))
  const upper = down(tread),
    lower = down(0)
  const r = 0.36
  const court_ = joined(
    [[garden.left, garden.rear], [garden.right, garden.rear]],
    arc(garden.right - r, garden.front - r, r, 0, PI / 2, 5),
    arc(garden.left + r, garden.front - r, r, PI / 2, PI, 5),
  )
  return {
    garden,
    court: court_,
    cafe,
    around,
    gate: [arrive, depart],
    steps,
    treads: [upper, lower],
    // Polygons for each level, open edges first.
    gallery: joined(steps, upper, sweep(lounge.left - tread, entrance.right), around),
    tread: joined(upper, sweep(lounge.left - tread, lounge.left), [...lower].reverse()),
    lounge: joined(lower, sweep(lounge.left, w - turn), [...bay].reverse()),
    // Everything the building covers, for terrain, trees and the camera.
    outline: joined([[-w, -d], [w, -d]], cafe, around),
    wrap: rectangle(west, lip, side, outer),
    bay: rectangle(lounge.left - tread, w, d - 0.3, d + reach),
  }
}
const rectangle = (a, b, c, e) => ({ x: (a + b) / 2, z: (c + e) / 2, width: b - a, depth: e - c })

export function within(polygon, x, z) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a, b] = polygon[i],
      [c, e] = polygon[j]
    if (b > z !== e > z && x < ((c - a) * (z - b)) / (e - b) + a) inside = !inside
  }
  return inside
}

export function distanceTo(line, x, z) {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      [c, e] = line[i]
    const u = c - a,
      v = e - b
    const t = max(0, min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
    best = min(best, hypot(x - a - t * u, z - b - t * v))
  }
  return best
}

// A parallel line, on the outer side for a positive distance.
export function offsetLine(line, distance) {
  return line.map(([x, z], i) => {
    const a = line[max(0, i - 1)],
      b = line[min(line.length - 1, i + 1)]
    const u = b[0] - a[0],
      v = b[1] - a[1],
      l = hypot(u, v) || 1
    return [x + (v / l) * distance, z - (u / l) * distance]
  })
}

// Cut straight rows of boards to any outline, with openings. Every place an
// edge turns back starts a new row, so each piece has four plain corners.
export function boards(polygons, height, origin) {
  const marks = []
  for (const points of polygons)
    points.forEach((p, i) => {
      const a = points.at(i - 1)[1] - p[1],
        b = points[(i + 1) % points.length][1] - p[1]
      if (a * b >= -1e-12) marks.push(p[1])
    })
  const low = min(...marks),
    high = max(...marks)
  const first = Math.floor((low - origin) / height),
    last = ceil((high - origin) / height)
  for (let i = first; i <= last; i++) marks.push(origin + i * height)
  const rows = marks.filter((z) => z >= low && z <= high).sort((a, b) => a - b)
  const cross = (z) => {
    const hits = []
    for (const points of polygons)
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [a, b] = points[i],
          [c, e] = points[j]
        if (b > z !== e > z) hits.push(((c - a) * (z - b)) / (e - b) + a)
      }
    return hits.sort((a, b) => a - b)
  }
  // An edge may curve on its way across a row. Keep the corners that matter.
  const bends = polygons.flat().map(([, z]) => z).sort((a, b) => a - b)
  const chain = (levels, hits, k) => {
    const kept = [[hits[0][k], levels[0]]]
    for (let i = 1; i < levels.length; i++) {
      const [x, z] = kept.at(-1)
      const strays = (to) => {
        for (let j = i; j < to; j++)
          if (Math.abs(x + ((hits[to][k] - x) * (levels[j] - z)) / (levels[to] - z) - hits[j][k]) > 0.003) return true
        return false
      }
      let next = levels.length - 1
      while (next > i && strays(next)) next--
      kept.push([hits[next][k], levels[next]])
      i = next
    }
    return kept
  }
  const pieces = []
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    if (b - a < 1e-4) continue
    const top = cross(a + 1e-6),
      bottom = cross(b - 1e-6)
    if (top.length !== bottom.length) continue
    const row = Math.floor((a + 1e-6 - origin) / height)
    const inside = bends.filter((z, n) => z > a + 1e-4 && z < b - 1e-4 && z - (bends[n - 1] ?? -Infinity) > 1e-9)
    const levels = [a, ...inside, b],
      hits = [top, ...inside.map(cross), bottom]
    if (hits.some((row) => row.length !== top.length)) continue
    for (let k = 0; k + 1 < top.length; k += 2)
      pieces.push({
        row,
        near: a,
        far: b,
        a: [top[k], top[k + 1]],
        b: [bottom[k], bottom[k + 1]],
        left: chain(levels, hits, k),
        right: chain(levels, hits, k + 1),
      })
  }
  return pieces
}
