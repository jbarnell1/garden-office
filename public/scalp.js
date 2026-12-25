// Hair as it grows: out of a whorl at the crown, in clumps that follow the
// head down to a soft edge above the ears and across the nape. Every haircut
// starts here, so nobody has a bald helmet behind their fringe.
const { sin, cos, sqrt, max, min, abs, PI, floor } = Math
const TAU = PI * 2
const clamp = (t) => max(0, min(1, t))
const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))
const chance = (n) => {
  const x = sin(n * 127.1 + 11.7) * 43758.5453
  return x - floor(x)
}
/** Smooth noise that meets itself again after `around` steps. */
function drift(t, around, seed) {
  const i = floor(t),
    f = ease(t - i)
  const at = (k) => chance((((k % around) + around) % around) + seed)
  return at(i) * (1 - f) + at(i + 1) * f
}

/** The lowest hair at an angle round the head: over the brow, behind the ear, flat across the nape. */
export function hairline(a) {
  const front = cos(a)
  return front > 0 ? 0.108 * front - 0.021 + 0.011 * sin(2 * a) : -0.021 - 0.101 * abs(front) ** 0.62
}

/**
 * @param {{ clumps?: number, swirl?: number, curl?: number, depth?: number, nape?: number, parted?: boolean }} cut
 *   clumps round the head, how far they swirl on the way down, how much each
 *   one coils, how deep the furrows are, how much longer it grows behind, and
 *   whether it is parted down the back
 */
export function scalp(hair, p, { clumps = 26, swirl = 0.5, curl = 0, depth = 0.0075, nape = 0, parted = false } = {}) {
  const fine = !hair.small
  // Clumps are never all one width.
  const uneven = (u) => u * clumps + 0.55 * (drift(u * 13, 13, 70) - drift(0, 13, 70))
  hair.surface(fine ? clumps * 4 : 36, fine ? 22 : 11, { base: p.hair, tip: p.highlight }, (u, t) => {
    const a = u * TAU
    const back = ease((-cos(a) + 0.15) / 0.8)
    // The furrows start together at the crown and fan out as they fall.
    const fall = 1 - t
    const lock = uneven(u) + swirl * fall * fall + curl * 0.26 * sin(fall * 21) * ease(fall * 3)
    const across = lock - floor(lock) - 0.5
    const id = ((floor(lock) % clumps) + clumps) % clumps
    const round = 1 - (2 * across) ** 2
    const tips = fine ? (0.006 + 0.012 * chance(id + 3)) * round * back : 0
    const y0 = hairline(a) - (nape * back + tips) * (0.4 + 0.6 * abs(cos(a)))
    const y = y0 + (0.19 - y0) * t
    const r = sqrt(max(0.0001, 1 - ((y - 0.016) / 0.174) ** 2))
    const lift = fine ? depth * (round - 0.35) * ease(fall * 3.2) * (1 + curl * 0.8 * sin(fall * 34 + id * 1.7)) : 0
    // Tuck the edge in against the neck, then turn it under. Seen from the
    // front, the nape is a soft underside instead of the rim of a bowl.
    const under = fine && t === 0 ? ease((0.35 - cos(a)) / 0.5) : 0
    const edge = (1 - 0.055 * (1 - ease(t / 0.09)) * back) * (1 - 0.42 * under)
    const shine = 0.55 * ease(1 - abs(t - 0.66 - 0.06 * drift(u * 9, 9, 40)) / 0.16) * round
    const seam = parted ? Math.exp(-(((a - PI) / 0.05) ** 2)) * ease(t * 4) : 0
    const shade = (0.74 + 0.26 * ease(round * 1.5) + 0.12 * (chance(id * 3 + 1) - 0.5)) * (1 - 0.45 * seam)
    return [
      (0.143 * r + lift - 0.006 * seam) * sin(a) * edge,
      y + lift * 0.4 * t + 0.016 * under,
      (0.148 * r + lift - 0.006 * seam) * cos(a) * edge - 0.01,
      fine ? shade * (1 - 0.35 * under) : 1,
      fine ? clamp(0.1 + 0.4 * (chance(id + 9) - 0.35) + shine) * 0.7 : 0,
    ]
  })
}
