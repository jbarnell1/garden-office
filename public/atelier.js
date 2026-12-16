import * as THREE from './three.js'
import { mergeGeometries } from './merge.js'
import { finish } from './architecture.js'
import { buildEnvelope } from './envelope.js'

// Fine grain stays attached to the boards and stone as the sun moves.
// Grayscale, linear-space multipliers keep material colors predictable.
function surface(wood) {
  const size = 192
  const pixels = new Uint8Array(size * size * 4)
  const sin = Math.sin
  let seed = 7
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (col * Math.PI * 2) / size,
        y = (row * Math.PI * 2) / size
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0
      const noise = (seed >>> 0) / 4294967296
      const wave = y + 0.045 * sin(2 * x + 3 * sin(y)) + 0.02 * sin(x - y)
      const color = wood
        ? 232 + 8 * sin(wave * 13) + 6 * sin(wave * 36) + 14 * noise - 28 * sin(24 * wave) ** 16
        : 235 + 4 * sin(wave * 9) + 14 * noise - (noise < 0.026 ? 56 : 0)
      const start = (row * size + col) * 4
      pixels.fill(Math.min(color, 255), start, start + 3)
      pixels[start + 3] = 255
    }
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

export function buildAtelier(
  { width = 10, depth = 7.6, glass: study = true, floor = 0 } = {},
  region = 'cascadia',
) {
  const finishSet = finish(region)
  const coastal = region === 'atlantic'
  const patio = region === 'socal'
  const cedar = !coastal && !patio
  const root = new THREE.Group()
  const loft = floor === 1
  root.userData.architecture = finishSet.name
  root.name = loft ? 'Planning loft' : 'Atelier'
  const batches = new Map()
  const material = (options = {}) =>
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      ...options,
    })
  const stone = material({ map: surface(false) })
  const ash = material({ map: surface(true), roughness: 0.62 })
  const clay = material()
  const metal = material({ metalness: 0.32, roughness: 0.42 })
  const glass = material({ transparent: true, opacity: 0.105, depthWrite: false, roughness: 0.24 })
  const paper = material({ emissive: 0xffbf76 })
  const oak = loft ? 0xb47d59 : 0xe2b488,
    blonde = loft ? 0xe7b481 : 0xf0cea5,
    bronze = loft ? 0x52736c : 0x837261,
    brass = 0xb98c53
  const cream = 0xfff3db,
    peach = 0xd99378,
    jade = 0x759788
  const inks = loft
    ? [0x945942, 0x88a5a6, 0xe1b065, 0x867f97, 0xfaf0d7, 0x4b766d, 0xc58464]
    : [0x4e6366, 0x8daaa7, 0xeac795, 0xd69679, 0xebe3cf, 0xa7aba0, 0x998799]

  // Bake static detail into one draw per surface finish.
  function place(geo, mat, color, x, y, z) {
    geo.translate(x, y, z)
    const rgb = new THREE.Color(color)
    const colors = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push(geo.index ? geo.toNonIndexed() : geo)
  }

  // The slab carries all floor finishes. Draw just two upward-facing
  // triangles per board or inlay instead of six faces per tile.
  const face = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  function block(mat, color, x, y, z, w, h, d, angle = 0) {
    const geo = h === 0 ? face.clone().scale(w, 1, d) : new THREE.BoxGeometry(w, h, d)
    if (mat.map) {
      // Planar UVs follow the long dimension of each piece.
      const { position: p, normal: n, uv } = geo.attributes
      for (let i = 0; i < p.count; i++) {
        const a = n.getX(i) ? p.getZ(i) : p.getX(i)
        const b = n.getY(i) ? p.getZ(i) : p.getY(i)
        const vertical = (n.getX(i) ? d : w) < (n.getY(i) ? d : h)
        uv.setXY(i, (vertical ? b : a) * 0.68 + x + y, (vertical ? a : b) * 1.8 + z + y)
      }
    }
    if (angle) geo.rotateY(angle)
    place(geo, mat, color, x, y, z)
  }

  function turned(mat, color, x, y, z, profile, segments = 20) {
    const points = profile.map(([r, v]) => new THREE.Vector2(r, v))
    place(new THREE.LatheGeometry(points, segments), mat, color, x, y, z)
  }

  const { X, Z, galleryEnd, gallery, half, back, left } = buildEnvelope(
    { width, depth, study, loft },
    { finishSet, cedar, coastal, patio, oak, blonde, bronze, brass, cream },
    { block, place, turned, stone, ash, clay, metal, glass },
  )

  function wire(from, to, radius, mat = metal, color = brass) {
    const start = new THREE.Vector3(...from)
    const end = new THREE.Vector3(...to)
    const center = start.clone().lerp(end, 0.5)
    const tube = new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 5, 1, true)
    tube.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize()),
    )
    place(tube, mat, color, center.x, center.y, center.z)
  }

  // Two shallow catenaries of brass-capped bulbs over the open windows.
  // Group the lights with the paper shades so they brighten together at dusk.
  for (const [start, end] of [
    [-X + 0.1, -1.18],
    [galleryEnd, X - 0.1],
  ]) {
    const bays = Math.round((end - start) / 2)
    const span = (end - start) / bays
    for (let bay = 0; bay < bays; bay++) {
      let prev
      for (let i = 0; i <= 12; i++) {
        const t = i / 12
        const x = start + (bay + t) * span
        const y = 2.925 - 1.06 * t * (1 - t)
        const z = -Z + (patio ? 0.31 : 0.249)
        if (prev) wire(prev, [x, y, z], 0.006)
        prev = [x, y, z]
        if (!(i % 2)) continue
        block(metal, brass, x, y - 0.017, z, 0.032, 0.043, 0.032)
        place(new THREE.SphereGeometry(0.039, 8, 5), paper, 0xffdda0, x, y - 0.069, z)
      }
    }
  }

  // The library is recessed into the opaque end of the side wall.
  left(ash, 0xb0825f, 1.165, 1.48, 0.07, 2.04, 2.96, 0.08)
  const bayWidth = 0.65
  for (let i = 0; i < 4; i++) {
    const u = 0.25 + i * bayWidth
    left(ash, oak, u, 1.47, 0.219, 0.04, 2.94, 0.28)
    if (i === 3) break
    left(ash, i === 1 ? oak : blonde, u + bayWidth / 2, 0.316, 0.24, bayWidth - 0.045, 0.488, 0.245)
    left(metal, brass, u + 0.325, 0.474, 0.375, 0.151, 0.015, 0.019)
  }
  const shelves = [0.57, 1.04, 1.49, 1.95, 2.43, 2.89]
  for (const h of shelves) {
    left(ash, blonde, 1.225, h, 0.236, 1.997, 0.034, 0.285)
    left(paper, cream, 1.225, h - 0.024, 0.334, 1.94, 0.013, 0.016)
  }
  for (let level = 0; level < shelves.length - 1; level++) {
    for (let bay = 0; bay < 3; bay++) {
      const base = shelves[level] + 0.017
      const u = 0.275 + bay * bayWidth
      const variation = (level * 7 + bay * 3) % 5
      if (variation === 0) {
        // Pale celadon vases in the open bays.
        turned(clay, level === 1 ? cream : jade, -X + 0.24, base, -Z + u + 0.264, [
          [0.054, 0],
          [0.093, 0.058],
          [0.096, 0.108],
          [0.087, 0.15],
          [0.044, 0.22],
          [0.038, 0.275],
          [0.026, 0.275],
          [0.025, 0.218],
        ])
      } else if (variation === 3) {
        for (let i = 0; i < 4; i++) {
          left(
            clay,
            inks[(i + level) % inks.length],
            u + 0.263 + (i % 2) * 0.017,
            base + i * 0.052 + 0.026,
            0.239,
            0.408 - 0.031 * i,
            0.051,
            0.213,
          )
        }
      } else {
        let cursor = u + 0.02
        for (let i = 0; i < 9; i++) {
          const key = (i * 11 + level + bay * 4) % 13
          const w = 0.037 + (key % 5) * 0.009
          const h = 0.229 + key * 0.012
          const end = 0.319 + (key % 3) * 0.009
          left(clay, inks[key % inks.length], cursor + w / 2, base + h / 2, end - 0.101, w, h, 0.202)
          if (key % 2) left(clay, cream, cursor + w / 2, base + h * 0.72, end + 0.001, w * 0.8, 0.026, 0.003)
          cursor += w + 0.004
        }
      }
    }
  }

  // Warm linen pinboard, brass rails, low fluted cabinet and framed prints.
  const u = X + gallery,
    cabinet = 2 * half - 0.215
  back(
    clay,
    coastal ? 0x96b4bb : patio ? 0xf4d2ae : loft ? 0x97ab9d : 0xe2d0b9,
    u,
    1.27,
    0.079,
    2 * half - 0.04,
    2.54,
    0.118,
  )
  back(glass, 0xd0f1eb, u, 2.742, 0.067, 2 * half - 0.01, 0.408, 0.008)
  back(metal, bronze, u, 2.54, 0.084, 2 * half - 0.01, 0.042, 0.094)
  for (const offset of [-half / 3, half / 3])
    back(metal, bronze, u + offset, 2.738, 0.068, 0.032, 0.413, 0.079)
  back(ash, oak, u, 0.264, 0.244, cabinet, 0.437, 0.264)
  back(ash, blonde, u, 0.5, 0.25, cabinet + 0.02, 0.038, 0.296)
  back(paper, cream, u, 0.06, 0.38, cabinet - 0.085, 0.015, 0.012)
  const flutes = Math.round(cabinet / 0.05)
  for (let i = 0; i < flutes; i++)
    back(ash, blonde, u + ((i + 0.5) / flutes - 0.5) * cabinet, 0.264, 0.383, 0.022, 0.405, 0.014)
  for (let i = 0; i < 3; i++)
    back(clay, inks[i], u + half - 0.49, 0.543 + i * 0.049, 0.262, 0.386 - 0.031 * i, 0.047, 0.22)
  const vaseX = gallery - half + 0.455
  if (loft) {
    // Pencil cup below the board's chalk rail.
    turned(clay, jade, vaseX, 0.519, -Z + 0.258, [
      [0.056, 0],
      [0.079, 0.124],
      [0.076, 0.14],
      [0.064, 0.14],
      [0.05, 0.033],
    ])
    for (let i = -2; i <= 2; i++) {
      const tip = [vaseX + i * 0.043, 0.796 + Math.cos(i * 3) * 0.044, -Z + 0.258 + Math.sin(i) * 0.043]
      wire([vaseX, 0.546, -Z + 0.258], tip, 0.013, clay, inks[i + 2])
    }
  } else {
    turned(clay, 0x9d8775, vaseX, 0.519, -Z + 0.258, [
      [0.045, 0],
      [0.082, 0.05],
      [0.088, 0.105],
      [0.04, 0.162],
      [0.032, 0.235],
      [0.023, 0.235],
      [0.02, 0.17],
    ])

    // Dried star flowers in the little stoneware bud vase.
    for (let i = 0; i < 7; i++) {
      const x = vaseX,
        z = -Z + 0.258
      const tip = [
        x + (i - 3) * 0.052,
        1.015 - Math.abs(i - 3) * 0.046 + (i % 2) * 0.046,
        z + Math.sin(i * 2.8) * 0.064,
      ]
      wire([x, 0.748, z], tip, 0.005, clay, 0x81905a)
      const bloom = new THREE.SphereGeometry(0.027, 5, 3).scale(1.12, 0.52, 0.92)
      for (let petal = 0; petal < 5; petal++) {
        const a = (petal * Math.PI * 2) / 5
        place(
          bloom.clone().rotateZ(a),
          clay,
          i % 2 ? 0xffbb45 : cream,
          tip[0] + Math.cos(a) * 0.022,
          tip[1] + Math.sin(a) * 0.022,
          tip[2],
        )
      }
      place(new THREE.SphereGeometry(0.017, 6, 4), clay, peach, tip[0], tip[1], tip[2] + 0.018)
    }
  }

  function print(x, y, w, h, sky, sun, ink) {
    back(ash, bronze, X + x, y, 0.17, w, h, 0.056)
    back(clay, cream, X + x, y, 0.199, w - 0.044, h - 0.044, 0.008)
    const plane = -Z + 0.205
    place(new THREE.PlaneGeometry(w * 0.81, h * 0.854), clay, sky, x, y, plane)
    place(new THREE.CircleGeometry(w * 0.175, 28), clay, sun, x + w * 0.115, y + h * 0.204, plane + 0.003)
    if (w > 0.5 && x <= gallery) {
      // A cut-paper view of the same coast seen through the windows.
      let layer = 0
      const cut = (tint, points) => {
        const path = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a * w, b * h)))
        place(new THREE.ShapeGeometry(path), clay, tint, x, y, plane + 0.005 + 0.002 * layer++)
      }
      const sea = (tint, edge) => cut(tint, [[-0.404, -0.426], ...edge, [0.404, -0.426]])
      if (cedar) {
        sea(0x9eaea2, [
          [-0.404, -0.07],
          [-0.13, 0.185],
          [0.042, 0.055],
          [0.126, 0.104],
          [0.404, -0.117],
        ])
        cut(cream, [
          [-0.243, 0.078],
          [-0.13, 0.185],
          [-0.007, 0.093],
          [-0.093, 0.112],
          [-0.136, 0.078],
          [-0.164, 0.105],
        ])
        sea(0x789897, [
          [-0.404, -0.117],
          [0.404, -0.117],
        ])
        sea(0x547169, [
          [-0.404, -0.066],
          [0.404, -0.357],
        ])
        for (let i = 0; i < 3; i++) {
          const p = 0.075 + i * 0.096
          cut(0x38554b, [
            [p - 0.094, -0.338],
            [p, 0.052 - i * 0.046],
            [p + 0.094, -0.338],
          ])
        }
      } else if (coastal) {
        sea(0x638da2, [
          [-0.404, -0.074],
          [0.404, -0.074],
        ])
        cut(cream, [
          [-0.249, -0.259],
          [-0.188, 0.11],
          [-0.076, 0.11],
          [-0.02, -0.259],
        ])
        cut(0xbd5949, [
          [-0.22, -0.093],
          [-0.209, -0.022],
          [-0.056, -0.022],
          [-0.045, -0.093],
        ])
        cut(ink, [
          [-0.24, 0.106],
          [-0.132, 0.204],
          [-0.024, 0.106],
        ])
        sea(0x405e73, [
          [-0.404, -0.204],
          [-0.175, -0.17],
          [0.404, -0.347],
        ])
      } else {
        sea(0xcf7757, [
          [-0.404, -0.061],
          [-0.175, -0.061],
          [-0.175, -0.187],
          [0.404, -0.187],
        ])
        sea(0xe9a261, [
          [-0.404, -0.318],
          [0.404, -0.209],
        ])
        cut(ink, [
          [0.024, -0.267],
          [0.054, 0.025],
          [0.104, -0.267],
        ])
        for (const side of [-1, 1]) {
          for (const m of [0, 0.11])
            cut(ink, [
              [0.055, -0.011],
              [0.055 + side * 0.105, 0.025 + m],
              [0.055 + side * 0.241, -0.119 + 1.47 * m],
              [0.055 + side * 0.116, -0.047 + m],
            ])
        }
      }
      return
    }
    // A printed olive sprig. Its tapered leaves share the same silhouette
    // across all three prints, like a small series from one printmaker.
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1
      const stem = x + (i / 6 - 0.5) * w * 0.19
      const v = y - h * 0.391 + i * h * 0.086
      const length = w * (i === 6 ? 0.153 : 0.237)
      const leaf = new THREE.Shape()
      leaf.moveTo(0, 0)
      leaf.quadraticCurveTo(length * 0.24, length * 0.93, length, length * 0.83)
      leaf.quadraticCurveTo(length * 0.65, length * 0.08, 0, 0)
      const shape = new THREE.ShapeGeometry(leaf, 6)
      if (side < 0) {
        shape.scale(-1, 1, 1)
        shape.index.array.reverse()
      }
      place(shape, clay, ink, stem, v, plane + 0.009)
    }
    const stem = new THREE.PlaneGeometry(w * 0.012, h * 0.64).rotateZ(-Math.atan((0.19 * w) / (0.516 * h)))
    place(stem, clay, ink, x + w * 0.021, y - h * 0.082, plane + 0.006)
  }
  function planningBoard() {
    const w = cabinet - 0.085,
      h = 1.395,
      mid = 1.635
    back(ash, oak, u, mid, 0.168, w + 0.062, h + 0.062, 0.054)
    back(stone, 0xcaa789, u, mid, 0.193, w, h, 0.019)
    back(ash, blonde, u, mid - h / 2 - 0.025, 0.226, w + 0.061, 0.052, 0.162)
    for (let i = 0; i < 3; i++) {
      back(clay, inks[i], u + 0.21 + i * 0.026, mid - h / 2 + 0.014, 0.222 + i * 0.029, 0.181, 0.021, 0.022)
    }
    // Each sheet has its own coordinate space, a slight tilt and a fastening.
    // All sketches are original cut-paper geometry so they stay crisp at zoom.
    function sheet(cx, cy, width, height, tilt, color, draw, pinned = true) {
      const sw = width * w,
        sh = height * h
      const angle = new THREE.Matrix4().makeRotationZ(tilt)
      const x = gallery + cx * w,
        y = mid + cy * h,
        z = -Z + 0.216
      function item(geometry, tint, a, b, layer = 0, rotation = 0) {
        geometry
          .rotateZ(rotation)
          .translate(a * sw, b * sh, 0)
          .applyMatrix4(angle)
        place(geometry, clay, tint, x, y, z + layer * 0.003)
      }
      const rect = (a, b, sx, sy, tint, layer = 1, rot = 0) =>
        item(new THREE.PlaneGeometry(sw * sx, sh * sy), tint, a, b, layer, rot)
      const disc = (a, b, r, tint, layer = 1) =>
        item(new THREE.CircleGeometry(Math.min(sw, sh) * r, 16), tint, a, b, layer)
      rect(0.01, -0.014, 1.01, 1.01, 0x98755e, -2)
      rect(0, 0, 1, 1, color, 0)
      draw(rect, disc)
      if (pinned) {
        const px = x - Math.sin(tilt) * sh * 0.436,
          py = y + Math.cos(tilt) * sh * 0.436
        place(new THREE.SphereGeometry(0.024, 8, 6), metal, brass, px, py, z + 0.023)
      } else {
        rect(0, 0.489, 0.36, 0.121, 0xf6d99d, 5, -0.104)
      }
    }
    const ink = 0x536d67
    // A landscape reference, a gridded courtyard plan and fabric samples.
    sheet(
      -0.276,
      0.19,
      0.35,
      0.488,
      0.065,
      0xfff9e9,
      (rect, disc) => {
        rect(0, 0.03, 0.88, 0.812, 0xbdd5d6)
        disc(0.128, 0.22, 0.145, 0xffb678, 2)
        for (let i = 0; i < 28; i++) {
          const x = (i + 0.5) / 28
          const a = 0.32 + 0.19 * Math.sin(4.85 * x)
          const b = 0.16 - 0.13 * Math.sin(4.85 * x)
          rect((x - 0.5) * 0.88, -0.375 + a / 2, 0.032, a, 0x8ba891, 3)
          rect((x - 0.5) * 0.88, -0.375 + b / 2, 0.032, b, ink, 4)
        }
      },
      false,
    )
    sheet(0.092, 0.178, 0.315, 0.47, -0.027, 0x618492, (rect, disc) => {
      for (let i = -4; i <= 4; i++) {
        rect(i * 0.1, 0, 0.006, 0.9, 0x8caeb6)
        rect(0, i * 0.1, 0.9, 0.006, 0x8caeb6)
      }
      for (const side of [-1, 1]) {
        rect(side * 0.336, 0, 0.019, 0.668, cream, 2)
        rect(0, side * 0.326, 0.673, 0.018, cream, 2)
      }
      rect(-0.105, 0.174, 0.449, 0.016, cream, 2)
      rect(0.126, 0.067, 0.021, 0.525, cream, 2)
      rect(0.244, -0.124, 0.204, 0.02, cream, 2)
      disc(-0.121, -0.055, 0.107, cream, 2)
      disc(-0.121, -0.055, 0.092, 0x73959a, 3)
    })
    sheet(0.366, 0.205, 0.161, 0.393, -0.08, cream, (rect) => {
      for (const [i, color] of [peach, 0xefc474, jade, 0x566877].entries())
        rect(0, 0.3 - 0.2 * i, 0.82, 0.186, color)
    })
    const notes = [0xf4d4cf, 0xffe39e, 0xc2dbc7, 0xd7cce6]
    for (let i = 0; i < notes.length; i++) {
      sheet(
        -0.34 + i * 0.22,
        -0.235 + 0.033 * Math.sin(i * 3.8),
        0.178,
        0.248,
        (i - 1.5) * 0.07,
        notes[i],
        (rect) => {
          for (let j = 0; j < 3; j++) {
            const line = 0.54 + Math.sin(j * 1.8 + i) * 0.165
            rect(-0.36 + line / 2, 0.14 - j * 0.156, line, 0.032, ink, 1, 0.04)
          }
        },
        i % 2 === 0,
      )
    }
    // Brass task light spanning the board.
    for (const offset of [-0.35, 0.35]) back(metal, brass, u + w * offset, 2.421, 0.225, 0.022, 0.028, 0.179)
    back(metal, brass, u, 2.42, 0.317, w * 0.873, 0.05, 0.075)
    back(paper, cream, u, 2.388, 0.317, w * 0.846, 0.018, 0.057)
  }
  if (loft) {
    planningBoard()
  } else if (half < 0.79) {
    print(gallery, 1.58, 0.77, 1.02, 0xf4d9bb, peach, 0x637565)
  } else if (half < 1) {
    print(gallery - 0.31, 1.58, 0.55, 0.8, 0xf4d9bb, peach, 0x637565)
    print(gallery + 0.31, 1.58, 0.55, 0.8, 0xd8e2d3, 0xf8f1df, 0x768e81)
  } else {
    print(gallery - 0.53, 1.58, 0.68, 0.94, 0xf4d9bb, peach, 0x637565)
    print(gallery + 0.101, 1.58, 0.43, 0.66, 0xd8e2d3, 0xf8f1df, 0x768e81)
    print(gallery + 0.636, 1.58, 0.43, 0.66, 0xe6d5c9, 0xe3b17c, 0x78676d)
  }

  // Suspended paper lanterns with bronze collars and bamboo rings.
  function lantern(x, y, r) {
    const z = -Z + (patio ? 0.307 : 0.232)
    const cord = 2.964 - y
    block(metal, bronze, x, y + cord / 2, z, 0.012, cord, 0.012)
    if (!cedar) {
      const glaze = patio ? finishSet.shade : finishSet.trim
      const cap = [
        [1.134, -0.042],
        [1.114, 0.086],
        [0.713, 0.334],
        [0.489, 0.579],
        [0.276, 0.652],
        [0, 0.685],
      ]
      turned(
        clay,
        glaze,
        x,
        y,
        z,
        cap.map(([a, b]) => [a * r, b * r]),
        24,
      )
      turned(metal, brass, x, y, z, [
        [r * 0.191, r * 0.645],
        [r * 0.191, r * 0.809],
        [0, r * 0.809],
      ])
      place(new THREE.SphereGeometry(r * 0.558, 16, 10), paper, cream, x, y - r * 0.139, z)
      return
    }
    const profile = []
    for (let i = 0; i <= 16; i++) {
      const angle = (i / 16 - 0.5) * 2.67
      const radius = Math.cos(angle) * r
      const v = Math.sin(angle) * r * 0.91
      profile.push([radius, v])
      if (!(i % 2))
        turned(ash, oak, x, y + v, z, [
          [radius + 0.002, -0.002],
          [radius + 0.002, 0.002],
        ])
    }
    turned(paper, cream, x, y, z, profile, 28)
    turned(metal, brass, x, y, z, [
      [0.029, r * 0.84],
      [0.029, r * 1.05],
      [0, r * 1.05],
    ])
  }
  lantern(-X + 0.77, 2.041, 0.155)
  lantern(-X + 1.137, 2.297, 0.126)

  for (const [mat, geometries] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), mat)
    mesh.castShadow = mat !== glass && mat !== paper
    mesh.receiveShadow = mat !== glass
    root.add(mesh)
  }
  batches.clear()
  function lighting(t) {
    paper.emissiveIntensity = 0.025 + THREE.MathUtils.clamp(t, 0, 1) * 1.85
  }
  lighting(0)
  return { root, lighting, region }
}
