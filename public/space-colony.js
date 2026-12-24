// Space colonization on a flat strip. Points of light pull the nearest stem
// toward them and disappear once reached, so stems spread, fork and leave
// gaps the way a climber does on a wall. The result is plain numbers: no
// renderer, clock or random source, and the same seed always grows the same.
const { hypot, floor, sin } = Math

export function dice(seed) {
  let n = floor(seed * 7919 + 17) | 0
  return () => ((n = (Math.imul(n, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}

// `width` runs along the wall. `top(u)` and `foot(u)` bound the growth, and
// every stem starts at `root(u)`.
export function colonize({ width, foot, top, root = foot, seed = 1, spacing = 0.9, density = 26, step = 0.075, reach = 0.5 }) {
  const roll = dice(seed)
  const nodes = []
  const grow = (u, v, parent) => {
    const n = { u, v, parent, load: 1, tip: true }
    if (parent) parent.tip = false
    nodes.push(n)
    return n
  }
  for (let u = spacing * 0.5; u < width; u += spacing) {
    const at = Math.min(width, Math.max(0, u + (roll() - 0.5) * spacing * 0.7))
    grow(at, root(at))
  }
  if (!nodes.length) return nodes
  let light = []
  // Light arrives in patches, which leaves parts of the wall bare.
  const patch = (u) => 0.5 + 0.5 * sin(u * 1.7 + seed) * sin(u * 0.63 + 2 * seed)
  const total = Math.ceil(width * density)
  for (let i = 0; i < total; i++) {
    const u = roll() * width
    const lift = roll() ** 0.8 * (0.3 + 0.7 * patch(u))
    light.push({ u, v: foot(u) + (top(u) - foot(u)) * lift })
  }
  for (let pass = 0; pass < 40 && light.length; pass++) {
    const pull = new Map()
    light = light.filter((p) => {
      let nearest,
        best = reach
      for (const n of nodes) {
        const far = hypot(p.u - n.u, p.v - n.v)
        if (far < best) {
          best = far
          nearest = n
        }
      }
      if (!nearest) return true
      if (best < step * 1.15) return false
      const aim = pull.get(nearest) ?? [0, 0]
      aim[0] += (p.u - nearest.u) / best
      aim[1] += (p.v - nearest.v) / best
      pull.set(nearest, aim)
      return true
    })
    if (!pull.size) break
    for (const [n, [x, y]] of pull) {
      // Two equal pulls can cancel out. Lean along the wall instead of stopping.
      const far = hypot(x, y)
      const [a, b] = far > 0.05 ? [x / far, y / far] : [1, 0]
      const u = Math.min(width, Math.max(0, n.u + a * step))
      const v = Math.min(top(u), Math.max(foot(u), n.v + b * step))
      if (hypot(u - n.u, v - n.v) > step * 0.3) grow(u, v, n)
    }
  }
  for (let i = nodes.length - 1; i >= 0; i--) if (nodes[i].parent) nodes[i].parent.load += nodes[i].load
  return nodes
}
