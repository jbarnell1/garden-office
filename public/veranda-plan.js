// The entry between the two end posts stays open. Only the outer perimeter
// changes with the landscape, so a seated review survives a region switch.
export const bayDepth = 1.65
export const bayRadius = 2.07
export const bayCentre = (width) => width / 2 - 2.15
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
