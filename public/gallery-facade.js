// Reuse the cutaway plan at street scale. Leave the desk windows open for
// the regular facade renderer, including picking, actors and their lamps.
export function galleryFacade({ passage, bays }, rows, step, kit, finish, snow) {
  const { box, lamp, trough, part } = kit
  const { wing, bridges, court } = passage
  const { x, width: w, depth: d } = wing
  const { post, highlight, trim, wall, shade } = finish
  const { front: z, z: center } = wing
  box(shade, x, -0.21, center, w + 0.3, 0.42, d + 0.3)
  for (let row = 0; row <= rows; row++) {
    const y = row * step
    box(trim, x, y - 0.04, center, w + 0.46, 0.19, d + 0.58)
    box(post, x, y + 0.072, center, w + 0.55, 0.12, d + 0.67)
    box(row === rows && snow ? 0xf9fcff : highlight, x, y + 0.151, center, w + 0.57, 0.047, d + 0.69)
    if (row === rows) break
    box(shade, x, y + 1.74, center - 0.98, w - 0.12, 3.32, d - 1.99)
    if (!bays.some((b) => b.level === row && b.x > x - w / 2)) {
      for (let k = -1; k <= 1; k++) {
        const a = x + k * 1.26
        box(k ? 0x719999 : 0x81a8a8, a, y + 1.74, z - 0.12, 1.22, 2.89, 0.13)
        box(post, a, y + 1.74, z, 0.052, 2.88, 0.15)
        box(post, a, y + 2.24, z, 1.21, 0.074, 0.15)
        box(post, a + 0.62, y + 1.74, z, 0.094, 3.3, 0.17)
        lamp(a + 0.31, y + 2.72, z - 0.052, 0.48, 0.77, 0.078)
      }
    }
    for (const s of [-1, 1]) {
      const a = x + s * (w / 2 - 0.08)
      box(wall, a, y + 1.75, center, 0.231, 3.25, d)
      box(post, a, y + 1.74, z - 0.76, 0.28, 3.24, 1.65)
      for (let k = 0; k < 5; k++) {
        const u = center + ((k - 2) * d) / 5
        box(k % 2 ? 0x82a7a5 : 0x749195, a + s * 0.135, y + 1.91, u, 0.052, 2.2, d / 5 - 0.23)
        box(trim, a + s * 0.147, y + 2.43, u, 0.081, 0.067, d / 5 - 0.18)
        box(post, a + s * 0.21, y + 1.94, u, 0.092, 2.38, 0.054)
        box(highlight, a + s * 0.22, y + 0.84, u, 0.21, 0.087, d / 5 - 0.09)
      }
    }
    for (const { x, z, width: w, depth: d } of bridges) {
      box(trim, x, y + 0.023, z, w, 0.164, d)
      box(highlight, x, y + 0.136, z, w, 0.086, d)
      for (const s of [-1, 1]) {
        const v = z + s * (d / 2 - 0.04)
        box(post, x, y + 0.964, v, w, 0.068, 0.049)
        for (let j = -3; j <= 3; j++) box(trim, x + (j * w) / 8, y + 0.568, v, 0.046, 0.812, 0.045)
        if (s > 0) lamp(x, y + 0.972, v, 0.086, 0.196, 0.1)
      }
    }
    trough(x, y + 0.17, z + 0.26, w * 0.57)
    if (row === 0) box(0x619d97, court.x, 0.017, court.z, court.w * 2, 0.08, court.d * 2)
  }
  // A separate ridge lets daylight reach the court even at the lowest desk.
  const y = rows * step
  for (const side of [-1, 1]) {
    const turn = -side * 0.39
    box(snow ? 0xf9fcff : trim, x + side * 0.94, y + 0.611, center - 0.02, 2.11, 0.122, d - 0.41, 0, 0, turn)
    box(0x73a8a6, x + side * 0.94, y + 0.69, center - 0.02, 2.025, 0.046, d - 0.65, 0, 0, turn)
    for (let k = -4; k <= 4; k++)
      box(post, x + side * 0.94, y + 0.736, center + (k * (d - 0.58)) / 8, 2.12, 0.043, 0.072, 0, 0, turn)
  }
  box(post, x, y + 1.159, center, 0.178, 0.094, d - 0.28)
  for (let i = 0; i < 3; i++) trough(x + (i - 1) * 1.39, y + 0.176, z, 1.34)
  part('pane', highlight, x, y + 0.52, z - 0.24, 0.53, 0.53, 0.062)
  part('rim', trim, x, y + 0.52, z - 0.192, 0.62, 0.62, 0.076)
}
