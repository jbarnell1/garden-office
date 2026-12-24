import { terraceSites } from './terrace-sites.js'

const { PI, atan2, cos, hypot, sin } = Math
const names = {
  cascadia: ['Sit by the fire', 'Sit down for tea'],
  kyoto: ['Stand by the pond', 'Sit in the tea room'],
  socal: ['Stand by the fountain', 'Stand by the fountain'],
  atlantic: ['Sit on the porch', 'Sit on the porch'],
  venice: ['Stand by the canal', 'Sit at the café table'],
  cape: ['Stand at the lookout', 'Sit at the lookout'],
}
export const seatTitle = (region, level) => names[region]?.[level ? 1 : 0]

// The places people use on a break double as places to look from. Nothing is
// reserved: this moves the viewer's camera and leaves every desk alone.
export function terracePlaces(plan, region) {
  if (plan.headquarters) return []
  const sites = terraceSites(plan, region)
  return (sites?.spots ?? []).map(({ seat, height, yaw, via }) => {
    const [x, z] = seat ?? via.at(-1)
    return { x, z, yaw, floor: sites.surface([x, z]), eye: seat ? height + 0.76 : 1.4 }
  })
}

// Start with the clearer outlook, or stay where the viewer already is. People
// come first: give up a place as someone reaches it. -1 means both are taken.
export function freePlace(places, people = [], region, level, current) {
  const taken = ({ x, z }) => people.some((p) => p && hypot(p.position[0] - x, p.position[1] - z) < 0.75)
  const first = region === 'atlantic' || (region === 'venice' && !level) || (region === 'cape' && level) ? 1 : 0
  return [current, first, 1 - first].find((i) => places[i] && !taken(places[i])) ?? -1
}

export function seatView({ x, z, yaw, floor, eye }) {
  const ahead = 1.9,
    drop = 0.36
  return {
    at: [x + sin(yaw) * ahead, floor + eye - drop, z + cos(yaw) * ahead],
    // The camera sits behind its target, looking the way a person would.
    az: atan2(-sin(yaw), -cos(yaw)),
    el: atan2(drop, ahead),
    halfWidth: 0.92,
    halfHeight: 1.12,
    distance: hypot(ahead, drop),
  }
}

export const nearPlace = (places, x, z) => places.some((p) => hypot(p.x - x, p.z - z) < 0.62)
