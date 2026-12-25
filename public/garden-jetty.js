import { finish } from './architecture.js'
import { bend, stairs, stride, trail } from './garden-walk.js'

// The lane ends above a steep bank. A few timber steps carry on down to a
// landing stage, so the water is somewhere you can go.
const half = 0.72
const reach = 3.1
const { abs, ceil, floor } = Math

/** @param {{ d: number, sea: number, height: (x: number, z: number) => number }} hill */
export function jettyPlan({ d, sea, height }) {
  const end = bend(stairs * stride)
  let x = end - 1.6
  // Start where the ground begins to fall away.
  while (x > end - 7 && height(x - 0.3, d + trail(x)) > height(x, d + trail(x)) - 0.17) x -= 0.05
  const z = d + trail(x),
    top = height(x, z) + 0.03
  const deck = sea + 0.36
  const count = Math.max(1, ceil((top - deck) / 0.153))
  const rise = (top - deck) / count
  const foot = x - count * stride
  return {
    x, z, top, deck, count, rise, foot, end: foot - reach, half,
    /** Underfoot, NaN at the rails, or nothing away from the timber. */
    at(px, pz) {
      const across = abs(pz - z)
      if (px > x || px < foot - reach || across > half + 0.12) return
      if (across > half - 0.06 || px < foot - reach + 0.1) return NaN
      return px < foot ? deck : top - rise * (floor((x - px) / stride) + 1)
    },
  }
}

export function drawJetty({ x, z, top, deck, count, rise, foot, end }, { box, add, region, winter, height, lamp }) {
  const { post, rail } = finish(region)
  const timber = region === 'atlantic' ? 0xf1e6d0 : region === 'socal' ? 0xaf5839 : 0x965d38
  const boards = region === 'atlantic' ? [0xcfc4b0, 0xddd3bf] : [0xc79263, 0xdaa878]
  for (let i = 0; i < count; i++) {
    const y = top - rise * (i + 1)
    box(x - (i + 0.5) * stride, y - 0.035, z, stride + 0.03, 0.07, 2 * half, boards[i % 2], 0.012)
  }
  const planks = Math.round(reach / 0.19)
  for (let i = 0; i < planks; i++)
    box(foot - ((i + 0.5) * reach) / planks, deck - 0.035, z, reach / planks - 0.014, 0.07, 2 * half + 0.04, boards[(i * 7) % 3 ? 0 : 1], 0.01)
  for (const side of [-1, 1]) {
    const edge = z + side * half
    for (let i = 0; i <= count; i++) box(x - i * stride, top - rise * (i + 0.5) - 0.16, edge, stride + 0.02, 0.2, 0.07, timber)
    box((foot + end) / 2, deck - 0.15, edge, reach, 0.18, 0.08, timber)
    // Posts stand in the bank and then in the water.
    const stands = [[x - 0.06, top], [(x + foot) / 2, (top + deck) / 2], [foot, deck], [foot - reach / 2, deck], [end + 0.07, deck]]
    stands.forEach(([px, py], i) => {
      const bottom = Math.min(py - 0.5, height(px, edge) - 0.3)
      box(px, (py + 0.86 + bottom) / 2, edge, 0.1, py + 0.86 - bottom, 0.1, post)
      box(px, py + 0.88, edge, 0.14, 0.06, 0.14, winter ? 0xf6faff : 0xe2aa5b)
      if (i !== 4 && i !== 0) return
      add(lamp(0.075, 0.066, 0.16).translate(px, py + 0.99, edge), 'light')
      add(lamp(0.03, 0.12, 0.08).translate(px, py + 1.11, edge), timber)
    })
    for (let i = 0; i < stands.length - 1; i++) {
      const [ax, ay] = stands[i],
        [bx, by] = stands[i + 1]
      // Short lengths follow the slope of the steps.
      const parts = ay === by ? 1 : 6
      for (let k = 0; k < parts; k++) {
        const f = (k + 0.5) / parts,
          px = ax + (bx - ax) * f,
          py = ay + (by - ay) * f
        const wide = abs(bx - ax) / parts + 0.03
        box(px, py + 0.78, edge, wide, 0.06, 0.07, timber)
        box(px, py + 0.44, edge, wide, 0.03, 0.03, rail)
      }
    }
  }
}
