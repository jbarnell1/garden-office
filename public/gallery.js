import { landscape } from './gallery-panels.js'
import { hasArcades, hasSashes } from './climate.js'
import * as T from './three.js'
import { finish } from './architecture.js'

// A fitted cabinet and original relief in the solid bay of the window wall.
// Keep everything inside the existing 50 cm console footprint. Each layer
// uses one of the room's own finishes so a detailed print costs no new draw.
export function buildGallery({ region, x, z, width, loft, vaseX }, kit) {
  const { block, place, turned, ash, stone, metal, clay, paper, glass } = kit
  const palette = finish(region)
  const { shade, trim, post, swatches } = palette
  const coastal = hasSashes(region)
  const patio = hasArcades(region)
  const cedar = !coastal && !patio
  const cream = 0xfff2d8,
    brass = 0xc49658
  const cabinet = width - 0.215
  const localArt = ['kyoto', 'venice', 'cape'].includes(region)
  const panel = (mat, tint, a, y, d, w, h, thickness) => block(mat, tint, x + a, y, z + d, w, h, thickness)
  const relief = (mat, tint, a, y, d, geometry) => place(geometry, mat, tint, x + a, y, z + d)
  const disk = (mat, tint, a, y, d, r) => relief(mat, tint, a, y, d, new T.CircleGeometry(r, 32))
  const cut = (tint, points, d, mat = clay) => {
    const path = new T.Shape(points.map(([u, v]) => new T.Vector2(u, v)))
    relief(mat, tint, 0, 0, d, new T.ShapeGeometry(path))
  }
  const backdrop = palette.gallery[Number(loft)]
  panel(patio ? stone : ash, backdrop, 0, 1.27, 0.079, width - 0.04, 2.54, 0.118)
  panel(glass, palette.glass, 0, 2.742, 0.067, width - 0.01, 0.408, 0.008)
  panel(ash, cedar ? shade : post, 0, 2.54, 0.102, width - 0.01, 0.052, 0.147)
  for (const side of [-1, 1])
    panel(metal, cedar ? trim : post, (side * width) / 6, 2.738, 0.068, 0.032, 0.413, 0.079)
  panel(paper, cream, 0, 0.06, 0.38, cabinet - 0.085, 0.015, 0.012)

  // Conceal a warm strip underneath the top lip of the cabinet and keep
  // the top at exactly 519 mm for the books and the planning pencils.
  const counter = cedar ? 0xe5b482 : coastal ? post : 0xffe5c7
  panel(patio ? stone : ash, counter, 0, 0.49, 0.289, cabinet + 0.038, 0.058, 0.32)
  panel(paper, cream, 0, 0.455, 0.404, cabinet - 0.036, 0.012, 0.023)
  if (cedar) {
    panel(ash, shade, 0, 0.261, 0.244, cabinet, 0.4, 0.264)
    const n = Math.round(cabinet / 0.061)
    for (let i = 0; i < n; i++)
      panel(ash, i % 4 ? post : 0xd7935b, ((i + 0.5) / n - 0.5) * cabinet, 0.264, 0.383, 0.039, 0.383, 0.014)
    // Narrow walnut edging and a copper chevron in the clerestory.
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++)
        panel(
          ash,
          k === 1 ? shade : post,
          side * (width / 2 - 0.07 - k * 0.043),
          1.523,
          0.15,
          0.027,
          1.97,
          0.021,
        )
      relief(
        metal,
        brass,
        (side * width) / 12,
        2.732,
        0.109,
        new T.PlaneGeometry(Math.hypot(width / 6, 0.278), 0.029).rotateZ(
          -side * Math.atan2(0.278, width / 6),
        ),
      )
    }
    if (!loft && !localArt) ridges()
  } else {
    panel(patio ? stone : ash, post, 0, 0.261, 0.244, cabinet, 0.4, 0.264)
    const size = cabinet / 3
    for (let k = -1; k <= 1; k++) {
      const offset = k * size
      panel(ash, trim, offset, 0.271, 0.382, size - 0.036, 0.336, 0.028)
      panel(ash, coastal ? 0x527d98 : 0x599d9e, offset, 0.268, 0.396, size - 0.111, 0.252, 0.016)
      panel(metal, brass, offset, 0.352, 0.412, 0.145, 0.028, 0.034)
    }
    if (coastal) {
      const boards = Math.round(cabinet / 0.102)
      for (let j = 0; j <= boards; j++)
        panel(ash, 0x597e94, (j / boards - 0.5) * cabinet, 1.515, 0.139, 0.012, 1.985, 0.005)
      if (!loft && !localArt) harbour()
    } else {
      mosaic()
      if (!loft && !localArt) courtyard()
    }
  }
  if (!loft && localArt) landscape(region, cabinet, { panel, cut, disk, ash, clay, metal, paper })
  return cabinet

  function ridges() {
    const w = cabinet * 0.438
    panel(ash, shade, 0, 1.574, 0.173, 2 * w + 0.108, 1.264, 0.066)
    panel(metal, brass, 0, 1.574, 0.21, 2 * w + 0.04, 1.2, 0.016)
    panel(clay, 0xffddb4, 0, 1.574, 0.223, 2 * w, 1.158, 0.018)
    disk(paper, 0xe98144, w * 0.414, 1.78, 0.235, 0.192)
    const ridge = (tint, d, points) => cut(tint, [[-w, 1], ...points.map(([a, b]) => [a * w, b]), [w, 1]], d)
    ridge(0x889d8f, 0.239, [
      [-1, 1.47],
      [-0.31, 1.956],
      [0.12, 1.675],
      [0.29, 1.73],
      [1, 1.394],
    ])
    cut(
      cream,
      [
        [-0.61 * w, 1.737],
        [-0.31 * w, 1.956],
        [-0.049 * w, 1.777],
        [-0.247 * w, 1.818],
        [-0.315 * w, 1.75],
        [-0.39 * w, 1.814],
      ],
      0.243,
    )
    ridge(0x507d74, 0.247, [
      [-1, 1.57],
      [-0.17, 1.414],
      [1, 1.628],
    ])
    ridge(0x9cc5bd, 0.252, [
      [-1, 1.386],
      [1, 1.386],
    ])
    for (const [i, span] of [0.27, 0.13, 0.18].entries())
      panel(clay, cream, (0.38 + i * 0.15) * w, 1.345 - i * 0.051, 0.257, span * w, 0.014, 0.003)
    ridge(0x375d54, 0.261, [
      [-1, 1.327],
      [-0.35, 1.248],
      [0.22, 1.058],
      [1, 1.01],
    ])
    for (const [i, peak] of [1.71, 1.53, 1.435, 1.361].entries()) {
      const a = (-0.835 + i * 0.227) * w
      const b = 1.255 - i * 0.054
      const h = peak - b
      const fir = [[a, peak]]
      for (const sign of [-1, 1]) {
        const edge = [
          [0.085, 0.38],
          [0.043, 0.343],
          [0.136, 0.692],
          [0.076, 0.62],
          [0.17, 1],
        ].map(([q, y]) => [a + sign * q * h, peak - y * h])
        fir.push(...(sign < 0 ? edge : edge.reverse()))
      }
      cut(0x284b49, fir, 0.264 + i * 0.003)
    }
    panel(metal, shade, 0, 2.26, 0.221, 2 * w + 0.115, 0.046, 0.197)
    panel(paper, cream, 0, 2.231, 0.308, 2 * w - 0.04, 0.015, 0.02)
  }

  function harbour() {
    const cy = 1.614,
      r = Math.min(0.596, cabinet * 0.328)
    const ring = (mat, tint, radius, gauge, depth) =>
      relief(mat, tint, 0, cy, depth, new T.TorusGeometry(radius, gauge, 6, 48))
    disk(clay, 0xffdfbc, 0, cy, 0.184, r)
    disk(clay, 0xef946d, r * 0.371, cy + r * 0.326, 0.19, r * 0.258)
    const sea = (tint, altitude, d) => {
      const path = new T.Shape()
      const angle = Math.asin(altitude)
      path.absarc(0, cy, r, Math.PI - angle, Math.PI * 2 + angle, false)
      relief(clay, tint, 0, 0, d, new T.ShapeGeometry(path, 24))
    }
    sea(0x77adc1, -0.077, 0.195)
    const picture = (tint, points, d, mat) =>
      cut(
        tint,
        points.map(([a, b]) => [a * r, cy + b * r]),
        d,
        mat,
      )
    picture(
      cream,
      [
        [-0.486, -0.366],
        [-0.34, 0.293],
        [-0.114, 0.293],
        [0.036, -0.366],
      ],
      0.2,
    )
    picture(
      0xc95d45,
      [
        [-0.437, -0.138],
        [-0.395, 0.03],
        [-0.054, 0.03],
        [-0.017, -0.138],
      ],
      0.203,
    )
    picture(
      trim,
      [
        [-0.451, 0.277],
        [-0.451, 0.346],
        [0, 0.346],
        [0, 0.277],
      ],
      0.206,
    )
    picture(
      cream,
      [
        [-0.335, 0.346],
        [-0.335, 0.511],
        [-0.112, 0.511],
        [-0.112, 0.346],
      ],
      0.209,
      paper,
    )
    for (const u of [-0.335, -0.112])
      panel(metal, trim, u * r, cy + r * 0.426, 0.212, 0.023, r * 0.195, 0.004)
    picture(
      trim,
      [
        [-0.417, 0.511],
        [-0.23, 0.674],
        [-0.034, 0.511],
      ],
      0.212,
    )
    picture(
      0x405e73,
      [
        [-0.91, -0.365],
        [-0.413, -0.25],
        [0.115, -0.33],
        [0.649, -0.59],
        [-0.614, -0.62],
      ],
      0.215,
    )
    sea(0x3a7088, -0.502, 0.219)
    for (const [j, len] of [0.29, 0.152, 0.238].entries())
      panel(
        clay,
        0xffe6b6,
        (0.421 - j * 0.061) * r,
        cy - r * (0.177 + j * 0.097),
        0.222,
        len * r,
        0.012,
        0.003,
      )
    ring(ash, post, r + 0.058, 0.066, 0.195)
    ring(metal, brass, r + 0.017, 0.034, 0.243)
    ring(metal, trim, r + 0.109, 0.019, 0.225)
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      disk(metal, brass, Math.cos(a) * (r + 0.079), cy + Math.sin(a) * (r + 0.079), 0.262, 0.014)
    }
    if (vaseX === null) return
    const cx = vaseX - x
    panel(ash, shade, cx, 0.547, 0.273, 0.367, 0.054, 0.163)
    panel(metal, brass, cx, 0.791, 0.273, 0.015, 0.46, 0.015)
    cut(
      trim,
      [
        [cx - 0.218, 0.655],
        [cx - 0.152, 0.572],
        [cx + 0.131, 0.572],
        [cx + 0.225, 0.665],
      ],
      0.286,
    )
    cut(
      cream,
      [
        [cx - 0.201, 0.68],
        [cx - 0.015, 1.017],
        [cx - 0.016, 0.68],
      ],
      0.289,
    )
    cut(
      0xe07954,
      [
        [cx + 0.198, 0.684],
        [cx + 0.018, 0.963],
        [cx + 0.018, 0.684],
      ],
      0.289,
    )
  }

  function mosaic() {
    const n = Math.round(cabinet / 0.166)
    for (let i = 0; i < n; i++) {
      const u = cabinet * ((i + 0.5) / n - 0.5)
      const tint = swatches[i % 2 ? 0 : 3]
      panel(clay, cream, u, 0.629, 0.15, cabinet / n - 0.007, 0.158, 0.017)
      relief(clay, tint, u, 0.627, 0.161, new T.PlaneGeometry(0.079, 0.079).rotateZ(Math.PI / 4))
      disk(clay, 0xffbe5d, u, 0.627, 0.164, 0.017)
    }
    panel(clay, trim, 0, 0.727, 0.154, cabinet, 0.027, 0.022)
  }

  function courtyard() {
    const r = Math.min(0.756, cabinet * 0.385)
    const arch = (mat, tint, inset, d) => {
      const s = r + inset
      const path = new T.Shape()
      path.moveTo(-s, 0.812 - inset)
      path.lineTo(-s, 1.551)
      path.absarc(0, 1.551, s, Math.PI, 0, true)
      path.lineTo(s, 0.812 - inset)
      relief(mat, tint, 0, 0, d, new T.ShapeGeometry(path, 18))
    }
    arch(stone, shade, 0.066, 0.151)
    arch(clay, 0xf4ad76, 0.044, 0.156)
    arch(stone, 0xffd49d, 0, 0.161)
    disk(paper, 0xf48c48, r * 0.349, 1.785, 0.165, r * 0.338)
    const band = (tint, d, points) =>
      cut(tint, [[-r, 0.812], ...points.map(([a, b]) => [a * r, b]), [r, 0.812]], d)
    band(0xd67454, 0.167, [
      [-1, 1.476],
      [-0.29, 1.418],
      [-0.125, 1.273],
      [0.049, 1.27],
      [0.428, 1.085],
      [1, 1.258],
    ])
    band(0x60afb4, 0.171, [
      [-1, 1.219],
      [1, 1.219],
    ])
    band(0x3c7d88, 0.176, [
      [-1, 0.923],
      [-0.258, 0.999],
      [0.106, 0.993],
      [1, 1.161],
    ])
    band(0xeeab62, 0.18, [
      [-1, 1.109],
      [-0.417, 1.111],
      [0.673, 0.812],
    ])
    const a = -r * 0.292
    cut(
      0x3f615b,
      [
        [a - 0.16, 1.065],
        [a - 0.058, 1.491],
        [a, 1.762],
        [a - 0.011, 1.491],
        [a - 0.064, 1.065],
      ],
      0.184,
    )
    for (const side of [-1, 1])
      for (const j of [0, 1, 2]) {
        const dx = side * (0.351 - 0.068 * j)
        const h = -0.142 + 0.185 * j
        const leaf = new T.Shape()
        leaf.moveTo(0, 0)
        leaf.quadraticCurveTo(dx * 0.504, 0.153 + h * 0.56, dx, h)
        leaf.quadraticCurveTo(dx * 0.568, 0.016 + h * 0.44, 0, 0)
        relief(clay, j === 1 ? 0x385761 : 0x4c7668, a, 1.757, 0.187 + j * 0.003, new T.ShapeGeometry(leaf, 6))
      }
    if (vaseX === null) return
    const cx = vaseX - x
    const bowl = [
      [0, 0],
      [0.095, 0],
      [0.098, 0.024],
      [0.159, 0.065],
      [0.176, 0.108],
      [0.166, 0.118],
      [0.136, 0.073],
      [0, 0.031],
    ]
    turned(clay, trim, x + cx, 0.519, z + 0.302, bowl, 20)
    turned(
      clay,
      cream,
      x + cx,
      0.519,
      z + 0.302,
      [
        [0.17, 0.088],
        [0.175, 0.102],
      ],
      20,
    )
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI * 2) / 3
      relief(
        clay,
        i % 2 ? 0xfa8c35 : 0xffbb42,
        cx + (i === 3 ? 0 : Math.sin(a) * 0.081),
        i === 3 ? 0.708 : 0.633,
        0.3 + (i === 3 ? 0 : Math.cos(a) * 0.081),
        new T.IcosahedronGeometry(0.065, 1),
      )
    }
  }
}
