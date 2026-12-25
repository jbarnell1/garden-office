import { regionKey, skies } from './climate.js'
import { cleanDecor, validDecor } from './decor.js'
import { officeCat } from './contracts-cat.js'
import { walkPrefs } from './contracts-walk.js'

// Shared by the local server and viewer. These are presentation choices only.
// Never store a camera target, active session, host data or example cast here.
export function displayPrefs(value) {
  const out = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  if (validDecor(value.decor)) out.decor = cleanDecor(value.decor)
  if (officeCat(value.cat).id === value.cat) out.cat = value.cat
  const walk = walkPrefs(value.walk)
  if (Object.keys(walk).length) out.walk = walk
  for (const field of [
    'tags',
    'requests',
    'stops',
    'weather',
    'loop',
    'illustrate',
    'motion',
    'keys',
    'weekdays',
    'deferStandup',
    'visitedOffice',
  ]) {
    if (typeof value[field] === 'boolean') out[field] = value[field]
  }
  for (const field of ['quietStart', 'quietEnd', 'daily']) {
    if (typeof value[field] === 'string' && /^(?:([01]\d|2[0-3]):[0-5]\d)?$/.test(value[field]))
      out[field] = value[field]
  }
  const region = regionKey(value.region)
  if (region) out.region = region
  if (typeof value.sky === 'string' && Object.hasOwn(skies, value.sky)) out.sky = value.sky
  if (['Auto', 'Winter', 'Spring', 'Summer', 'Autumn'].includes(value.season)) out.season = value.season
  if (['hillside', 'studio'].includes(value.setting)) out.setting = value.setting
  if (
    value.minute === null ||
    (Number.isInteger(value.minute) && value.minute >= 480 && value.minute <= 1020)
  )
    out.minute = value.minute
  if (Number.isInteger(value.lastTour) && value.lastTour >= 20000101 && value.lastTour <= 29991231)
    out.lastTour = value.lastTour
  return out
}

export function localDay(date) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
}

// A system override must never be written back as a personal choice.
export function motionEnabled(preferred, reduced) {
  return preferred !== false && !reduced
}
