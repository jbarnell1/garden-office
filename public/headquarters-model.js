export function headquarters({ box, part, trough, lamp }) {
  const cream = 0xfff1dc,
    blush = 0xf3c9b8,
    trim = 0xfffaf0,
    glow = 0xffdc98,
    glass = 0x80bfbc
  const sage = 0x8fb59a,
    leafy = 0x6f9f78,
    teal = 0x34786d,
    gold = 0xd9ac62,
    wood = 0xb98a66,
    stone = 0xe6d8c6
  const pinks = [0xf2a7b5, 0xf8cdd0, 0xc9b3e0, 0xffd9a0],
    P = Math.PI
  const arched = (x, y, z, w, h, t = 0, c = glow) => {
    const s = Math.sin(t),
      k = Math.cos(t)
    const p = (kind, col, v, n, a, b, d) => part(kind, col, x + n * s, y + v, z + n * k, a, b, d, 0, t)
    p('box', trim, h / 2, 0.02, w + 0.24, h, 0.1)
    p('pane', trim, h, 0.02, w + 0.24, w + 0.24, 0.1)
    p('box', c, h / 2, 0.08, w, h, 0.08)
    p('pane', c, h, 0.08, w, w, 0.08)
    p('arch', trim, h + w / 4, 0.14, w + 0.12, w / 2 + 0.06, 0.12)
    p('box', trim, (h + w / 2) / 2, 0.14, 0.06, h + w / 2, 0.06)
    p('box', trim, h, 0.14, w, 0.06, 0.06)
    p('box', stone, -0.04, 0.14, w + 0.4, 0.1, 0.28)
  }
  const bush = (x, y, z, r, n = 0) => {
    part('leaf', n % 2 ? sage : leafy, x, y, z, r, r * 0.85, r, 0, n)
    for (let i = 0; i < 4; i++)
      part(
        'crown',
        pinks[(n + i) % 4],
        x + Math.cos(i * 1.7 + n) * r * 0.7,
        y + r * 0.55,
        z + Math.sin(i * 1.7 + n) * r * 0.7,
        0.07,
        0.07,
        0.07,
      )
  }
  const palm = (x, y, z, h) => {
    part('stem', wood, x, y + h / 2, z, 0.14, h, 0.14)
    for (let i = 0; i < 7; i++) {
      const a = (i * P * 2) / 7
      part(
        'leaf',
        i % 2 ? sage : leafy,
        x + Math.cos(a) * 0.32,
        y + h,
        z + Math.sin(a) * 0.32,
        0.4,
        0.06,
        0.13,
        0,
        -a,
        -0.3,
      )
    }
  }
  // Plinth and entrance steps
  box(stone, 0, 0.15, 0, 11.7, 0.3, 6.9)
  box(trim, 0, 0.2, 3.4, 2.8, 0.2, 0.5)
  box(stone, 0, 0.08, 3.6, 3.2, 0.16, 0.4)
  // Central hall
  box(cream, 0, 2.65, 0, 4.6, 4.7, 6)
  box(blush, 0, 0.55, 0, 4.7, 0.5, 6.08)
  box(trim, 0, 3.05, 0, 4.75, 0.14, 6.15)
  box(trim, 0, 5.05, 0, 4.95, 0.2, 6.35)
  box(gold, 0, 4.9, 0, 4.78, 0.07, 6.2)
  for (const x of [-2.2, 2.2]) box(trim, x, 2.7, 3.03, 0.24, 4.5, 0.16)
  arched(0, 0.3, 3.02, 1.7, 1.5)
  for (const s of [-1, 1]) {
    box(teal, s * 0.7, 1.05, 3.45, 0.66, 1.5, 0.08, 0, s * 1.1)
    part('crown', gold, s * 0.56, 1.05, 3.62, 0.05, 0.05, 0.05)
    lamp(s * 1.35, 2.1, 3.2, 0.16, 0.3, 0.16)
    box(gold, s * 1.35, 2.3, 3.18, 0.24, 0.06, 0.24)
    bush(s * 1.55, 0.65, 3.3, 0.3, s + 2)
    arched(s * 1.5, 3.45, 3.02, 0.6, 0.65, 0, teal)
    for (const z of [-1.8, 0, 1.8]) arched(s * 2.3, 3.3, z, 1.06, 0.95, (s * P) / 2, teal)
  }
  part('pane', glow, 0, 4.05, 3.07, 1.1, 1.1, 0.08)
  part('rim', gold, 0, 4.05, 3.13, 1.2, 1.2, 0.12)
  for (let i = 0; i < 4; i++) box(trim, 0, 4.05, 3.14, 1.08, 0.04, 0.04, 0, 0, (i * P) / 4)
  trough(0, 3.2, 3.22, 1.5)
  // Wisteria sweeping over the door
  for (let i = 0; i < 15; i++) {
    const a = (i / 14) * P,
      x = Math.cos(a) * 1.25,
      y = 1.85 + Math.sin(a) * 1.1
    part('leaf', i % 2 ? sage : leafy, x, y, 3.2, 0.2, 0.15, 0.12, 0, 0, a)
    if (i % 2) part('crown', pinks[i % 3], x, y - 0.14, 3.31, 0.08, 0.14, 0.08)
  }
  // Conservatory: planted glass porch under a ribbed roof
  box(glass, -4.05, 1.8, -0.45, 3.3, 3, 5.1)
  box(blush, -4.05, 0.5, 2.95, 3.4, 0.4, 0.16)
  box(wood, -4.05, 0.4, 2.5, 3.2, 0.2, 0.8)
  for (let i = 0; i < 5; i++) box(trim, -5.65 + i * 0.8, 1.8, 3, 0.1, 3, 0.12)
  for (let i = 0; i < 4; i++) part('arch', trim, -5.25 + i * 0.8, 2.75, 3, 0.8, 0.5, 0.1)
  box(trim, -4.05, 3.3, 0, 3.6, 0.16, 6.15)
  part('gable', glass, -4.05, 4.12, 0, 3.5, 1.5, 5.95)
  for (let i = 0; i < 7; i++)
    for (const s of [-1, 1]) box(trim, -4.05 + s * 0.9, 4.14, -3 + i, 2.34, 0.09, 0.09, 0, 0, -s * 0.695)
  box(gold, -4.05, 4.92, 0, 0.14, 0.12, 6.2)
  for (let i = 1; i < 6; i++) {
    const a = (i * P) / 6
    box(trim, -4.05 + Math.cos(a) * 0.45, 3.4 + Math.sin(a) * 0.45, 3.02, 0.9, 0.05, 0.05, 0, 0, a)
  }
  palm(-4.85, 0.5, 2.5, 1.7)
  palm(-3.3, 0.5, 2.45, 1.25)
  for (let i = 0; i < 5; i++) bush(-5.4 + i * 0.67, 0.75, 2.6, 0.27, i)
  // Library, with books against warm windows
  box(blush, 4, 2.05, 0, 3.4, 3.5, 6)
  box(trim, 4, 0.5, 0, 3.5, 0.4, 6.1)
  box(trim, 4, 3.85, 0, 3.65, 0.18, 6.25)
  arched(4, 0.95, 3.02, 2.1, 1.3)
  for (let r = 0; r < 2; r++) {
    box(wood, 4, 1.08 + r * 0.62, 3.2, 2, 0.06, 0.18)
    for (let i = 0; i < 11; i++)
      if ((i + r * 2) % 6 !== 5)
        box(
          [teal, 0xd98f86, gold, sage, 0xa998c4][(i * 3 + r) % 5],
          3.14 + i * 0.17,
          1.29 + r * 0.62,
          3.2,
          0.12,
          0.32 + (i % 3) * 0.05,
          0.12,
        )
  }
  trough(4, 0.72, 3.3, 2.4)
  for (const z of [-1.7, 0.1, 1.9]) arched(5.7, 1, z, 1, 1.3, P / 2)
  // Library roof garden and pergola
  box(0xa9c99a, 4, 3.98, 0, 3.2, 0.1, 5.8)
  box(stone, 4, 4.05, 0.8, 0.8, 0.06, 3.8)
  trough(4, 4.05, 2.85, 3)
  for (const x of [2.9, 5.3]) for (const z of [-2.5, -0.3]) box(trim, x, 4.85, z, 0.12, 1.7, 0.12)
  for (const x of [2.9, 5.3]) box(trim, x, 5.72, -1.4, 0.14, 0.12, 2.8)
  for (let i = 0; i < 6; i++) {
    const z = -2.6 + i * 0.48
    box(wood, 4.1, 5.83, z, 3, 0.08, 0.1)
    part('leaf', i % 2 ? sage : leafy, 5.2 - (i % 3) * 0.5, 5.92, z, 0.4, 0.16, 0.28, 0, i)
    part('crown', pinks[i % 3], 5.35, 5.6, z, 0.09, 0.2, 0.09)
  }
  box(wood, 4.1, 4.35, -1.6, 1.4, 0.1, 0.45)
  box(wood, 4.1, 4.62, -1.82, 1.4, 0.4, 0.08)
  for (let i = 0; i < 4; i++) bush(i % 2 ? 5.25 : 2.85, 4.2, 0.5 + (i >> 1) * 1.1, 0.3, i)
  part('stem', wood, 5.1, 4.5, 1.1, 0.14, 1, 0.14)
  part('leaf', 0xf5bcc4, 5.1, 5.2, 1.1, 0.55, 0.5, 0.55)
  part('leaf', 0xfbd6d6, 4.85, 5.45, 1.2, 0.36, 0.32, 0.36)
  // The circular reading room sits between the planning loft and the
  // copper observatory. The flowered lintels match the interior arcade.
  box(cream, 0, 6.16, 0, 4.48, 2.06, 5.6)
  for (const side of [-1, 1]) {
    for (const z of [-1.84, 0, 1.84]) arched(2.24 * side, 5.36, z, 1.04, 1.03, (P * side) / 2, teal)
    box(wood, side * 2.19, 6.15, 2.83, 0.13, 2.05, 0.12)
  }
  for (const x of [-1.37, 0, 1.37]) {
    arched(x, 5.38, 2.82, 1.02, 0.98, 0, teal)
    trough(x, 5.28, 3.04, 1.12)
  }
  box(teal, 0, 7.17, 0, 4.84, 0.18, 6.12)
  box(gold, 0, 7.29, 0, 4.93, 0.055, 6.22)
  box(trim, 0, 7.38, 0, 5.03, 0.145, 6.27)
  // Observatory terrace
  trough(0, 7.45, 2.8, 3.6)
  for (const s of [-1, 1]) {
    bush(s * 1.9, 7.7, 1.7, 0.34, s + 2)
    bush(s * 1.95, 7.68, -2.3, 0.32, s + 3)
  }
  for (let i = 0; i < 4; i++) {
    box(cream, 0, 8, -0.4, 3.1, 1.1, 1.284, 0, (i * P) / 4)
    box(gold, 0, 8.58, -0.4, 3.3, 0.12, 1.367, 0, (i * P) / 4)
  }
  for (const t of [-P / 4, 0, P / 4]) arched(Math.sin(t) * 1.53, 7.6, -0.4 + Math.cos(t) * 1.53, 0.6, 0.45, t)
  part('crown', teal, 0, 8.62, -0.4, 1.52, 1.55, 1.52)
  for (let i = 0; i < 4; i++) part('rim', trim, 0, 8.62, -0.4, 3.08, 3.14, 0.07, 0, (i * P) / 4 + P / 8)
  box(0x38566b, 0, 9.4, 0.72, 0.5, 0.95, 0.12, -0.8)
  part('stem', trim, 0, 9.65, 1, 0.3, 1.3, 0.3, 0.9)
  part('rim', gold, 0, 10.06, 1.52, 0.34, 0.34, 0.1, -0.67)
  part('stem', gold, 0, 10.45, -0.4, 0.09, 0.7, 0.09)
  part('crown', gold, 0, 10.85, -0.4, 0.15, 0.15, 0.15)
}
