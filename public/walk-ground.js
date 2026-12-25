// Where someone can stand, read from the triangles that are drawn. Every
// region, custom layout and decoration therefore blocks exactly what it
// covers. Plain arrays only, so the same survey runs in Node.
export const cell = 0.05
export const bodyRadius = 0.17
// Where a shoulder touches. Slightly inside the radius used to plan a route, so
// a planned route is never argued with on the way.
const touch = bodyRadius - 0.01
export const stepUp = 0.2
// Lights and garlands hang lower than a tall lintel, and people pass below them.
export const headroom = 1.3
export const lowest = -0.62
export const highestFloor = 0.22

/**
 * @typedef {{ position: ArrayLike<number>, index?: ArrayLike<number>|null, matrix: ArrayLike<number>, water?: boolean }} Part
 * @param {{x0:number,z0:number,x1:number,z1:number}} area
 * @param {Part[]} parts
 * @param {(x: number, z: number) => number} [garden] the ground outside, or NaN where nobody can stand
 */
export function surveyGround({ x0, z0, x1, z1 }, parts, garden) {
  const w = Math.ceil((x1 - x0) / cell),
    h = Math.ceil((z1 - z0) / cell)
  const floor = new Float32Array(w * h).fill(NaN)
  const water = new Float32Array(w * h).fill(NaN)
  const wall = new Uint8Array(w * h)
  const col = (x) => (x - x0) / cell - 0.5,
    row = (z) => (z - z0) / cell - 0.5

  // Visit the cells whose centres a triangle covers, with its height there.
  function fill(a, visit) {
    const ax = a[0], ay = a[1], az = a[2], bx = a[3], by = a[4], bz = a[5], cx = a[6], cy = a[7], cz = a[8]
    const u0 = col(ax), v0 = row(az), u1 = col(bx), v1 = row(bz), u2 = col(cx), v2 = row(cz)
    const area = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)
    if (Math.abs(area) < 1e-9) return
    const left = Math.max(0, Math.ceil(Math.min(u0, u1, u2))),
      right = Math.min(w - 1, Math.floor(Math.max(u0, u1, u2))),
      top = Math.max(0, Math.ceil(Math.min(v0, v1, v2))),
      bottom = Math.min(h - 1, Math.floor(Math.max(v0, v1, v2)))
    for (let v = top; v <= bottom; v++)
      for (let u = left; u <= right; u++) {
        const p = ((u - u0) * (v2 - v0) - (u2 - u0) * (v - v0)) / area
        const q = ((u1 - u0) * (v - v0) - (u - u0) * (v1 - v0)) / area
        if (p < -1e-6 || q < -1e-6 || p + q > 1 + 1e-6) continue
        const y = ay + p * (by - ay) + q * (cy - ay)
        visit(v * w + u, y, y)
      }
  }
  // A pane or a rail can be thinner than one cell. Its edges can't be missed.
  function trace(ax, ay, az, bx, by, bz, low, high, visit) {
    const u = col(ax), v = row(az), du = col(bx) - u, dv = row(bz) - v
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(du), Math.abs(dv)) * 1.5))
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        a = Math.round(u + du * t),
        b = Math.round(v + dv * t)
      if (a < 0 || b < 0 || a >= w || b >= h) continue
      const y = ay + (by - ay) * t
      visit(b * w + a, low ?? y, high ?? y)
    }
  }
  // Every triangle near anyone's feet or shoulders, once, where it really is.
  const heap = { solid: [], water: [] }
  for (const part of parts) {
    const { position: p, index, matrix: m } = part
    const flip = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]) < 0
    const at = new Float64Array(p.length)
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2]
      at[i] = m[0] * x + m[4] * y + m[8] * z + m[12]
      at[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
      at[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
    }
    const count = index ? index.length : p.length / 3
    const found = new Float64Array(count * 4)
    let n = 0
    for (let i = 0; i + 2 < count; i += 3) {
      const a = 3 * (index ? index[i] : i), b = 3 * (index ? index[i + 1] : i + 1), c = 3 * (index ? index[i + 2] : i + 2)
      const low = Math.min(at[a + 1], at[b + 1], at[c + 1]), high = Math.max(at[a + 1], at[b + 1], at[c + 1])
      if (high < lowest || low > headroom + highestFloor) continue
      const ex = at[b] - at[a], ey = at[b + 1] - at[a + 1], ez = at[b + 2] - at[a + 2]
      const fx = at[c] - at[a], fy = at[c + 1] - at[a + 1], fz = at[c + 2] - at[a + 2]
      const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx
      const size = Math.sqrt(nx * nx + ny * ny + nz * nz)
      if (!(size > 1e-12)) continue
      for (let k = 0; k < 3; k++) {
        found[n + k] = at[a + k]
        found[n + k + 3] = at[b + k]
        found[n + k + 6] = at[c + k]
      }
      n += 9
      found[n++] = low
      found[n++] = high
      found[n++] = ((flip ? -1 : 1) * ny) / size
    }
    if (n) heap[part.water ? 'water' : 'solid'].push(found.subarray(0, n))
  }
  const t = new Float64Array(9)
  function each(wanted, use) {
    for (const list of wanted ? heap.water : heap.solid)
      for (let i = 0; i < list.length; i += 12) {
        for (let k = 0; k < 9; k++) t[k] = list[i + k]
        use(t, list[i + 9], list[i + 10], list[i + 11])
      }
  }

  each(false, (t, low, high, up) => {
    if (up > 0.6 && high <= highestFloor)
      fill(t, (i, y) => {
        if (!(floor[i] >= y)) floor[i] = y
      })
  })
  // A shoe spans the joints between boards and the shadow gap at a step.
  // Raise a narrow dip to the lower of the two sides beside it.
  const flat = floor.slice()
  const reach = 3
  const side = (i, step) => {
    let top = NaN
    for (let k = 1; k <= reach; k++) if (!(flat[i + step * k] <= top)) top = flat[i + step * k] ?? top
    return top
  }
  for (let v = reach; v < h - reach; v++)
    for (let u = reach; u < w - reach; u++) {
      const i = v * w + u
      for (const step of [1, w]) {
        const level = Math.min(side(i, -step), side(i, step))
        if (!Number.isNaN(level) && !(floor[i] >= level)) floor[i] = level
      }
    }
  each(true, (t, low, high, up) => {
    if (Math.abs(up) > 0.6) fill(t, (i, y) => (water[i] = y))
  })
  const block = (i, low, high) => {
    if (high > floor[i] + stepUp && low < floor[i] + headroom) wall[i] = 1
  }
  each(false, (t, low, high, up) => {
    // Turned legs and rounded edges are mostly smaller than a cell.
    const u = Math.round(col(t[0])), v = Math.round(row(t[2]))
    if (u === Math.round(col(t[3])) && u === Math.round(col(t[6])) && v === Math.round(row(t[5])) && v === Math.round(row(t[8]))) {
      if (u >= 0 && v >= 0 && u < w && v < h) block(v * w + u, low, high)
      return
    }
    const steep = Math.abs(up) < 0.25
    if (!steep) fill(t, block)
    // Half of a wall reaches its full height along one edge only.
    const bottom = steep ? low : undefined, top = steep ? high : undefined
    for (let k = 0; k < 9; k += 3) {
      const n = (k + 3) % 9
      trace(t[k], t[k + 1], t[k + 2], t[n], t[n + 1], t[n + 2], bottom, top, block)
    }
  })
  for (let i = 0; i < wall.length; i++)
    if (Number.isNaN(floor[i])) {
      if (garden) floor[i] = garden(x0 + ((i % w) + 0.5) * cell, z0 + (Math.floor(i / w) + 0.5) * cell)
      wall[i] = Number.isNaN(floor[i]) ? 1 : 0
    } else if (water[i] >= floor[i]) wall[i] = 1
  return groundField({ x0, z0, w, h, floor, wall })
}

/** Questions about surveyed ground. A body has a width, a cell doesn't. */
export function groundField({ x0, z0, w, h, floor, wall }) {
  const r = Math.ceil(bodyRadius / cell)
  // How far each cell is from the nearest solid one, up to a little beyond arm's
  // reach. Sliding along this instead of the cells keeps corners smooth.
  const far = 5
  const away = new Float32Array(w * h).fill(far * cell)
  const disc = []
  for (let j = -far; j <= far; j++)
    for (let i = -far; i <= far; i++) if (Math.hypot(i, j) < far) disc.push([i, j, Math.hypot(i, j) * cell])
  for (let v = 0; v < h; v++)
    for (let u = 0; u < w; u++) {
      if (u < r || v < r || u >= w - r || v >= h - r) away[v * w + u] = 0
      if (!wall[v * w + u]) continue
      // Only the outline of a solid can shut a cell that isn't inside it.
      const i = v * w + u
      if (u && v && u < w - 1 && v < h - 1 && wall[i - 1] && wall[i + 1] && wall[i - w] && wall[i + w]) {
        away[i] = 0
        continue
      }
      for (const [a, b, gap] of disc) {
        const x = u + a, y = v + b
        if (x >= 0 && y >= 0 && x < w && y < h && away[y * w + x] > gap) away[y * w + x] = gap
      }
    }
  let reached
  const at = (x, z) => {
    const u = Math.floor((x - x0) / cell),
      v = Math.floor((z - z0) / cell)
    return u < 0 || v < 0 || u >= w || v >= h ? -1 : v * w + u
  }
  const centre = (i) => [x0 + ((i % w) + 0.5) * cell, z0 + (Math.floor(i / w) + 0.5) * cell]
  const usable = (i) => i >= 0 && away[i] > bodyRadius && (!reached || !!reached[i])
  const joined = (a, b) => usable(b) && Math.abs(floor[a] - floor[b]) <= stepUp + 0.01
  const open = (x, z) => usable(at(x, z))
  /** Distance to the nearest solid, and which way leads away from it. */
  function clearance(x, z) {
    const a = (x - x0) / cell - 0.5, b = (z - z0) / cell - 0.5
    const u = Math.max(0, Math.min(w - 2, Math.floor(a))), v = Math.max(0, Math.min(h - 2, Math.floor(b)))
    const s = Math.max(0, Math.min(1, a - u)), t = Math.max(0, Math.min(1, b - v)), i = v * w + u
    const p = away[i], q = away[i + 1], m = away[i + w], n = away[i + w + 1]
    const gx = (q - p) * (1 - t) + (n - m) * t, gz = (m - p) * (1 - s) + (n - q) * s, size = Math.hypot(gx, gz)
    return { gap: (p * (1 - s) + q * s) * (1 - t) + (m * (1 - s) + n * s) * t, x: size && gx / size, z: size && gz / size }
  }
  /** Ease a body clear of whatever it's touching. Nothing if it doesn't fit there. */
  function fit(x, z) {
    for (let i = 0; i < 4; i++) {
      const near = clearance(x, z)
      if (near.gap >= touch) return [x, z]
      if (!near.x && !near.z) return
      const by = Math.min(cell, touch - near.gap + 1e-4)
      x += near.x * by
      z += near.z * by
    }
    return clearance(x, z).gap >= touch - 0.004 ? [x, z] : undefined
  }
  /** Fits here, touching or not, on ground that belongs to the walk. */
  const stands = (x, z) => open(x, z) || (clearance(x, z).gap >= touch - 0.005 && !!nearest(x, z, cell * 2))
  function nearest(x, z, limit = 6) {
    const u = Math.floor((x - x0) / cell), v = Math.floor((z - z0) / cell)
    let best, distance = Infinity
    for (let ring = 0; ring <= limit / cell; ring++) {
      if ((ring - 1) * cell > distance) break
      for (let j = -ring; j <= ring; j++)
        for (let i = -ring; i <= ring; i += Math.abs(j) === ring ? 1 : Math.max(1, 2 * ring)) {
          const a = u + i, b = v + j
          if (a < 0 || b < 0 || a >= w || b >= h || !usable(b * w + a)) continue
          const p = centre(b * w + a), d = Math.hypot(p[0] - x, p[1] - z)
          if (d < distance) [best, distance] = [p, d]
        }
    }
    return best
  }
  return {
    open,
    fit,
    stands,
    nearest,
    height: (x, z) => floor[at(x, z)] ?? NaN,
    walled: (x, z) => !!wall[at(x, z)],
    /** Keep only the ground that can be walked to from here. */
    reach(x, z) {
      reached = undefined
      const from = nearest(x, z)
      const found = new Uint8Array(w * h)
      const queue = from ? [at(...from)] : []
      if (from) found[queue[0]] = 1
      for (let n = 0; n < queue.length; n++) {
        const i = queue[n]
        for (const next of [i - 1, i + 1, i - w, i + w])
          if (next >= 0 && next < found.length && !found[next] && joined(i, next)) {
            found[next] = 1
            queue.push(next)
          }
      }
      reached = found
      return queue.length * cell * cell
    },
    /** Straight walking line, including the steps along it. */
    line(a, b) {
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cell * 0.5)))
      let last = at(...a)
      if (!usable(last)) return false
      for (let k = 1; k <= n; k++) {
        const i = at(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)
        if (i !== last && (i < 0 || !joined(last, i))) return false
        last = i
      }
      return true
    },
    /** Shortest way there on open ground, pulled straight. */
    route(from, to) {
      const start = nearest(...from), end = nearest(...to)
      if (!start || !end) return
      const source = at(...start), goal = at(...end)
      const [gx, gz] = [goal % w, Math.floor(goal / w)]
      const cost = new Map([[source, 0]]), prev = new Map(), done = new Set()
      const heap = [[0, source]]
      const push = (item) => {
        let i = heap.push(item) - 1
        while (i) {
          const up = (i - 1) >> 1
          if (heap[up][0] <= item[0]) break
          heap[i] = heap[up]
          i = up
        }
        heap[i] = item
      }
      const pop = () => {
        const top = heap[0], item = heap.pop()
        if (heap.length) {
          let i = 0
          for (;;) {
            let next = 2 * i + 1
            if (next >= heap.length) break
            if (heap[next + 1]?.[0] < heap[next][0]) next++
            if (heap[next][0] >= item[0]) break
            heap[i] = heap[next]
            i = next
          }
          heap[i] = item
        }
        return top[1]
      }
      while (heap.length) {
        const i = pop()
        if (i === goal) break
        if (done.has(i)) continue
        done.add(i)
        for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const next = i + du + dv * w
          if (next < 0 || next >= w * h || done.has(next) || !joined(i, next)) continue
          const sum = cost.get(i) + Math.hypot(du, dv)
          if (sum >= (cost.get(next) ?? Infinity)) continue
          cost.set(next, sum)
          prev.set(next, i)
          push([sum + Math.hypot((next % w) - gx, Math.floor(next / w) - gz), next])
        }
      }
      if (source !== goal && !prev.has(goal)) return
      const trail = []
      for (let i = goal; i !== undefined; i = prev.get(i)) trail.unshift(centre(i))
      const path = [trail[0]]
      for (let i = 0; i < trail.length - 1; ) {
        let far = Math.min(trail.length - 1, i + 160)
        while (far > i + 1 && !this.line(trail[i], trail[far])) far--
        path.push(trail[(i = far)])
      }
      return path
    },
  }
}
