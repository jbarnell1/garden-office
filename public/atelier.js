import * as THREE from './three.js'
import { mergeGeometries } from './merge.js'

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

export function buildAtelier({ width = 10, depth = 7.6, glass: study = true } = {}) {
  const root = new THREE.Group()
  root.name = 'Atelier'
  const X = width / 2,
    Z = depth / 2
  // On a compact floor the review room shares the gallery's last post.
  const galleryEnd = study ? Math.min(1.18, X - 4.08) : 1.18
  const gallery = (galleryEnd - 1.18) / 2,
    half = (galleryEnd + 1.18) / 2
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
  const oak = 0xe2b488,
    blonde = 0xf0cea5,
    bronze = 0x837261,
    brass = 0xb98c53
  const cream = 0xfff3db,
    peach = 0xd99378,
    jade = 0x759788
  const inks = [0x4e6366, 0x8daaa7, 0xeac795, 0xd69679, 0xebe3cf, 0xa7aba0, 0x998799]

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

  function block(mat, color, x, y, z, w, h, d, angle = 0) {
    const geo = new THREE.BoxGeometry(w, h, d)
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

  // Cutaway slab. Thin, recessed joints and a shadow line along the edge.
  block(stone, 0xe3c8ae, 0, -0.212, 0, width - 0.12, 0.062, depth - 0.12)
  block(ash, 0xbe9972, 0, -0.176, 0, width - 0.054, 0.02, depth - 0.054)
  block(stone, 0xf2ddca, 0, -0.097, 0, width, 0.14, depth)
  const columns = Math.round(width / 1.44),
    rows = Math.round(depth / 0.94)
  const a = width / columns,
    b = depth / rows
  const shades = [0xf6e8db, 0xf4e6d6, 0xf6e8d9, 0xf7ecde, 0xf4e5d9]
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      block(
        stone,
        shades[(i * 3 + j * 2 + i * j) % shades.length],
        -X + (i + 0.5) * a,
        -0.014,
        -Z + (j + 0.5) * b,
        a - 0.005,
        0.028,
        b - 0.005,
      )
    }
  }

  // Both facades share a kit. Distances along the wall start at the far corner.
  function facade(back) {
    const span = back ? width : depth
    const box = (mat, color, u, y, inset, length, height, thickness, turn = 0) =>
      back
        ? block(mat, color, -X + u, y, -Z + inset, length, height, thickness, turn)
        : block(mat, color, -X + inset, y, -Z + u, thickness, height, length, -turn)
    const start = back ? 0.1 : 2.22
    const end = span - 0.1
    const center = span / 2
    const openings = back
      ? [
          [start, center - 1.18],
          [center + galleryEnd, end],
        ]
      : [[start, end]]
    const extension = back ? 0 : 0.26
    const mid = (span + extension) / 2
    box(stone, 0xf0dfcd, mid, 3.095, 0.13, span - extension, 0.21, 0.26)
    box(ash, blonde, mid, 3.04, 0.259, span - extension, 0.095, 0.022)
    box(ash, oak, mid, 2.966, 0.136, span - extension, 0.05, 0.194)
    box(metal, bronze, center, 0.05, 0.067, span, 0.1, 0.119)
    box(ash, oak, center, 0.086, 0.148, span, 0.118, 0.045)
    box(ash, blonde, center, 0.15, 0.105, span, 0.016, 0.18)
    for (const [lo, hi] of openings) {
      const length = hi - lo
      const middle = (hi + lo) / 2
      const bays = Math.round(length / 2.0)
      const panes = bays * 2
      box(glass, 0xc2e7e4, middle, 1.55, 0.065, length, 2.78, 0.006)
      for (const h of [0.177, 2.4, 2.91]) box(metal, bronze, middle, h, 0.075, length, 0.036, 0.077)
      for (let i = 0; i <= panes; i++) {
        const u = lo + (length * i) / panes
        if (i % 2) {
          box(metal, bronze, u, 1.54, 0.071, 0.034, 2.76, 0.065)
          continue
        }
        const atEnd = i === panes || i === 0
        const size = atEnd ? 0.178 : 0.127
        box(ash, atEnd ? oak : blonde, u, 1.49, 0.115, size, 2.98, 0.216)
        box(metal, brass, u, 0.063, 0.115, size + 0.008, 0.126, 0.225)
        box(ash, blonde, u, 3.035, 0.268, size + 0.016, 0.23, 0.044)
      }
    }
    // Sun screens at the two exposed corners. Leave the central glazing clear.
    const fins = back ? 7 : 8
    const pitch = 0.155
    for (let i = 0; i < fins; i++)
      box(ash, i % 2 ? oak : blonde, end - 0.19 - i * pitch, 1.55, 0.261, 0.043, 2.78, 0.16, 0.22)
    for (const height of [0.27, 1.24, 2.8])
      box(ash, oak, end - 0.12 - (fins * pitch) / 2, height, 0.166, fins * pitch, 0.04, 0.048)
    return box
  }
  const back = facade(true)
  const left = facade(false)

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
  back(clay, 0xe2d0b9, u, 1.27, 0.079, 2 * half - 0.04, 2.54, 0.118)
  back(glass, 0xd0f1eb, u, 2.742, 0.067, 2 * half - 0.01, 0.408, 0.008)
  back(metal, bronze, u, 2.54, 0.084, 2 * half - 0.01, 0.042, 0.094)
  for (const offset of [-half / 3, half / 3])
    back(metal, bronze, u + offset, 2.738, 0.068, 0.032, 0.413, 0.079)
  back(ash, oak, u, 0.264, 0.244, cabinet, 0.437, 0.264)
  back(ash, blonde, u, 0.5, 0.25, cabinet + 0.02, 0.038, 0.296)
  const flutes = Math.round(cabinet / 0.05)
  for (let i = 0; i < flutes; i++)
    back(ash, blonde, u + ((i + 0.5) / flutes - 0.5) * cabinet, 0.264, 0.383, 0.022, 0.405, 0.014)
  for (let i = 0; i < 3; i++)
    back(clay, inks[i], u + half - 0.49, 0.543 + i * 0.049, 0.262, 0.386 - 0.031 * i, 0.047, 0.22)
  turned(clay, 0x9d8775, gallery - half + 0.455, 0.519, -Z + 0.258, [
    [0.045, 0],
    [0.082, 0.05],
    [0.088, 0.105],
    [0.04, 0.162],
    [0.032, 0.235],
    [0.023, 0.235],
    [0.02, 0.17],
  ])

  function print(x, y, w, h, sky, sun, ink) {
    back(ash, bronze, X + x, y, 0.17, w, h, 0.056)
    back(clay, cream, X + x, y, 0.199, w - 0.044, h - 0.044, 0.008)
    const plane = -Z + 0.205
    place(new THREE.PlaneGeometry(w * 0.81, h * 0.854), clay, sky, x, y, plane)
    place(new THREE.CircleGeometry(w * 0.175, 28), clay, sun, x + w * 0.115, y + h * 0.204, plane + 0.003)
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
  if (half < 0.79) {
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
    const z = -Z + 0.232
    const cord = 2.964 - y
    block(metal, bronze, x, y + cord / 2, z, 0.012, cord, 0.012)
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
  return { root, lighting }
}
