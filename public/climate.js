import { daylight } from './core.js'

export const locations = {
  cascadia: 'Cascadia',
  socal: 'SoCal',
  atlantic: 'New England',
  kyoto: 'Kyoto',
  venice: 'Venice',
  cape: 'Cape Town',
}

// A studio can share window geometry, pick surfaces and shadow masks
// with another building while keeping its own joinery, roof and colours.
export const hasArcades = (id) => id === 'socal' || id === 'venice'
export const hasSashes = (id) => id === 'atlantic' || id === 'cape'
export const localMonth = (id, month) => (month + (id === 'cape' ? 6 : 0)) % 12

// v1 postcards and saved project preferences originally used a city key.
export function regionKey(value) {
  if (value === 'sandiego') return 'socal'
  if (typeof value === 'string' && Object.hasOwn(locations, value)) return value
}

export const skies = {
  auto: 'Auto',
  clear: 'Clear',
  partly: 'Partly cloudy',
  cloudy: 'Clouds',
  mist: 'Fog',
  rain: 'Rain',
  snow: 'Snow',
}

// Ground cover is separate from precipitation. A mild winter has bare
// branches and dormant grass even on days without snow on the ground.
export const winterGarden = {
  moss: 0xa2b1a7,
  straw: 0xe5d7b6,
  spruce: 0x406b71,
  juniper: 0x83a09b,
  berry: 0xd65b4c,
  shrubs: [0x547675, 0x78938c, 0x587083],
}
export function winterTint(ground) {
  return ground === 'Winter' ? 1 : ground === 'Dormant' ? 0.57 : 0
}

const clamp = (v) => Math.min(1, Math.max(0, v))
const smooth = (v) => clamp(v) ** 2 * (3 - 2 * clamp(v))
const mix = (a, b, t) => a + (b - a) * t

// A day or cloud number always samples the same value, including after
// a backwards clock scrub. No timer or sequence state to restore.
function noise(index, seed) {
  let n = Math.imul(index ^ seed, 0x45d9f3b)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

export function climate({ region, sky, season, minutes, date = new Date() }) {
  region = regionKey(region) ?? 'cascadia'
  if (!Object.hasOwn(skies, sky)) sky = 'auto'
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  const seed = region.charCodeAt(0) * 31 + region.length
  const front = mix(noise(day, seed), noise(day, seed + 37), smooth((minutes - 550) / 420))
  const morning = 1 - smooth((minutes - 480) / 180)
  const evening = smooth((minutes - 840) / 180)
  const lowSun = Math.max(morning, evening * 0.82)
  const winter = season === 'Winter'
  const summer = season === 'Summer'
  const marine = region === 'socal' || region === 'cape'
  const northwest = region === 'cascadia'
  const wetSeason = winter || season === 'Autumn'
  let clouds = clamp(
    (northwest ? (summer ? 0.22 : 0.48) : marine ? (winter ? 0.08 : -0.13) : 0.12) +
      front * 0.57 +
      morning * (marine ? 0.46 : 0.14),
  )
  let fog = clamp(
    (northwest ? 0.21 : 0.035) + lowSun * (northwest ? 0.57 : marine ? 0.31 : 0.42) + clouds * 0.17,
  )
  if (region === 'kyoto' && summer) clouds = clamp(clouds + 0.21)
  if (region === 'venice' && wetSeason) fog = clamp(fog + morning * 0.37)
  if (region === 'cape' && winter) clouds = clamp(clouds + 0.27)
  let wet = clouds > (northwest ? 0.88 : marine ? 0.86 : 0.63) && (!marine || wetSeason)
  let snow = wet && winter && !marine && region !== 'venice' && (!northwest || front > 0.88)
  if (sky !== 'auto') {
    clouds = { clear: 0.04, partly: 0.46, cloudy: 0.81, mist: 0.62, rain: 0.96, snow: 0.92 }[sky]
    fog =
      { clear: 0.025, partly: 0.095, cloudy: 0.14, mist: 0.96, rain: 0.36, snow: 0.44 }[sky] + lowSun * 0.035
    wet = sky === 'rain' || sky === 'snow'
    snow = sky === 'snow'
  }
  const rain = wet && !snow
  const ground = snow
    ? 'Winter'
    : marine
      ? season === 'Spring'
        ? 'Spring'
        : 'Summer'
      : winter && (northwest || rain)
        ? 'Dormant'
        : season
  const condition = snow
    ? 'Snow'
    : rain
      ? 'Rain'
      : fog > 0.57
        ? 'Fog'
        : clouds > 0.61
          ? 'Cloudy'
          : clouds > 0.29
            ? 'Partly cloudy'
            : 'Clear'
  const direct = 1 - 0.5 * clouds - 0.18 * fog
  // The sun and its cloud shadow fade together. Desk lamps stay independent.
  return {
    region,
    sky,
    condition,
    clouds,
    fog,
    rain,
    snow,
    ground,
    direct,
    daylight: 1 - daylight(minutes).dusk,
  }
}

// Keep the opening sunbreak at 7.2 seconds. Once that cloud has cleared,
// vary the time, speed and strength of each crossing. Even the widest
// cloud (84 seconds) clears both ends of its interval before the next.
export function passingLight(air, time) {
  const elapsed = time - 25.2
  let transit = time / 36 + 0.3
  let strength = 1
  if (elapsed >= 0) {
    const interval = 135
    const index = Math.floor(elapsed / interval)
    const centre = mix(44, interval - 44, noise(index, 153))
    const duration = mix(64, 84, noise(index, 323))
    transit = clamp(0.5 + ((elapsed % interval) - centre) / duration)
    strength = mix(0.52, 0.94, noise(index, 59))
  }
  const offset = (transit - 0.5) * 1.3
  const amount =
    (air.daylight ?? 1) *
    strength *
    (1 - smooth((Math.abs(offset) - 0.47) / 0.17)) *
    smooth((air.clouds - 0.095) / 0.24) *
    (0.78 + 0.18 * air.clouds)
  const shade = amount * (1 - smooth((Math.abs(offset) - 0.056) / 0.084))
  return { ...air, offset, amount, shade }
}
// Keep the sun, terrain, reflections and office shadows on a shared arc.
export function sunlight(direction, minutes) {
  const phase = clamp((minutes - 480) / 520)
  const bearing = -0.84 + phase * 0.69
  const altitude = 0.105 + Math.sin(phase * Math.PI) ** 1.55 * 0.86
  return direction.set(
    Math.sin(bearing) * Math.cos(altitude),
    Math.sin(altitude),
    -Math.cos(bearing) * Math.cos(altitude),
  )
}
