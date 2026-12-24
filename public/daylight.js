import * as T from './three.js'

// Thick cloud and marine fog scatter directional light. Keep the clear
// and partly cloudy sky's existing moving penumbra at full contrast.
export function scatteredLight(air) {
  const veil = Math.max(air?.clouds ?? 0, 0.9 * (air?.fog ?? 0))
  return 0.72 * T.MathUtils.smoothstep(veil, 0.6, 0.94)
}

// The volume of air that sunlight can cross in one room, from the lounge
// floor to the top of the windows. Mist thickens it and cloud thins it.
export function sunlitAir(plan, air, dusk) {
  const w = plan.width / 2,
    d = plan.depth / 2
  const beam = 1 - scatteredLight(air)
  const density =
    (1 - dusk) * (0.017 + 0.045 * (air?.fog ?? 0)) * (air?.direct ?? 1) * (1 - 0.64 * (air?.shade ?? 0) * beam) * beam
  return density > 0.002 ? { density, low: [-w, 0, -d], high: [w, 3.1, d] } : undefined
}
