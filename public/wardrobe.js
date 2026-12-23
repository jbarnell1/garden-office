// A look selects a face and a colourway, shared by the desk, portrait and windows.
export const faces = 16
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
// The desk gesture and the face rig must agree on who wears glasses.
const frames = {
  1: 0x392f32,
  5: 0x392f32,
  8: 0x924137,
  11: 0x364951,
  15: 0x6e3928,
}
export const glassesOf = (look) => frames[faceOf(look)]
export const outfit = (look) => swatches[Math.floor(look / faces)] ?? swatches[0]
export const dressedLook = (face, knit) =>
  faceOf(face) +
  faces *
    Math.max(
      0,
      swatches.findIndex((s) => s.name === knit),
    )

// Defaults for named characters. This is a paint choice only. Never use
// display names to match workers, saved preferences or provider sessions.
const defaults = new Map(
  Object.entries({
    leila: 14,
    ravi: 15,
    zuri: 10,
    hugo: 11,
    lina: 12,
    rowan: 13,
    mei: 6,
    samir: 7,
    alba: 8,
    niko: 9,
    maya: 0,
    theo: 1,
    iris: 2,
    ben: 3,
    aya: 4,
    finn: 5,
    ada: dressedLook(0, 'Marigold'),
    ellis: dressedLook(1, 'Marigold'),
    nell: dressedLook(4, 'Sage'),
    ivy: dressedLook(0, 'Sage'),
    elias: 3,
    june: 4,
    piper: 4,
    fern: 5,
    rory: 2,
    wren: 0,
    pip: 1,
    jules: 2,
    sol: 3,
    linden: 4,
    joy: 0,
    eden: 4,
    kit: 5,
    noa: 2,
    ren: 1,
    cleo: 4,
    jude: 3,
    jasper: 5,
    hazel: 2,
    skye: 0,
    briar: 4,
  }),
)

export function namedLook(name) {
  if (typeof name === 'string') return defaults.get(name.trim().toLowerCase().replace(/ \d+$/, ''))
}
