import { MathUtils } from './three.js'

const { sin, cos, PI } = Math
const ramp = MathUtils.smoothstep
const envelope = (t, a, b, c, d) => ramp(t, a, b) * (1 - ramp(t, c, d))

// Two short steps to the edge, a look down, then a retreat. Coordinates
// are in the bird's local frame, so the webbing stays flat on the rock.
// Each foot has an absolute footprint independent of the moving pelvis.
export function waddle(t, side) {
  const outward = ramp(t, 15.93, 16.36) - ramp(t, 19.83, 20.26)
  const inward = ramp(t, 16.44, 16.87) - ramp(t, 19.32, 19.75)
  const weight =
    envelope(t, 15.52, 15.91, 16.12, 16.51) -
    envelope(t, 16.12, 16.51, 16.82, 17.21) -
    envelope(t, 18.94, 19.32, 19.68, 20.04) +
    envelope(t, 19.65, 19.97, 20.22, 20.62)
  const edge = envelope(t, 16.97, 17.77, 18.28, 19)
  const moving = envelope(t, 15.45, 15.95, 20.15, 20.69)
  const travel = (outward + inward) * 0.5
  const dx = -side * 0.134,
    dz = 0.018
  const foot = (first) => {
    const f = first ? outward : inward
    const lift = sin(PI * f) ** 2
    return [dx * f, 0.049 * lift, dz * f, 0.16 * lift]
  }
  return {
    x: dx * travel + side * 0.043 * weight,
    y: 0.013 * weight ** 2 - 0.009 * edge,
    z: dz * travel,
    roll: -side * 0.134 * weight,
    pitch: 0.17 * edge,
    nod: 0.49 * edge,
    spread: 0.32 * moving + 0.12 * weight,
    feet: [foot(side > 0), foot(side < 0)],
  }
}

// Leave the quay, bank out over open water, flare and lower the feet
// before contact. No additional clock or integration state is needed.
export function gullFlight(t, side) {
  const lift = ramp(t, 15.39, 16.38) * (1 - ramp(t, 17.49, 18.48))
  const progress = ramp(t, 15.39, 18.48)
  const a = progress * 2 * PI
  const up = envelope(t, 15.11, 15.62, 18.56, 19.06)
  const tuck = envelope(t, 15.61, 16.02, 17.39, 18.04)
  const flare = envelope(t, 17.64, 18.15, 18.48, 18.82)
  const compress = envelope(t, 14.99, 15.32, 15.37, 15.68) + envelope(t, 18.35, 18.53, 18.58, 18.96)
  const swing = sin(2 * PI * (t - 15.32) * 3.15)
  const glide = envelope(t, 16.37, 16.62, 17.39, 17.65)
  // One circular pass. Yaw is the tangent of the orbit, eased into
  // the original heading as the toes reach the stone.
  const home = side > 0 ? 0.83 : 0.621
  return {
    x: -side * 0.81 * sin(a),
    y: lift * (0.95 + 0.034 * swing * (1 - glide)),
    z: 0.81 * (1 - cos(a)),
    yaw: side * (a - 2 * PI * Math.round(progress) - (PI / 2 - home) * lift),
    bank: -side * 0.33 * glide,
    pitch: 0.24 * compress - 0.23 * flare - 0.11 * lift,
    sink: -0.042 * compress,
    spread: up,
    stroke: up * (0.15 + 0.64 * swing * (1 - glide) * (1 - flare) + 0.41 * flare),
    tuck,
  }
}
