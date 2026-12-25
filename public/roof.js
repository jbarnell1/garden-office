import { winterGarden } from './climate.js'
import { finish, pediment, arcade, barrelTiles } from './architecture.js'

import { tiledEaves, palazzo, capeGables } from './travel-roofs.js'
// All roofs share the same cornice line. The desk windows live below
// it, so no decorative detail changes the picking or approach camera.
export function roofline(region, layout, season, kit) {
  const { width: w, depth: d, height: h } = layout
  const params = { ...kit, w, d, h, z: d / 2, snow: season === 'Winter', season }
  if (region === 'kyoto') return tiledEaves(params)
  if (region === 'venice') return palazzo(params)
  if (region === 'cape') return capeGables(params)
  if (region === 'atlantic') return shingleRoof(params)
  if (region === 'socal') return tileRoof(params)
  return plantedRoof(params)
}

function shingleRoof({ box, part, w, d, h, z, snow }) {
  const { trim, post, wall } = finish('atlantic')
  const rise = Math.min(d * 0.239, 2.67)
  const run = z + 0.422
  const pitch = Math.atan2(rise, run)
  const length = Math.hypot(run, rise)
  const eave = h + 0.193
  const slate = snow ? 0xf4f9f5 : 0x526f83
  const bead = snow ? 0xdce9ed : 0x486174
  const width = w + 0.95
  for (const sign of [-1, 1]) {
    const a = sign * (w / 2 - 0.089)
    part('gable', wall, a, eave + rise / 2, 0, run * 2, rise, 0.39, 0, Math.PI / 2)
    const count = Math.floor(rise / 0.174)
    for (let i = 1; i < count; i++)
      box(0x748ea0, a + sign * 0.201, eave + (rise * i) / count, 0, 0.031, 0.032, 2 * run * (1 - i / count))
    // Attic louvres above the painted clapboards.
    box(trim, a + sign * 0.23, eave + rise * 0.393, 0, 0.096, rise * 0.54, 1.108)
    for (let i = 0; i < 9; i++)
      box(post, a + sign * 0.272, eave + rise * (0.167 + i * 0.056), 0, 0.063, rise * 0.031, 0.895)

    box(slate, 0, eave + rise / 2, (sign * run) / 2, width, 0.132, length, sign * pitch)
    for (const side of [-1, 1]) {
      box(
        post,
        side * (width / 2 - 0.06),
        eave + rise / 2 - 0.08,
        (sign * run) / 2,
        0.134,
        0.192,
        length + 0.1,
        sign * pitch,
      )
    }
    // Weathered shingle courses. One thin reveal follows each slope.
    const rows = Math.round(length / 0.284)
    for (let j = 1; j < rows; j++) {
      const k = j / rows
      box(bead, 0, eave + k * rise + 0.066, sign * (1 - k) * run, width, 0.024, 0.043, sign * pitch)
    }
  }
  box(bead, 0, eave + rise + 0.058, 0, width + 0.03, 0.093, 0.166)
  const dormers = Math.round(w / 4.12)
  const pitchWidth = w / dormers
  for (let i = 0; i < dormers; i++) {
    const a = (i + 0.5 - dormers / 2) * pitchWidth
    pediment(
      part,
      a,
      eave + 0.021,
      z + 0.514,
      Math.min(4.15, pitchWidth * 0.87),
      rise * 0.676,
      z + 0.554,
      snow,
    )
  }

  const x = -w * 0.265,
    flue = -d * 0.09
  box(0xb76652, x, h + 2.032, flue, 0.785, 2.294, 0.721)
  box(0x955548, x, h + 3.134, flue, 0.894, 0.168, 0.818)
  box(snow ? slate : 0xe6c8a0, x, h + 3.239, flue, 0.907, 0.076, 0.842)
  for (const side of [-1, 1]) box(0x88564b, x + side * 0.17, h + 3.328, flue, 0.189, 0.194, 0.274)
}

function tileRoof({ box, part, trough, w, d, h, z, snow }) {
  const { wall, trim, shade, highlight } = finish('socal')
  function slopes(a, base, f, width, run, rise) {
    const pitch = Math.atan2(rise, run)
    const length = Math.hypot(run, rise)
    for (const side of [-1, 1]) {
      part(
        'gable',
        wall,
        a + side * (width / 2 - 0.408),
        base + rise / 2,
        f,
        run * 2,
        rise,
        0.43,
        0,
        Math.PI / 2,
      )
      box(shade, a, base + rise / 2, f + (side * run) / 2, width, 0.091, length, side * pitch)
      barrelTiles(
        part,
        a,
        base + rise / 2 + 0.084,
        f + (side * run) / 2,
        width,
        length + 0.093,
        side * pitch,
        snow,
      )
      // A fine shadow at every overlap breaks the long channels into pans.
      const courses = Math.round(length / 0.526)
      if (!snow)
        for (let i = 1; i < courses; i++) {
          const k = i / courses
          box(
            0xb95b3d,
            a,
            base + k * rise + 0.112,
            f + side * (1 - k) * run,
            width,
            0.019,
            0.028,
            side * pitch,
          )
        }
    }
    part(
      'tile',
      snow ? 0xf9f8ef : 0xb35639,
      a,
      base + rise + 0.15,
      f,
      0.299,
      0.16,
      width + 0.042,
      0,
      Math.PI / 2,
    )
  }
  const rise = Math.min(d * 0.124, 1.211)
  slopes(0, h + 0.205, 0, w + 0.898, z + 0.438, rise)
  // A shaded clerestory admits sea breezes high above the office. The
  // arched openings are smaller versions of the studio's glazed gallery.
  const a = -w * 0.163
  const front = d * 0.208
  const span = Math.min(w * 0.339, 4.44)
  const top = h + rise + 1.398
  box(wall, a, h + (top - h) / 2, 0, span, top - h, front * 2)
  const bays = Math.round(span / 1.35)
  const bay = (span - 0.195) / bays
  for (let i = 0; i < bays; i++) {
    const u = a + (i + 0.5 - bays / 2) * bay
    box(0x54757c, u, top - 0.685, front + 0.017, bay * 0.866, 1.085, 0.04)
    box(trim, u, top - 0.723, front + 0.054, 0.059, 0.978, 0.061)
    arcade(part, u, top - 0.718, front + 0.098, bay, 0.659, 0.146)
    for (const side of [-1, 1])
      box(highlight, u + side * bay * 0.458, top - 0.997, front + 0.079, bay * 0.081, 0.571, 0.177)
  }
  box(shade, a, top - 1.263, front + 0.137, span, 0.086, 0.376)
  trough(a + span * 0.224, top - 1.246, front + 0.209, span * 0.383)
  box(highlight, a, top - 0.039, 0, span + 0.235, 0.176, front * 2 + 0.414)
  slopes(a, top + 0.047, 0, span + 0.539, front + 0.341, 0.374)
}

function plantedRoof({ box, part, trough, w, d, h, z, snow, season, leaf, accent }) {
  const { trim, post: wood, shade: bronze, wall: cream } = finish('cascadia')
  const dormant = season === 'Dormant'
  // Green roof with a glazed lantern, copper ribs and a trellis.
  box(snow ? 0xe0ecf4 : dormant ? winterGarden.moss : 0x96a879, 0, h + 0.18, 0, w - 0.32, 0.09, d - 0.34)
  for (let i = 0; i < 3; i++) trough((i - 1) * w * 0.32, h + 0.25, z - 0.16, w * 0.29)
  const rw = w * 0.5,
    rd = d * 0.42
  box(trim, -w * 0.11, h + 0.46, -0.33, rw, 0.55, rd)
  for (const side of [-1, 1]) {
    const slope = Math.atan(1.36 / rd)
    const length = Math.hypot(rd / 2, 0.68)
    box(0x73999b, -w * 0.11, h + 1.055, -0.33 + side * rd * 0.25, rw, 0.115, length, side * slope)
    for (let j = 0; j <= 8; j++)
      box(
        snow ? cream : trim,
        -w * 0.11 + rw * (j / 8 - 0.5),
        h + 1.11,
        -0.33 + side * rd * 0.25,
        0.087,
        0.12,
        length + 0.14,
        side * slope,
      )
  }
  box(wood, -w * 0.11, h + 1.45, -0.33, rw + 0.25, 0.1, 0.17)

  // A paved pergola and two multi-stem trees on the terrace.
  const deck = w * 0.29
  box(0x835d48, deck, h + 0.263, -d * 0.17, w * 0.25, 0.105, d * 0.4)
  for (let i = 0; i < 15; i++) box(0xcd9666, deck, h + 0.327, d * (i / 40 - 0.35), w * 0.25, 0.05, d * 0.023)
  for (let i = 0; i < 8; i++) box(wood, deck, h + 2.21, d * (i * 0.043 - 0.33), w * 0.252, 0.116, 0.103)
  for (const side of [-1, 1]) {
    box(0x995c40, deck + side * w * 0.098, h + 2.09, -d * 0.18, 0.11, 0.16, d * 0.37)
    for (const j of [-1, 1])
      box(bronze, deck + side * w * 0.098, h + 1.21, d * (-0.18 + j * 0.129), 0.095, 1.8, 0.095)
  }
  box(wood, deck, h + 0.71, -d * 0.2, 1.44, 0.09, 0.58)
  for (const i of [-1, 1]) box(bronze, deck + i * 0.54, h + 0.49, -d * 0.2, 0.075, 0.46, 0.36)
  for (const j of [-1, 1]) {
    const a = j * w * 0.366,
      f = d * (j < 0 ? 0.28 : 0.19)
    box(0x9c694d, a, h + 0.48, f, 0.9, 0.54, 0.9)
    box(0xd7966a, a, h + 0.75, f, 0.97, 0.105, 0.97)
    part('stem', 0x674936, a, h + 1.653, f, 0.188, 1.82, 0.178)
    for (let k = 0; k < 12; k++) {
      const angle = k * 2.4
      const r = Math.sqrt(k / 12) * 0.75
      const v = h + 2.8 - r * 1.37 + 0.23 * Math.sin(5 * k)
      const X = a + r * Math.cos(angle),
        Z = f + r * Math.sin(angle)
      if (k > 0) {
        const base = h + 1.219 + 0.053 * (k % 4)
        const rise = v - base
        const yz = Math.hypot(rise, Z - f)
        part(
          'stem',
          0x755141,
          (X + a) / 2,
          (v + base) / 2,
          (Z + f) / 2,
          0.083,
          Math.hypot(X - a, yz),
          0.083,
          Math.atan2(Z - f, rise),
          0,
          -Math.atan2(X - a, yz),
        )
      }
      const tint =
        season === 'Spring'
          ? [0xffbfb6, 0xffd9d1, 0xe49486][k % 3]
          : season === 'Autumn'
            ? [0xca6444, 0xffad50, 0xe58937][k % 3]
            : k % 2
              ? leaf
              : dormant
                ? accent
                : 0x749362
      part('bower', tint, X, v, Z, 0.45, 0.4, 0.41, 0.16 * Math.sin(k * 3), angle)
      if (snow) part('snow', 0xfafcfe, X, v + 0.213, Z, 0.42, 0.24, 0.38)
    }
  }
  for (let k = 0; k < 21; k++) {
    const X = deck + w * 0.097 * ((k - 10) / 10)
    part('leaf', k % 3 ? leaf : accent, X, h + 2.27, -d * 0.045 + 0.09 * Math.sin(k * 5), 0.24, 0.2, 0.3, 0, k * 2.4)
  }
  for (let i = 0; i < 3; i++) trough(w * (i * 0.125 - 0.24), h + 0.245, d * 0.27, w * 0.115)
}
