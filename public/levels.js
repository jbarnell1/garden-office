// The studio, the garden gallery one step below it and the conversation
// lounge two steps further down. Pure metres: the floor, the furniture and
// every footstep ask the same questions, so a shoe can't miss a tread.
export const riser = 0.15
export const tread = 0.3
// The gallery keeps at least this much width where the steps push it back.
const landing = 0.62
const corner = 0.7
const blend = 0.7

// Distance outside the lounge floor. The lounge opens to the café bay in
// front and to the right, so only its rear and garden sides have steps.
export function loungeDistance({ left, back }, x, z) {
  const dx = left - x,
    dz = back - z
  const a = dx + corner,
    b = dz + corner
  return a > 0 && b > 0 ? Math.hypot(a, b) - corner : Math.max(dx, dz)
}

function studioSide({ edge, lounge }, x, z) {
  const a = edge - z,
    b = loungeDistance(lounge, x, z) - landing
  const h = Math.max(blend - Math.abs(a - b), 0) / blend
  return Math.min(a, b) - (h * h * blend) / 4
}

// Where the studio floor ends at this x. Straight in front of the desks,
// then drawn back in one curve around the lounge when the room is shallow.
export function studioEdge(frontage, x) {
  let far = Math.min(frontage.edge, frontage.lounge.back - landing) - blend,
    near = frontage.edge
  for (let i = 0; i < 30; i++) {
    const mid = (far + near) / 2
    if (studioSide(frontage, x, mid) > 0) far = mid
    else near = mid
  }
  return far
}

export function groundHeight(plan, x, z) {
  const { frontage } = plan
  if (!frontage?.lounge || x > plan.width / 2 + 1e-6) return 0
  const inside = loungeDistance(frontage.lounge, x, z)
  if (inside <= 0) return -3 * riser
  if (inside <= tread) return -2 * riser
  if (x < -plan.width / 2 || studioSide(frontage, x, z) <= 0) return -riser
  return 0
}

// A line at a fixed distance from the lounge floor, from its right-hand
// side round to the front. Both ends run on until the outer edge cuts them.
export function loungeLine({ left, back }, distance, right, front) {
  const r = corner + distance
  const points = [[right, back - distance]]
  for (let i = 0; i <= 10; i++) {
    const a = (Math.PI / 2) * (i / 10)
    points.push([left + corner - r * Math.sin(a), back + corner - r * Math.cos(a)])
  }
  points.push([left - distance, front])
  return points
}
