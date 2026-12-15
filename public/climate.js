export const locations = {
  cascadia: 'Cascadia',
  sandiego: 'San Diego',
  atlantic: 'New England',
  alpine: 'Alpine lake',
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

const clamp = (v) => Math.min(1, Math.max(0, v))
const smooth = (v) => clamp(v) ** 2 * (3 - 2 * clamp(v))
const mix = (a, b, t) => a + (b - a) * t

// Art direction, not a forecast. The same region and local calendar day
// reproduce the same front even after a reload or a backwards clock scrub.
function dayNoise(day, seed) {
  let n = Math.imul(day ^ seed, 0x45d9f3b)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

export function climate({ region, sky, season, minutes, date = new Date() }) {
  if (!Object.hasOwn(locations, region)) region = 'cascadia'
  if (!Object.hasOwn(skies, sky)) sky = 'auto'
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  const seed = region.charCodeAt(0) * 31 + region.length
  const front = mix(dayNoise(day, seed), dayNoise(day, seed + 37), smooth((minutes - 550) / 420))
  const morning = 1 - smooth((minutes - 480) / 180)
  const evening = smooth((minutes - 840) / 180)
  const lowSun = Math.max(morning, evening * 0.82)
  const winter = season === 'Winter'
  const summer = season === 'Summer'
  const marine = region === 'sandiego'
  const northwest = region === 'cascadia'
  const atlantic = region === 'atlantic'
  const wetSeason = winter || season === 'Autumn'
  let clouds = clamp(
    (northwest ? (summer ? 0.22 : 0.48) : marine ? (winter ? 0.08 : -0.13) : atlantic ? 0.12 : 0.06) +
      front * 0.57 +
      morning * (marine ? 0.46 : 0.14),
  )
  let fog = clamp(
    (northwest ? 0.21 : 0.035) + lowSun * (northwest ? 0.57 : atlantic ? 0.42 : 0.31) + clouds * 0.17,
  )
  let wet = clouds > (northwest ? 0.88 : marine ? 0.86 : atlantic ? 0.63 : 0.72) && (!marine || wetSeason)
  let snow = wet && winter && !marine && (!northwest || front > 0.88)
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
        ? 'Summer'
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
  return { region, sky, condition, clouds, fog, rain, snow, ground, direct }
}
// A cloud drifts across the sun. The office and cloud bank use the same
// relative centre and opacity. A soft penumbra
// traverses the office while the broad daylight fades and recovers.
export function passingLight(air, time) {
  const transit = (time / 36 + 0.3) % 1
  const offset = (transit - 0.5) * 1.3
  const amount =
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
