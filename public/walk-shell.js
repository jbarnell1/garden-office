import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { finish } from './architecture.js'
import { balustrade } from './hq-balustrade.js'
import { liftAxis } from './wing-plan.js'

// The overhead view looks into an open room. Someone standing inside sees a
// roof, folded glass doors to the terrace and glazing beside the lift. Nothing
// here casts a shadow, so the room keeps the light it was composed for.
export const eaves = 3.12
const manner = {
  cascadia: { gap: 1.32, w: 0.12, h: 0.2, cross: 3 },
  kyoto: { gap: 0.62, w: 0.055, h: 0.13, cross: 5 },
  socal: { gap: 1.08, round: 0.085, cross: 2 },
  atlantic: { gap: 1.18, w: 0.075, h: 0.17, cross: 5 },
  venice: { gap: 1.26, w: 0.14, h: 0.16, cross: 4 },
  cape: { gap: 1.5, w: 0.1, h: 0.18, cross: 3, tie: true },
}

/** The rooms under one roof, and the lines where glass closes them. */
export function shellPlan(plan) {
  const w = plan.width / 2,
    d = plan.depth / 2
  const front = plan.frontage ? plan.frontage.edge - 0.3 : d - 0.2
  const rooms = [{ x0: -w, x1: w, z0: -d, z1: front }]
  const { wing, bridges = [], extension = 0 } = plan.passage ?? {}
  if (wing) rooms.push({ x0: wing.x - wing.width / 2, x1: wing.x + wing.width / 2, z0: -d, z1: wing.front })
  const doors = bridges.map((b) => [b.z - b.depth / 2, b.z + b.depth / 2])
  const lift = [liftAxis - 0.86, liftAxis + 0.86]
  // Glass runs between the openings. A person passes through each of them.
  const wall = (x, z0, z1, openings) => {
    const runs = []
    let from = z0
    for (const [a, b] of [...openings].sort((p, q) => p[0] - q[0])) {
      if (a > from + 0.2) runs.push([from, Math.min(a, z1)])
      from = Math.max(from, b)
    }
    if (z1 > from + 0.2) runs.push([from, z1])
    return { x, runs, openings: openings.filter(([a]) => a < z1) }
  }
  const walls = plan.headquarters
    ? []
    : wing
      ? [wall(w, -d, front, doors), wall(rooms[1].x0, -d, wing.front, doors), wall(w + extension, -d, wing.front, [lift])]
      : [wall(w, -d, front, [lift])]
  return { rooms, walls, front, height: plan.form === 'cottage' ? 3.86 : eaves }
}

export function walkShell(plan, region, surfaces) {
  const root = new T.Group()
  root.name = 'Walk shell'
  if (plan.headquarters && plan.floor) root.add(balustrade(plan))
  // The telescope wants the sky, so that floor stays open.
  if (plan.telescope) return root
  const { rooms, walls, front, height } = shellPlan(plan)
  const style = manner[region] ?? manner.cascadia
  const { post, trim, highlight, glass: tint } = finish(region)
  const timber = atelierKit(),
    rafters = atelierKit(),
    panes = [],
    skylights = []
  const beam = (w, h, l, color, x, y, z, along) =>
    style.round && h > 0.1
      ? rafters.spindle(style.round, style.round, l, color, x, y, z, ...(along === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2]))
      : rafters.block(along === 'x' ? l : w, h, along === 'x' ? w : l, 0.012, color, x, y, z)
  const pane = (w, h, x, y, z, turn = 0) => panes.push(new T.PlaneGeometry(w, h).rotateY(turn).translate(x, y, z))
  for (const { x0, x1, z0, z1 } of rooms) {
    const width = x1 - x0,
      depth = z1 - z0,
      cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2
    const bays = Math.max(2, Math.round(width / style.gap))
    const y = height + 0.1
    for (let i = 0; i <= bays; i++) {
      const x = x0 + 0.06 + ((width - 0.12) * i) / bays
      beam(style.w, style.h ?? 0.17, depth, post, x, y, cz)
      if (style.tie && i && i < bays) beam(0.045, 0.06, depth, trim, x, y - 0.2, cz)
    }
    for (let i = 0; i <= style.cross; i++) {
      const z = z0 + 0.05 + ((depth - 0.1) * i) / style.cross
      beam(0.07, 0.075, width, i % style.cross ? highlight : trim, cx, y + 0.13, z, 'x')
    }
    skylights.push(new T.PlaneGeometry(width, depth).rotateX(Math.PI / 2).translate(cx, y + 0.19, cz))
    if (height > eaves)
      for (const [x, z, l, turn] of [[cx, z0, width, 0], [x0, cz, depth, Math.PI / 2]]) pane(l, height - 3, x, (height + 3) / 2, z, turn)
  }
  // Doors to the terrace stand folded against both ends of the opening.
  const [{ x0, x1 }] = rooms
  if (!plan.headquarters) {
    timber.block(x1 - x0, 0.2, 0.13, 0.015, trim, (x0 + x1) / 2, height - 0.06, front)
    for (const [side, x] of [[1, x0 + 0.1], [-1, x1 - 0.1]]) {
      timber.block(0.11, height, 0.11, 0.015, post, x, height / 2, front)
      if (side > 0) continue
      for (let i = 0; i < 4; i++) {
        const at = x - 0.11 - i * 0.075,
          lean = 0.05 * (i % 2 ? 1 : -1)
        timber.block(0.032, 0.08, 0.72, 0.008, trim, at, 0.07, front - 0.38, 0, lean)
        timber.block(0.032, 0.08, 0.72, 0.008, trim, at, height - 0.24, front - 0.38, 0, lean)
        for (const z of [-0.035, -0.725]) timber.block(0.032, height - 0.24, 0.045, 0.008, trim, at, height / 2 - 0.06, front + z)
        pane(0.66, height - 0.4, at, height / 2 - 0.08, front - 0.38, Math.PI / 2 + lean)
      }
    }
  }
  for (const { x, runs, openings } of walls) {
    for (const [a, b] of runs) {
      const length = b - a,
        z = (a + b) / 2,
        bays = Math.max(1, Math.round(length / 1.15))
      timber.block(0.075, 0.11, length, 0.01, trim, x, 0.055, z)
      timber.block(0.075, 0.13, length, 0.01, trim, x, height - 0.05, z)
      timber.block(0.05, 0.04, length, 0.008, trim, x, 0.98, z)
      for (let i = 0; i <= bays; i++)
        timber.block(0.07, height, 0.07, 0.01, i % bays ? trim : post, x, height / 2, a + 0.035 + ((length - 0.07) * i) / bays)
      pane(length, height - 0.1, x, height / 2, z, Math.PI / 2)
    }
    for (const [a, b] of openings) timber.block(0.09, height - 2.62, b - a, 0.01, trim, x, (height + 2.62) / 2, (a + b) / 2)
  }
  // Another floor overhead closes the roof, so its parts come off together.
  const roof = new T.Group()
  roof.name = 'Open roof'
  root.add(roof)
  for (const [kit, into] of [[timber, root], [rafters, roof]]) {
    // Headquarters has walls of its own, so only its roof comes from here.
    if (kit.empty()) continue
    const frame = kit.bake({ map: surfaces?.ash })
    frame.castShadow = false
    frame.material.emissive = new T.Color(post).multiplyScalar(0.1)
    into.add(frame)
  }
  const glass = new T.MeshPhongMaterial({
    color: tint, specular: 0xdff5f2, shininess: 60, transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide,
  })
  for (const [list, into] of [[panes, root], [skylights, roof]])
    for (const g of list) {
      const mesh = new T.Mesh(g, glass)
      mesh.userData.unfelt = true
      into.add(mesh)
    }
  return root
}
