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
