import * as T from './three.js'

const { sin, abs } = Math

/**
 * A loose pillow, standing on its lower edge. The seams pull in between four
 * soft corners, the filling settles toward the bottom, and the top has the
 * dent somebody left in it.
 */
export function pillow(width, height, depth, cells = 10) {
  const position = [],
    index = []
  for (const side of [1, -1]) {
    const at = position.length / 3
    for (let j = 0; j <= cells; j++)
      for (let i = 0; i <= cells; i++) {
        // Rows crowd toward the seams, where the cloth turns fastest.
        const u = sin((i / cells - 0.5) * Math.PI),
          v = sin((j / cells - 0.5) * Math.PI)
        const full = ((1 - u * u) * (1 - v * v)) ** 0.4
        const crease = 0.045 * sin(9 * u * v + side) * abs(u * v) * full
        position.push(
          0.5 * width * u * (1 - 0.07 * (1 - v * v)),
          0.5 * height * (v * (1 - 0.065 * (1 - u * u)) - 0.13 * (v > 0 ? v * v * (1 - u * u) : 0)),
          side * 0.5 * depth * (full * (1 - 0.16 * v) + crease),
        )
        if (i === cells || j === cells) continue
        const a = at + j * (cells + 1) + i,
          b = a + 1,
          c = a + cells + 1,
          d = c + 1
        if (side > 0) index.push(a, b, c, b, d, c)
        else index.push(a, c, b, b, c, d)
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
