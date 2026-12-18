// Layered marquetry. Coordinates are fractions of the frame, so a small
// study gets the same illustration as a gallery between wide windows.
export function landscape(region, cabinet, { panel, cut, disk, ash, clay, metal, paper }) {
  const w = Math.min(0.93, cabinet * 0.425),
    h = region === 'kyoto' ? 1.42 : 1.29
  const y = 1.56 - h / 2
  const ink = 0x314950,
    ivory = 0xffedcf,
    gold = 0xf3bd65,
    rose = 0xc45a42
  const box = (c, l, b, r, t, d, m = clay) =>
    panel(m, c, (w * (l + r)) / 2, y + (h * (b + t)) / 2, d, w * (r - l), h * (t - b), 0.003)
  const shape = (c, d, ...points) =>
    cut(
      c,
      points.map(([x, z]) => [w * x, y + z * h]),
      d,
    )
  box(ink, -1.075, -0.05, 1.075, 1.05, 0.167, ash)
  box(gold, -1.03, -0.023, 1.03, 1.023, 0.172, metal)
  box(region === 'venice' ? 0xf7b695 : 0xffe4ba, -1, 0, 1, 1, 0.177)
  disk(paper, region === 'kyoto' ? 0xd84d38 : 0xffefc3, w * 0.51, y + h * 0.743, 0.182, 0.174)
  if (region === 'kyoto') {
    shape(0xb99289, 0.186, [-1, 0], [-1, 0.47], [-0.33, 0.77], [0.56, 0.39], [1, 0.54], [1, 0])
    shape(0x607e71, 0.19, [-1, 0], [-1, 0.3], [0.07, 0.52], [0.32, 0.48], [1, 0.71], [1, 0])
    box(0x93af9f, -1, 0, 1, 0.24, 0.194)
    box(ink, -0.46, 0.23, -0.434, 0.92, 0.199)
    for (let i = 0; i < 3; i++) {
      const base = 0.182 + i * 0.184,
        r = 0.418 - i * 0.071,
        x = -0.45
      box(rose, x - r * 0.55, base, x + r * 0.55, base + 0.148, 0.203)
      for (const s of [-1, 0, 1])
        box(ivory, x + r * s * 0.33 - 0.042, base + 0.02, x + r * s * 0.33 + 0.042, base + 0.104, 0.207)
      shape(
        ink,
        0.212,
        [x - r, base + 0.16],
        [x - r * 0.62, base + 0.15],
        [x, base + 0.25],
        [x + r * 0.62, base + 0.15],
        [x + r, base + 0.16],
        [x + r * 0.78, base + 0.095],
        [x - r * 0.78, base + 0.095],
      )
    }
    for (const s of [-1, 1]) box(ink, s * 0.337 - 0.009, 0, s * 0.337 + 0.009, 1, 0.223)
  } else if (region === 'venice') {
    box(0x649797, -1, 0, 1, 0.417, 0.185)
    for (let i = 0; i < 8; i++) {
      const x = -1 + i * 0.25,
        t = 0.53 + 0.081 * Math.sin(3.45 * i),
        c = [rose, ivory, 0xdd9460, 0xe7c28f][i % 4]
      box(c, x, 0.39, x + 0.25, t, 0.19)
      shape(ink, 0.196, [x, t], [x + 0.125, t + 0.071], [x + 0.25, t])
      for (const offset of [0.07, 0.15]) box(ink, x + offset, 0.42, x + offset + 0.04, t - 0.015, 0.201)
    }
    box(rose, -0.63, 0.38, -0.426, 0.796, 0.205)
    box(ivory, -0.66, 0.714, -0.396, 0.802, 0.209)
    shape(ink, 0.214, [-0.679, 0.8], [-0.528, 0.946], [-0.377, 0.8])
    shape(
      ink,
      0.217,
      [-0.49, 0.328],
      [-0.373, 0.254],
      [0.672, 0.254],
      [0.798, 0.361],
      [0.714, 0.228],
      [0.57, 0.177],
      [-0.296, 0.177],
    )
  } else {
    shape(
      0x926b81,
      0.187,
      [-1, 0.28],
      [-1, 0.46],
      [-0.77, 0.53],
      [-0.605, 0.75],
      [0.119, 0.75],
      [0.331, 0.545],
      [0.61, 0.618],
      [1, 0.359],
      [1, 0.28],
    )
    shape(
      0x476973,
      0.19,
      [-1, 0.22],
      [-1, 0.509],
      [-0.45, 0.612],
      [0.08, 0.44],
      [0.63, 0.56],
      [1, 0.32],
      [1, 0.22],
    )
    box(0x459395, -1, 0, 1, 0.313, 0.194)
    for (let i = 0; i < 6; i++) {
      const x = -0.928 + i * 0.298,
        c = [0xffb477, 0xf9e5af, 0xdd7871, 0x81baab][i % 4]
      box(c, x, 0.2, x + 0.29, 0.36, 0.205)
      shape(c, 0.21, [x, 0.356], [x + 0.145, 0.438], [x + 0.29, 0.356])
      box(ink, x + 0.096, 0.202, x + 0.19, 0.321, 0.214)
    }
  }
  for (let j = 0; j < 7; j++) {
    const u = 0.42 + 0.22 * Math.sin(j * 2.6),
      v = 0.031 + j * 0.019
    box(j % 3 ? ivory : gold, u - 0.13, v, u + 0.134, v + 0.008, 0.219)
  }
}
