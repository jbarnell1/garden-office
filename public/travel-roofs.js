// Roof details are stamps in the same instanced facade batches as each
// desk bay. Measure from the cornice so adding a storey moves the whole roof.
const { sin, cos, atan2, hypot, PI } = Math
const brass = 0xe1a65a,
  ivory = 0xffefd1

export function tiledEaves({ box, part, w, d, h, z, snow }) {
  const tile = snow ? 0xe9f2fc : 0x435362,
    edge = 0x283e4a,
    cedar = 0xb86843
  // Multiple shallow courses turn up at the edge. The hips narrow as they climb.
  const stages = 11,
    rise = Math.min(d * 0.228, 2.36),
    run = z + 0.93
  for (const s of [-1, 1]) {
    box(cedar, 0, h + 0.216, s * (z + 0.59), w + 1.55, 0.212, 0.46)
    const rafters = Math.round(w * 3.2)
    for (let j = 0; j <= rafters; j++)
      box(0xe2a471, (w + 1.4) * (j / rafters - 0.5), h + 0.191, s * (z + 0.753), 0.109, 0.136, 0.45)
    for (let j = 0; j < stages; j++) {
      const t = j / stages,
        next = (j + 1) / stages
      const y = rise * (0.25 * t + 0.75 * t * t),
        top = rise * (0.25 * next + 0.75 * next * next)
      const width = w + 1.989 - 2.24 * t
      const f = s * run * (1 - (t + next) / 2),
        pitch = s * atan2(top - y, run / stages)
      box(tile, 0, h + 0.423 + (y + top) / 2, f, width, 0.134, hypot(run / stages, top - y) + 0.025, pitch)
      box(edge, 0, h + 0.432 + y, s * run * (1 - t), width, 0.109, 0.096)
      for (const side of [-1, 1]) {
        box(
          edge,
          side * (width / 2 - 0.055),
          h + 0.489 + (y + top) / 2,
          f,
          0.168,
          0.165,
          run / stages + 0.176,
          pitch,
          side * s * 0.165,
        )
        box(0x844132, side * (w / 2 - 0.41), h + 0.125 + y * 0.48, f, 0.147, 0.272 + y, run / stages + 0.01)
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side * (w * 0.5 - 0.065)
    box(edge, x, h + rise + 0.648, 0, 0.55, 0.293, 0.333, 0, 0, side * 0.41)
    part('crown', brass, x, h + rise + 0.762, 0, 0.119, 0.182, 0.119)
  }
  box(edge, 0, h + rise + 0.49, 0, w - 0.1, 0.273, 0.331)
  box(tile, 0, h + rise + 0.629, 0, w - 0.1, 0.097, 0.374)
}

export function palazzo({ box, part, w, d, h, z, snow, trough }) {
  const terracotta = snow ? 0xf1f4f6 : 0xbc583e,
    teal = 0x357174
  box(0xedb387, 0, h + 0.226, 0, w + 0.13, 0.206, d + 0.13)
  // A wooden altana and belvedere above the lagoon.
  for (const s of [-1, 1]) {
    for (const height of [0.404, 0.935]) box(ivory, 0, h + height, s * z, w + 0.337, 0.127, 0.262)
    const n = Math.ceil(w / 0.344)
    for (let i = 0; i <= n; i++) {
      const x = w * (i / n - 0.5)
      box(ivory, x, h + 0.681, s * z, 0.086, 0.488, 0.103)
      part('crown', ivory, x, h + 0.676, s * z, 0.101, 0.152, 0.1)
    }
    box(ivory, (s * w) / 2, h + 0.612, 0, 0.221, 0.631, d)
    box(terracotta, (s * w) / 2, h + 0.972, 0, 0.263, 0.086, d)
  }
  const a = -w * 0.199
  const span = 0.457 * w
  box(0xaa6848, a, h + 0.526, 0, span, 0.425, d * 0.618)
  for (let i = 0; i < 5; i++) {
    const x = a + span * (i / 4 - 0.5)
    for (const s of [-1, 1]) box(0x754a36, x, h + 1.328, s * d * 0.29, 0.112, 1.914, 0.112)
    box(0x97543b, x, h + 2.246, 0, 0.139, 0.144, d * 0.683)
    if (i < 4) box(i % 2 ? 0xf0cfa3 : ivory, x + span * 0.125, h + 2.235, 0, span * 0.244, 0.034, d * 0.657)
  }
  trough(a, h + 0.688, d * 0.309, span * 0.83)
  const x = w * 0.259
  box(0xd37c58, x, h + 1.294, 0, 1.941, 2.27, 2.18)
  for (const t of [1.65, 2.561, 2.731]) box(ivory, x, h + t, 0, 2.13, 0.132, 2.358)
  for (const s of [-1, 1]) {
    for (const c of [-0.401, 0.401]) {
      box(teal, x + c, h + 2.108, s * 1.097, 0.527, 0.726, 0.05)
      part('arch', ivory, x + c, h + 2.309, s * 1.144, 0.589, 0.367, 0.087)
    }
    for (let i = -4; i <= 4; i++)
      box(terracotta, x + i * 0.239, h + 3.021, s * 0.615, 0.249, 0.133, 1.354, s * 0.426)
  }
  box(terracotta, x, h + 3.336, 0, 2.299, 0.147, 0.172)
  part('stem', brass, x, h + 3.59, 0, 0.063, 0.639, 0.063)
}

export function capeGables({ box, part, w, h, z, snow, trough }) {
  const thatch = snow ? 0xf2f5fb : 0x515e60,
    trim = 0x295c59
  const rise = 2.119,
    run = z + 0.316
  for (const s of [-1, 1]) {
    box(
      thatch,
      0,
      h + rise / 2 + 0.222,
      (s * run) / 2,
      w + 0.703,
      0.193,
      hypot(run, rise),
      s * atan2(rise, run),
    )
    for (let j = 0; j < 9; j++) {
      const f = (j + 0.5) / 9
      box(
        snow ? 0xe6eeee : 0x465756,
        0,
        h + 0.335 + rise * (1 - f),
        s * run * f,
        w + 0.723,
        0.041,
        0.089,
        s * atan2(rise, run),
      )
    }
    part('gable', ivory, s * (w / 2 - 0.03), h + rise / 2 + 0.193, 0, run * 2, rise, 0.178, 0, PI / 2)
    // Stepped, whitewashed Cape gable with paired scrolls.
    const front = s * (z + 0.113)
    for (let i = -16; i <= 16; i++) {
      const t = i / 16
      const height = 0.455 + 1.152 * (1 + cos(PI * t)) + 0.234 * cos(3 * PI * t)
      box(ivory, t * 2.111, h + 0.132 + height / 2, front, 0.139, height, 0.327)
      box(0xe6d8bc, t * 2.111, h + 0.132 + height, front, 0.152, 0.084, 0.413)
    }
    for (const u of [-1, 1]) {
      part('rim', ivory, 1.67 * u, h + 1.096, front + s * 0.166, 0.678, 0.678, 0.158)
      box(trim, 0.729 * u, h + 1.132, front + s * 0.213, 0.359, 1.176, 0.089)
      for (let i = 0; i < 8; i++)
        box(0x649384, 0.729 * u, h + 0.634 + i * 0.14, front + s * 0.27, 0.345, 0.036, 0.036)
    }
    part('pane', trim, 0, h + 2.139, front + s * 0.164, 0.544, 0.544, 0.055)
    part('rim', ivory, 0, h + 2.139, front + s * 0.194, 0.57, 0.57, 0.088)
    box(trim, 0, h + 1.119, front + s * 0.186, 0.929, 1.24, 0.071)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        box(0xffd79a, i * 0.274, h + 1.119 + j * 0.37, front + s * 0.229, 0.23, 0.329, 0.028)
    trough(0, h + 0.296, front + s * 0.32, 2.011)
  }
  box(thatch, 0, h + rise + 0.301, 0, w + 0.795, 0.114, 0.352)
}
