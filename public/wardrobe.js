// Keep a distinct avatar index per floor. The extra rows are colourways
// of those same six rigs, used by photos and the building windows too.
export const faces = 6
export const swatches = [
  { name: 'Original' },
  { name: 'Rosehip', knit: 0xd67478, rib: 0xac515c, seam: 0xffc4ac },
  { name: 'Marigold', knit: 0xe6a84f, rib: 0xb77732, seam: 0xffdf9c },
  { name: 'Sage', knit: 0x91af82, rib: 0x618364, seam: 0xe1e9b9 },
  { name: 'Lagoon', knit: 0x3f8d92, rib: 0x28626d, seam: 0xafe4d1 },
  { name: 'Bluebell', knit: 0x749cdc, rib: 0x4d68a7, seam: 0xc1dcff },
  { name: 'Mulberry', knit: 0x9268a3, rib: 0x694b82, seam: 0xe6bceb },
]
export const validKnit = (key) => swatches.some((s, i) => i > 0 && s.name === key)
export const faceOf = (look) => look % faces
export const outfit = (look) => swatches[Math.floor(look / faces)] ?? swatches[0]
export const dressedLook = (face, knit) =>
  faceOf(face) +
  faces *
    Math.max(
      0,
      swatches.findIndex((s) => s.name === knit),
    )
