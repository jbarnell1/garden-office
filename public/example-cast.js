import { faces, swatches, faceOf, dressedLook, outfit } from './wardrobe.js'

const valid = (look) => Number.isInteger(look) && look >= 0 && look < faces * swatches.length

function wear(looks, i, choice) {
  const other = looks.findIndex((look) => faceOf(look) === faceOf(choice))
  if (other >= 0 && other !== i) looks[other] = dressedLook(looks[i], outfit(looks[other]).name)
  looks[i] = choice
}

// If a layout change brings matching characters together, give each rig
// only one seat per floor. Keep the fixed story names and desk ids.
export function exampleLooks(base, count, saved) {
  const looks = Array.from({ length: count }, (_, i) => (base + i) % faces)
  for (let i = 0; i < count; i++) {
    const choice = saved?.[base + i + 1]
    if (valid(choice)) wear(looks, i, choice)
  }
  return looks
}

export function changeCostume(settings, { base, plan }, index, choice) {
  const looks = plan.looks.slice()
  wear(looks, index, valid(choice) ? choice : (base + index) % faces)
  const costumes = { ...settings.costumes }
  // Freeze the resolved faces on this floor. A previous layout may have
  // had two people wearing the same face on separate floors.
  looks.forEach((look, i) => {
    if (look === (base + i) % faces) delete costumes[base + i + 1]
    else costumes[base + i + 1] = look
  })
  return { ...settings, costumes }
}
