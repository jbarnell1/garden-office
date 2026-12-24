import { clear, dist, floorPlan, lobbyBoard } from './blocking.js'

// Where the centrepiece of a room can stand. A place has to leave a passage
// on every side. Among those, keep the views that make a floor readable:
// from the entrance to the planning board and the library, from each desk
// to the garden, and from the usual camera to every face.
const passage = 0.72
const half = 0.77
const home = { az: 0.39, rise: Math.tan(0.345) }

export function sightlines(plan) {
  const d = plan.depth / 2
  const entrance = plan.frontage.gate
  const lines = [
    { from: entrance, to: [plan.floor ? 0 : lobbyBoard.x, -d + 0.4], weight: 1.2 },
    { from: entrance, to: [plan.nook[0], plan.nook[1] + 0.7], weight: 0.8 },
  ]
  for (const [x, z] of plan.seats) {
    if (Math.abs(x) > plan.width / 2) continue
    lines.push({ from: [x, z], to: [entrance[0] - 2, entrance[1] + 1], weight: 0.35 })
    // The crown stands 2.3 m high. Beyond this the camera looks over it.
    const reach = 1.1 / home.rise
    lines.push({
      from: [x, z + 0.2],
      to: [x + Math.sin(home.az) * reach, z + Math.cos(home.az) * reach],
      weight: 1,
    })
  }
  return lines
}

export function score(plan, lines, [x, z], usual) {
  const tree = [{ x, z, w: half, d: half }]
  let cost = 0.32 * dist([x, z], usual)
  for (const { from, to, weight } of lines) if (!clear(from, to, tree, 0.08)) cost += weight
  return cost
}

// Everything else in the room, with each chair rolled back from its desk.
export function surroundings(layout) {
  const plan = floorPlan({ ...layout, garden: false })
  const chairs = plan.seats.map(([x, z]) => ({ x, z: z - 0.34, w: 0.27, d: 0.61 }))
  return { plan, blocks: [...plan.blocks, ...chairs] }
}

export function placeCentre(layout) {
  const { width, depth, court, bed: usual } = { ...layout, court: layout.frontage.court }
  const { plan, blocks: others } = surroundings(layout)
  const lines = sightlines(plan)
  const middle = -court / 2
  const limitX = width / 2 - half - passage,
    front = layout.frontage.edge - half - 0.3
  // A compact room may not have a full passage anywhere. Try a tighter one
  // before leaving the piece where it has always stood.
  for (const gap of [passage, 0.52, 0.36]) {
    let best,
      lowest = Infinity
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) {
        const x = usual[0] + i * 0.3,
          z = usual[1] + j * 0.3
        if (Math.abs(x) > limitX || z > front || z < middle - depth / 2 + 3) continue
        if (!clear([x, z], [x, z], others, half + gap)) continue
        const cost = score(plan, lines, [x, z], usual)
        if (cost < lowest - 1e-9) {
          lowest = cost
          best = [x, z]
        }
      }
    if (best) return best
  }
  return usual
}
