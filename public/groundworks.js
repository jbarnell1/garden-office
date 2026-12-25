import * as T from './three.js'
import { offsetLine } from './footprint.js'

// Geometry for anything that follows the building's outline. Curves come
// from footprint.js. This file only gives them boards, edges and thickness.
const { max, min, hypot, atan2 } = Math

/** Keep the part of a shape on one side of a line along x (0) or z (1). */
function trim(points, axis, at, side) {
  const out = []
  points.forEach((q, i) => {
    const p = points.at(i - 1)
    const from = (p[axis] - at) * side,
      to = (q[axis] - at) * side
    if (from > 0 !== to > 0) {
      const t = from / (from - to)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
    if (to > 0) out.push(q)
  })
  return out
}

// Flat boards and tiles as one surface, all facing up. A board that meets the
// outline is cut along it, however sharply the edge curves across that board.
export function boardSurface(pieces, y, length, gap, phase = 0) {
  const position = [],
    normal = [],
    uv = [],
    index = []
  const list = []
  for (const { row, near, far, left, right } of pieces) {
    const lo = min(...left.map(([x]) => x)),
      hi = max(...right.map(([x]) => x))
    const shift = length > 1 ? ((((row % 3) + 3) % 3) / 3) * length : 0
    const from = Math.floor((lo - phase - shift) / length)
    const g = min(gap, (far - near) / 4) / 2
    const strip = trim(trim([...left, ...right.toReversed()], 1, near + g, 1), 1, far - g, -1)
    for (let i = from; phase + shift + i * length < hi; i++) {
      const u = phase + shift + i * length
      const cut = trim(trim(strip, 0, u + g, 1), 0, u + length - g, -1)
      if (cut.length > 2) list.push({ tone: i * 3 + row * 2, cut })
    }
  }
  return (tones) =>
    Array.from({ length: tones }, (_, tone) => {
      position.length = normal.length = uv.length = index.length = 0
      for (const { tone: t, cut } of list) {
        if (((t % tones) + tones) % tones !== tone) continue
        const k = position.length / 3
        for (const [x, z] of cut) {
          position.push(x, y, z)
          normal.push(0, 1, 0)
          uv.push(x * 0.68 + t * 0.31, z * 1.8)
        }
        const flat = cut.map(([x, z]) => new T.Vector2(x, z))
        for (const [a, b, c] of cut.length === 4 ? [[0, 1, 2], [0, 2, 3]] : T.ShapeUtils.triangulateShape(flat, [])) {
          const up = (flat[b].x - flat[a].x) * (flat[c].y - flat[a].y) - (flat[b].y - flat[a].y) * (flat[c].x - flat[a].x) < 0
          index.push(k + a, k + (up ? b : c), k + (up ? c : b))
        }
      }
      return geometry(position, normal, uv, index)
    })
}
function geometry(position, normal, uv, index) {
  const g = new T.BufferGeometry()
  for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size))
  g.setIndex([...index])
  return g
}

// A mitred moulding along any line: outer face, top, inner face and base.
// Smooth across a curve and square at the ends.
export function moulding(line, y, height, thickness, offset = 0) {
  const inner = offsetLine(line, offset - thickness / 2),
    outer = offsetLine(line, offset + thickness / 2)
  const lo = y - height / 2,
    hi = y + height / 2
  const position = [],
    normal = [],
    uv = [],
    index = []
  const faces = [
    [outer, lo, outer, hi, (n) => [n[0], 0, n[1]]],
    [outer, hi, inner, hi, () => [0, 1, 0]],
    [inner, hi, inner, lo, (n) => [-n[0], 0, -n[1]]],
    [inner, lo, outer, lo, () => [0, -1, 0]],
  ]
  const side = line.map((_, i) => {
    const dx = outer[i][0] - inner[i][0],
      dz = outer[i][1] - inner[i][1],
      l = hypot(dx, dz) || 1
    return [dx / l, dz / l]
  })
  for (const [a, ya, b, yb, facing] of faces) {
    let along = 0
    const k = position.length / 3
    line.forEach((p, i) => {
      if (i) along += hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1])
      const n = facing(side[i])
      position.push(a[i][0], ya, a[i][1], b[i][0], yb, b[i][1])
      normal.push(...n, ...n)
      uv.push(along * 0.68, ya, along * 0.68, yb + 0.06)
      const j = k + 2 * i
      if (i) index.push(j - 2, j - 1, j, j, j - 1, j + 1)
    })
  }
  for (const i of [0, line.length - 1]) {
    const k = position.length / 3
    const s = i ? 1 : -1
    const n = [-side[i][1] * s, 0, side[i][0] * s]
    for (const [p, h] of [[inner, lo], [outer, lo], [outer, hi], [inner, hi]]) {
      position.push(p[i][0], h, p[i][1])
      normal.push(...n)
      uv.push(h, p[i][0])
    }
    index.push(...(i ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]))
  }
  return geometry(position, normal, uv, index)
}

export function slab(polygon, holes, top, thickness) {
  const outline = (points) => points.map(([x, z]) => new T.Vector2(x, -z))
  const shape = new T.Shape(outline(polygon))
  shape.holes = holes.map((hole) => new T.Path(outline(hole)))
  const solid = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false })
    .rotateX(-Math.PI / 2)
    .translate(0, top - thickness, 0)
  // Keep an index, so one slab doesn't expand every shared vertex around it.
  return solid.setIndex(Array.from({ length: solid.attributes.position.count }, (_, i) => i))
}

// Even stations along a line, both ends included.
export function stations(line, spacing) {
  const lengths = [0]
  for (let i = 1; i < line.length; i++)
    lengths.push(lengths[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const total = lengths.at(-1),
    count = max(1, Math.round(total / spacing))
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = (total * i) / count
    const k = max(1, lengths.findIndex((l) => l >= s - 1e-9))
    const t = (s - lengths[k - 1]) / (lengths[k] - lengths[k - 1] || 1)
    const [a, b] = [line[k - 1], line[k]]
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: atan2(-(b[1] - a[1]), b[0] - a[0]) }
  })
}

// Read any point along a line by its length, with the direction of travel.
export function tracer(line) {
  const lengths = [0]
  for (let i = 1; i < line.length; i++)
    lengths.push(lengths[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const length = lengths.at(-1)
  return {
    length,
    at(s) {
      const q = min(length, max(0, s))
      let k = 1
      while (k < line.length - 1 && lengths[k] < q) k++
      const span = lengths[k] - lengths[k - 1] || 1
      const [a, b] = [line[k - 1], line[k]]
      const t = (q - lengths[k - 1]) / span
      const dx = (b[0] - a[0]) / span,
        dz = (b[1] - a[1]) / span
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx, dz, yaw: atan2(-dz, dx) }
    },
  }
}
