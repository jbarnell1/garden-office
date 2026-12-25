import { hasArcades, hasSashes } from './climate.js'
import { skyTerrace, archive } from './hq-architecture.js'
import * as THREE from './three.js'
import { mergeGeometries } from './merge.js'
import { finish } from './architecture.js'
import { buildEnvelope } from './envelope.js'
import { buildGallery } from './gallery.js'
import { buildWing } from './wing-interior.js'
import { libraryHearth } from './hearth-library.js'
import { lobbyBoard } from './blocking.js'
import { dyed, shadeOf } from './greenery.js'
import { weave } from './weave.js'

// Fine grain stays attached to the boards and stone as the sun moves.
// Grayscale, linear-space multipliers keep material colors predictable.
export function surface(wood, size = 192) {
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

// The weave is deterministic and identical across regions. Keep the two
// sources for the renderer's lifetime, like the contact-shadow map. A depth
// pass can still sample the previous material just after a shell swap.
export function atelierSurfaces() {
  const stone = surface(false)
  const ash = surface(true)
  stone.userData.shared = ash.userData.shared = true
  return { stone, ash }
}

export function buildAtelier(
  {
    form,
    passage,
    frontage,
    storey,
    width = 10,
    depth = 7.6,
    glass: study = true,
    floor = 0,
    headquarters = false,
    veranda = false,
    bed = [0, 0.79],
    telescope,
  } = {},
  region = 'cascadia',
  surfaces,
) {
  // HQ keeps the local landscape, with a consistent conservatory palette.
  const rooftop = !!telescope
  const accent = [0x437665, 0x528892, 0xa75d52, 0x34596b][floor]
  const finishSet = headquarters
    ? {
        ...finish('cascadia'),
        post: 0xf6dfb8,
        trim: accent,
        rail: accent,
        wall: 0xffebd0,
        highlight: 0xfff6dc,
        gallery: [0xfff0d9, 0xebbe8c],
      }
    : finish(region)
  const coastal = !headquarters && hasSashes(region)
  const patio = !headquarters && hasArcades(region)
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
  const stone = material({ map: surfaces?.stone ?? surface(false) })
  const ash = material({ map: surfaces?.ash ?? surface(true), roughness: 0.62 })
  const clay = material()
  // Fabric shares the clay's draw. Its own vertices say where the weave goes.
  const cloth = {}
  // Thin on both sides, so the sun shines through it.
  const leaf = material({ side: THREE.DoubleSide, roughness: 0.83 })
  const metal = material({ metalness: 0.32, roughness: 0.42 })
  const glass = material({
    color: finishSet.glass,
    transparent: true,
    opacity: 0.108,
    depthWrite: false,
    roughness: 0.24,
  })
  const paper = material({ emissive: finishSet.light })
  const oak = loft ? 0xb47d59 : 0xe2b488,
    blonde = loft ? 0xe7b481 : 0xf0cea5,
    bronze = loft ? 0x52736c : 0x837261,
    brass = 0xb98c53
  const cream = 0xfff3db,
    peach = 0xd99378,
    jade = 0x759788
  const [lining, stile, shelf] = finishSet.bookcase
  const [red, honey, green, blue] = finishSet.swatches
  const inks = loft
    ? [red, green, honey, 0xb098a9, cream, blue, 0xc58464]
    : [blue, 0x96acae, honey, red, cream, green, 0x998799]

  // Bake static detail into one draw per surface finish.
  function place(geo, mat, color, x, y, z) {
    if (mat === cloth) {
      geo.userData.cloth = true
      mat = clay
    }
    geo.translate(x, y, z)
    // The first tint is spring/summer. Preserve optional fall, dormant and
    // snowy tints until the clay parts are merged into one vertex buffer.
    const shaded = shadeOf(geo)?.clone()
    geo.setAttribute('color', new THREE.BufferAttribute(dyed(geo, Array.isArray(color) ? color[0] : color), 3))
    if (shaded) geo.setAttribute('shade', shaded)
    if (!batches.has(mat)) batches.set(mat, [])
    const part = geo.index ? geo.toNonIndexed() : geo
    part.userData.cloth = geo.userData.cloth
    // A plant's own shade stays with it when the season turns.
    part.userData.shade = part.attributes.shade
    part.deleteAttribute('shade')
    if (Array.isArray(color)) part.userData.seasons = color
    batches.get(mat).push(part)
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
    { width, depth, study, loft, headquarters, floor, veranda, region, frontage, storey },
    { finishSet, cedar, coastal, patio, oak, blonde, bronze, brass, cream },
    { block, place, turned, stone, ash, clay, cloth, metal, glass, paper, leaf },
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

  const kit = { block, place, turned, wire, metal, ash, stone, glass, paper, clay, cloth, leaf }
  buildWing({ form, width, depth, passage }, finishSet, kit)
  if (rooftop) skyTerrace(telescope, width, depth, kit)
  if (headquarters && floor === 2) archive([3.02, -Z + 0.21], kit)
  if (headquarters) {
    // Terrazzo compass laid flush around the collection, in a different
    // enamel on each landing. Raised metal points catch the afternoon sun.
    const ring = (radius, band, y, tint) =>
      place(
        new THREE.RingGeometry(radius - band, radius, 96).rotateX(-Math.PI / 2),
        clay,
        tint,
        bed[0],
        y,
        bed[1],
      )
    ring(1.06, 0.36, 0.006, 0xf9e5c5)
    for (const r of [0.79, 1.03]) ring(r, 0.016, 0.008, accent)
    for (let i = 0; i < 40; i++) {
      const a = (i * Math.PI) / 20
      const mark = new THREE.PlaneGeometry(0.074, 0.074)
        .rotateZ(Math.PI / 4)
        .scale(0.8, i % 5 ? 0.85 : 1.74, 1)
        .rotateX(-Math.PI / 2)
        .rotateY(a)
      place(
        mark,
        metal,
        i % 5 ? brass : accent,
        bed[0] + 0.903 * Math.sin(a),
        0.009,
        bed[1] + 0.903 * Math.cos(a),
      )
    }
  }

  // Two shallow catenaries of brass-capped bulbs over the open windows.
  // Group the lights with the paper shades so they brighten together at dusk.
  for (const [start, end] of [[-X + 0.1, -1.18], ...(rooftop ? [] : [[galleryEnd, X - 0.1]])]) {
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
  left(ash, lining, 1.165, 1.48, 0.07, 2.04, 2.96, 0.08)
  const bayWidth = 0.65
  const hearth = region === 'cascadia' && cedar && !headquarters && !rooftop
  const hearthPose = hearth ? libraryHearth(kit, X, Z) : undefined
  for (let i = 0; i < 4; i++) {
    const u = 0.25 + i * bayWidth
    if (hearth) {
      left(ash, stile, u, 2.215, 0.219, 0.04, 1.45, 0.28)
      continue
    }
    left(ash, stile, u, 1.47, 0.219, 0.04, 2.94, 0.28)
    if (i === 3) break
    left(ash, i === 1 ? finishSet.trim : stile, u + bayWidth / 2, 0.316, 0.24, bayWidth - 0.045, 0.488, 0.245)
    left(metal, brass, u + 0.325, 0.474, 0.375, 0.151, 0.015, 0.019)
  }
  const shelves = [0.57, 1.04, 1.49, 1.95, 2.43, 2.89]
  for (const h of shelves) {
    if (hearth && h < 1.49) continue
    left(ash, shelf, 1.225, h, 0.236, 1.997, 0.034, 0.285)
    left(paper, cream, 1.225, h - 0.024, 0.334, 1.94, 0.013, 0.016)
  }
  for (let level = 0; level < shelves.length - 1; level++) {
    for (let bay = 0; bay < 3; bay++) {
      if (hearth && level < 2) continue
      const base = shelves[level] + 0.017
      const u = 0.275 + bay * bayWidth
      const variation = (level * 7 + bay * 3) % 5
      if (variation === 0) {
        // Pale celadon vases in the open bays.
        turned(clay, level === 1 ? cream : green, -X + 0.24, base, -Z + u + 0.264, [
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

  // The stereo uses the left end. Wide cabinets also have a space
  // between the player and the interchangeable gallery object.
  const vaseX = galleryEnd >= 1.16 ? 0.184 : null
  const cabinet = buildGallery(
    { region, x: gallery, z: -Z, width: 2 * half, loft: loft || rooftop, vaseX },
    { block, place, turned, ash, stone, metal, clay, paper, glass },
  )
  if (vaseX !== null && loft) {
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
  } else if (vaseX !== null && cedar) {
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

  function planningBoard() {
    const {
      x: center,
      w,
      h,
      y: mid,
    } = loft ? { x: gallery, w: cabinet - 0.085, h: 1.395, y: 1.635 } : lobbyBoard
    const u = X + center
    if (!loft) {
      for (const side of [-1, 1]) {
        const at = u + side * 0.397
        back(metal, brass, at, 2.565, 0.164, 0.019, 0.78, 0.019)
        back(ash, stile, at, 2.946, 0.126, 0.076, 0.071, 0.15)
      }
    }
    back(ash, stile, u, mid, 0.168, w + 0.062, h + 0.062, 0.054)
    back(stone, coastal ? 0x728e9f : patio ? 0xd7946b : 0xcaa789, u, mid, 0.193, w, h, 0.019)
    back(ash, shelf, u, mid - h / 2 - 0.025, 0.226, w + 0.061, 0.052, 0.162)
    for (let i = 0; i < 3; i++) {
      back(clay, inks[i], u + 0.21 + i * 0.026, mid - h / 2 + 0.014, 0.222 + i * 0.029, 0.181, 0.021, 0.022)
    }
    // Each sheet has its own coordinate space, a slight tilt and a fastening.
    // All sketches are original cut-paper geometry so they stay crisp at zoom.
    function sheet(cx, cy, width, height, tilt, color, draw, pinned = true) {
      const sw = width * w,
        sh = height * h
      const angle = new THREE.Matrix4().makeRotationZ(tilt)
      const x = center + cx * w,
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
    const ink = blue
    // A landscape reference, a gridded courtyard plan and fabric samples.
    sheet(
      -0.276,
      0.19,
      0.35,
      0.488,
      0.065,
      0xfff9e9,
      (rect, disc) => {
        rect(0, 0.03, 0.88, 0.812, patio ? 0xffdcac : 0xbdd5d6)
        disc(0.128, 0.22, 0.145, red, 2)
        for (let i = 0; i < 28; i++) {
          const x = (i + 0.5) / 28
          const a = 0.32 + 0.19 * Math.sin(4.85 * x)
          const b = 0.16 - 0.13 * Math.sin(4.85 * x)
          rect((x - 0.5) * 0.88, -0.375 + a / 2, 0.032, a, green, 3)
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
      for (const [i, color] of finishSet.swatches.entries()) rect(0, 0.3 - 0.2 * i, 0.82, 0.186, color)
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
    const rail = mid + h / 2 + 0.0875
    for (const offset of [-0.35, 0.35]) back(metal, brass, u + w * offset, rail, 0.225, 0.022, 0.028, 0.179)
    back(metal, brass, u, rail, 0.317, w * 0.873, 0.05, 0.075)
    back(paper, cream, u, rail - 0.032, 0.317, w * 0.846, 0.018, 0.057)
  }
  if (!rooftop) planningBoard()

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

  const patches = []
  let previousTint = 0
  function planting(season) {
    const index = season === 'Winter' ? 3 : season === 'Dormant' ? 2 : season === 'Autumn' ? 1 : 0
    if (previousTint === index) return
    previousTint = index
    const tint = new THREE.Color()
    for (const { colors, start, end, tones, shade } of patches) {
      tint.set(tones[index])
      for (let i = start; i < end; i++) {
        const s = shade ? shade.getX(i - start) : 1
        colors.setXYZ(i, tint.r * s, tint.g * s, tint.b * s)
      }
    }
    for (const { colors } of patches) colors.needsUpdate = true
  }
  for (const [mat, geometries] of batches) {
    if (geometries.some((g) => g.userData.cloth)) {
      weave(mat, { parts: true })
      for (const g of geometries)
        g.setAttribute('cloth', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(+!!g.userData.cloth), 1))
    }
    const mesh = new THREE.Mesh(mergeGeometries(geometries), mat)
    if (mat === clay) hearthPose?.attach(mesh)
    if (mat === clay || mat === leaf) {
      const colors = mesh.geometry.attributes.color
      let start = 0
      for (const part of geometries) {
        const end = start + part.attributes.position.count
        const tones = part.userData.seasons
        if (tones) patches.push({ colors, start, end, tones, shade: part.userData.shade })
        start = end
      }
    }
    mesh.castShadow = mat !== glass && mat !== paper
    mesh.receiveShadow = mat !== glass
    root.add(mesh)
  }
  batches.clear()
  const amber = new THREE.Color(0xffad72)
  function lighting(t) {
    const reflection = THREE.MathUtils.smoothstep(t, 0.08, 0.94)
    glass.color.setHex(finishSet.glass).lerp(amber, 0.68 * reflection)
    glass.opacity = 0.108 + 0.049 * reflection
    paper.emissiveIntensity = 0.025 + THREE.MathUtils.clamp(t, 0, 1) * 1.85
  }
  lighting(0)
  return { root, lighting, planting, region, hearthPose }
}
