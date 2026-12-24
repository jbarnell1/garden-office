// Local, structural metres. Nothing here knows a folder name, a session or
// the scene graph. A wing is a second slab across a planted light well. Only
// the two gallery decks connect the slabs. HQ uses the nearer deck alone.
export const liftAxis = 0.41
export const skywalk = 2.24
const gap = 2.36
const pavilion = 4.32

export function capacityOf(width, depth) {
  if (depth < 9.8 || width < 11) return 2
  if (width < 12.4) return 3
  if (depth < 11 || width < 14) return 4
  return width < 16.4 ? 5 : 6
}

export const formOf = (capacity, linked) =>
  capacity === 2 ? 'cottage' : capacity >= 5 || (capacity === 4 && linked) ? 'court' : 'studio'

export function circulation({ width, depth, interior = depth, form, headquarters }) {
  if (!headquarters && form !== 'court') return
  const w = width / 2,
    d = depth / 2
  const span = headquarters ? skywalk : gap
  const extension = span + (headquarters ? 0 : pavilion)
  const x = w + span / 2
  const bridges = [{ x, z: liftAxis, width: span, depth: 1.56 }]
  const voids = []
  const block = (name, a, b) => {
    voids.push({ name, x, z: (a + b) / 2, w: span / 2, d: (b - a) / 2 })
  }
  block('open edge', liftAxis + 0.78, d + 1)
  if (headquarters) {
    block('atrium', -d - 1, liftAxis - 0.78)
    return { extension, bridges, voids }
  }
  bridges.push({ x, z: -d + 1.78, width: span, depth: 1.56 })
  block('rear edge', -d - 1, -d + 1)
  block('light well', -d + 2.56, liftAxis - 0.78)
  const court = voids.at(-1)
  const front = capacityOf(width, interior) === 6 ? d - (depth - interior) : 2.13
  const wing = { x: w + span + pavilion / 2, z: (front - d) / 2, width: pavilion, depth: d + front, front }
  if (front < d)
    voids.push({
      name: 'setback',
      x: wing.x,
      z: (d + 1 + front) / 2,
      w: pavilion / 2,
      d: (d + 1 - front) / 2,
    })
  return { extension, wing, bridges, voids, court }
}

export function wingSlots(slots, { form, width, depth, interior = depth }) {
  const wing = circulation({ form, width, depth, interior })?.wing
  if (!wing) return
  // Leave both approaches open. Even with the front bay occupied there's
  // a continuous aisle along each side of the desk and through to the lift.
  slots[slots.length === 4 ? 3 : 4] = [wing.x, -depth / 2 + 1.77]
  if (slots.length === 6) slots[5] = [wing.x, wing.front - 2.54]
}
