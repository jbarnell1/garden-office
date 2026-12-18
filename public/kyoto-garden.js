import { leafBrush } from './leaf-shape.js'
import * as T from './three.js'
import { blade, clump, flower, stone } from './garden-craft.js'
import { waterLevel, shore } from './garden-water.js'
const { sin, cos, PI } = Math
const brass = 0xd89a43,
  slate = 0x455254,
  vermilion = 0xbb3c25

// A trained pine growing out of the rocks, with bare wood visible between
// successive pads. Taper the main trunk and expose the three surface roots.
function bonsai(k, root) {
  const coords = [],
    colors = []
  const leaf = leafBrush(coords, colors, 4)
  const foliage = [0x2e644b, 0x4e893f, 0x79a647, 0x3b794c, 0x659548, 0x91af48, 0x98b860]
  let seed = 458
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const x = -1.213,
    z = -0.53
  const bark = 0x704333
  function branch(r, ...nodes) {
    const curve = new T.CatmullRomCurve3(nodes.map((p) => new T.Vector3(...p)))
    const g = new T.TubeGeometry(curve, 10, r, 7)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / 8) / 10
      const center = curve.getPointAt(t)
      const v = new T.Vector3().fromBufferAttribute(p, i).lerp(center, t * 0.73)
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
    k.add(g, bark, x, 0.28, z)
  }
  branch(
    0.108,
    [0, -0.08, 0],
    [-0.048, 0.151, 0.018],
    [0.136, 0.381, 0],
    [0.084, 0.591, 0.026],
    [0.174, 0.77, -0.04],
    [0.11, 0.93, 0],
  )
  for (const a of [-1.6, 0.2, 2.3])
    branch(
      0.067,
      [0, 0.173, 0],
      [0.118 * sin(a), 0.083, 0.101 * cos(a)],
      [0.238 * sin(a), -0.02, 0.209 * cos(a)],
    )
  for (const [u, v, w, width, start] of [
    [-0.22, 0.469, 0.08, 0.32, 0.243],
    [0.54, 0.551, -0.015, 0.415, 0.362],
    [-0.161, 0.756, -0.063, 0.286, 0.512],
    [0.34, 0.841, 0.12, 0.236, 0.694],
    [0.076, 0.998, 0, 0.337, 0.797],
  ]) {
    branch(0.046, [0.122, start, 0], [u * 0.83, v - 0.117, w], [u, v, w])
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4,
        r = i === 7 ? 0.105 : 0.43 + rnd() * 0.396
      const tip = new T.Vector3(
        x + u + cos(a) * r * width,
        0.278 + v + 0.086 * (1 - r) + 0.033 * rnd(),
        z + w + sin(a) * r * 0.245,
      )
      const base = new T.Vector3(x + u, 0.278 + v - 0.012, z + w)
      const axis = tip.clone().sub(base)
      const twig = new T.CylinderGeometry(0.004, 0.014, axis.length(), 5)
      twig.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()))
      k.add(twig, bark, ...base.clone().lerp(tip, 0.5).toArray())
      for (let j = 0; j < 9; j++) {
        const heading = a + j * 2.4
        const node = base.clone().lerp(tip, 0.22 + 0.092 * j)
        const len = 0.071 + 0.081 * rnd()
        const lift = (rnd() - 0.42) * 0.125 + 0.031
        leaf(
          node,
          heading,
          len,
          lift,
          len * (0.214 + 0.139 * rnd()),
          0.019 + 0.024 * rnd(),
          foliage[Math.floor(4 * rnd()) + (lift > 0.038 ? 3 : 0)],
        )
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(Array.from({ length: coords.length / 3 }, (_, i) => i))
  geometry.computeVertexNormals()
  const crown = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.86 }),
  )
  crown.castShadow = crown.receiveShadow = true
  crown.name = 'Bonsai leaves'
  root.add(crown)
}

function crossing(k) {
  const red = vermilion,
    x = -0.883
  const point = (t) => [x + 0.046 * sin(t * 2), 0.383 - 0.151 * t * t, t * 0.697]
  for (let j = -9; j <= 9; j++) {
    const t = j / 9,
      [u, y, z] = point(t)
    k.box([0xce824b, 0xe2aa66, 0xd39359][(j + 9) % 3], u, y, z, 0.446, 0.043, 0.077, Math.atan(0.434 * t))
  }
  for (const side of [-1, 1]) {
    const edge = (t, h) => {
      const [u, y, z] = point(t)
      return [u + side * 0.198, y + h, z]
    }
    for (const [level, r, c] of [
      [-0.026, 0.043, 0x8a3829],
      [0.098, 0.012, red],
      [0.223, 0.024, red],
    ]) {
      k.line(c, r, ...Array.from({ length: 11 }, (_, i) => edge((i - 5) / 5, level)))
    }
    for (let j = -4; j <= 4; j++) {
      const t = j / 4
      const [u, y, z] = edge(t, 0)
      if (j % 2 === 0) {
        k.pot(red, u, y + 0.12, z, 0.022, 0.026, 0.263, 10)
        k.pot(slate, u, y + 0.257, z, 0.029, 0.029, 0.043, 10)
        k.pot(brass, u, y + 0.274, z, 0.031, 0.031, 0.011, 10)
        k.orb(brass, u, y + 0.301, z, 0.025, 0.031, 0.025)
      } else k.box(red, u, y + 0.103, z, 0.021, 0.194, 0.024)
    }
  }
}
function lantern(k, x, z) {
  const grey = 0x91928b
  for (const [y, r, b, h, c] of [
    [0.321, 0.166, 0.192, 0.087, slate],
    [0.412, 0.092, 0.133, 0.146, grey],
    [0.51, 0.185, 0.119, 0.086, 0x737e75],
    [0.569, 0.178, 0.186, 0.038, grey],
    [0.684, 0.113, 0.113, 0.203, 0xffd172],
    [0.791, 0.165, 0.136, 0.043, slate],
    [0.837, 0.151, 0.252, 0.062, 0x67716c],
    [0.895, 0.061, 0.158, 0.068, slate],
    [0.945, 0.063, 0.053, 0.035, grey],
  ]) {
    k.pot(c, x, y, z, r, b, h, 8)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4
    k.pot(slate, x + 0.114 * sin(a), 0.685, z + 0.114 * cos(a), 0.011, 0.012, 0.223, 6)
  }
  k.pot(slate, x, 0.67, z, 0.12, 0.12, 0.014, 8)
  k.orb(slate, x, 1, z, 0.05, 0.065, 0.05)
}
function well(k) {
  const x = 0.79,
    z = -0.351
  for (const [u, f, height] of [
    [0.961, -0.726, 0.691],
    [0.837, -0.773, 0.584],
    [0.724, -0.728, 0.634],
  ]) {
    k.pot(0x9a914a, u, 0.227 + height / 2, f, 0.045, 0.047, height, 9)
    for (let j = 0; j < 3; j++) k.pot(0x736635, u, 0.261 + height * (0.2 + 0.28 * j), f, 0.05, 0.05, 0.017, 9)
  }
  const pipe = new T.CylinderGeometry(0.054, 0.056, 0.325, 12)
  k.add(pipe, 0xd8b366, x, 0.546, -0.585, PI * 0.565)
  k.add(new T.CylinderGeometry(0.041, 0.041, 0.008, 12), 0x453427, x, 0.511, -0.424, PI * 0.565)
  k.line(0xa0ddcd, 0.016, [x, 0.509, -0.419], [x, 0.487, -0.391], [x, 0.406, -0.363], [x, waterLevel, z])
  for (let i = 0; i < 6; i++)
    k.orb(0xdaf5dc, x + 0.042 * sin(i), 0.16, z + 0.032 * cos(i * 2), 0.02, 0.012, 0.021)
}
function lotus(k, x, z, size, bloom) {
  const y = waterLevel + 0.009
  for (let j = 0; j < 4; j++) {
    const r = size * (1 - j * 0.122),
      a = 2.4 * j
    k.add(
      new T.CylinderGeometry(r, r, 0.009, 14, 1, false, a, PI * 1.853),
      [0x678a3b, 0x94ba50, 0x509049, 0x97ab51][j],
      x + size * sin(a) * 1.02,
      y + 0.004 * j,
      z + size * cos(a) * 0.837,
    )
  }
  if (!bloom) return
  for (let j = 0; j < 13; j++) {
    const a = j * 2.4
    blade(
      k,
      j < 6 ? 0xec8c99 : 0xffdace,
      x,
      y + 0.012,
      z,
      size * 0.356,
      size * (j < 6 ? 1 : 0.791),
      j < 6 ? 1.244 : 0.887,
      a,
      -0.349,
    )
  }
  k.pot(0xffbe45, x, y + 0.048, z, 0.031, 0.022, 0.048, 10)
}
export function kyotoGarden(k, root) {
  // Break up the margins into distinct outcrops, pockets of moss and irises.
  for (let j = 0; j < 42; j++) {
    const a = (j * PI) / 21,
      r = 0.953 + 0.035 * sin(j * 17)
    const x = 0.034 + 1.41 * r * cos(a),
      z = 0.715 * r * sin(a)
    if (shore('kyoto', x, z) < 0.88 || Math.abs(x + 0.883) < 0.226) continue
    const w = 0.105 + 0.049 * sin(j * 21)
    stone(
      k,
      x,
      0.182,
      z,
      w + 0.023,
      0.064 + 0.036 * cos(4 * j),
      w * 0.84,
      [0x85827b, 0xbab6a2, 0x758580, 0x98aa58][j % 4],
      j,
    )
  }
  for (const [x, z, r] of [
    [-1.37, 0.336, 0.21],
    [-1.283, -0.392, 0.255],
    [1.24, -0.451, 0.228],
    [1.377, 0.277, 0.201],
    [0.511, -0.683, 0.139],
    [-0.331, 0.712, 0.142],
    [1.015, 0.527, 0.103],
  ]) {
    stone(k, x, 0.192, z, r * 1.16, r * 0.736, r, 0x68746b, x * 5)
    stone(k, x - 0.051, 0.242, z + 0.035, r * 0.861, r * 0.578, r * 0.93, 0x88a342, z)
    for (let i = 0; i < 3; i++)
      clump(k, x + r * 0.74 * cos(i * 2.4), 0.211, z + 0.124 * sin(i * 2.4), r * (1.2 + 0.4 * i), 7)
  }
  for (const [x, z] of [
    [-0.355, -0.727],
    [1.391, 0.412],
    [-1.34, 0.463],
    [0.4, -0.715],
  ]) {
    for (let i = 0; i < 6; i++) {
      const u = x + 0.103 * sin(3 * i),
        v = z + 0.087 * cos(i),
        h = 0.282 + 0.045 * sin(i * 1.7)
      k.pot(0x537235, u, h - 0.067, v, 0.004, 0.005, 0.134, 5)
      flower(k, u, h, v, 0.056, i % 2 ? 0xffcbbf : 0xe98798)
    }
  }
  // Low bamboo fence behind the pond, tied to pairs of hardwood stakes.
  for (let i = 0; i <= 35; i++) {
    const x = -1.49 + 0.085 * i,
      y = 0.431 + 0.032 * sin(i * 0.48)
    k.pot(i % 2 ? 0xe1bf7d : 0xd5a968, x, (y + 0.2) / 2, -0.824, 0.036, 0.038, y - 0.2, 6)
  }
  for (const h of [0.254, 0.363]) k.box(0x845634, 0, h, -0.775, 3.02, 0.037, 0.042)
  for (const x of [-1.497, -0.46, 0.62, 1.493]) {
    k.pot(0x693e2b, x, 0.336, -0.762, 0.043, 0.047, 0.363, 8)
    k.pot(0x395446, x, 0.513, -0.762, 0.051, 0.051, 0.058, 8)
  }
  bonsai(k, root)
  crossing(k)
  lantern(k, 1.239, -0.432)
  well(k)
  lotus(k, 1.02, 0.209, 0.089, true)
  lotus(k, -0.37, -0.385, 0.071, true)
  lotus(k, -0.342, 0.429, 0.062, false)
  for (let i = 0; i < 18; i++) {
    const u = 0.13 + 0.96 * sin(4 * i),
      v = 0.52 * cos(i * 2.4)
    if (shore('kyoto', u, v) < 0.91)
      blade(k, i % 2 ? 0xffd1ca : 0xffeccb, u, 0.161, v, 0.014, 0.041, 1.42, i * 3.7, -0.117)
  }
}
