import { leafSprays } from './leaf-sprays.js'
import * as T from './three.js'
const { PI, sin, cos } = Math
// The headland shares one vertex buffer. Use the same seasonal pigments at
// every distance, reserving individual sprays for trees beside the building.
export function regionalGroves(region, season, add, vertex, index) {
  const winter = season === 'Winter'
  const maple = {
    Autumn: [0xc9532e, 0xe97442, 0xffad52],
    Spring: [0xd67e85, 0xf99f9c, 0xffc1b7, 0xffdfcf],
    Winter: [0xa7bbbb, 0xb9cbba, 0xf3ece7],
    Dormant: [0xa7bbbb, 0xb9cbba, 0xf3ece7],
  }[season] ?? [0x44643e, 0x6e9547, 0xa5ba63]
  const palette = (
    region === 'venice'
      ? winter
        ? [0x4e6868, 0x819991, 0xc3d2c5]
        : [0x204b42, 0x3d6d4c, 0x789658]
      : region === 'cape'
        ? [0x396553, 0x609481, 0x84ae8f, 0xb9ba82]
        : maple
  ).map((hex) => new T.Color(hex))
  const { leaf, bloom, rosette } = leafSprays(vertex, index, winter)
  const snow = new T.Color(0xfffcf2)
  const v = (x, y, z) => new T.Vector3(x, y, z)
  function branch(a, b, width) {
    const diff = b.clone().sub(a)
    const trunk = new T.CylinderGeometry(width * 0.42, width, diff.length(), 6)
    trunk.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0, 1, 0), diff.normalize()))
    add(trunk.translate(...a.lerp(b, 0.5).toArray()), 0x704239)
  }
  function spray(x, y, z, w, h, seed, tint, near) {
    const cypress = region === 'venice'
    const rows = 5,
      sides = 7
    const col = palette[tint]
    const bright = palette[Math.min(tint + 1, palette.length - 1)]
    if (near) {
      if (region === 'cape') {
        for (let i = 0; i < 5; i++) {
          const a = seed + i * 2.4,
            r = i ? 0.55 * w : 0
          rosette(
            x + r * cos(a),
            y - h * 0.7,
            z + r * sin(a),
            w * (i ? 0.67 : 1.05),
            i % 3 ? col : bright,
            a,
            12,
          )
        }
        return
      }
      if (cypress) {
        for (let j = 0; j < 18; j++) {
          const t = j / 18
          const r = w * (1.25 - t) * (0.8 + 0.22 * sin(j * 2.365))
          for (let i = 0; i < 9; i++) {
            const a = seed + j * 2.4 + i * 0.698
            leaf(
              x,
              y - h * 0.91 + 1.8 * h * t,
              z,
              a,
              r,
              h * (0.18 + 0.3 * sin(a) ** 2) * (1 - 0.62 * t),
              r * 0.39,
              h * 0.039,
              (i + j) % 4 ? col : bright,
              0.81 + t * 0.48,
            )
          }
        }
        return
      }
      // Twig fans leave sky between the sprays. Branches fork inside
      // each crown, with smaller blossoms carried at the outer nodes.
      const blossom = season === 'Spring'
      const fans = w < 0.45 ? 5 : 10
      for (let j = 0; j < fans; j++) {
        const a = seed + j * 2.4
        const f = (j + 0.4) / fans,
          tip = h * (1.06 - 1.55 * f + 0.16 * sin(j + seed))
        const r = w * (0.21 + 0.66 * Math.sqrt(f)) * (1 + 0.13 * cos(j * 4))
        const u = x + r * cos(a),
          b = y + tip,
          q = z + r * sin(a)
        const origin = v(x, y - 0.19 * h, z)
        const start = origin.clone().lerp(v(u, b, q), 0.39)
        leaf(x, origin.y, z, a, r, tip + 0.19 * h, 0.034 * w, 0, new T.Color(0x734239))
        for (let i = 0; i < 5; i++) {
          const turn = a + (i % 2 ? 1 : -1) * (1.46 - 0.31 * i)
          const l = w * (0.385 + 0.128 * sin(j * 1.7 + seed + i))
          const f = 0.21 + i * 0.192
          const px = start.x + (u - start.x) * f,
            pz = start.z + (q - start.z) * f,
            py = start.y + (b - start.y) * f
          leaf(
            px,
            py,
            pz,
            turn,
            l,
            h * (0.18 + 0.48 * cos(i + seed)),
            0.38 * l,
            0.26 * l,
            (i + j) % 3 ? col : bright,
            0.84 + 0.2 * f,
          )
        }
        if (blossom && j % 2 === 0) bloom(u, b, q, 0.21 * w, bright, a)
      }
      return
    }
    let start
    for (let j = 0; j <= rows; j++) {
      const f = j / rows,
        lat = PI * (f - 0.5),
        up = sin(lat)
      const r = cos(lat) * (cypress ? 1.1 - 0.52 * up : 1)
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * PI) / sides + j * 0.349 + seed
        const n = sin(i * 41.6 + seed + j * 31.6)
        const dr = w * r * (1 + 0.172 * n + 0.099 * sin(3 * a))
        const px = x + dr * cos(a),
          pz = z + dr * sin(a),
          py = y + h * (up + r * 0.127 * cos(4 * a + seed))
        const normal = v(r * cos(a), up + 0.34, r * sin(a)).normalize()
        const color =
          winter && up > 0.4
            ? snow
            : col
                .clone()
                .lerp(bright, 0.4 + 0.31 * n)
                .multiplyScalar(0.822 + 0.251 * up + 0.066 * n)
        const k = vertex(px, py, pz, color, normal)
        if (i === 0) start = k
        if (j) {
          const next = start + ((i + 1) % sides)
          index(k - sides, k, next, next, next - sides, k - sides)
        }
      }
    }
  }
  return function regionalTree({ x, y, z, h }, near = false) {
    const seed = x * 0.67 + z
    if (region === 'venice') {
      branch(v(x, y, z), v(x, y + 0.751 * h, z), 0.036 * h)
      spray(x, y + 0.617 * h, z, 0.117 * h, 0.514 * h, seed, 0, near)
    } else if (region === 'cape') {
      for (let l = 0; l < 5; l++) {
        const a = l * 2.4 + seed
        spray(
          x + 0.147 * h * cos(a),
          y + (0.124 + 0.052 * cos(a)) * h,
          z + 0.147 * h * sin(a),
          0.159 * h,
          0.134 * h,
          a,
          l % 3,
          near,
        )
      }
    } else {
      branch(v(x, y, z), v(x + 0.041 * h, y + 0.698 * h, z), 0.04 * h)
      for (let l = 0; l < 7; l++) {
        const a = l * 2.4 + seed,
          r = l === 6 ? 0 : h * (0.258 + 0.041 * sin(a))
        const u = x + r * cos(a),
          p = y + h * (0.49 + 0.056 * l + 0.052 * cos(a)),
          q = z + r * sin(a)
        if (near) branch(v(x + 0.015 * h, y + h * (0.242 + l * 0.048), z), v(u, p, q), 0.022 * h)
        spray(u, p, q, h * (0.213 + 0.033 * sin(a * 2)), h * 0.141, a, Math.floor(l / 3), near)
      }
    }
  }
}
