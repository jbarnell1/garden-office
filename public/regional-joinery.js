// Work in the same local window coordinates at both scales.
export function fanlight(part, x, y, z, width, h, trim) {
  const r = Math.min(width * 0.38, h * 1.55)
  part('box', trim, x, y, z, width, 0.054, 0.065)
  for (let j = -3; j <= 3; j++) {
    const dx = (r * j) / 3,
      dy = h * Math.sqrt(1 - (j / 3.3) ** 2)
    part(
      'box',
      0xfff6e2,
      x + dx * 0.5,
      y + dy * 0.5,
      z + 0.023,
      0.024,
      Math.hypot(dx, dy),
      0.03,
      0,
      0,
      -Math.atan2(dx, dy),
    )
  }
  part('pane', 0xd69b4f, x, y + 0.017, z + 0.046, 0.123, 0.123, 0.035)
}
export function transom(part, x, y, z, w, h, wood) {
  const count = Math.max(3, Math.round(w / h))
  const step = w / count
  for (let i = 0; i < count; i++) {
    const a = x - w / 2 + step * (i + 0.5)
    for (const s of [-1, 1])
      for (const edge of [-1, 1]) {
        part(
          'box',
          wood,
          a + edge * step * 0.25,
          y + s * h * 0.25,
          z,
          0.018,
          Math.hypot(step, h) / 2,
          0.027,
          0,
          0,
          edge * s * Math.atan2(step, h),
        )
      }
    if (i % 2 === 0) part('pane', 0xd9924a, a, y, z + 0.018, 0.066, 0.066, 0.023)
  }
}

// Woven mat seams and lagoon stone inlay sit below the shoe clearance.
export function border({ block, clay, ash }, X, Z, mat, along = true) {
  for (const front of along ? [true, false] : [false]) {
    const edge = mat ? 0.65 : 0.51
    const span = (front ? 2 * X : 2 * Z) - (front && mat ? 0 : edge)
    const n = Math.round(span / (mat ? 1.74 : 0.29)),
      step = span / n
    const piece = (u, v, w, d, c, y, angle = 0) =>
      block(
        mat ? ash : clay,
        c,
        front ? u : X - v,
        y,
        front ? Z - v : u,
        front ? w : d,
        0,
        front ? d : w,
        angle,
      )
    if (!mat)
      for (const v of [0.066, 0.124, 0.393, 0.45])
        piece(
          -v * 0.5,
          v,
          (front ? 2 * X : 2 * Z) - v,
          0.035,
          v < 0.1 || v > 0.41 ? 0x467b77 : 0xfff4d8,
          0.001,
        )
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 - n / 2) * step - (mat && front ? 0 : edge / 2)
      if (mat) {
        piece(u, 0.328, step - 0.011, 0.624, i % 2 ? 0xe4d2a0 : 0xe9dba9, 0.001)
        for (const v of [0.064, 0.594]) piece(u, v, step - 0.008, 0.066, 0x657466, 0.002)
        for (let j = -4; j <= 4; j++)
          piece(u + (j * step) / 9, 0.064, 0.029, 0.029, 0xf1d69c, 0.003, Math.PI / 4)
      } else {
        piece(u, 0.26, 0.172, 0.172, i % 2 ? 0xf6e9c9 : 0x548883, 0.002, Math.PI / 4)
        piece(u, 0.26, 0.082, 0.082, i % 2 ? 0xc77a67 : 0xe8b55e, 0.003, Math.PI / 4)
      }
    }
  }
}
