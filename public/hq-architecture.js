import * as T from './three.js'

const pi = Math.PI
const jade = 0x387470,
  cream = 0xffefce,
  copper = 0xc18b4d,
  night = 0x244859

// The dome turns away from the telescope's line of sight. Its front quarter
// is cut away with the rest of the building. Everything shares the shell's
// existing material batches, including the translucent clerestory.
export function skyTerrace(
  [x, z],
  width,
  depth,
  { block, place, turned, wire, metal, ash, stone, glass, paper, clay },
) {
  const y = 2.46,
    r = 1.73
  const circle = (s, height, a) => [x + s * Math.cos(a), height, z + s * Math.sin(a)]
  const arc = (radius, h, start, end, tube, tint) => {
    const path = new T.EllipseCurve(0, 0, radius, radius, start, end)
    const points = path.getPoints(42).map((v) => new T.Vector3(v.x, h, v.y))
    place(new T.TubeGeometry(new T.CatmullRomCurve3(points), 46, tube, 8), metal, tint, x, 0, z)
  }
  turned(
    stone,
    cream,
    x,
    0,
    z,
    [
      [0, 0],
      [1.79, 0],
      [1.79, 0.055],
      [1.72, 0.105],
      [0, 0.105],
    ],
    80,
  )
  for (const radius of [1.03, 1.26, 1.65]) {
    place(new T.RingGeometry(radius - 0.027, radius, 80).rotateX(-pi / 2), metal, copper, x, 0.109, z)
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * pi) / 16
    const [u, h, v] = circle(1.45, 0.11, a)
    block(metal, i % 4 ? jade : night, u, h, v, 0.056, 0, i % 4 ? 0.12 : 0.3, pi / 2 - a)
  }

  // A pair of copper shutters and a ribbed glass canopy. Leave a wide
  // opening toward the objective, whose barrel points along +X, -Z.
  const start = pi * 0.86,
    span = pi * 0.94
  for (let i = 0; i <= 8; i++) {
    const a = start + (span * i) / 8
    const point = (t) => circle(r * Math.cos(t), y + 1.37 * Math.sin(t), a)
    const rib = new T.CatmullRomCurve3(
      Array.from({ length: 13 }, (_, j) => new T.Vector3(...point((j * pi) / 24))),
    )
    place(new T.TubeGeometry(rib, 24, 0.031, 8), metal, copper, 0, 0, 0)
    if (i % 2 === 0) {
      const [u, , v] = point(0)
      turned(
        ash,
        cream,
        u,
        0,
        v,
        [
          [0.116, 0.1],
          [0.116, 0.37],
          [0.072, 0.41],
          [0.056, 2.22],
          [0.097, 2.27],
          [0.097, y],
        ],
        16,
      )
      for (const h of [0.17, 0.36, 2.29, 2.39])
        turned(
          metal,
          copper,
          u,
          h,
          v,
          [
            [0.121, 0],
            [0.121, 0.045],
            [0.06, 0.045],
          ],
          16,
        )
      const sconce = circle(r - 0.13, 2.18, a)
      place(new T.SphereGeometry(0.08, 12, 8), paper, cream, ...sconce)
    }
    if (i === 8) continue
    const panel = (from, to, mat, tint) => {
      const shell = new T.SphereGeometry(1, 12, 14, pi - (a + span / 8), span / 8, from, to - from).scale(
        r,
        1.37,
        r,
      )
      // The camera looks into the shell from the cutaway side.
      const faces = shell.index.array
      for (let i = 0; i < faces.length; i += 3) {
        const a = faces[i]
        faces[i] = faces[i + 1]
        faces[i + 1] = a
      }
      shell.computeVertexNormals()
      place(shell, mat, tint, x, y, z)
    }
    panel(0.11, 0.46, metal, jade)
    panel(0.46, 1.42, i < 2 || i > 5 ? metal : glass, i % 2 ? 0x62a399 : 0x49887e)
    panel(1.42, pi / 2, metal, jade)
  }
  for (const a of [0.46, 1.42, pi / 2])
    arc(r * Math.sin(a), y + 1.37 * Math.cos(a), start, start + span, 0.034, copper)
  arc(r, y - 0.085, start, start + span, 0.072, jade)
  arc(r, 0.39, start, start + span, 0.055, jade)
  turned(
    metal,
    copper,
    x,
    y + 1.32,
    z,
    [
      [0.24, 0],
      [0.22, 0.052],
      [0.103, 0.09],
      [0.076, 0.2],
      [0, 0.31],
    ],
    36,
  )
  place(new T.SphereGeometry(0.064, 16, 10), metal, copper, x, y + 1.62, z)
  wire([x, 4.08, z], [x, 4.33, z], 0.013)
  block(metal, jade, x + 0.126, 4.25, z, 0.245, 0.11, 0.014)

  // Low rail across the open ridge and around to the lift threshold.
  const edge = width / 2 - 0.09,
    back = -depth / 2 + 0.085
  for (const [a, b] of [
    [
      [1.12, back],
      [edge, back],
    ],
    [
      [edge, back],
      [edge, -0.5],
    ],
  ]) {
    for (const h of [0.16, 0.88, 0.96])
      wire([a[0], h, a[1]], [b[0], h, b[1]], h === 0.96 ? 0.037 : 0.019, metal, h === 0.96 ? copper : night)
    for (let k = 0; k < 10; k++) {
      const u = a[0] + ((b[0] - a[0]) * k) / 10,
        v = a[1] + ((b[1] - a[1]) * k) / 10
      block(metal, jade, u, 0.48, v, 0.041, 0.96, 0.041)
      if (k % 5 === 0) place(new T.SphereGeometry(0.069, 12, 8), metal, copper, u, 1.01, v)
    }
  }
  // Astronomer's star chart above the record cabinet.
  const wall = -depth / 2 + 0.204
  block(ash, night, 0, 1.61, wall, 1.89, 1.76, 0.045)
  for (const d of [0.36, 0.59, 0.74])
    place(new T.RingGeometry(d - 0.009, d, 64), metal, copper, 0, 1.61, wall + 0.026)
  for (let i = 0; i < 75; i++) {
    const a = i * 2.39996,
      distance = 0.74 * Math.sqrt(i / 75)
    place(
      new T.CircleGeometry(i % 7 ? 0.011 : 0.027, 8),
      paper,
      cream,
      distance * Math.cos(a),
      1.61 + distance * Math.sin(a),
      wall + 0.032,
    )
  }
  for (const s of [-1, 1]) {
    block(clay, copper, s * 0.949, 1.61, wall + 0.02, 0.034, 1.82, 0.067)
    block(clay, copper, 0, 1.61 + 0.894 * s, wall + 0.02, 1.92, 0.034, 0.067)
  }
}

export function archive([x, z], { block, wire, place, metal, ash, paper, clay }) {
  // A wall of recessed reference volumes and card drawers with a sliding ladder.
  const oak = 0xb57751
  const covers = [0x709a86, 0xe6bb70, 0xc06f56, 0xffddab, 0x547c83, 0xd99989, 0x965747]
  for (let k = 0; k < 3; k++) {
    const u = x + (k - 1) * 1.05
    block(ash, 0x875e48, u, 1.45, z, 1.05, 2.9, 0.085)
    for (const side of [-1, 1]) block(ash, oak, u + side * 0.504, 1.45, z + 0.15, 0.047, 2.9, 0.36)
    for (let j = 0; j < 6; j++) {
      const h = 0.5 + j * 0.445
      block(ash, 0xe3b381, u, h, z + 0.16, 1.01, 0.047, 0.364)
      block(paper, cream, u, h - 0.028, z + 0.318, 0.94, 0.009, 0.015)
      if (j === 5) continue
      for (let i = 0; i < 12; i++) {
        const v = u + (i - 5.5) * 0.078,
          height = 0.243 + 0.118 * Math.abs(Math.cos(6 * k + 3 * j + i * 1.67))
        block(
          clay,
          covers[(j * 11 + k * 3 + i * i + i * 3) % 7],
          v,
          h + 0.024 + height / 2,
          z + 0.2,
          0.073,
          height,
          0.197,
        )
        if (i % 3) block(metal, copper, v, h + 0.105, z + 0.301, 0.069, 0.016, 0.008)
      }
    }
    for (let i = -1; i <= 1; i++)
      for (const h of [0.16, 0.36]) {
        block(ash, 0xd39b68, u + i * 0.326, h, z + 0.18, 0.315, 0.186, 0.3)
        block(metal, copper, u + i * 0.326, h, z + 0.337, 0.122, 0.061, 0.018)
        block(clay, cream, u + i * 0.326, h, z + 0.347, 0.087, 0.028, 0.005)
      }
  }
  block(ash, 0xedc394, x, 2.89, z + 0.145, 3.29, 0.104, 0.42)
  wire([x - 1.69, 2.71, z + 0.42], [x + 1.69, 2.71, z + 0.42], 0.026)
  for (const s of [-1, 1]) {
    const u = x + 0.62 + 0.28 * s
    wire([u, 0.012, z + 1.11], [u, 2.74, z + 0.42], 0.038, ash, oak)
    place(new T.TorusGeometry(0.071, 0.019, 7, 20), metal, copper, u, 2.712, z + 0.42)
  }
  for (let j = 0; j < 9; j++)
    block(ash, 0xe6b87d, x + 0.62, 0.2 + j * 0.292, z + 1.062 - 0.073 * j, 0.57, 0.045, 0.137)
}
