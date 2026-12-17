import { Vector3 } from './three.js'
import { smooth, mix, ease } from './blocking.js'

// Ease between compositions, not individual paw positions. Widen before
// takeoff so that the takeoff, arc and landing all fit in the same shot.
// Seconds, x/y/z relative to the sofa, azimuth, elevation, frame radius.
const shots = [
  [0, 0.3, 0.64, 0.16, 0.36, 0.41, 0.475],
  [1, 0.3, 0.69, 0.17, 0.33, 0.42, 0.52],
  [2.48, -0.117, 0.524, 0.633, 0.09, 0.38, 0.89],
  [3.25, -0.334, 0.382, 0.867, 0.09, 0.38, 0.842],
  [4.92, -0.72, 0.35, 1, 0.62, 0.5, 0.61],
  [6.55, -0.529, 0.34, 0.762, 0.715, 0.39, 0.674],
  [8.97, 0.74, 0.295, 0.778, 1.21, 0.378, 0.58],
  [11.36, 0.885, 0.235, 0.703, 1.755, 0.214, 0.439],
  [13.45, 0.895, 0.251, 0.706, 1.838, 0.177, 0.457],
  [15.97, 0.974, 0.757, 0.48, 0.66, 0.39, 1.083],
  [16.64, 0.974, 0.757, 0.48, 0.66, 0.39, 1.083],
  [18.57, 1.325, 1.12, 0.01, 0.48, 0.42, 0.635],
  [21.7, 1.295, 0.959, 0.035, 0.26, 0.29, 0.417],
  [24, 1.295, 0.983, 0.035, 0.21, 0.31, 0.426],
  [26.03, 0.778, 1.04, 0.112, 0.18, 0.26, 0.927],
  [26.65, 0.778, 1.04, 0.112, 0.18, 0.26, 0.927],
  [28.91, 0.3, 0.64, 0.16, 0.36, 0.41, 0.475],
]
// A straight dolly runs through the desk at the end of the aisle. Rise
// over its occupant on approach, lowering just before reaching the couch.
// Use the same path backwards, including when interrupted mid-visit.
export function aisleMove(previous, close, dt, instant) {
  const end = close ? 1 : 0
  const step = Math.max(0, dt) / 0.88
  const position = instant || Math.abs(end - previous) <= step ? end : previous + (close ? step : -step)
  const rise = 0.47 * smooth(position, 0.39, 0.68) * (1 - smooth(position, 0.68, 0.96))
  // Cover the long part of the aisle early to leave the last third for
  // the descent. Return a fraction of the remaining distance per frame.
  const remaining = (value) => (8 ** (1 - ease(value)) - 1) / 7 - (1 - end)
  const fraction =
    position === end || Math.abs(remaining(previous)) < 1e-9
      ? 1
      : 1 - remaining(position) / remaining(previous)
  return { position, rise, fraction }
}

// From here the two small dishes can be reached on a phone without
// starting an example or moving to another floor.
export function windowSeat(plan) {
  return {
    at: new Vector3(plan.nook[0] + 0.02, 0.605, plan.nook[1] + 0.516),
    az: 0.019,
    el: 0.318,
    halfWidth: 1.87,
    halfHeight: 1.09,
    distance: 1.56,
  }
}
export function catCamera(plan, t, snack = false) {
  const i = shots.findIndex((row) => row[0] > t)
  const a = shots[i < 0 ? shots.length - 1 : Math.max(0, i - 1)]
  const b = shots[i] ?? a
  const f = a === b ? 0 : smooth(t, a[0], b[0])
  const at = (n) => mix(a[n], b[n], f)
  // Keep the far bowl in frame while she backs up to line up with
  // the perch. Rejoin the shared shot only after she lands.
  const meal = snack ? smooth(t, 6.55, 9.3) * (1 - smooth(t, 16.42, 18.57)) : 0
  const spring = smooth(t, 13.45, 15.97) * meal
  const approach = snack ? smooth(t, 6.55, 7.5) * (1 - smooth(t, 7.5, 9.3)) : 0
  const size = at(6) + 0.087 * meal + 0.105 * approach
  return {
    at: new Vector3(
      plan.nook[0] + at(1) + 0.32 * meal - 0.111 * spring,
      at(2),
      plan.nook[1] + at(3) + 0.092 * meal + 0.142 * spring,
    ),
    az: at(4) - 0.11 * spring,
    el: at(5),
    halfWidth: size * 1.12,
    halfHeight: size,
  }
}
