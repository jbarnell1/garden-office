import { bend, rise, stairs, stride } from './garden-walk.js'

// Where a visitor can walk outside: down the front steps, along the lane and
// over the meadow to the shore. Heights come from the same function that
// draws the hill, so feet and grass agree.
const cell = 0.05
const steepest = 0.95
const { ceil, floor, hypot } = Math

/**
 * @param {{
 *   d: number, w: number, first: number, sea: number,
 *   terrain: (x: number, z: number) => number,
 *   solids: [number, number, number][],
 *   jetty?: { z: number, end: number, at: (x: number, z: number) => number | undefined },
 * }} hill the front edge, half the width, the first drawn tread, sea level, the slope and what grows on it
 */
export function gardenGround({ d, w, first, sea, terrain, solids, jetty }) {
  const landing = stairs * stride,
    half = landing * 0.42
  const area = { x0: Math.min(-w - 7, jetty ? jetty.end - 0.4 : 0), x1: 2.6, z0: d - 1.2, z1: d + landing + 5 }
  const cols = ceil((area.x1 - area.x0) / cell),
    rows = ceil((area.z1 - area.z0) / cell)
  let ground
  const tread = (t) => -rise * (Math.max(first, floor(t / stride)) + 1) + 0.0425
  // Shallow water is still water. Stop on the damp sand.
  const dry = sea + 0.1
  function survey() {
    const slope = new Float32Array(cols * rows)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) slope[j * cols + i] = terrain(area.x0 + (i + 0.5) * cell, area.z0 + (j + 0.5) * cell)
    ground = new Float32Array(cols * rows).fill(NaN)
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < cols - 1; i++) {
        const n = j * cols + i
        const x = area.x0 + (i + 0.5) * cell,
          t = area.z0 + (j + 0.5) * cell - d
        if (t < 0) continue
        const { along, across } = onStair(x, t)
        if (along < landing) {
          if (across < 0.62) {
            ground[n] = tread(along)
            continue
          }
          // The rails. The meadow carries on behind them.
          if (across < 0.71) continue
        }
        const timber = jetty?.at(x, t + d)
        if (timber !== undefined) {
          ground[n] = timber
          continue
        }
        const y = slope[n]
        const fall = hypot(slope[n + 1] - slope[n - 1], slope[n + cols] - slope[n - cols]) / (2 * cell)
        if (y > dry && fall < steepest) ground[n] = y
      }
    for (const [x, z, r] of solids)
      for (let j = Math.max(0, floor((z - r - area.z0) / cell)); j < rows && area.z0 + j * cell < z + r; j++)
        for (let i = Math.max(0, floor((x - r - area.x0) / cell)); i < cols && area.x0 + i * cell < x + r; i++)
          if (hypot(area.x0 + (i + 0.5) * cell - x, area.z0 + (j + 0.5) * cell - z) < r) ground[j * cols + i] = NaN
  }
  // The treads fan out round the bend, so the step underfoot is the one whose
  // nosing points this way, not the one straight across.
  function onStair(x, t) {
    let along = Math.max(0, t)
    for (let i = 0; i < 6; i++) {
      const lean = 0.38 * along, off = x - bend(along)
      along += (t - along - lean * off) / (1 + lean * lean - 0.38 * off)
      along = Math.max(0, Math.min(landing + 1, along))
    }
    return { along: along || t, across: hypot(x - bend(along), t - along) }
  }
  /** Height underfoot, or NaN where nobody can stand. */
  function height(x, z) {
    if (!ground) survey()
    const i = floor((x - area.x0) / cell),
      j = floor((z - area.z0) / cell)
    return i < 0 || j < 0 || i >= cols || j >= rows ? NaN : ground[j * cols + i]
  }
  /** The end of the landing stage, looking out over the water. */
  const shore = () => jetty && [jetty.end + 0.75, jetty.z]
  /** The foot of the front steps, where a visitor arrives. */
  const gate = () => [bend(landing + 0.5), d + landing + 0.5]
  /** Halfway down the front steps, clear of every desk. */
  const steps = () => [bend(half), tread(half), d + half]
  return { area, height, shore, gate, steps }
}
