import { bambooRocker } from './bamboo-rocker.js'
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
  const foliage = [0x245649, 0x3e7751, 0x6e9c51, 0x51865c, 0x79a855, 0xacc85e, 0xbdd276]
  let seed = 458
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const x = -1.24,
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
    k.add(g, bark, x, 0.32, z)
  }
  branch(
    0.108,
    [0, -0.08, 0],
    [-0.048, 0.151, 0.018],
    [0.136, 0.481, 0],
    [0.084, 0.681, 0.026],
    [0.174, 0.931, -0.04],
    [0.02, 1.117, 0],
  )
  for (const a of [-1.6, 0.2, 2.3])
    branch(
      0.067,
      [0, 0.173, 0],
      [0.118 * sin(a), 0.083, 0.101 * cos(a)],
      [0.238 * sin(a), -0.02, 0.209 * cos(a)],
    )
  for (const [u, v, w, width, start] of [
    [-0.23, 0.502, 0.119, 0.336, 0.308],
    [0.508, 0.689, 0.159, 0.432, 0.456],
    [-0.19, 0.915, -0.063, 0.338, 0.656],
    [0.37, 0.976, 0.12, 0.292, 0.794],
    [0.026, 1.173, 0, 0.397, 0.958],
  ]) {
    branch(0.046, [0.122, start, 0], [u * 0.83, v - 0.117, w], [u, v, w])
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4,
        r = i === 7 ? 0.105 : 0.43 + rnd() * 0.396
      const tip = new T.Vector3(
        x + u + cos(a) * r * width,
        0.32 + v + 0.124 * (1 - r) + 0.033 * rnd(),
        z + w + sin(a) * r * 0.287,
      )
      const base = new T.Vector3(x + u, 0.32 + v - 0.012, z + w)
      const axis = tip.clone().sub(base)
      const twig = new T.CylinderGeometry(0.004, 0.014, axis.length(), 5)
      twig.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()))
      k.add(twig, bark, ...base.clone().lerp(tip, 0.5).toArray())
      for (let j = 0; j < 9; j++) {
        const heading = a + j * 2.4
        const node = base.clone().lerp(tip, 0.22 + 0.092 * j)
        const len = 0.077 + 0.09 * rnd()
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
  // Bend only the foliage. A small differential along the crown keeps
  // neighbouring pads moving together without turning the trunk.
  const breeze = geometry.attributes.position.clone()
  for (let i = 0; i < breeze.count; i++) {
    const a = breeze.getX(i),
      h = breeze.getY(i),
      d = breeze.getZ(i)
    const sway = 0.014 * h * (0.75 + 0.25 * cos(7 * a + 5 * d))
    breeze.setXYZ(i, a + sway, h + 0.009 * sin(6 * d + 7 * a), d + 0.36 * sway)
  }
  geometry.morphAttributes.position = [breeze]
  const crown = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.86 }),
  )
  crown.castShadow = crown.receiveShadow = true
  crown.name = 'Bonsai leaves'
  root.add(crown)
  return crown
}

// Normalized walking axis. Endpoints meet the two engawa landings.
export function bridgePath(t) {
  return [-0.67 - 0.16 * t, 0.213 + 0.176 * (1 - t * t), t * 0.82]
}

function crossing(k) {
  const red = vermilion
  for (let j = -10; j <= 10; j++) {
    const t = (2 * j) / 21
    const [x, y, z] = bridgePath(t)
    const pitch = Math.atan((0.352 * t) / 0.82)
    k.box(
      [0xc88951, 0xd79c61, 0xd7a16c][(j + 10) % 3],
      x,
      y - 0.021,
      z,
      0.63,
      0.042,
      0.076 / cos(pitch),
      pitch,
    )
  }
  for (const side of [-1, 1]) {
    const edge = (t, h) => {
      const [u, y, z] = bridgePath(t)
      return [u + side * 0.291, y + h, z]
    }
    for (const [level, r, c] of [
      [-0.05, 0.043, 0x8a3829],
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
        k.add(new T.SphereGeometry(1, 7, 4).scale(0.025, 0.031, 0.025), brass, u, y + 0.301, z)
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
export function kyotoGarden(k, root, craft) {
  // Cluster high, split rocks in unequal groups, leaving quiet stretches
  // of wet gravel between them. The pine stands on the largest outcrop.
  for (const [x, z, r] of [
    [-1.265, -0.446, 0.27],
    [-1.197, -0.184, 0.142],
    [-1.356, 0.276, 0.139],
    [1.239, -0.434, 0.241],
    [1.428, -0.19, 0.162],
    [1.411, 0.151, 0.177],
    [0.553, -0.68, 0.162],
    [0.328, -0.617, 0.118],
    [-0.16, 0.675, 0.107],
    [1.249, 0.455, 0.196],
    [1.048, 0.607, 0.157],
  ]) {
    stone(k, x, 0.183, z, r * 1.075, r * 0.671, r, 0x697878, x * 5)
    stone(k, x - 0.029, 0.225, z + 0.026, r * 0.87, r * 0.588, r * 0.91, 0x88a948, z)
    for (let i = 0; i < 3; i++) {
      const a = i * 2.4 + x
      stone(
        k,
        x + r * cos(a),
        0.175,
        z + 0.76 * r * sin(a),
        r * 0.481,
        r * 0.325,
        r * 0.463,
        [0x8d8176, 0x617278, 0xbeb599][i],
        a,
      )
    }
    for (let i = 0; i < 2; i++)
      clump(k, x + r * 0.62 * cos(i * 2.4), 0.247, z + 0.12 * sin(i * 2.4), r * (1.32 + 0.57 * i), 6)
  }
  for (let i = 0; i < 59; i++) {
    const a = i * 2.4
    const x = 0.026 + 1.282 * cos(a),
      z = 0.641 * sin(a)
    if (shore('kyoto', x, z) > 0.956) continue
    const r = 0.025 + 0.024 * (1 + sin(i * 5))
    stone(k, x, 0.036 + 0.036 * cos(i), z, r, r * 0.688, r * 0.78, [0x638f81, 0x688879, 0xb0ad89][i % 3], a)
  }
  // A low stepping-stone line at the tea-side edge.
  for (const [x, z, w] of [
    [0.061, 0.693, 0.15],
    [0.356, 0.623, 0.133],
    [0.648, 0.641, 0.155],
    [0.908, 0.556, 0.119],
  ])
    stone(k, x, 0.159, z, w, 0.073, w * 0.716, 0xb8b29f, x * 5)
  for (const [x, z] of [
    [-0.052, -0.709],
    [1.381, 0.381],
    [-1.352, 0.365],
    [0.296, -0.664],
  ]) {
    clump(k, x, 0.21, z, 0.326, 8)
    for (let i = 0; i < 3; i++) {
      const u = x + 0.071 * sin(2 * i),
        v = z + 0.082 * cos(i),
        h = 0.377 + 0.052 * sin(i * 1.7)
      k.pot(0x537235, u, h - 0.106, v, 0.004, 0.005, 0.212, 5)
      flower(k, u, h, v, 0.052, i % 2 ? 0xe1d5fa : 0x9b83ce)
    }
  }
  // Fine sedges and warm gravel at the exposed edges soften the cut
  // where the soil returns to the timber foundation.
  for (const [x, z, r] of [
    [1.46, 0.618, 0.127],
    [1.51, -0.255, 0.135],
    [0.711, 0.782, 0.092],
    [0.021, 0.811, 0.079],
    [-1.408, 0.602, 0.117],
  ]) {
    for (let i = 0; i < 8; i++) {
      const a = 2.4 * i
      const w = r * (0.21 + 0.014 * i)
      stone(
        k,
        x + r * cos(a),
        0.204,
        z + 0.58 * r * sin(a),
        w,
        0.69 * w,
        0.82 * w,
        [0xafaf87, 0xc3c298, 0x90846c][i % 3],
        a,
      )
    }
    for (let i = 0; i < 8; i++) {
      const a = 2.4 * i
      blade(
        k,
        [0x40745c, 0x90b750, 0x688e42][i % 3],
        x + 0.041 * cos(a),
        0.197,
        z + 0.025 * sin(a),
        0.012,
        r * (0.81 + 0.26 * sin(i)),
        0.41 + 0.13 * i,
        a,
      )
    }
  }
  const crown = bonsai(k, root)
  crossing(k)
  lantern(k, 1.239, -0.432)
  lotus(k, 1.021, 0.209, 0.089, true)
  lotus(k, -0.135, -0.385, 0.071, true)
  lotus(k, -0.276, 0.429, 0.062, false)
  const rocker = bambooRocker(k, root, craft, waterLevel)
  return (time, dusk, weather) => {
    const gust = weather?.rain || weather?.sky === 'rain' ? 1 : 0.57
    crown.morphTargetInfluences[0] = gust * (0.66 * sin(time * 1.61) + 0.34 * sin(time * 2.43))
    rocker(time)
  }
}
