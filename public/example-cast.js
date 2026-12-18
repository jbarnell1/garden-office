import { faces, swatches, faceOf, dressedLook, outfit } from './wardrobe.js'

const valid = (look) => Number.isInteger(look) && look >= 0 && look < faces * swatches.length

// Ada wears marigold at Canopy. Maya keeps her lavender reception sweater at HQ.
const standard = (seat) => (seat === 0 ? dressedLook(0, 'Marigold') : seat % faces)

function wear(looks, i, choice) {
  const other = looks.findIndex((look) => faceOf(look) === faceOf(choice))
  if (other >= 0 && other !== i) looks[other] = dressedLook(looks[i], outfit(looks[other]).name)
  looks[i] = choice
}

// If a layout change brings matching characters together, give each rig
// only one seat per floor. Keep the fixed story names and desk ids.
export function exampleLooks(base, count, saved) {
  const looks = Array.from({ length: count }, (_, i) => standard(base + i))
  for (let i = 0; i < count; i++) {
    // Early browser saves packed the color as six times its index.
    // New saves keep the two fields separate as local desk preferences do.
    const stored = saved?.[base + i + 1]
    const choice =
      Number.isInteger(stored) && stored >= 0 && stored < 6 * swatches.length
        ? dressedLook(stored % 6, swatches[Math.floor(stored / 6)].name)
        : Number.isInteger(stored?.sprite) && stored.sprite >= 0 && stored.sprite < faces
          ? dressedLook(stored.sprite, stored.knit)
          : undefined
    if (valid(choice)) wear(looks, i, choice)
  }
  return looks
}

export function changeCostume(settings, { base, plan }, index, choice) {
  const looks = plan.looks.slice()
  wear(looks, index, valid(choice) ? choice : standard(base + index))
  const costumes = { ...settings.costumes }
  // Freeze the resolved faces on this floor. A previous layout may have
  // had two people wearing the same face on separate floors.
  looks.forEach((look, i) => {
    if (look === standard(base + i)) delete costumes[base + i + 1]
    else costumes[base + i + 1] = { sprite: faceOf(look), knit: outfit(look).name }
  })
  return { ...settings, costumes }
}
