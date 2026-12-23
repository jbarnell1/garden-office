import { arch } from './terrace-arcade.js'
import { stone } from './garden-craft.js'
import { finish } from './architecture.js'

// A short pair of bays shelter the quay behind the mooring poles. The
// opening on the right continues straight onto the studio's inlaid floor.
export function canalArcade(k) {
  const { highlight, post, wall, trim, shade } = finish('venice')
  const z = -1.083
  for (const x of [-1.84, -0.5, 0.84]) {
    k.pot(post, x, 0.941, z, 0.064, 0.094, 1.351, 12)
    for (const [y, w, h, c] of [
      [0.297, 0.256, 0.146, highlight],
      [0.397, 0.199, 0.053, shade],
      [1.487, 0.184, 0.043, trim],
      [1.543, 0.22, 0.078, highlight],
      [1.601, 0.271, 0.041, post],
    ])
      k.box(c, x, y, z, w, h, w)
  }
  for (const x of [-1.17, 0.17]) {
    arch(k, x, 1.612, z, 0.548, 0.706, 0.93, 0.206, wall, 17)
    arch(k, x, 1.612, z, 0.514, 0.565, 0.93, 0.231, post, 17)
    arch(k, x, 1.612, z, 0.674, 0.727, 0.93, 0.247, highlight, 17)
    k.box(post, x, 2.221, z, 0.092, 0.155, 0.258)
    for (const side of [-1, 1]) {
      const u = x + 0.454 * side
      k.box(trim, u, 1.999, z + 0.108, 0.059, 0.059, 0.014, 0, 0, Math.PI / 4)
    }
  }
  for (const [y, h, c] of [
    [2.314, 0.101, shade],
    [2.378, 0.032, highlight],
    [2.413, 0.055, wall],
  ])
    k.box(c, -0.5, y, z, 2.925, h, 0.312)
  for (let i = -6; i <= 6; i++) k.box(highlight, -0.5 + i * 0.215, 2.281, z + 0.149, 0.093, 0.111, 0.054)
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 0.264
    k.box(i % 2 ? 0xe4b488 : 0xf6d5ac, x, 0.097, 0.871, 0.259, 0.224, 0.065)
    k.box(highlight, x, 0.232, 0.883, 0.263, 0.038, 0.073)
  }
}

// Loose granite continues past the edge of the water. A bleached timber
// walk wraps the left edge. Cables stay clear of the penguins' dive path.
export function graniteWalk(k) {
  const timber = 0xa26b47
  const rope = 0xe5c997
  const colors = [0x867977, 0xb39a88, 0xc3af9e, 0xab927d, 0xd5b9a1]
  const rail = [
    [-1.945, -1.322],
    [-1.945, -0.34],
    [-1.945, 0.401],
    [-1.945, 1.047],
    [-0.714, 1.047],
  ]
  rail.forEach(([x, z], i) => {
    k.box(timber, x, 0.446, z, 0.073, 0.527, 0.075)
    k.box(rope, x, 0.676, z, 0.083, 0.042, 0.087)
    if (!i) return
    const [u, v] = rail[i - 1]
    for (const y of [0.395, 0.595])
      k.line(rope, 0.016, [u, y, v], [(u + x) / 2, y - 0.082, (v + z) / 2], [x, y, z])
  })
  for (let j = 0; j < 8; j++) {
    const x = -0.56 + 0.29 * j
    const extent = Math.min(1, Math.abs(x - 0.12) * 1.95)
    stone(
      k,
      x,
      0.056 + extent * 0.019,
      0.872,
      0.236,
      0.074 + extent * 0.072,
      0.12 + 0.097 * extent,
      colors[(j + 1) % 5],
      j,
    )
  }
  for (let i = 0; i < 7; i++) {
    const z = -0.76 + i * 0.245
    stone(k, 1.49, 0.12, z, 0.147, 0.112 + 0.04 * Math.sin(2 * i), 0.209, colors[i % 5], i)
  }
}
