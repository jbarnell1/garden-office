import { riser } from './levels.js'

// The entry between the two end posts stays open. Only the outer perimeter
// changes with the landscape, so a seated review survives a region switch.
export const bayDepth = 1.65
export const bayRadius = 2.07
export const bayCentre = (width) => width / 2 - 2.15
// Grow outwards from the left corner. Keep both the curved stair and
// right-hand meeting balcony clear, including on narrow generated floors.
export function gardenFootprint(width, depth, floor = 0) {
  const span = Math.min(4.75, 3.18 + Math.max(0, width - 9) * 0.32)
  const right = Math.min(-3.36, -width / 2 + span - 0.47)
  const length = 1.84 + 0.13 * (floor % 3)
  return { span, length, x: right - span / 2, z: depth / 2 + length / 2 - 0.14 }
}

// The garden takes its own depth in front of the desks. The rear wall moves
// back by the same amount, so the chosen depth still describes the workspace.
export const courtDepth = (width) => Math.round(Math.min(1.75, Math.max(.75, .75 + .25 * (width - 9.6))) * 20) / 20

// The stair arrives between these two posts, on the gallery.
export const entrance = { left: -2.36, right: -.82, step: .3 }

// The front of the building in one sweep, from the head of the stair out to
// the café bay. The deck, handrail, flower bed and foundation all read it.
export function frontSweep({ sweep, reach }) {
  const { right, step } = entrance
  return (x) => {
    const t = Math.min(1, Math.max(0, (x - right) / (sweep - right)))
    return step + (reach - step) * t * t * t * (t * (6 * t - 15) + 10)
  }
}

// Shape rules, back to front. The studio keeps its desks and their rugs on
// one level. A gallery runs past it to the garden court and the café bay.
// The narrowest passage wins, so a larger room gives its depth to the court.
export function planFrontage({width,depth,veranda,court=0},stations,storey) {
  const d=depth/2, w=width/2
  // A rug reaches 0.72 m past the middle of its desk, 0.7 m from the seat.
  const desk=stations.reduce((far,[x,z])=>Math.abs(x)<w&&z>0?Math.max(far,z):far,d-court-2.42)
  const edge=desk+1.47
  const recess=d-edge-.66
  const reach=veranda?bayDepth:.75
  const x=bayCentre(width), z=d-(veranda?.52:1.3)
  const lounge={x,z,left:x-1.9,back:z-1}
  const sweep=lounge.left+.5
  const front=frontSweep({sweep,reach})
  // Tuck the bed inside the handrail, between the stair and the lounge
  // steps. Both front corners have to clear the curve.
  const near=entrance.right-.04, far=lounge.left-.42
  const length=Math.min(1.92,far-near)
  const bedX=Math.min(1.05,Math.max(near+length/2,(near+far)/2))
  const bedZ=Math.min(front(bedX-length/2),front(bedX+length/2))-.41
  return {
    recess, edge, wallCut:d-edge+.36,
    gate:[-2.45,d-recess-.31], palm:[-w-.48,d-court-2.07],
    court, reach, sweep, lounge,
    bed:[bedX,d+bedZ], bedLength:length,
    storey
  }
}

// Garden pieces use local metres. Extend away from the shared threshold
// so that the stair clearance stays constant even on a narrow floor.
const groundProfiles = {
  cascadia: { drop: 0.17, landing: 0.4, front: 1.06 },
  kyoto: { drop: 0.2, landing: 0.54, left: -2.06, front: 1.4, pond: true },
  socal: { landing: 0.28, front: 1.29 },
  atlantic: { landing: 0.34, front: 1.04 },
  venice: { drop: 0.2, landing: 0.5, left: -2, front: 0.98, pond: true },
  cape: { drop: 0.2, landing: 0.51, left: -2.02, front: 1.12, pond: true },
}

export function terracePlan(plan, region) {
  const storey = plan.storey ?? plan.floor
  const base = gardenFootprint(plan.width, plan.depth, storey)
  const regular = plan.headquarters || (storey && groundProfiles[region]?.pond)
  const {
    drop = 0,
    landing = 0,
    left = -1.6,
    front = 0.9,
    pond = false,
  } = (!regular && groundProfiles[region]) || {}
  const recess = plan.frontage?.recess ?? .14
  // With a court of its own the garden keeps one scale in both directions.
  const sx = base.span / 3.2,
    sz = plan.frontage?.court ? sx : base.length / 1.8
  const x = base.x,
    z = plan.depth / 2 - recess + (0.9 + landing) * sz
  const rear = -0.9 - landing
  const bounds = {
    x: x + ((left + 1.6) * sx) / 2,
    z: z + ((front + rear) * sz) / 2,
    width: (1.6 - left) * sx,
    depth: (front - rear) * sz,
  }
  // Landings meet the gallery, one riser below the studio.
  const landingY = plan.frontage ? -riser : 0
  const step = region === 'cascadia' && plan.frontage ? -.30 : -drop
  return { x, y: landingY + step, step, landing: landingY, z, sx, sz, rear, front, left, pond, bounds }
}

// Nothing grows up through the deck. Move a trunk out past the open side or
// the front, where its crown can fade as a whole when it is in the way.
export function besideTerrace({ x: cx, z: cz, width, depth }, x, z, margin = 0.45) {
  const west = x - (cx - width / 2 - margin),
    south = cz + depth / 2 + margin - z
  if (west < 1e-9 || south < 1e-9 || x >= cx + width / 2 || z <= cz - depth / 2) return [x, z]
  return west < south ? [x - west, z] : [x, z + south]
}
