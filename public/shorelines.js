// Two bearings per coast. Share the headland batcher and dusk lamps so
// reflections of the office palette stay legible at postcard scale.
export function shorelines({ island, block, stack, oval, beam, pine, wharf, cottage, glow, winter, season }) {
  const tile = 0xc86042,
    paper = 0xffefce,
    red = 0xca4631,
    jade = 0x416d63,
    ink = 0x344857,
    brass = 0xe6ad4b
  const blossom = winter
    ? 0xedeff6
    : season === 'Spring'
      ? 0xf6abb4
      : season === 'Autumn'
        ? 0xd66936
        : 0x89b674
  function maple(x, y, z, h) {
    stack(ink, x, 0, z, 0.09, y + h, 0.048, 7)
    for (const s of [-1, 0, 1]) {
      const crown = y + h - Math.abs(s) * 0.46
      beam(ink, x, y + h * 0.35, z, x + s * 0.52, crown, z, 0.055)
      oval(blossom, x + s * 0.52, crown, z + s * 0.16, 0.73, 0.52, 0.78)
    }
  }
  function moonBridge() {
    for (const s of [-1, 1]) {
      island(s * 4, 0, 2.05, 2.27, 1.02)
      pine(s * 4.71, 0.64, -0.96, 2.86, 2)
      maple(s * 3.82, 0.9, -0.12, 1.51)
      stack(ink, s * 3.33, 0.61, 0.54, 0.075, 1.32)
      block(glow, s * 3.33, 1.88, 0.54, 0.33, 0.44, 0.33)
      stack(ink, s * 3.33, 2.09, 0.54, 0.39, 0.3, 0, 4)
    }
    const height = (x) => 2.14 - 0.124 * x * x
    for (let i = -8; i <= 8; i++) {
      const x = i * 0.39,
        y = height(x)
      for (const z of [-0.48, 0.48]) {
        stack(red, x, y, z, 0.056, 0.82)
        if (i % 4 === 0) stack(brass, x, y + 0.82, z, 0.082, 0.14)
        if (i < 8)
          for (const lift of [0.3, 0.7])
            beam(red, x, y + lift, z, x + 0.39, height(x + 0.39) + lift, z, 0.065)
      }
      if (i < 8)
        block(red, x + 0.195, height(x + 0.195), 0, 0.5, 0.32, 1.27, 0, Math.atan(-0.248 * (x + 0.195)))
    }
  }
  function pavilion() {
    island(0, 0, 5.42, 2.84, 1.08)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) pine(s * (2.4 + i * 0.96), 0.53, -1, 3.83 - i * 0.66, i)
      maple(s * 3.19, 0.62, 0.78, 1.41)
    }
    wharf(-0.38, 2.14, 4.7)
    for (let level = 0; level < 3; level++) {
      const w = 3.69 - level * 0.69,
        y = 0.94 + 1.17 * level
      block(level ? brass : paper, 0, y + 0.48, 0, w, 0.97, 2.15)
      for (let i = -2; i <= 2; i++) {
        block(ink, w * i * 0.19, y + 0.5, 1.09, w * 0.15, 0.68, 0.061)
        block(glow, w * i * 0.19, y + 0.51, 1.13, w * 0.11, 0.52, 0.04)
      }
      for (const s of [-1, 1]) block(red, s * w * 0.5, y + 0.47, 1.11, 0.12, 1.06, 0.13)
      block(brass, 0, y + 0.08, 1.2, w + 0.5, 0.12, 0.45)
      for (let i = -6; i <= 6; i++) {
        const x = i / 6,
          lift = 0.34 * x ** 4
        block(
          winter ? 0xe6e9ec : ink,
          (x * (w + 1)) / 2,
          y + 1.03 + lift,
          0,
          (w + 1) * 0.11,
          0.19,
          3.13,
          0,
          0.51 * x ** 3,
        )
      }
    }
    stack(ink, 0, 4.38, 0, 1.51, 0.9, 0.29, 4)
    stack(brass, 0, 5.17, 0, 0.133, 0.85, 0.018)
    oval(brass, 0, 5.62, 0, 0.23, 0.18, 0.23)
  }
  function quay() {
    block(0xb89476, 0, 0.13, 0, 10.44, 0.49, 3.29, 0.11)
    wharf(-1.81, 2.08, 4.65)
    const paint = [0xbe5262, 0xf2b044, 0x85c4be, 0xe07c56, 0xeaa2a7, 0x7db5c7, 0xeebb60]
    for (const [i, tint] of paint.entries()) {
      const x = (i - 3) * 1.44,
        h = [2, 3, 2, 3, 3, 2, 2][i]
      block(tint, x, 0.34 + h * 0.51, 0, 1.43, h * 1.02, 2.15)
      for (const s of [-1, 1]) {
        block(tile, x + s * 0.42, 0.59 + h * 1.02, 0, 1.02, 0.16, 2.44, 0, -s * 0.53)
        for (let j = 0; j < h; j++) {
          const u = x + s * 0.33,
            v = 0.88 + j
          block(jade, u, v, 1.081, 0.51, 0.65, 0.05)
          block(j ? glow : ink, u, v, 1.122, 0.26, 0.56, 0.05)
          block(paper, u, v - 0.33, 1.14, 0.58, 0.06, 0.16)
        }
      }
      block(paper, x + 0.38, 0.72 + h, 0, 0.17, 0.73, 0.25)
    }
  }
  function basilica() {
    block(paper, 0, 0.16, 0, 9.1, 0.51, 3.67, 0.12)
    for (const [x, y, r] of [
      [0.57, 2.62, 1.69],
      [2.68, 1.82, 0.89],
      [-1.39, 1.9, 0.71],
    ]) {
      stack(paper, x, 0.39, 0, r, y - 0.39)
      oval(0x7aada5, x, y, 0, r, r * 1.08, r)
      stack(paper, x, y + r, 0, r * 0.16, r * 0.46)
      stack(brass, x, y + r * 1.46, 0, r * 0.23, r * 0.29, 0.02)
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.57
        const u = x + Math.sin(a) * r,
          v = Math.cos(a) * r
        stack(ink, u, 0.65, v, 0.127, y - 0.84)
        oval(ink, u, y - 0.19, v, 0.127, 0.145, 0.127)
        stack(glow, u, 0.92, v + 0.065, 0.074, y - 1.17)
      }
    }
    block(tile, -3.22, 2.68, 0, 1.24, 4.8, 1.28)
    block(paper, -3.22, 5.31, 0, 1.56, 1.47, 1.52)
    for (const s of [-1, 0, 1]) block(ink, -3.22 + s * 0.4, 5.33, 0.78, 0.21, 0.84, 0.09)
    for (const h of [1.05, 4.42, 5.98]) block(paper, -3.22, h, 0, 1.66, 0.123, 1.61)
    for (let i = 0; i < 3; i++) {
      const x = 3.71 + i * 0.281
      stack(jade, x, 0.33, -0.9, 0.32, 2.31 + 0.56 * Math.sin(i * 2), 0.04, 10)
    }
    for (const x of [-2.17, -0.2, 2.19]) {
      stack(ink, x, 0.3, 1.71, 0.046, 0.82)
      stack(glow, x, 1.12, 1.71, 0.089, 0.22)
    }
    stack(jade, -3.22, 6, 0, 1.11, 1.89, 0.04, 4)
    stack(brass, -3.22, 7.8, 0, 0.043, 0.55)
    wharf(1, 2.12, 4.51)
  }
  function lookout() {
    island(0, 0, 4.91, 2.83, 2.1, 0x91a472)
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 1.08
      oval(i % 2 ? 0x988175 : 0xc4ad94, x, 0.32, 1.62 - 0.048 * x * x, 0.91, 1.25 - 0.037 * x * x, 0.94)
    }
    cottage(1.16, 1.84, -0.43, 1.35, paper, red)
    for (let i = 0; i < 5; i++)
      stack(i % 2 ? red : paper, -0.69, 1.91 + i * 0.84, 0, 0.94 - i * 0.07, 0.85, 0.87 - i * 0.07)
    stack(ink, -0.69, 6.1, 0, 0.94, 0.2)
    stack(glow, -0.69, 6.3, 0, 0.57, 0.84)
    stack(red, -0.69, 7.14, 0, 0.82, 0.52, 0.1)
    for (let i = 0; i < 8; i++)
      stack(ink, -0.69 + 0.58 * Math.sin(i * 0.785), 6.3, 0.58 * Math.cos(i * 0.785), 0.045, 0.84)
  }
  function huts() {
    island(0, 0, 5.62, 3.03, 1.07, 0xefd5a3)
    for (const [x, h] of [
      [-3.6, 3.21],
      [-1.7, 3.96],
      [3.48, 3.54],
    ]) {
      beam(0x8f6053, x, 0.24, -1, x - 0.52, h, -1, 0.14)
      for (const s of [-1, 0, 1])
        oval(s ? 0x467a67 : 0x59886e, x - 0.52 + s * 0.72, h - 0.28 * Math.abs(s), -1, 0.93, 0.47, 1.21)
    }
    for (const [i, c] of [red, 0xf6be43, 0x438daa, 0x51a995, 0xe26746, 0xecd559].entries()) {
      const x = (i - 2.5) * 1.37,
        y = 1.23 - x * x * 0.022
      for (const s of [-1, 1]) stack(ink, x + s * 0.47, 0.1, 1.39, 0.078, y)
      cottage(x, y, 0.9, 1, c, paper)
      block(c, x, y + 0.29, 1.52, 0.52, 0.7, 0.06)
      block(paper, x, y + 0.31, 1.56, 0.051, 0.7, 0.04)
    }
  }
  return { kyoto: [moonBridge, pavilion], venice: [quay, basilica], cape: [lookout, huts] }
}
