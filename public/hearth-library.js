import * as T from './three.js'
import { billet, fire } from './hearth-fire.js'

// Local +Z faces into the room. Keep everything inside the library's
// wall band so that circulation is identical in the other studios.
export function libraryHearth({ block, place, metal, stone, ash, clay }, X, Z) {
  const ox = -X,
    oz = 1.225 - Z
  const set = (g, c, x, y, z, material = clay) =>
    place(g.rotateY(Math.PI / 2), material, c, ox + z, y, oz - x)
  const bar = (mat, c, x, y, z, w, h, d) => block(mat, c, ox + z, y, oz - x, d, h, w)
  const iron = 0x343837,
    bronze = 0xbd8356,
    teal = 0x35635d
  // The rear return is soot dark. Cut voussoirs key into the bond at
  // each side, with a narrow reveal between the stonework and insert.
  const spring = 0.773
  function wedge(r, R, a, b, front, mat, c, depth) {
    const outline = new T.Shape()
    outline.absarc(0, 0, R, a, b, false)
    outline.absarc(0, 0, r, b, a, true)
    outline.closePath()
    set(
      new T.ExtrudeGeometry(outline, { depth, curveSegments: 2, bevelEnabled: false }),
      c,
      0,
      spring,
      front - depth,
      mat,
    )
  }
  bar(stone, 0x343030, 0, 0.765, 0.15, 2, 1.344, 0.096)
  bar(stone, 0x211c25, 0, 0.79, 0.203, 1.1, 0.91, 0.04)
  bar(stone, 0x36393b, 0, 1.333, 0.356, 1.97, 0.209, 0.309)
  const tiles = [0x3f7168, 0x558375, 0x426963, 0x527b74, 0x629180]
  for (const side of [-1, 1]) {
    bar(ash, 0x874b35, side * 0.958, 0.74, 0.343, 0.075, 1.46, 0.5)
    bar(metal, bronze, side * 0.92, 0.872, 0.585, 0.029, 1.039, 0.022)
    bar(stone, iron, side * 0.71, 0.842, 0.375, 0.42, 1, 0.341)
    bar(metal, bronze, side * 0.501, 0.574, 0.515, 0.018, 0.429, 0.075)
    for (let i = 0; i < 6; i++) {
      bar(stone, tiles[(i + 1 + side) % 5], side * 0.788, 0.452 + i * 0.161, 0.476, 0.254, 0.155, 0.181)
      if (i === 0 || i === 4) {
        // Pressed diamond in the glazed tile.
        set(
          new T.BoxGeometry(0.084, 0.084, 0.011).rotateZ(Math.PI / 4),
          0x85a794,
          side * 0.788,
          0.452 + i * 0.161,
          0.571,
        )
        set(
          new T.BoxGeometry(0.042, 0.042, 0.012).rotateZ(Math.PI / 4),
          teal,
          side * 0.788,
          0.452 + i * 0.161,
          0.578,
        )
      }
    }
    for (let i = 0; i < 3; i++)
      bar(stone, tiles[4 - i], side * 0.583, 0.437 + i * 0.131, 0.493, 0.132, 0.126, 0.184)
    for (const y of [0.749, 1.329]) bar(metal, bronze, side * 0.586, y, 0.568, 0.165, 0.032, 0.066)
  }
  for (let j = 0; j < 13; j++) {
    const a = (j * Math.PI) / 13,
      b = a + Math.PI / 13
    wedge(0.505, 0.662, a, b, 0.539, metal, iron, 0.304)
    wedge(0.497, 0.516, a, b, 0.565, metal, bronze, 0.057)
    wedge(
      0.521,
      j === 6 ? 0.665 : 0.645,
      a + 0.006,
      b - 0.006,
      j === 6 ? 0.605 : 0.586,
      stone,
      tiles[(j + 2) % 5],
      0.072,
    )
  }
  // Quarter-circle spandrels meet on a single key. The recessed face
  // follows the arch rather than covering it with a rectangular lintel.
  for (let s = 0; s < 2; s++) {
    const outline = new T.Shape()
    outline.absarc(0, 0, 0.643, (s * Math.PI) / 2, ((s + 1) * Math.PI) / 2, false)
    if (s === 1) outline.lineTo(-0.671, 0)
    outline.lineTo(s ? -0.671 : 0.671, 0.654)
    if (!s) outline.lineTo(0.671, 0)
    outline.closePath()
    set(
      new T.ExtrudeGeometry(outline, { depth: 0.146, curveSegments: 7, bevelEnabled: false }),
      teal,
      0,
      spring,
      0.403,
      stone,
    )
  }
  // Cedar cap, bevel, copper reveal, slate bench and an open log store.
  bar(metal, bronze, 0, 1.363, 0.474, 1.93, 0.04, 0.234)
  bar(ash, 0xaf6340, 0, 1.425, 0.373, 2.029, 0.112, 0.568)
  bar(ash, 0xe2a269, 0, 1.471, 0.373, 2.074, 0.045, 0.611)
  bar(ash, 0x83543a, 0, 0.053, 0.362, 1.98, 0.093, 0.557)
  for (const side of [-1, 1]) {
    bar(stone, iron, side * 0.88, 0.197, 0.371, 0.219, 0.25, 0.462)
    bar(stone, teal, side * 0.88, 0.197, 0.599, 0.181, 0.182, 0.027)
  }
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 12 - row; i++) {
      const x = (i - 5.5 + row * 0.5) * 0.126
      billet(
        set,
        [x, 0.145 + row * 0.098, 0.237],
        [x + 0.006 * Math.cos(i * 3), 0.15 + row * 0.096, 0.61 + 0.024 * Math.sin(i * 4 + row)],
        0.058 + 0.007 * Math.sin(i * 2 + row),
        true,
      )
    }
  }
  bar(stone, 0x586667, 0, 0.326, 0.477, 2.055, 0.077, 0.706)
  bar(stone, 0x88938a, 0, 0.367, 0.477, 2.073, 0.034, 0.735)
  bar(metal, iron, 0, 0.394, 0.421, 0.918, 0.03, 0.37)
  for (const s of [-1, 1]) {
    bar(metal, iron, s * 0.335, 0.452, 0.444, 0.037, 0.078, 0.33)
    bar(metal, iron, s * 0.335, 0.51, 0.606, 0.03, 0.239, 0.032)
    set(new T.SphereGeometry(0.038, 10, 6), bronze, s * 0.335, 0.631, 0.606, metal)
  }
  billet(set, [-0.417, 0.49, 0.369], [0.409, 0.486, 0.411], 0.076)
  billet(set, [-0.384, 0.466, 0.534], [0.379, 0.492, 0.552], 0.059)
  billet(set, [-0.289, 0.568, 0.405], [0.234, 0.581, 0.37], 0.061)
  billet(set, [-0.314, 0.493, 0.59], [-0.127, 0.56, 0.57], 0.05)
  billet(set, [0.103, 0.543, 0.543], [0.31, 0.49, 0.59], 0.049)
  return fire({ x: ox + 0.482, y: 0.508, z: oz, width: 1.13, height: 0.833, indoor: true })
}
