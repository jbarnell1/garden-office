import { readingPorch } from './reading-porch.js'
import { sunCourt } from './sun-court.js'
import { cedarLounge } from './hearth-lounge.js'
import { terraceDeck } from './terrace-deck.js'
import { terracePlan, gardenFootprint } from './veranda-plan.js'
export { gardenFootprint }
import { blade } from './garden-craft.js'
import { upperTerraces } from './upper-terraces.js'
import { venice, cape } from './coastal-gardens.js'
import { kyotoGarden } from './kyoto-garden.js'
import { gardenWater } from './garden-water.js'
import * as T from './three.js'
import { atelierKit } from './atelier-kit.js'
import { finish } from './architecture.js'
import { gardenAnimals } from './courtyard-life.js'
import { finishTerrace } from './terrace-material.js'
import { sawn } from './sawn.js'

const { sin, cos, PI } = Math
const gold = 0xe8a350,
  ivory = 0xffefca,
  iron = 0x375459,
  green = 0x416c51
function craft() {
  const kit = atelierKit()
  const boards = []
  let vertices = 0
  function add(g, ...args) {
    vertices += g.attributes.position.count
    kit.add(g, ...args)
  }
  const box = (c, x, y, z, w, h, d, p = 0, a = 0, r = 0) => {
    const g = new T.BoxGeometry(w, h, d)
    boards.push({ start: vertices, places: sawn(g) })
    add(g, c, x, y, z, p, a, r)
  }
  const orb = (c, x, y, z, w, h, d, r = 0, a = 0) =>
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z, 0, a, r)
  const pot = (c, x, y, z, r, b, h, n = 16) => add(new T.CylinderGeometry(r, b, h, n), c, x, y, z)
  function line(c, r, ...points) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    add(
      new T.TubeGeometry(curve, Math.max(3, (points.length - 1) * 2), r, r < 0.01 ? 5 : 7, false),
      c,
      0,
      0,
      0,
    )
  }
  function ring(c, x, y, z, r, scale = 1) {
    add(new T.TorusGeometry(r, 0.008, 5, 28).scale(1, scale, 1), c, x, y, z, PI / 2)
  }
  function planter(x, y, z, s = 1, clay = 0xd27b59) {
    pot(clay, x, y + 0.16 * s, z, 0.22 * s, 0.157 * s, 0.32 * s)
    pot(ivory, x, y + 0.29 * s, z, 0.23 * s, 0.23 * s, 0.041 * s)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      blade(
        { add },
        i % 2 ? green : 0x75a470,
        x,
        y + 0.31 * s,
        z,
        0.061 * s,
        (0.31 + 0.11 * sin(i)) * s,
        0.19 + 0.103 * i,
        a,
      )
    }
  }
  return { add, box, orb, pot, line, ring, planter, boards, bake: kit.bake, count: () => vertices }
}

// The older studios share the joinery, with their own use for the extra space.
function retreat(k, region, headquarters) {
  const { box, pot, line, planter } = k
  const { trim, post } = finish(region)
  const frame = headquarters ? iron : trim
  for (const side of [-1, 1]) {
    const x = side * 1.515
    for (const z of [-0.746, 0.78]) box(frame, x, 0.406, z, 0.086, 0.799, 0.086)
    box(frame, x, 0.773, 0.014, 0.083, 0.089, 1.636)
    for (let j = -3; j < 4; j++) box(post, x, 0.431, j * 0.195, 0.032, 0.627, 0.032)
  }
  if (headquarters) {
    // The winter garden grows into the teal and brass ribs of the atrium.
    for (let i = 0; i <= 4; i++) {
      const x = (i - 2) * 0.746
      line(
        iron,
        0.034,
        [x, 0.09, -0.81],
        [x, 1.43, -0.81],
        [x, 2.07, -0.55],
        [x, 2.209, 0],
        [x, 2.07, 0.55],
        [x, 1.43, 0.81],
        [x, 0.09, 0.81],
      )
      planter(x * 0.86, 0.072, -0.59, 1.18 + 0.48 * cos(i * 3), iron)
      pot(0xffc875, x, 1.427, 0.817, 0.092, 0.092, 0.18)
    }
    for (const s of [-1, 1]) box(gold, 0, 1.563, s * 0.789, 3.111, 0.049, 0.046)
    box(iron, 0, 2.21, 0, 3.119, 0.091, 0.092)
    for (let i = -2; i <= 2; i++) planter(i * 0.51, 0.074, 0.446, 0.94)
  } else if (Object.hasOwn(upperTerraces, region)) {
    upperTerraces[region](k)
  }
}

export function courtyard(plan, region, mini = false) {
  const profile = terracePlan(plan, region)
  const { x, y, z, sx, sz, bounds } = profile
  const root = new T.Group()
  root.name = 'Corner garden'
  root.position.set(x, y, z)
  root.scale.set(sx, 1, sz)
  root.userData.bounds = bounds
  const k = craft()
  terraceDeck(k, { ...profile, y: profile.step }, region)
  const deckEnd = k.count()
  let bedStart, flowers
  let pose = () => {}
  if (profile.pond) {
    const detail = { kyoto: kyotoGarden, venice, cape }[region]
    const move = detail(k, root, craft)
    const animate = gardenAnimals(root, region)
    bedStart = k.count()
    const water = gardenWater(k, root, region)
    pose = (t, dusk, conditions, visitAge) => {
      animate(t, dusk, conditions, visitAge)
      move?.(t, dusk, conditions)
      water(t, dusk, conditions, visitAge)
    }
    pose(0)
  } else if (region === 'cascadia' && !plan.headquarters) {
    const fire = cedarLounge(k, root, mini, !!(plan.storey ?? plan.floor))
    pose = (t, dusk, conditions) => fire(t, dusk, conditions?.lit, !!conditions?.rain)
    pose.attach = fire.attach
  } else if (!plan.headquarters && region === 'socal') sunCourt(k, mini)
  else if (!plan.headquarters && region === 'atlantic') flowers = readingPorch(k)
  else retreat(k, region, plan.headquarters)
  const garden = k.bake()
  if (!mini) {
    const winter = finishTerrace(garden, root, region, { deckEnd, bedStart, flowers, boards: k.boards })
    const move = pose
    pose = (t, dusk, conditions, visitAge) => {
      move(t, dusk, conditions, visitAge)
      winter(conditions?.season)
    }
    pose.attach = move.attach
  }
  pose.attach?.(garden)
  root.add(garden)
  // The whole building shares the same shape and lighting without casting tiny shadows.
  if (mini)
    root.traverse((o) => {
      o.castShadow = false
    })
  return { root, pose }
}
