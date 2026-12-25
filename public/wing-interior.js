import * as T from './three.js'
import { tuft } from './greenery.js'

// One cutaway kit, including the arched conservatory bridge at HQ. Parts are
// baked into the existing room buffers. No extra textures or per-frame work.
export function buildWing({ form, width, depth, passage }, palette, kit) {
  const { block, place, turned, wire, glass, metal, ash, clay, stone, paper } = kit
  const { trim, rail, highlight, shade, post, floor, swatches } = palette
  const brass = 0xc88b48,
    linen = 0xffefcc
  const d = depth / 2
  if (form === 'cottage') {
    // A pair of exposed, pegged cruck frames over the reading window.
    // The rafters stay behind the actors and leave the central view open.
    for (const z of [-d + 0.15, -d + 1.08]) {
      for (const s of [-1, 1]) {
        const a = -width / 2 + 1.93
        const rafter = new T.BoxGeometry(2.05, 0.153, 0.118).rotateZ(-s * 0.34)
        place(rafter, ash, post, a + s * 0.9, 3.42, z)
        wire([a + s * 1.29, 3.12, z], [a + s * 0.64, 3.51, z], 0.043, ash, highlight)
        block(metal, trim, a + s * 1.76, 3.11, z, 0.143, 0.212, 0.145)
      }
    }
    for (const t of [-1, 0, 1])
      block(ash, trim, -width / 2 + 1.93 + 1.78 * t, t ? 3.1 : 3.71, -d + 0.63, 0.12, 0.12, 1.5)
    return
  }
  if (!passage) return
  const { bridges, wing, court } = passage
  const slab = ({ x, z, width: w, depth: h }) => {
    block(stone, shade, x, -0.162, z, w, 0.12, h)
    block(ash, post, x, -0.079, z, w, 0.103, h)
    block(metal, trim, x, -0.017, z, w, 0.023, h)
  }
  for (const bridge of bridges) {
    slab(bridge)
    const { x, z, width: w, depth: h } = bridge
    const step = w / 13
    for (let j = -6; j <= 6; j++) block(ash, floor[(j + 6) % 3], x + j * step, 0, z, step - 0.008, 0, h)
    for (const sign of [-1, 1]) {
      const v = z + sign * (h / 2 - 0.035)
      block(ash, trim, x, 0.062, v, w, 0.124, 0.066)
      block(metal, brass, x, 0.86, v, w, 0.045, 0.052)
      block(glass, linen, x, 0.49, v, w, 0.708, 0.026)
      const shoulder = w / 2 - 0.048
      for (const s of [-1, 1]) {
        const t = x + s * shoulder
        block(ash, rail, t, 0.52, v, 0.086, 1.04, 0.086)
        block(metal, brass, t, 0.965, v, 0.111, 0.038, 0.111)
        block(paper, linen, t, 1.072, v, 0.084, 0.114, 0.084)
        block(ash, rail, t, 1.14, v, 0.136, 0.037, 0.136)
      }
      for (let j = -3; j <= 3; j++) block(metal, trim, x + (j * w) / 8, 0.49, v, 0.019, 0.732, 0.019)
      if (wing) continue
      // The hanging rods follow the curve of a light brass suspension
      // cable. The cutaway exposes the sky above the bridge.
      const arc = (t) => [x + t * shoulder, 1.35 + 1.17 * t * t, v]
      for (const s of [-1, 1]) {
        const t = x + s * shoulder
        block(metal, trim, t, 1.35, v, 0.071, 2.7, 0.071)
        block(metal, brass, t, 2.66, v, 0.129, 0.103, 0.129)
        place(new T.SphereGeometry(0.082, 12, 8), metal, brass, t, 2.796, v)
        if (sign < 0) {
          const arch = new T.TorusGeometry(h / 2 - 0.035, 0.037, 6, 28, Math.PI).rotateY(Math.PI / 2)
          place(arch, metal, trim, t, 2.32, z)
        }
      }
      for (let k = -10; k < 10; k++) {
        wire(arc(k / 10), arc((k + 1) / 10), 0.024, metal, brass)
        if (k % 2 === 0) wire(arc(k / 10), [x + (shoulder * k) / 10, 0.86, v], 0.011, metal, brass)
      }
    }
  }
  if (!wing) return
  slab(wing)
  const { x, width: w } = wing
  // Heart-shaped leaves taper away from a vein. Change the canopies
  // with the season, just like the planters on the main slab.
  const shape = new T.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(-0.76, 0.12, -0.29, 0.68, 0, 1)
  shape.bezierCurveTo(0.29, 0.68, 0.76, 0.12, 0, 0)
  const leaf = new T.ShapeGeometry(shape, 3)
  function sprig(a, y, z, angle, n) {
    const size = 0.14 + 0.047 * Math.sin(n * 3.41)
    const tint = [n % 3 ? 0x6b915a : 0x99b16f, n % 3 ? 0xbb7744 : 0xd89453, 0x708676, 0xb8ceba]
    const part = leaf
      .clone()
      .scale(size, size, size)
      .rotateX(0.75 + 0.6 * Math.cos(n))
    place(part.rotateZ(angle).rotateY(n * 0.37), clay, tint, a, y, z)
    if (n % 4 === 0)
      place(
        tuft(7).scale(0.05, 0.04, 0.05).rotateY(n),
        clay,
        [swatches[0], 0xf7c45c, 0xe3dbc2, 0xeef7ff],
        a,
        y + 0.096,
        z,
      )
  }
  const rows = Math.round(wing.depth / 0.28)
  for (let i = 0; i < rows; i++) {
    const cut = 1.3 + 0.73 * (i % 3)
    const v = wing.z + wing.depth * ((i + 0.5) / rows - 0.5)
    block(ash, floor[i % floor.length], x - w / 2 + cut / 2, 0, v, cut - 0.006, 0, wing.depth / rows - 0.006)
    block(
      ash,
      floor[(i + 2) % floor.length],
      x + cut / 2,
      0,
      v,
      w - cut - 0.006,
      0,
      wing.depth / rows - 0.006,
    )
  }
  // The pavilion rises into a clerestory. The southern edge stays low
  // enough to see the hands and faces at the window desk.
  const back = -d + 0.073
  block(glass, linen, x, 1.48, back, w, 2.96, 0.044)
  for (const y of [0.18, 2.43, 2.98]) block(ash, post, x, y, back, w, 0.127, 0.147)
  for (let i = -2; i <= 2; i++) {
    const a = x + ((w - 0.12) * i) / 4
    block(ash, post, a, 1.55, back, 0.103, 3.1, 0.118)
    block(metal, trim, a, 0.25, back, 0.134, 0.5, 0.137)
    block(ash, highlight, a, 2.86, back + 0.25, 0.066, 0.108, 0.72)
    wire([a, 2.5, back], [a, 2.8, back + 0.38], 0.034, ash, trim)
  }
  block(ash, trim, x, 3.13, back + 0.2, w + 0.32, 0.11, 0.81)
  block(ash, highlight, x, 3.194, back + 0.2, w + 0.38, 0.031, 0.86)
  for (let i = -3; i <= 3; i++) {
    const slat = new T.BoxGeometry(w + 0.05, 0.093, 0.128).rotateX(-0.18)
    place(slat, ash, post, x, 3.14 + i * 0.065, back + 1.6 + i * 0.32)
  }
  for (const s of [-1, 1]) {
    const a = x + s * (w / 2 - 0.06)
    block(ash, trim, a, 1.68, back + 2.66, 0.118, 3.36, 0.118)
    place(new T.BoxGeometry(0.122, 0.16, 3.01).rotateX(-0.2), ash, trim, a, 3.06, back + 1.34)
    block(metal, brass, a, 3.392, back + 2.66, 0.142, 0.071, 0.142)
    for (let i = 0; i < 12; i++) {
      const q = back + 0.28 + i * 0.22
      for (let j = 0; j < 3; j++)
        sprig(a + 0.05 * Math.sin(i + j), 2.96 + i * 0.044, q + j * 0.055, 1 + j * 0.71, 3 * i + j)
    }
    const v = back + 2.71
    for (let k = 0; k < 3; k++) {
      const t = a + 0.099 * (k - 1),
        top = 3.33 - 0.063 * k
      for (let n = 0; n <= 6 - k; n++) {
        const start = [t + 0.07 * Math.sin(n + k), top - 0.144 * n, v]
        const end = [t + 0.07 * Math.sin(n + k + 1), top - 0.144 * (n + 1), v]
        wire(start, end, 0.011, clay, rail)
        sprig(...end, n % 2 ? 2.4 : -2.4, n + k + 1)
      }
    }
    const u = x + s * w * 0.272
    wire([u, 3.09, back + 1.28], [u, 2.45, back + 1.28], 0.012, metal, rail)
    turned(clay, swatches[s === 1 ? 0 : 2], u, 2.28, back + 1.28, [
      [0.245, 0],
      [0.209, 0.05],
      [0.093, 0.137],
      [0.054, 0.184],
      [0, 0.184],
    ])
    place(new T.SphereGeometry(0.095, 12, 8), paper, linen, u, 2.29, back + 1.28)
  }
  for (let i = -1; i <= 1; i++) block(ash, trim, x, 0.018 + i * 0.016, wing.front - 0.067, w, 0.016, 0.085)
  // A mounted trough is outside the slab. Keep the flush copper wayfinding
  // band and a small sunburst on the walkable side of the lift landing.
  const sill = wing.front + 0.097
  block(ash, post, x, 0.124, sill, w - 0.17, 0.244, 0.232)
  block(metal, trim, x, 0.222, sill, w - 0.14, 0.036, 0.251)
  block(clay, shade, x, 0.245, sill, w - 0.23, 0.011, 0.193)
  for (let i = 0; i < 33; i++) {
    const a = x + ((i - 16) * (w - 0.43)) / 32
    for (let k = -1; k <= 1; k++) sprig(a, 0.24, sill + 0.046 * k, k * 0.8, i * 3 + k)
    if (i % 4 === 1) sprig(a, 0.23, sill + 0.144, 2.8, i + 3)
  }
  const inner = x - w / 2 - 0.091
  const count = Math.max(1, Math.round((wing.front - 1.36) / 1.6))
  const run = (wing.front - 1.36) / count
  for (let i = 0; i < count; i++) {
    const z = 1.36 + run * (i + 0.5)
    block(ash, post, inner, 0.137, z, 0.225, 0.29, run - 0.044)
    block(metal, trim, inner, 0.252, z, 0.25, 0.036, run - 0.029)
    block(clay, shade, inner, 0.282, z, 0.202, 0.011, run - 0.071)
    for (let j = 0; j < 14; j++) {
      const v = z + run * ((j + 0.5) / 14 - 0.5)
      sprig(inner, 0.27, v, 1.3 * Math.cos(j * 1.8), j + i)
      sprig(inner - 0.08, 0.263, v, 1.54, j + i + 21)
      if (j % 4 === 0) sprig(inner - 0.119, 0.197, v, 2.23, j + 1)
    }
  }
  for (const s of [-1, 1]) {
    const a = x + s * (w / 2 - 0.09)
    turned(clay, trim, a, 0, sill, [
      [0.16, 0],
      [0.16, 0.22],
      [0.19, 0.23],
      [0.19, 0.29],
      [0.15, 0.3],
      [0, 0.3],
    ])
    for (let j = 0; j < 12; j++) sprig(a, 0.296, sill, Math.sin(j) * 1.16, j * 3)
  }
  for (const edge of [-1, 1]) {
    block(ash, trim, x, 0.002, bridges[0].z + edge * 0.76, w, 0, 0.024)
    block(metal, brass, x, 0.003, bridges[0].z + edge * 0.71, w, 0, 0.013)
  }
  const hub = bridges[0].z
  for (const r of [0.39, 0.45])
    place(new T.RingGeometry(r, r + 0.016, 36).rotateX(-Math.PI / 2), metal, brass, x, 0.003, hub)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    block(
      ash,
      i % 2 ? trim : post,
      x + 0.269 * Math.sin(a),
      0.003,
      hub + 0.269 * Math.cos(a),
      0.047,
      0,
      i % 2 ? 0.112 : 0.19,
      a,
    )
  }
  place(new T.CircleGeometry(0.109, 24).rotateX(-Math.PI / 2), metal, brass, x, 0.003, hub)
  // Rain garden below the bridges. Float a few waterlily leaves on the
  // mineral basin and tie its bronze screens into the gallery posts.
  const { x: u, z: v, w: a, d: b } = court
  block(stone, shade, u, -0.218, v, 2 * a, 0.14, 2 * b)
  block(clay, 0x649693, u, -0.146, v, 2 * a, 0, 2 * b)
  for (const side of [-1, 1]) {
    const t = u + side * (a - 0.055)
    block(clay, post, t, 0.012, v, 0.104, 0.186, 2 * b)
    block(glass, linen, t, 0.49, v, 0.034, 0.8, 2 * b)
    block(metal, brass, t, 0.872, v, 0.064, 0.043, 2 * b)
    for (let k = -1; k <= 1; k++) block(metal, trim, t, 0.46, v + k * b, 0.037, 0.84, 0.037)
  }
  for (let i = 0; i < 17; i++) {
    const angle = i * 2.4,
      radius = 0.27 + 0.53 * Math.sqrt(i / 17)
    const px = u + radius * a * Math.sin(angle),
      pz = v + radius * b * Math.cos(angle)
    const r = 0.107 + 0.048 * Math.cos(i)
    const pad = new T.CircleGeometry(r, 20, angle, 5.89).rotateX(-Math.PI / 2)
    place(pad, clay, i % 3 ? 0x92b579 : 0x4e8471, px, -0.138 + i * 0.002, pz)
    if (i % 4 === 0) {
      for (let j = 0; j < 7; j++) {
        const petal = new T.SphereGeometry(1, 6, 4)
          .scale(0.023, 0.045, 0.023)
          .rotateX(0.83)
          .translate(0, 0.016, 0.041)
          .rotateY(j * 0.898)
        place(petal, clay, i % 3 ? 0xfeb3ab : linen, px, -0.073, pz)
      }
      place(new T.SphereGeometry(0.026, 7, 4), clay, 0xffc45a, px, -0.035, pz)
    }
  }
}
