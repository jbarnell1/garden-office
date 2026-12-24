import { cleanDecor, decorChoices, validDecor } from './decor.js'

// Shared with v1/v2 postcards. Keep these four indices in this order.
const spots = ['gallery', 'planter', 'rug', 'nook']
const prefix = 'room-1.'
const step = (value, scale, min, max) => {
  const n = Math.round(value * scale)
  if (
    typeof value !== 'number' ||
    !Number.isInteger(n) ||
    n < min ||
    n > max ||
    Math.abs(n - value * scale) > 0.00001
  )
    throw RangeError('Invalid floor size')
  return n
}

export function roomFields(plan, decor = {}) {
  if (!validDecor(decor)) throw RangeError('Unknown decoration')
  const style = spots
    .map((spot) => {
      const choices = decorChoices[spot]
      return choices.indexOf(decor[spot] ?? choices[0])
    })
    .join('')
  const shape = [
    step(plan.width, 5, 48, 88),
    step(plan.interior ?? plan.depth, 5, 38, 63),
    step(plan.deskShift, 1 / 0.14, -2, 2) + 2,
    (plan.veranda === true ? 4 : 0) + (plan.glass ? 2 : 0) + (plan.garden ? 1 : 0),
  ]
  return { shape, style }
}

// A room has no field for project identity, names, roles, people or scenery.
export function roomCode(plan, decor) {
  const { shape, style } = roomFields(plan, decor)
  return prefix + [...shape, style].join('.')
}

export function readRoomCode(value) {
  if (typeof value !== 'string' || value.length > 32 || !value.startsWith(prefix)) return
  return readRoomFields(value.slice(prefix.length).split('.'))
}

export function readRoomFields(fields) {
  const [w, d, shift, flags, style] = fields
  if (!/^[0-3]{4}$/.test(style)) return
  const plan = {
    width: Number(w) / 5,
    depth: Number(d) / 5,
    deskShift: (Number(shift) - 2) * 0.14,
    ...((Number(flags) & 4) && { veranda: true }),
    glass: !!(Number(flags) & 2),
    garden: !!(Number(flags) & 1),
  }
  const decor = cleanDecor(Object.fromEntries(spots.map((k, i) => [k, decorChoices[k][+style[i]]])))
  try {
    const canonical = roomFields(plan, decor)
    if ([...canonical.shape, canonical.style].join('.') === fields.join('.')) return { plan, decor }
  } catch {}
}
