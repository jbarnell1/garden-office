import * as T from './three.js'
import { bayCentre, bayDepth, verandaOutline } from './veranda-plan.js'

// A real apron outside the slab. Keep the lip below the rug. Use the same
// material batches as the room so a curved guard doesn't cost extra draws.
export function buildVeranda({ width, depth }, palette, kit) {
  const { coastal, patio, finishSet, brass, cream } = palette
  const { place, block, turned, metal, stone, ash, glass, clay, paper } = kit
  const outline = verandaOutline(patio ? 'socal' : coastal ? 'atlantic' : 'cascadia')
  const x0 = bayCentre(width),
    z0 = depth / 2
  const frame = coastal ? 0xf6eedc : patio ? 0xf5d0a5 : 0xa57048
  const accent = coastal ? 0x456577 : patio ? 0x318d8d : 0x477064
  const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)))
  function apron(mat, tint, y, height, scale) {
    const g = new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
    g.rotateX(-Math.PI / 2).scale(scale, 1, scale)
    place(g, mat, tint, x0, y, z0)
  }
  apron(stone, finishSet.shade, -0.24, 0.066, 0.973)
  apron(metal, accent, -0.174, 0.032, 0.988)
  apron(ash, frame, -0.142, 0.121, 1)
  apron(stone, patio ? 0xc48062 : 0x957059, -0.021, 0.017, 0.998)

  // Intersect the plank ends with the same line segments as the guard.
  const left = outline.slice(0, Math.ceil(outline.length / 2))
  function half(z) {
    const i = left.findIndex((p) => p[1] >= z)
    const [a, b] = left[i - 1],
      [c, d] = left[i]
    return -(a + ((c - a) * (z - b)) / (d - b)) * 0.973
  }
  const n = patio ? 7 : 10
  for (let j = 0; j < n; j++) {
    const lo = 0.006 + (j * (bayDepth - 0.048)) / n,
      hi = lo + (bayDepth - 0.048) / n - 0.008
    const u = half(lo),
      v = half(hi)
    const panel = new T.Shape([
      new T.Vector2(-u, -lo),
      new T.Vector2(u, -lo),
      new T.Vector2(v, -hi),
      new T.Vector2(-v, -hi),
    ])
    place(
      new T.ShapeGeometry(panel).rotateX(-Math.PI / 2),
      patio ? stone : ash,
      finishSet.floor[(3 * j + 1) % finishSet.floor.length],
      x0,
      0,
      z0,
    )
  }

  // Slender rails, fluted posts and shaded glass. The taller end lights
  // bookend the view without crossing either sitter's face.
  const points = outline.map(([x, z]) => [x0 + x * 0.979, z0 + Math.max(0.037, z * 0.977)])
  // Two small window boxes follow the actual tangent of the parapet.
  // The trailing stems hang outside the deck and leave the central view open.
  function planter(side) {
    const index = patio ? 6 : 1
    const a = points[side < 0 ? index : points.length - 1 - index]
    const b = points[side < 0 ? index + 1 : points.length - 2 - index]
    const x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2
    const angle = Math.atan2((b[1] - a[1]) * side, (a[0] - b[0]) * side)
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const here = (u, v) => [x + c * u + s * v, z - s * u + c * v]
    const [px, pz] = here(0, 0.135)
    for (const off of [-0.238, 0.238]) {
      const [bx, bz] = here(off, 0.025)
      block(metal, accent, bx, 0.48, bz, 0.028, 0.336, 0.033, angle)
      const [mx, mz] = here(off, 0.143)
      block(metal, accent, mx, 0.31, mz, 0.029, 0.032, 0.254, angle)
    }
    const vessel = coastal ? 0xdbe6e1 : patio ? 0xce714c : 0xc88655
    const plank = (tint, y, w, h, d) => block(ash, tint, px, y, pz, w, h, d, angle)
    plank(vessel, 0.433, 0.84, 0.216, 0.234)
    plank(accent, 0.342, 0.86, 0.046, 0.237)
    plank(frame, 0.542, 0.902, 0.048, 0.271)
    plank(0x684530, 0.565, 0.817, 0.012, 0.219)
    const foliage = patio
      ? [0x6e927f, 0xa5b681, 0x527d6c]
      : coastal
        ? [0x637862, 0x91a778, 0x6d937c]
        : [0x6c985e, 0x456e56, 0x95ae6a]
    const blossom = coastal ? 0x90b4d5 : patio ? 0xf67e78 : 0xffc09b
    const leaves = foliage.map((green, i) => [
      green,
      [0xc76a40, 0xe8aa51, 0x9f503a][i],
      [0x63796a, 0x87a08c, 0x486357][i],
      [0x40635d, 0xaac6c8, 0x53797b][i],
    ])
    const petals = [blossom, 0xcb522e, 0xcb4c39, 0xecf3ff]
    const centers = [cream, 0xf8ca59, 0xf28a57, 0xfafcff]
    const leaf = new T.IcosahedronGeometry(1, 0)
    const bloom = new T.IcosahedronGeometry(0.04, 0)
    for (let j = 0; j < 8; j++) {
      const a = (j - 3.5) * 0.104,
        h = 0.6 + 0.04 * Math.sin(2.6 * j + side)
      for (let k = 0; k < 5; k++) {
        const t = k * 2.4 + j
        const [u, v] = here(a + 0.06 * Math.sin(t), 0.134 + 0.081 * Math.cos(t))
        const g = leaf
          .clone()
          .scale(0.059, patio ? 0.123 : 0.093, 0.049)
          .rotateX(0.78)
          .rotateY(t + angle)
        place(g, clay, leaves[(j + k) % 3], u, h, v)
      }
      if (j % 2 === 0) {
        for (let k = 0; k < 5; k++) {
          const [u, v] = here(a + 0.04 * Math.cos(k * 1.257), 0.14 + 0.05 * Math.sin(k * 1.257))
          place(bloom.clone(), clay, k === 4 ? centers : petals, u, h + 0.074 + 0.016 * (k % 3), v)
        }
      } else {
        for (let k = 0; k < 5 + (j % 4); k++) {
          const [u, v] = here(a + 0.027 * Math.sin(1.5 * k), 0.3 + 0.01 * Math.cos(k))
          const g = leaf
            .clone()
            .scale(0.045, 0.071, 0.026)
            .rotateZ((k % 2 ? 1 : -1) * 0.65)
            .rotateY(angle)
          place(g, clay, leaves[k % 3], u, 0.58 - 0.052 * k, v)
        }
      }
    }
    leaf.dispose()
    bloom.dispose()
  }
  planter(-1)
  planter(1)
  for (const [i, [x, z]] of points.entries()) {
    if (i) {
      const [a, b] = points[i - 1]
      const span = Math.hypot(x - a, z - b),
        yaw = Math.atan2(b - z, x - a)
      const beam = (mat, tint, y, h, d, extra = 0) =>
        block(mat, tint, (a + x) / 2, y, (z + b) / 2, span + extra, h, d, yaw)
      beam(ash, frame, 0.044, 0.092, 0.104, 0.025)
      beam(metal, accent, 0.115, 0.024, 0.048, 0.017)
      beam(ash, patio ? 0xbf6f4b : frame, 0.653, 0.064, 0.083, 0.027)
      beam(metal, brass, 0.609, 0.012, 0.04, 0.015)
      if (coastal) {
        const count = Math.ceil(span / 0.225)
        for (let j = 1; j < count; j++)
          block(
            ash,
            cream,
            a + ((x - a) * j) / count,
            0.349,
            b + ((z - b) * j) / count,
            0.031,
            0.56,
            0.032,
            yaw,
          )
      } else if (patio) {
        beam(metal, accent, 0.435, 0.018, 0.027, 0.009)
        beam(metal, accent, 0.254, 0.018, 0.027, 0.009)
      } else beam(glass, 0xaccfc4, 0.36, 0.488, 0.014)
    }
    if (patio && i % 3) continue
    const end = !i || i === points.length - 1
    const post = end ? 0.106 : 0.065
    block(ash, coastal ? frame : accent, x, 0.349, z, post, 0.698, post)
    block(metal, brass, x, 0.675, z, post + 0.027, 0.032, post + 0.027)
    if (end) {
      turned(
        metal,
        accent,
        x,
        0.69,
        z,
        [
          [0, 0],
          [0.1, 0],
          [0.1, 0.04],
          [0.077, 0.077],
          [0.077, 0.245],
          [0.121, 0.26],
          [0.121, 0.28],
          [0.038, 0.35],
          [0, 0.35],
        ],
        12,
      )
      turned(
        paper,
        0xffdfac,
        x,
        0.69,
        z,
        [
          [0.081, 0.081],
          [0.091, 0.236],
        ],
        12,
      )
      for (const s of [-1, 1]) block(metal, accent, x + s * 0.083, 0.85, z, 0.011, 0.171, 0.017)
    }
  }
}
