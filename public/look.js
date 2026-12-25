import { locations, regionKey } from './climate.js'
import { displayPrefs } from './display.js'

// What a newcomer sees before choosing anything. A look taken from an office
// that never chose one is still a complete look.
export const plainLight = Object.freeze({
  region: 'cascadia',
  sky: 'auto',
  season: 'Auto',
  minute: null,
  setting: 'hillside',
})
const sizes = { width: [9.6, 17.6], depth: [7.6, 12.6], deskShift: [-0.28, 0.28] }
const features = ['glass', 'garden', 'veranda']
export const roomFields = Object.freeze([...Object.keys(sizes), ...features])

function roomShape(plan) {
  const room = {}
  for (const [key, [least, most]] of Object.entries(sizes))
    if (Number.isFinite(plan?.[key]) && plan[key] >= least && plan[key] <= most) room[key] = plan[key]
  for (const key of features) if (typeof plan?.[key] === 'boolean') room[key] = plan[key]
  return room
}

/**
 * The look of an office: its landscape and light, the shape of its rooms and
 * what stands on the shelves. There is no field here for a project, a path, a
 * name, a person, a desk or a role, so a look can travel between offices.
 * @param {{ display?: unknown, studio?: Record<string, unknown> }} [prefs]
 */
export function officeLook({ display, studio } = {}) {
  const chosen = displayPrefs(display)
  const light = Object.fromEntries(Object.keys(plainLight).map((key) => [key, chosen[key] ?? plainLight[key]]))
  return { light, room: roomShape(studio), decor: chosen.decor ?? {} }
}

// Everything that isn't part of the look stays: desks, people, roles, names.
export function wearRoom(settings, room) {
  const next = { ...settings }
  for (const key of roomFields) delete next[key]
  return { ...next, ...roomShape(room) }
}

// A new office starts somewhere this campus hasn't got yet. Once every coast
// has a building, take the one with the fewest. An office with no recorded
// region is standing in the first one.
/** @param {Array<string | undefined>} taken */
export function openRegion(taken) {
  const regions = Object.keys(locations)
  const count = Object.fromEntries(regions.map((key) => [key, 0]))
  for (const region of taken) count[regionKey(region) || regions[0]]++
  return regions.reduce((best, key) => (count[key] < count[best] ? key : best))
}
