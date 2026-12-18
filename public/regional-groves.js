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
    const rows = near ? (cypress ? 16 : 6) : 5,
      sides = near ? 11 : 7
    const col = palette[tint]
    const bright = palette[Math.min(tint + 1, palette.length - 1)]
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
    if (!near) return
    // Spiral around the silhouette. The raised centre of each paired blade
    // catches the sun while the underside stays in the shade of the canopy.
    const blossom = region === 'kyoto' && season === 'Spring'
    const count = cypress ? 88 : blossom ? 36 : 43
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + seed,
        up = 1 - (1.69 * i) / count
      const r = Math.sqrt(1 - up * up) * (cypress ? 1.1 - 0.52 * up : 1)
      const normal = v(cos(a) * r, up + 0.51, sin(a) * r).normalize()
      const center = v(x + 0.774 * w * r * cos(a), y + h * up * 0.842, z + 0.774 * w * r * sin(a))
      const length = w * ((blossom ? 0.421 : 0.481) + 0.112 * cos(7 * i + seed))
      const side = v(-sin(a), 0, cos(a))
      const dir = v(
        cos(a),
        cypress ? 2.07 : region === 'cape' ? 0.925 : up + 0.152 + 0.37 * sin(i),
        sin(a),
      ).multiplyScalar(length)
      const base = winter && up > 0.5 ? snow : i % 3 ? bright : col
      const point = (d, t, l, shade) => {
        const p = center
          .clone()
          .addScaledVector(dir, d)
          .addScaledVector(side, t * length)
        return vertex(p.x, p.y + length * l, p.z, base.clone().multiplyScalar(shade), normal)
      }
      const b = point(0, 0, 0, 0.51),
        m = point(0.62, 0, 0.203, 0.841)
      if (blossom) {
        // A rounded petal with a nick at the tip.
        const notch = point(0.901, 0, 0.061, 1.04)
        for (const s of [-1, 1]) {
          const flank = point(0.537, 0.36 * s, 0.127, 0.84)
          const edge = point(0.846, 0.351 * s, 0.088, 0.93)
          const tip = point(1, 0.153 * s, 0.072, 1.07)
          index(b, m, flank, flank, m, edge, edge, m, tip, tip, m, notch)
        }
        continue
      }
      for (const s of [-1, 1]) {
        const edge = point(0.68, 0.334 * s, 0.094, 0.791)
        const tip = point(1, 0.204 * s, 0, 1.14)
        index(b, m, edge, edge, m, tip)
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
