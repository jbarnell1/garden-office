import * as T from './three.js'
import { finish } from './architecture.js'
import { offsetLine } from './footprint.js'
import { moulding, stations } from './groundworks.js'

// Masonry follows the outline wherever the hill is close beneath it. Past
// the edge of the cliff the same beam carries on over timber piers.
const { min, max, abs, hypot } = Math
const deepest = 1.75

export function foundation({ shape, plan, deck, region, height, fit, stone, w, d }) {
  const f = finish(region)
  const block = (place, x, y, z, a, b, c, tint) => place(new T.BoxGeometry(a, b, c).translate(x, y, z), tint)
  const stones = [0xc8b6a2, 0xcdbba4, 0xdac9b2, 0xbba793]
  const { frontage } = plan
  const under = -0.36
  // Below the studio: a plain stone base with a recessed shadow line.
  const rear = frontage.edge
  for (const [y, margin, size, tint] of [[-0.62, 0.08, 0.64, 0x998675], [-0.281, 0.0225, 0.08, 0x785e4d]])
    block(stone, 0, y, (rear - d) / 2, 2 * (w - margin), size, rear + d - 2 * margin, tint)
  // The gallery and lounge stand on a wall drawn just inside their edge.
  const line = [...shape.cafe, ...shape.around]
  const wall = offsetLine(line, -0.3)
  const beam = offsetLine(line, -0.34)
  const lounge = ([x, z]) => x > frontage.lounge.left - 0.3 && z > frontage.lounge.back - 0.3
  // It steps down with the lounge, or it would come up through that floor.
  const low = (i) => lounge([(beam[i - 1][0] + beam[i][0]) / 2, (beam[i - 1][1] + beam[i][1]) / 2])
  for (let i = 1, from = 0; i < beam.length; i++) {
    if (i < beam.length - 1 && low(i) === low(i + 1)) continue
    fit(moulding(beam.slice(from, i + 1), low(i) ? -0.7 : under - 0.05, 0.16, 0.19), f.shade)
    from = i
  }
  let course = 0
  const posts = stations(wall, 0.52)
  for (let i = 1; i < posts.length; i++) {
    const a = posts[i - 1],
      b = posts[i]
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2
    const top = lounge([x, z]) ? -0.62 : under - 0.08
    const base = min(height(x, z), height(a.x, a.z), height(b.x, b.z)) - 0.1
    if (top - base > deepest) continue
    const length = hypot(b.x - a.x, b.z - a.z),
      yaw = Math.atan2(-(b.z - a.z), b.x - a.x)
    const rows = max(1, Math.ceil((top - base) / 0.24)),
      h = (top - base) / rows
    // Mortar set back behind the face, so no daylight comes through a joint.
    stone(new T.BoxGeometry(length + 0.05, top - base, 0.09).rotateY(yaw).translate(x, (top + base) / 2, z), 0x7d7166)
    for (let k = 0; k < rows; k++) {
      // Alternate long stones and pairs, so no joint runs up the whole wall.
      const pair = (i + k) % 2
      for (const s of pair ? [-0.25, 0.25] : [0]) {
        const size = pair ? length / 2 - 0.012 : length - 0.01
        const geo = new T.BoxGeometry(size, h - 0.012, 0.2 + 0.026 * ((course * 7) % 3))
        geo.rotateY(yaw).translate(x + s * (b.x - a.x), top - h * (k + 0.5), z + s * (b.z - a.z))
        stone(geo, stones[(course * 5 + k * 3) % 4])
        course++
      }
    }
  }
  for (const { x, z, yaw } of stations(beam, 1.5).slice(1, -1)) {
    const ground = height(x, z)
    if (under - 0.18 - ground <= deepest - 0.1) continue
    pier(x, z, yaw, ground)
  }
  // The garden is the heaviest part. Its own beam and piers stand inside.
  const span = deck.sx * 1.19,
    beamZ = deck.z + 0.12 * deck.sz,
    beamTop = deck.y - 0.155
  block(fit, deck.x, beamTop - 0.122, beamZ, deck.sx * 2.97, 0.244, 0.214, f.shade)
  for (const side of [-1, 1]) pier(deck.x + side * span, beamZ, 0, min(beamTop - 0.26, height(deck.x + side * span, beamZ)), beamTop)
  // Joists tie the walk back to the wall across the open cliff.
  const west = min(...shape.around.map(([x]) => x))
  for (let z = d - frontage.court - 2.3; z < shape.garden.front; z += 0.9)
    block(fit, (west - w) / 2, under - 0.02, z, abs(west + w) - 0.3, 0.12, 0.1, f.shade)

  function pier(x, z, yaw, ground, top = under - 0.1) {
    const turn = (geo) => geo.rotateY(yaw).translate(x, 0, z)
    const part = (place, wide, tall, y, tint) => place(turn(new T.BoxGeometry(wide, tall, wide).translate(0, y, 0)), tint)
    part(fit, 0.182, top - ground + 0.22, (ground + top) / 2, f.trim)
    part(fit, 0.254, 0.101, top - 0.12, f.post)
    part(stone, 0.336, 0.49, ground - 0.071, 0x8b7e73)
    part(stone, 0.349, 0.067, ground + 0.18, 0xc0a995)
  }
}
