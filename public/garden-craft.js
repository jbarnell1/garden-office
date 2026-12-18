import * as T from './three.js'
const { cos, sin, PI } = Math

// Unit samples around a closed profile. Shared by the gondola and the fish.
// Rings progress along +Z, with +X at zero. End rings close down to a point.
export function loft(rows, sides, sample) {
  const vertices = [],
    rgb = [],
    indices = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < sides; i++) {
      const [x, y, z, color] = sample(j / rows, (i * 2 * PI) / sides)
      vertices.push(x, y, z)
      rgb.push(color.r, color.g, color.b)
      if (j < rows) {
        const a = j * sides + i,
          b = j * sides + ((i + 1) % sides)
        indices.push(a, b, a + sides, b, b + sides, a + sides)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// A curved, pointed blade with its base at the origin. Tilt is measured
// from the vertical. Rotate before translating to build fans and rosettes.
export function blade(k, c, x, y, z, span, length, tilt, angle, curl = 0.18) {
  const g = new T.SphereGeometry(1, 6, 3)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = 0.5 + 0.5 * pos.getY(i)
    pos.setXYZ(
      i,
      pos.getX(i) * span * (1.18 - 0.62 * t),
      length * t,
      length * curl * t * t + span * 0.32 * pos.getZ(i),
    )
  }
  g.computeVertexNormals()
  k.add(g, c, x, y, z, tilt, angle)
}

export function clump(k, x, y, z, size, n = 8, palette = [0x366851, 0x70a24b, 0xabbd61]) {
  for (let j = 0; j < n; j++) {
    const a = j * 2.4 + x * 15
    blade(
      k,
      palette[j % palette.length],
      x,
      y,
      z,
      size * 0.127,
      size * (0.59 + 0.429 * sin(j * 1.7 + z) ** 2),
      0.12 + 0.94 * (j / n),
      a,
      0.17,
    )
  }
}

// Color individual facets from the base up so rocks remain grounded under
// overcast light and when shadows are off in the whole-building view.
export function stone(k, x, y, z, w, h, d, tint, seed = 0) {
  const g = w < 0.067 ? new T.SphereGeometry(1, 5, 3) : new T.SphereGeometry(1, 7, 5)
  const pos = g.attributes.position,
    colors = []
  const c = new T.Color(tint)
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getY(i),
      f = pos.getZ(i)
    const r = 1 + 0.106 * sin(3 * u + seed) * cos(4 * f + seed + v) + 0.06 * cos(v * 6 + f * 2)
    pos.setXYZ(
      i,
      w * (u * r + 0.139 * v),
      h * (Math.sign(v) * Math.abs(v) ** 0.8 + u * 0.184 * cos(seed)),
      d * (f * r + 0.11 * u),
    )
    c.clone()
      .multiplyScalar(0.68 + 0.36 * v + 0.046 * sin(u * 3 + f))
      .toArray(colors, i * 3)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  k.add(g, tint, x, y, z, 0, seed * 0.18)
}

export function flower(k, x, y, z, r, c, center = 0xffcc5a) {
  for (let i = 0; i < 5; i++) blade(k, c, x, y, z, r * 0.41, r, 1.18, i * PI * 0.4, -0.21)
  k.pot(center, x, y + r * 0.29, z, r * 0.23, r * 0.18, r * 0.23, 7)
}
