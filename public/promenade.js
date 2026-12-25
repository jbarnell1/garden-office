import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { finish } from './architecture.js'
import { hasArcades, hasSashes } from './climate.js'
import { boards, footprint, offsetLine } from './footprint.js'
import { boardSurface, moulding, slab, stations, tracer } from './groundworks.js'
import { blade, climber, railInfill } from './climbing-vine.js'
import { railing } from './shape-grammar.js'
import { riser } from './levels.js'
import { terracePlan } from './veranda-plan.js'
import { buildLounge } from './lounge.js'

const { sin, cos, min, ceil, PI } = Math

// The end of the studio floor. Its boards keep the room's own pattern until
// they meet the curve, and one inlay and nosing follow the step all along.
export function layStudioEdge(plan, region, kit, { from, row, column, tones, joint }) {
  const { place, stone, ash, clay } = kit
  const f = finish(region)
  const { steps } = footprint(plan, region)
  const w = plan.width / 2
  const apron = [[-w, from], [w, from], ...[...steps].reverse()]
  const patio = hasArcades(region)
  place(slab(apron, [], -0.027, 0.15), stone, f.shade, 0, 0, 0)
  place(slab(apron, [], -0.004, 0.02), stone, patio ? 0xc89476 : 0xbea383, 0, 0, 0)
  const surface = boardSurface(boards([apron], row, from), 0, column, joint, -w)(tones.length)
  surface.forEach((g, i) => g.index.count && place(g, patio ? stone : ash, tones[i], 0, 0, 0))
  // The step's outer side faces the garden, so its line runs right to left.
  const line = [...steps].reverse()
  const flat = (tint, offset, width, y) => place(moulding(line, y, 0.002, width, offset), clay, tint, 0, 0, 0)
  flat(f.trim, -0.15, 0.028, 0.0015)
  flat(f.highlight, -0.105, 0.014, 0.0015)
  place(moulding(line, -riser / 2 - 0.012, riser - 0.024, 0.02, 0), ash, f.post, 0, 0, 0)
  place(moulding(line, -0.016, 0.034, 0.07, 0.006), ash, f.highlight, 0, 0, 0)
}

// The garden gallery, café lounge and handrail. The building view draws the
// same outline with one level, forward of its numbered windows.
export function buildPromenade(plan, region, kit, facade = false) {
  const { block, place, ash, stone, metal, clay, paper, glass, leaf: thin = clay } = kit
  const { recess, court } = plan.frontage
  const f = finish(region)
  const shape = footprint(plan, region)
  const { cafe, around, court: opening, gate, treads } = shape
  const w = plan.width / 2,
    d = plan.depth / 2,
    lip = d - recess,
    side = d - court - 2.65
  const level = facade ? 0 : -riser
  const patio = hasArcades(region),
    coastal = hasSashes(region)
  const put = (geo, mat, tint) => place(geo, mat, tint, 0, 0, 0)
  const deck = (polygon, holes, y, height = patio ? 0.33 : 0.165) => {
    put(slab(polygon, holes, y - 0.066, 0.158), stone, f.shade)
    if (!facade) put(slab(polygon, holes, y - 0.05, 0.018), ash, f.trim)
    const surface = boardSurface(boards([polygon, ...holes], height, lip), y, patio ? 0.33 : 2.4, 0.005, -w)
    surface(f.walk.length).forEach((g, i) => g.index.count && put(g, patio ? stone : ash, f.walk[i]))
    // A solid edge closes the gap between the boards and their base.
    for (const line of [polygon, ...holes])
      put(moulding([...line, line[0]], y - 0.034, 0.066, 0.02, line === polygon ? -0.011 : 0.011), ash, f.trim)
  }
  if (facade) {
    const face = [[-w, lip - 0.06], [w, lip - 0.06]]
    deck([...face, ...cafe.filter(([, z]) => z > lip), ...around], [opening], 0)
  } else {
    deck(shape.gallery, [opening], -riser)
    deck(shape.tread, [], -2 * riser)
    deck(shape.lounge, [], -3 * riser)
    // Both lounge steps get the same nosing as the long one.
    treads.forEach((line, i) => {
      const y = -riser * (i + 1)
      const run = [...line].reverse()
      put(moulding(run, y - riser / 2 - 0.012, riser - 0.024, 0.02, -0.004), ash, f.post)
      put(moulding(run, y - 0.016, 0.034, 0.06, -0.004), ash, f.highlight)
    })
    buildLounge(plan, region, shape, kit)
  }

  // One moulding, one shadow line and one handrail for the whole edge.
  const closed = [cafe, plan.storey ? gate : null, around].filter(Boolean)
  const whole = [...cafe, ...around]
  const band = (line, y, h, t, tint, mat = ash, offset = 0) => put(moulding(line, y, h, t, offset), mat, tint)
  band(whole, level - 0.13, 0.2, 0.06, f.trim, ash, 0.012)
  band(whole, level - 0.018, 0.05, 0.1, f.highlight, ash, 0.012)
  // The lounge hangs below the gallery, so its side wall is deeper.
  const bay = cafe.filter(([x]) => x > plan.frontage.lounge.left - 0.45)
  band(bay, level - 0.33, 0.34, 0.05, f.shade, ash, -0.012)
  band(bay, level - 0.5, 0.05, 0.09, f.post, ash, 0.004)
  for (const run of closed) {
    const rail = offsetLine(run, -0.055)
    band(rail, level + 0.52, 0.05, 0.095, f.post)
    if (!facade) band(rail, level + 0.488, 0.016, 0.05, 0xc49352, metal)
    band(rail, level + 0.09, 0.03, 0.045, f.rail, metal)
    const posts = stations(rail, 0.92)
    if (!facade) {
      // Every bay between two posts is worked out from the region's rules.
      const trace = tracer(rail),
        bays = posts.length - 1,
        w = trace.length / bays
      const style = { mat: patio ? metal : ash, tint: coastal || region === 'kyoto' ? f.post : f.rail, bent: moulding }
      for (let bay = 0; bay < bays; bay++)
        railInfill(trace, railing(region, { u: bay * w, v: 0, w, h: 0.375, bay }), level + 0.105, style, kit)
    } else if (!coastal) for (const h of [0.23, 0.36]) band(rail, level + h, 0.014, 0.018, f.rail, metal)
    else
      for (const { x, z, yaw } of stations(rail, 0.17).slice(1, -1))
        block(ash, f.post, x, level + 0.29, z, 0.026, 0.4, 0.026, yaw)
    for (const [i, { x, z, yaw }] of posts.entries()) {
      const end = !i || i === posts.length - 1
      const s = end ? 0.092 : 0.058
      block(ash, end ? f.trim : f.rail, x, level + 0.25, z, s, 0.53, s, yaw)
      block(metal, 0xd39b52, x, level + 0.462, z, s + 0.016, 0.03, s + 0.016, yaw)
      if (!end) continue
      block(paper, 0xffd58e, x, level + 0.625, z, 0.086, 0.147, 0.086, yaw)
      block(metal, f.rail, x, level + 0.713, z, 0.128, 0.034, 0.128, yaw)
    }
  }
  // Clear panels where people sit with their backs to the view.
  if (!facade && !coastal && glass) {
    const panel = offsetLine(bay.slice(1), -0.055)
    band(panel, level + 0.29, 0.34, 0.012, 0xaccfc4, glass)
  }
  // A curb of the same timber rings the garden, open towards the gallery.
  const { garden } = shape
  const ring = opening.slice(1).concat([opening[0]])
  band(ring, level + 0.012, 0.05, 0.11, f.post, ash, 0.03)
  // A sunken garden needs sides too, or you look out under the gallery.
  const { step } = terracePlan(plan, region)
  if (!facade && step < 0) band(ring, level + step / 2 - 0.09, 0.1 - step, 0.03, f.shade, patio ? stone : ash, 0.02)

  plantCourt(plan, region, { garden, opening, level, facade }, kit)
  if (!facade) plantEdge(shape, region, plan, level, kit)

  // Southwest garden return. Keep foliage outside the through route.
  const left = min(...around.map(([x]) => x))
  const run = -w - left - 0.42
  const middle = left + 0.34 + run / 2
  block(ash, f.trim, middle, level + 0.126, side + 0.24, run, 0.26, 0.265)
  block(ash, f.post, middle, level + 0.249, side + 0.24, run + 0.039, 0.053, 0.298)
  // From across the lake, half as many simpler leaves read the same.
  const pitch = facade ? 0.138 : 0.069
  for (let i = 0; i < ceil((run * 0.97) / pitch); i++) {
    const x = left + 0.38 + i * pitch
    const tone = [i % 2 ? 0x719751 : 0x458069, 0xb68b46, 0x73916c, 0xe3ece4]
    for (let j = 0; j < (facade ? 1 : 3); j++) {
      const leaf = blade(0.3 + 0.1 * sin(i * 3.5 + j), facade ? 0.07 : 0.034, 0.35 + 0.3 * sin(i + 2 * j) ** 2)
      place(leaf.rotateY(i * 2.4 + j * 2.1), thin, tone, x, level + 0.24, side + 0.23 + 0.05 * sin(i * 1.7))
    }
  }
  return garden
}

// Climbers root in the edge of the deck and find their own way along the
// handrail and down the stone. Both ends of the stair stay clear.
function plantEdge({ cafe, around }, region, plan, level, kit) {
  const west = tracer(offsetLine(around, 0.045))
  const seed = plan.width + 3 * (plan.storey ?? 0)
  const edge = () => level - 0.06
  climber(west, region, {
    from: 0.9, to: west.length - 0.5, seed, density: 30,
    root: edge,
    foot: (u) => level - 0.42 - 0.22 * sin(u * 1.3 + seed),
    top: (u) => level + 0.2 + 0.27 * sin(u * 0.9 + seed) ** 2,
  }, kit)
  const line = tracer(offsetLine(cafe, 0.045))
  climber(line, region, {
    from: line.length * 0.46, to: line.length - 0.7, seed: seed + 5, density: 20,
    root: edge,
    foot: (u) => level - 0.34 - 0.14 * sin(u * 1.7),
    top: (u) => level + 0.05 + 0.2 * sin(u * 0.8 + 1) ** 2,
  }, kit)
}

// Soil under the whole court, planted where the terrace leaves it open. The
// same species continue in the meadow outside the wall.
function plantCourt(plan, region, { garden, opening, level, facade }, { place, stone, clay, leaf: thin = clay }) {
  const profile = terracePlan(plan, region)
  const y = level + profile.step + (profile.pond ? 0.16 : -0.02)
  const soil = { kyoto: 0x6f8a4d, cape: 0xcdb48c, venice: 0x7d7a68, socal: 0xc98f66 }[region] ?? 0x6b5a42
  // Water has its own bank. Fill only what the court leaves in front of it.
  const shore = profile.z + 0.86 * profile.sz
  if (profile.pond && garden.front - shore < 0.2) return
  const bed = profile.pond
    ? [[profile.x - 0.27 * profile.sx, shore], [garden.right, shore], ...opening.filter(([x, z]) => z > shore && x > profile.x), [profile.x - 0.27 * profile.sx, garden.front]]
    : opening
  // Moss keeps the seasons with the leaves around it. Bare soil has none.
  if (region === 'kyoto') place(slab(bed, [], y, 0.12), thin, [soil, 0x857f45, 0x66755a, 0xe6ecf3], 0, 0, 0)
  else place(slab(bed, [], y, 0.12), stone, soil, 0, 0, 0)
  if (facade) return
  // Only the front corners and the strip before the water are free.
  const inset = 0.2
  const line = opening.filter(([, z]) => z > garden.front - 0.45)
  const at = stations(offsetLine(line, -inset), 0.17)
  const open = profile.pond ? ({ x, z }) => x > profile.x - 0.2 * profile.sx && z > shore + 0.1 : ({ x }) => Math.min(x - garden.left, garden.right - x) < 0.5
  const greens = [
    [0x6f9a58, 0xc1853f, 0x7f8f6c, 0xe6eee6],
    [0x4f8156, 0xa8683a, 0x5f7a66, 0xc9d8d6],
    [0x93b56a, 0xe0a64c, 0x98a583, 0xf4f8f4],
  ]
  at.filter(open).forEach(({ x, z }, i) => {
    const tall = 0.2 + 0.1 * sin(i * 2.7) ** 2
    if (i % 4 === 2) {
      const rock = new T.IcosahedronGeometry(0.1 + 0.04 * sin(i), 1).scale(1.2, 0.62, 0.9).rotateY(i)
      return place(rock, clay, i % 8 === 2 ? 0xa9a397 : 0xc4bcae, x, y + 0.03, z)
    }
    for (let j = 0; j < 7; j++) {
      const a = i + (j * PI * 2) / 7
      const leaf = blade(tall * (1.02 + 0.3 * cos(j * 3 + i) ** 2), 0.02, 0.5 + 0.5 * sin(j * 5 + i) ** 2)
      place(leaf.rotateY(a), thin, greens[(i + j) % 3], x, y, z)
    }
  })
}

// One draw for each storey of the whole-building view.
export function promenadeModel(plan, region) {
  const k = atelierKit()
  buildPromenade(
    plan,
    region,
    {
      place: (g, m, c, x, y, z) => k.add(g, Array.isArray(c) ? c[0] : c, x, y, z),
      block: (m, c, x, y, z, w, h, d, a = 0) => k.add(new T.BoxGeometry(w, h, d), c, x, y, z, 0, a),
    },
    true,
  )
  const model = k.bake()
  model.name = 'Garden walk'
  return model
}
