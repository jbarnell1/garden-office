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

// The front of the walk swells between the stair and the café balcony. The
// deck, its handrail and the flower bed all read the same half ellipse.
export function frontageBow({ bay, reach }) {
  const from = -0.82
  const mid = (bay + from) / 2,
    half = (bay - from) / 2
  return { from, to: bay, mid, half, reach, at: (x) => reach * Math.sqrt(Math.max(0, 1 - ((x - mid) / half) ** 2)) }
}

// The garden takes its own depth in front of the desks. The rear wall moves
// back by the same amount, so the chosen depth still describes the workspace.
export const courtDepth = (width) => Math.round(Math.min(1.4, Math.max(.4, .4 + .25 * (width - 9.6))) * 20) / 20

// Reserve a continuous garden walk in front of the desks. A larger room
// can give the courtyard more depth but the narrowest passage wins.
export function planFrontage({width,depth,veranda,court=0},stations,storey) {
  const d=depth/2, w=width/2
  const nearest=stations.reduce((gap,[x,z])=> x < -.7 ? Math.min(gap,d-z-1.10) : gap,Infinity)
  const recess=court+Math.min(.96,.66+.07*(width-9.6),nearest-court-.68)
  const bay=veranda ? w-4.22 : w
  const space = bay+.82
  const reach = Math.min(.95,space*.34)
  // Tuck the bed inside the handrail. Both front corners have to clear the
  // curve, so a tighter bow draws the flowers back towards the room.
  const bow = frontageBow({ bay, reach })
  const bedX = Math.min(1.05, bow.mid)
  const bedZ = Math.min(bow.at(bedX - .96), bow.at(bedX + .96)) - .37
  return {
    recess, wallCut:1.68+Math.max(0,recess-.7),
    gate:[-2.45,d-recess-.31], palm:[-w-.48,d-court-2.07],
    court,
    bay,reach,bed:space>=2.12?[bedX,d+bedZ]:[.24,d-.29],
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
  return { x, y: region === 'cascadia' && plan.frontage ? -.30 : -drop, z, sx, sz, rear, front, left, pond, bounds }
}

// Nothing grows up through the deck. Move a trunk out past the open side or
// the front, where its crown can fade as a whole when it is in the way.
export function besideTerrace({ x: cx, z: cz, width, depth }, x, z, margin = 0.45) {
  const west = x - (cx - width / 2 - margin),
    south = cz + depth / 2 + margin - z
  if (west < 1e-9 || south < 1e-9 || x >= cx + width / 2 || z <= cz - depth / 2) return [x, z]
  return west < south ? [x - west, z] : [x, z + south]
}

export function verandaOutline(region) {
  const r = bayRadius
  if (region === 'socal') {
    return Array.from({ length: 25 }, (_, i) => {
      const angle = (Math.PI * i) / 24
      return [-r * Math.cos(angle), i === 24 ? 0 : bayDepth * Math.sin(angle)]
    })
  }
  const bevel = region === 'atlantic' ? 1 : 0.47
  return [
    [-r, 0],
    [-r, bayDepth - bevel],
    [-r + bevel, bayDepth],
    [r - bevel, bayDepth],
    [r, bayDepth - bevel],
    [r, 0],
  ]
}
