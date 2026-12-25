// Authored in metres, +Y up. The actor's forward direction is local +Z.
import * as THREE from './three.js'
import { collection } from './portrait-collection.js'
import { newStyles } from './character-styles.js'
import { outfit, faceOf, glassesOf } from './wardrobe.js'
import { mugPoint } from './desk-rhythm.js'
import { footfall } from './blocking.js'
import { pulse } from './gesture-beats.js'
import { expression, speech } from './expression.js'
import { Tailor, add, cloth } from './tailor.js'
import { fabric } from './fabric.js'
import { castHand } from './cast-hand.js'
import { makeLimb } from './limb-rig.js'
import { hairline, scalp } from './scalp.js'

const TAU = Math.PI * 2
const { sin, cos, sqrt, exp, abs, max, min } = Math
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const blend = (a, b, t) => a + (b - a) * t
const clamp = (t) => min(1, max(0, t))
const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))
const both = [-1, 1]
const palettes = [
  {
    name: 'Maya',
    cut: { clumps: 34, swirl: 0, depth: 0.005 },
    skin: 0xa25a3c,
    blush: 0xaf533b,
    lip: 0x742f30,
    hair: 0x241925,
    curl: 0x352532,
    highlight: 0x412d35,
    knit: 0xb29ac6,
    rib: 0x9980b3,
    seam: 0xc8b2de,
    pants: 0xf4e6ce,
    hem: 0xe3d2b6,
    sock: 0xc8aac5,
    shoes: 0xfbf4e8,
    accent: 0x86aa92,
  },
  {
    name: 'Theo',
    cut: { clumps: 30, swirl: 1.7, depth: 0.006, nape: -0.012 },
    skin: 0xd38c60,
    blush: 0xcf7759,
    lip: 0x893b32,
    hair: 0x36211d,
    curl: 0x452c23,
    highlight: 0x563529,
    knit: 0x35537a,
    rib: 0x253e61,
    seam: 0x507197,
    pants: 0xc4ac80,
    hem: 0xab9469,
    sock: 0x556373,
    shoes: 0x936346,
    accent: 0x485870,
  },
  {
    name: 'Iris',
    cut: { clumps: 24 },
    skin: 0xe9ac83,
    blush: 0xd88166,
    lip: 0xa04340,
    hair: 0x853e28,
    curl: 0x9d4e2e,
    highlight: 0xc06b41,
    knit: 0x44968e,
    rib: 0x2d766e,
    seam: 0xb3dacc,
    pants: 0x3d526c,
    hem: 0x31435a,
    sock: 0xe9b66c,
    shoes: 0xb67242,
    accent: 0xf2e3c8,
  },
  {
    name: 'Ben',
    cut: { clumps: 34, swirl: 0.9, depth: 0.005, nape: -0.014 },
    skin: 0x824531,
    blush: 0x994b35,
    lip: 0x572322,
    hair: 0x3b353a,
    curl: 0x585257,
    highlight: 0xa7a19c,
    knit: 0xd5973a,
    rib: 0xb67527,
    seam: 0xebbf6c,
    pants: 0x5d6572,
    hem: 0x474f5d,
    sock: 0x7f997c,
    shoes: 0xf6ead6,
    accent: 0x7f997c,
  },
]

palettes.push(
  {
    ...palettes[0],
    name: 'Aya',
    hair: 0x3c2233,
    curl: 0x502b40,
    highlight: 0x663851,
    headband: 0xe6b05a,
    knit: 0xd47757,
    rib: 0xad5139,
    seam: 0xe59878,
    pants: 0x8a9f89,
    hem: 0x748970,
    accent: 0xe6b05a,
  },
  {
    ...palettes[1],
    name: 'Finn',
    cut: { clumps: 22, swirl: 2.2, depth: 0.008 },
    skin: 0xe3a57d,
    blush: 0xd7886b,
    hair: 0x93582e,
    curl: 0xb87b3f,
    highlight: 0xe2a657,
    beard: 0x9b643a,
    knit: 0x3d7061,
    rib: 0x305448,
    seam: 0x598e7f,
    pants: 0xd6cbb9,
    hem: 0xbcaf9a,
    accent: 0x3e7766,
  },
)

palettes.push(...newStyles, ...collection)

const cheek = [
  [-0.158, 0.009, 0.019, 0.052],
  [-0.154, 0.042, 0.044, 0.048],
  [-0.143, 0.066, 0.065, 0.042],
  [-0.124, 0.089, 0.089, 0.034],
  [-0.104, 0.104, 0.105, 0.028],
  [-0.077, 0.117, 0.117, 0.021],
  [-0.05, 0.128, 0.126, 0.014],
  [-0.025, 0.132, 0.129, 0.009],
  [0.002, 0.131, 0.129, 0.005],
  [0.035, 0.129, 0.13, 0.003],
  [0.071, 0.126, 0.129],
  [0.104, 0.115, 0.116],
  [0.131, 0.094, 0.09],
  [0.153, 0.062, 0.056],
  [0.166, 0.02, 0.02],
  [0.168, 0.001, 0.001],
]

function sculpt(x, y) {
  // Continuous bridge, tip and cheeks, with a little depression around each eye.
  const gaussian = (cx, cy, w, h) => exp(-(((abs(x) - cx) / w) ** 2 + ((y - cy) / h) ** 2))
  return (
    0.014 * gaussian(0, -0.024, 0.014, 0.042) +
    // A soft button of a nose, round from every side.
    0.0215 * exp(-(((x / 0.0225) ** 2 + ((y + 0.05) / 0.0185) ** 2) ** 1.4)) +
    0.007 * gaussian(0.02, -0.054, 0.009, 0.009) +
    0.008 * gaussian(0.076, -0.044, 0.037, 0.022) -
    0.004 * gaussian(0.051, -0.005, 0.029, 0.016) +
    0.004 * gaussian(0.048, 0.029, 0.045, 0.018)
  )
}

function faceZ(x, y) {
  const i = cheek.findIndex((row) => row[0] >= y)
  if (i < 1) return 0.052
  const a = cheek[i - 1],
    b = cheek[i],
    t = (y - a[0]) / (b[0] - a[0])
  const width = blend(a[1], b[1], t)
  return (
    blend(a[3] || 0, b[3] || 0, t) + blend(a[2], b[2], t) * sqrt(max(0, 1 - (x / width) ** 2)) + sculpt(x, y)
  )
}

// At window scale a face spans only a handful of pixels. Fuse its features
// with the hair and keep one CPU pattern per cast member. Each rig disposes
// its own clone and still turns, nods and leans independently.
const windowHeads = new Map()
const fixedFeatures = { gaze() {}, speak() {} }
function makeFace(head, p, theo) {
  if (p.miniature && windowHeads.has(p.name)) {
    add(head, new THREE.Mesh(windowHeads.get(p.name).clone(), cloth), 'Face')
    return fixedFeatures
  }
  const glasses = p.frames
  const ranges = []
  const f = new Tailor(p),
    eyes = p.miniature ? f : new Tailor(p, { glossy: true }),
    mouth = p.miniature ? f : new Tailor(p)
  // Warmth in the cheeks, nose and chin, and a little shade where a face has it.
  const spot = (x, y, cx, cy, w, h) => exp(-(((abs(x) - cx) / w) ** 2 + ((y - cy) / h) ** 2))
  f.surface(72, 46, { base: p.skin, tip: p.blush }, (u, t) => {
    // Closer stitches at the front, where the nose and lips are.
    const a = TAU * u - 0.55 * sin(TAU * u),
      y = blend(-0.158, 0.168, t - 0.07 * (sin(TAU * (t - 0.33)) + sin(TAU * 0.33)))
    const i = max(
      1,
      cheek.findIndex((row) => row[0] >= y),
    )
    const lo = cheek[i - 1],
      hi = cheek[i],
      s = (y - lo[0]) / (hi[0] - lo[0])
    const x = sin(a) * blend(lo[1], hi[1], s)
    const z = blend(lo[3] || 0, hi[3] || 0, s) + cos(a) * blend(lo[2], hi[2], s)
    if (cos(a) <= 0) return [x, y, z]
    const warm = 0.62 * spot(x, y, 0.08, -0.05, 0.03, 0.022) + 0.42 * spot(x, y, 0, -0.05, 0.019, 0.015) + 0.2 * spot(x, y, 0, -0.128, 0.03, 0.014)
    const shade = 1 - 0.1 * spot(x, y, 0.05, 0.016, 0.03, 0.012) - 0.12 * spot(x, y, 0, -0.105, 0.03, 0.007) - 0.08 * spot(x, y, 0.026, -0.052, 0.006, 0.014) - 0.1 * ease((-0.125 - y) / 0.035)
    return [x, y, z + sculpt(x, y), shade, warm]
  })
  for (const side of both) {
    f.round(0.133 * side, -0.035, 0.001, 0.024, 0.038, 0.019, p.skin, 14, side * -0.25)
    f.round(0.141 * side, -0.035, 0.015, 0.011, 0.021, 0.006, p.blush, 12, side * -0.22)
    if (p.name === 'Iris' || p.freckles) {
      for (const [x, y] of [
        [0.04, -0.043],
        [0.053, -0.047],
        [0.065, -0.042],
        [0.073, -0.052],
        [0.087, -0.045],
      ]) {
        f.round(side * x, y, faceZ(x, y) + 0.001, 0.0024, 0.0023, 0.0017, 0xaf6440, 6)
      }
      f.round(0.144 * side, -0.056, 0.014, 0.008, 0.009, 0.008, 0x89c7b6)
    } else if (!theo) {
      f.round(0.143 * side, -0.06, 0.013, 0.008, 0.008, 0.007, 0xffd477)
      const hoop = Array.from({ length: 13 }, (_, i) => [
        (0.144 + 0.016 * cos((i * TAU) / 12)) * side,
        -0.079 + 0.019 * sin((i * TAU) / 12),
        0.012,
      ])
      f.cord(hoop, 0.0032, 0xeabb65)
    }
    const x0 = side * 0.052,
      y0 = -0.009
    const arc = (x, y, d = 0) => [x, y, faceZ(x, y) + d]
    const start = eyes.xyz.length / 3
    // Almond-shaped eyes curve around the skull. Lids share the blink rig.
    eyes.surface(
      18,
      7,
      0xfff5e6,
      (u, t) => {
        const x = x0 + (u - 0.5) * 0.059,
          h = sin(u * Math.PI) ** 0.72
        const y = y0 + h * blend(-0.014, 0.018, t)
        return arc(x, y, 0.001 + 0.005 * h * sin(t * Math.PI))
      },
      false,
    )
    const iris = eyes.xyz.length / 3
    const z = faceZ(x0, y0)
    eyes.round(x0, y0 + 0.001, z + 0.005, 0.0155, 0.0155, 0.0076, p.name === 'Iris' ? 0x437266 : 0x48291e, 16)
    eyes.round(x0, y0 + 0.002, z + 0.01, 0.0115, 0.0125, 0.004, 0x211c23)
    eyes.round(x0 - 0.004, y0 + 0.008, z + 0.014, 0.004, 0.004, 0.0025, 0xfffdf1, 8)
    const lid = Array.from({ length: 9 }, (_, i) =>
      arc(x0 + side * (i / 8 - 0.5) * 0.061, y0 + 0.017 * sin((i / 8) * Math.PI) ** 0.72, 0.0036),
    )
    const lash = eyes.xyz.length / 3
    eyes.cord(lid, (t) => 0.001 + 0.0025 * sin(t * Math.PI), 0x321c21)
    const brow = eyes.xyz.length / 3
    eyes.cord(
      [
        arc(0.02 * side, 0.036, 0.004),
        arc(0.045 * side, 0.042, 0.004),
        arc(0.067 * side, 0.04, 0.004),
        arc(0.086 * side, 0.029, 0.003),
      ],
      (t) => (0.0008 + 0.006 * sin(0.4 + t * 2.72)) * (theo ? 1.13 : 0.87),
      p.hair,
      8,
    )
    ranges.push({ start, iris, lash, brow, end: eyes.xyz.length / 3, side })
    f.round(0.012 * side, -0.059, 0.157, 0.0045, 0.002, 0.003, 0x72372a, 8)
    if (glasses) {
      const lens = Array.from({ length: 29 }, (_, i) => {
        const a = (i * TAU) / 28,
          power = (x) => Math.sign(x) * abs(x) ** 0.83
        return [x0 + 0.043 * power(sin(a)), -0.01 + 0.037 * power(cos(a)), 0.15 - 0.009 * side * sin(a)]
      })
      f.cord(lens, 0.0043, glasses, 7, 35)
      f.cord(
        [
          [0.095 * side, 0.002, 0.141],
          [0.12 * side, 0.005, 0.092],
          [0.135 * side, -0.003, 0.031],
          [0.138 * side, -0.016, -0.014],
        ],
        0.0041,
        0x443334,
      )
      f.round(0.094 * side, 0.004, 0.144, 0.005, 0.004, 0.003, 0xe2bb76, 8)
    }
  }
  if (glasses) {
    f.cord(
      [
        [-0.01, -0.006, 0.156],
        [0, -0.002, 0.158],
        [0.01, -0.006, 0.156],
      ],
      0.0038,
      0x463736,
    )
  }
  if (p.beard || p.name === 'Theo') {
    f.surface(
      42,
      10,
      p.beard ?? 0x51352b,
      (u, t) => {
        const a = (u - 0.5) * Math.PI,
          q = abs(sin(a))
        const y = blend(-0.155, -0.115 + 0.092 * q ** 3, t)
        const upper = max(
          1,
          cheek.findIndex((row) => row[0] >= y),
        )
        const lo = cheek[upper - 1],
          hi = cheek[upper]
        const x = sin(a) * blend(lo[1], hi[1], (y - lo[0]) / (hi[0] - lo[0]))
        return [x * 1.025, y - 0.003, faceZ(x, y) + 0.004, 0.9 + 0.1 * sin(74 * a)]
      },
      false,
    )
    for (const s of both)
      f.cord(
        [
          [0, -0.074, 0.144],
          [0.017 * s, -0.075, 0.145],
          [0.035 * s, -0.077, 0.139],
          [0.047 * s, -0.082, 0.131],
        ],
        (t) => 0.001 + 0.006 * sin(0.5 + t * 2.6),
        p.curl,
        9,
      )
  }
  const smiles = (height, depth) =>
    Array.from({ length: 11 }, (_, i) => {
      const x = (i - 5) * 0.0086
      return [x, -0.088 + height * (1 - (x / 0.043) ** 2), 0.14 + depth - 0.01 * (x / 0.043) ** 2]
    })
  mouth.cord(smiles(-0.013, 0.001), (t) => 0.001 + 0.005 * sin(t * Math.PI), p.blush)
  const upper = mouth.xyz.length / 3
  mouth.cord(smiles(-0.01, 0.0045), (t) => 0.001 + 0.003 * sin(t * Math.PI), p.lip)
  const inside = mouth.xyz.length / 3
  mouth.surface(
    20,
    1,
    0x723737,
    (u, row) => {
      const x = (u - 0.5) * 0.086
      return [x, -0.088 - (0.012 - 0.002 * row) * (1 - (x / 0.043) ** 2), 0.143 - 0.01 * (x / 0.043) ** 2]
    },
    false,
  )
  const hair = p.miniature ? f : new Tailor(p, { hair: true })
  makeHair(hair, p, theo)
  if (p.miniature) {
    windowHeads.set(p.name, f.attach(head, 'Face').geometry.clone())
    return fixedFeatures
  }
  f.attach(head, 'Face')
  hair.attach(head, 'Hair')
  return {
    gaze: expression(eyes.attach(head, 'Lids'), ranges, faceZ),
    speak: speech(mouth.attach(head, 'Smile'), upper, inside),
  }
}

function makeHair(hair, p, theo) {
  const line = hairline
  scalp(hair, p, p.cut)
  if (p.coif) return p.coif(hair, p)
  if (p.name === 'Iris') {
    // Chin-length bob with a side part and neatly tucked ends.
    hair.surface(
      60,
      20,
      p.curl,
      (u, t) => {
        const a = 0.87 + u * (TAU - 1.74)
        const y = blend(-0.122 + 0.024 * cos(a) + 0.01 * sin(a * 5), 0.178, t)
        const r =
          (0.158 + 0.011 * sin(a * 7)) *
          (1 - 0.15 * exp(-16 * t)) *
          sqrt(max(0, 1 - (max(0, y - 0.022) / 0.16) ** 2))
        return [r * sin(a), y, r * cos(a) - 0.012, 0.94 + 0.065 * cos(a * 32 + 4 * t)]
      },
      false,
    )
    for (const s of both) {
      for (let i = 0; i < 7; i++) {
        const z = 0.092 - i * 0.022
        hair.cord(
          [
            [0.054, 0.153, 0.056],
            [s * 0.103, 0.127, z + 0.03],
            [s * 0.135, 0.022, z],
            [s * 0.143, -0.074, z - 0.006],
            [s * 0.123, -0.124, z - 0.016],
          ],
          (t) => 0.003 + 0.031 * sin(t * Math.PI) ** 0.58,
          i % 3 ? p.curl : p.hair,
          9,
          15,
        )
      }
    }
    for (let i = 0; i < 7; i++) {
      const q = i / 6
      hair.cord(
        [
          [0.06, 0.152, 0.039],
          [0.004, 0.162 - 0.056 * q, 0.088 + 0.032 * q],
          [-0.084, 0.119 - 0.054 * q, 0.102],
          [-0.135, 0.044 - 0.038 * q, 0.057],
        ],
        (t) => 0.002 + 0.022 * sin(t * Math.PI),
        q === 0.5 ? p.highlight : p.curl,
        10,
        16,
      )
    }
    hair.cord(
      [
        [0.092, 0.085, 0.118],
        [0.117, 0.064, 0.105],
        [0.138, 0.05, 0.09],
      ],
      0.005,
      0xffdf94,
    )
  } else if (p.name === 'Ben') {
    for (const s of both) {
      for (let i = 0; i < 5; i++) {
        const z = 0.053 - i * 0.02
        hair.cord(
          [
            [0.095 * s, 0.101, z],
            [0.131 * s, 0.049, z - 0.01],
            [0.135 * s, 0.004, z - 0.018],
            [0.128 * s, -0.037, z - 0.03],
          ],
          (t) => 0.002 + 0.018 * sin(Math.PI * t),
          i % 3 === 0 ? p.highlight : p.curl,
          8,
          12,
        )
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = -0.111 + 0.017 * i,
        h = 0.033 * sin((i * Math.PI) / 12)
      hair.cord(
        [
          [x, 0.066 + h, 0.108 - abs(x) * 0.46],
          [x + 0.004, 0.114 + h, 0.11 - abs(x) * 0.38],
          [x + 0.018, 0.16 + h, 0.046],
          [x + 0.022, 0.155 + h, -0.043],
          [x * 0.82, 0.06, -0.119],
        ],
        (t) => 0.003 + 0.022 * sin(Math.PI * t) ** 0.68,
        i < 2 || i > 10 ? p.curl : i % 3 === 1 ? 0x504a4c : p.hair,
        9,
        14,
      )
    }
  } else if (!theo) {
    // Two layers of coiled locks and a swept fabric band around the crown.
    hair.round(0, 0.16, -0.081, 0.12, 0.109, 0.119, p.hair, 20)
    for (let i = 0; i < 108; ++i) {
      const a = i * 2.39996,
        h = 1 - (i + 0.5) / 54,
        r = sqrt(1 - h * h),
        size = 0.03 + 0.01 * sin(i * 3.3)
      hair.round(
        0.104 * r * sin(a),
        0.161 + 0.097 * h,
        -0.083 + 0.105 * r * cos(a),
        size,
        size * 0.95,
        size * 0.87,
        [p.hair, p.curl, p.curl, p.highlight][i % 4],
        8,
        a,
      )
    }
    for (let i = 0; i < 27; i++) {
      const a = (i * TAU) / 27,
        y = line(a) + 0.019,
        r = sqrt(1 - ((y - 0.016) / 0.174) ** 2)
      hair.round(0.121 * r * sin(a), y - 0.008, 0.125 * r * cos(a) - 0.01, 0.023, 0.022, 0.02, p.curl, 9)
    }
    hair.surface(54, 8, p.headband ?? 0x90bba3, (u, t) => {
      const a = u * TAU,
        y = line(a) + 0.012 + 0.048 * t,
        r = sqrt(max(0.04, 1 - ((y - 0.016) / 0.174) ** 2))
      const width = r * (t === 0 || t === 1 ? 0.125 : 0.163 + 0.005 * sin(Math.PI * t))
      return [width * sin(a), y, width * cos(a) - 0.007, 0.91 + 0.09 * sin(t * Math.PI)]
    })
  } else {
    // Swept locks follow different arcs around the part.
    for (const s of both) {
      hair.round(0.126 * s, 0.019, -0.021, 0.02, 0.05, 0.044, p.curl, 12, -0.14 * s)
      for (let i = 0; i < 5; ++i) {
        const d = 0.02 * i
        hair.cord(
          [
            [0.035, 0.153, -0.057 + d],
            [s * 0.082, 0.15 - d * 0.2, 0.024 + d],
            [s * 0.116, 0.092 - d * 0.13, 0.043 + d * 0.23],
            [s * 0.117, 0.019 + 0.3 * d, 0.049],
          ],
          (t) => 0.004 + (0.026 - 0.002 * i) * sin(Math.PI * t) ** 0.75,
          i % 2 ? p.curl : p.hair,
          9,
          14,
        )
      }
    }
    for (let i = 0; i < 10; ++i) {
      const t = i / 9,
        x = -0.114 + 0.181 * t
      hair.cord(
        [
          [0.082, 0.124, -0.05 + 0.11 * t],
          [x * 0.46 + 0.014, 0.176 + 0.007 * sin(i * 1.3), 0.059],
          [x - 0.014, 0.139 + 0.021 * sin(i * 1.7), 0.102],
          [x - 0.022, 0.091 + 0.019 * sin(i * 1.7), 0.117 - 0.018 * (1 - t)],
          [x, 0.08 + 0.01 * sin(i * 1.5), 0.106],
        ],
        (k) => 0.003 + (0.022 + 0.004 * cos(i)) * sin(k * Math.PI) ** 0.72,
        [p.curl, p.hair, p.highlight, p.curl][i % 4],
        10,
        14,
      )
    }
  }
}

// A jacquard yoke. Every diamond is its own patch laid over the knit, so its
// edges stay crisp however close you stand.
function yoke(b, p, panels, drapeKnit) {
  const on = (a, y, lift = 0.0018) => {
    const j = max(1, panels.findIndex((row, i) => i > 3 && row[0] >= y))
    const [lo, hi] = [panels[j - 1], panels[j]].map(([h, w, d = w, z = 0]) => drapeKnit(sin(a) * w, h, cos(a) * d + z, a))
    const t = (y - panels[j - 1][0]) / (panels[j][0] - panels[j - 1][0])
    return [blend(lo[0], hi[0], t) + lift * sin(a), y, blend(lo[2], hi[2], t) + lift * cos(a)]
  }
  for (const [y, half] of [[0.398, 0.0022], [0.4525, 0.0022]])
    b.surface(64, 1, p.seam, (u, t) => on(u * TAU, y + (t * 2 - 1) * half))
  const diamond = (a, y, w, h, color, lift) =>
    b.surface(2, 2, color, (u, t) => on(a + (u + t - 1) * w, y + (t - u) * h, lift), false)
  for (let i = 0; i < 22; i++) {
    const a = (i * TAU) / 22
    diamond(a, 0.425, 0.098, 0.0165, p.seam)
    diamond(a, 0.425, 0.04, 0.0066, p.knit, 0.0034)
    for (const y of [0.4085, 0.4415]) diamond(a + TAU / 44, y, 0.034, 0.0058, p.seam)
  }
}

const headRest = v(0, 0.683, 0.015)
function makeBody(parent, p, theo) {
  const b = new Tailor(p)
  const rib = (x, y, z, a) => [x, y, z, 0.92 + 0.08 * cos(36 * a)]
  const rectangular = (x) => Math.sign(x) * abs(x) ** 0.77
  b.pattern(
    [
      [0.407, 0.074],
      [0.49, 0.065],
      [0.52, 0.06],
      [0.545, 0.057],
      [0.568, 0.056],
      [0.601, 0.064],
      [0.626, 0.056],
    ],
    p.skin,
  )
  const neckEnd = b.xyz.length / 3
  const panels = [
    [0.061, 0.181, 0.122],
    [0.084, 0.182, 0.125],
    [0.106, 0.178, 0.124],
    [0.132, 0.175, 0.125, 0.004],
    [0.148, 0.173, 0.116, 0.006],
    [0.182, 0.167, 0.118, 0.003],
    [0.215, 0.162, 0.112],
    [0.265, 0.167, 0.117],
    [0.325, 0.179, 0.132, 0.008],
    [0.369, 0.189, 0.136, 0.008],
    [0.42, 0.194, 0.124],
    [0.46, 0.186, 0.109],
    [0.483, 0.152, 0.091],
    [0.496, 0.096, 0.077],
    [0.495, 0.063, 0.067],
  ]
  const drapeKnit = (x, y, z, a) => {
    const fold = 0.0027 * cos(8 * a + 1.1 * sin(42 * y)) + 0.0014 * sin(63 * y + 3 * a)
    const waist = 1 - ease((y - 0.083) / 0.114)
    const radius = y < 0.08 ? 0.183 : 0.189
    return [
      blend(x * (theo ? 1.08 : 0.95), radius * rectangular(sin(a)) * (theo ? 1.02 : 1), waist) +
        fold * sin(a),
      y,
      blend(z, (y < 0.08 ? 0.126 : 0.132) * rectangular(cos(a)), waist) + fold * cos(a),
      1 + 0.025 * sin(28 * a),
    ]
  }
  b.pattern(panels, p.knit, drapeKnit, 64)
  b.pattern(
    [
      [0.468, 0.106, 0.091],
      [0.485, 0.106, 0.092],
      [0.509, 0.088, 0.082],
      [0.515, 0.064, 0.062],
    ],
    p.rib,
    rib,
    72,
  )
  b.pattern(
    [
      [0.507, 0.089, 0.083],
      [0.512, 0.088, 0.082],
    ],
    p.seam,
  )
  b.pattern(
    [
      [0.014, 0.13, 0.078],
      [0.014, 0.188, 0.13],
      [0.022, 0.197, 0.135],
      [0.058, 0.194, 0.136],
      [0.076, 0.19, 0.133],
      [0.08, 0.157, 0.102],
    ],
    p.rib,
    (x, y, z, a) => {
      const sx = sin(a),
        sz = cos(a)
      const width = sx ? x / sx : 0,
        depth = sz ? z / sz : 0
      return rib(
        width * rectangular(sx) * (theo ? 1.02 : 1),
        y + 0.003 * sin(3 * a),
        depth * rectangular(sz),
        a,
      )
    },
    72,
  )
  if (p.trim) {
    p.trim(b, p)
  } else if (p.name === 'Iris') {
    yoke(b, p, panels, drapeKnit)
    b.pattern(
      [
        [0.49, 0.085, 0.084],
        [0.527, 0.074, 0.071],
        [0.538, 0.064, 0.064],
      ],
      p.rib,
      rib,
      72,
    )
  } else if (p.name === 'Ben') {
    b.cord(
      [
        [0, 0.08, 0.128],
        [0, 0.13, 0.133],
        [0, 0.215, 0.116],
        [0, 0.325, 0.144],
        [0, 0.366, 0.149],
      ],
      0.011,
      p.rib,
    )
    for (const [y, z] of [
      [0.123, 0.144],
      [0.214, 0.127],
      [0.304, 0.149],
      [0.366, 0.16],
    ]) {
      b.round(0, y, z, 0.009, 0.009, 0.006, 0xf6e2b4)
    }
    for (const s of both) {
      b.cord(
        [
          [0.081 * s, 0.495, 0.071],
          [0.06 * s, 0.448, 0.117],
          [0, 0.367, 0.146],
        ],
        0.01,
        p.seam,
      )
    }
  } else if (!theo) {
    b.cord(
      [
        [-0.078, 0.496, 0.076],
        [-0.06, 0.446, 0.121],
        [0, 0.384, 0.149],
        [0.06, 0.446, 0.121],
        [0.078, 0.496, 0.076],
      ],
      0.0018,
      0xe9c170,
    )
    b.round(0, 0.38, 0.149, 0.01, 0.014, 0.004, 0xffdc87)
  }
  const chest = b.attach(parent, 'Knit pullover')
  // Anchor the bottom of the knit to the pelvis and let the shoulders twist.
  // Compress the lower rows during a squat so the hem rides above the thighs.
  if (p.fit) chest.geometry.scale(p.fit, 1, 1 + (p.fit - 1) * 0.44)
  const pos = chest.geometry.attributes.position
  pos.setUsage(THREE.DynamicDrawUsage)
  const rows = [],
    neck = [],
    yokes = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    if (i < neckEnd && y > 0.5) neck.push({ i, at: v(x, y, z), follow: ease((y - 0.5) / 0.1) })
    // Cloth over the shoulder, from the root of the neck out to the sleeve.
    const over = ease((abs(x) - 0.07) / 0.06) * (1 - 0.7 * ease((abs(x) - 0.125) / 0.05)) * ease((y - 0.4) / 0.06)
    if (y >= 0.41 && over) yokes.push({ i, x, y, over, side: Math.sign(x) })
    // The ribs bend between the waist and the shoulders. The shoulders
    // themselves stay put, so arms and neck need no correction.
    if (y < 0.41)
      rows.push({
        i,
        x,
        y,
        z,
        anchor: 1 - ease((y - 0.082) / 0.225),
        rise: 1 - ease((y - 0.014) / 0.326),
        bend: Math.sin(Math.PI * ease((y - 0.09) / 0.32)) * (0.62 - 0.38 * clamp(z / 0.12)),
        side: Math.sin(Math.PI * ease((y - 0.09) / 0.32)),
      })
  }
  const inverse = new THREE.Quaternion(),
    point = v()
  function drape(sit, crouch, walk, draft, round = 0) {
    inverse.copy(chest.quaternion).invert()
    const lift = 0.105 * sit + 0.045 * crouch
    const step = 0.031 * walk * (1 - sit)
    const lean = 0.17 * chest.rotation.z
    for (const { i, x, y, z, anchor, rise, bend, side } of rows) {
      const hem = step + lift * (0.5 + 0.5 * ease((z + 0.06) / 0.105))
      point
        .set(x + 0.007 * draft * rise, y + hem * rise, z + 0.003 * draft * rise * Math.sin(24 * x))
        .sub(chest.position)
        .applyQuaternion(inverse)
      pos.setXYZ(
        i,
        blend(x, point.x, anchor) + lean * side,
        blend(y, point.y, anchor),
        blend(z, point.z, anchor) - round * bend,
      )
    }
    pos.needsUpdate = true
  }
  // The neck belongs to the shoulders at one end and the skull at the other.
  // A stiff one would leave its rim behind whenever the head goes down.
  function crane(head) {
    for (const { i, at, follow } of neck) {
      point.copy(at).sub(headRest).applyQuaternion(head.quaternion).add(head.position)
      pos.setXYZ(i, blend(at.x, point.x, follow), blend(at.y, point.y, follow), blend(at.z, point.z, follow))
    }
    pos.needsUpdate = true
  }
  // It rides up with the collarbone when that arm is raised.
  function shrug(side, lift) {
    for (const { i, x, y, over, side: own } of yokes)
      if (own === side) pos.setXY(i, x - side * 0.012 * lift * over, y + 0.027 * lift * over)
  }
  const pants = new Tailor(p)
  pants.pattern(
    [
      [-0.094, 0.01, 0.01, -0.012],
      [-0.087, 0.06, 0.034, -0.012],
      [-0.072, 0.11, 0.059, -0.011],
      [-0.05, 0.148, 0.082, -0.009],
      [-0.02, 0.17, 0.1, -0.006],
      [0.02, 0.18, 0.11, -0.003],
      [0.062, 0.178, 0.11],
      [0.118, 0.16, 0.104],
      [0.146, 0.149, 0.097],
      [0.162, 0.1, 0.072],
      [0.166, 0, 0],
    ],
    p.pants,
  )
  pants.attach(parent, 'Waist')
  return { chest, drape, crane, shrug }
}

function makeShoe(root, p, side) {
  const f = new Tailor(p)
  const foot = (x, y, z) => [x + side * 0.007 * sin(19 * z), y - 0.086, z]
  f.pattern(
    [
      [0, 0.049, 0.113, 0.046],
      [0.004, 0.058, 0.133, 0.048],
      [0.023, 0.06, 0.135, 0.048],
      [0.029, 0.059, 0.132, 0.048],
    ],
    0xe2d1b9,
    foot,
  )
  f.pattern(
    [
      [0.022, 0.059, 0.132, 0.047],
      [0.038, 0.057, 0.132, 0.047],
      [0.057, 0.054, 0.122, 0.04],
      [0.07, 0.054, 0.101, 0.024],
      [0.082, 0.052, 0.082, 0.008],
      [0.102, 0.051, 0.067, -0.004],
      [0.118, 0.049, 0.055, -0.009],
      [0.12, 0.038, 0.042, -0.01],
    ],
    p.shoes,
    foot,
  )
  f.pattern(
    [
      [0.098, 0.052, 0.07, -0.004],
      [0.111, 0.052, 0.063, -0.008],
    ],
    p.accent,
    foot,
  )
  for (let i = 0; i < 4; ++i) {
    const z = 0.077 + i * 0.015,
      y = 0.094 - 0.086 - i * 0.009
    f.cord(
      [
        [-0.033, y - 0.009, z],
        [0, y + 0.002, z],
        [0.033, y - 0.009, z],
      ],
      0.0032,
      0xfff9e5,
      5,
    )
  }
  return f.attach(root, 'Shoe')
}

// A hand in a window is a few pixels across. Close to, everyone has fingers
// from the same bones as the visitor's own.
function makeHand(root, p, side) {
  if (!p.miniature) return add(root, new THREE.Mesh(castHand(p.skin, side), cloth), 'Hand')
  const h = new Tailor(p)
  h.round(0, 0, 0.044, 0.043, 0.024, 0.061, p.skin, 16, 0.11 * side)
  const thumb = h.xyz.length / 3
  h.cord(
    [
      [-0.023 * side, 0.001, 0.026],
      [-0.043 * side, -0.009, 0.061],
      [-0.047 * side, -0.022, 0.094],
    ],
    (t) => 0.016 - 0.006 * t,
    p.skin,
    9,
  )
  h.round(-0.047 * side, -0.022, 0.094, 0.01, 0.011, 0.011, p.skin)
  const fingers = []
  for (let i = 0; i < 4; i++) {
    fingers.push(h.xyz.length / 3)
    const x = side * (i - 1.5) * 0.019,
      z = [0.145, 0.152, 0.143, 0.128][i],
      y = -0.016 - i * 0.001
    h.cord(
      [
        [x, 0, 0.068],
        [x * 1.1, 0.003, 0.097],
        [x * 1.13, -0.003, z - 0.014],
        [x * 1.12, y, z],
      ],
      (t) => 0.011 - 0.003 * t,
      p.skin,
      8,
      7,
    )
    h.round(x * 1.12, y, z, 0.008, 0.008, 0.008, p.skin, 8)
  }
  // Two independent key presses bend the fingertips from their knuckles.
  // Keep the palm and thumb still and the entire hand in a single draw.
  const g = h.geometry()
  const pos = g.attributes.position
  g.morphTargetsRelative = true
  g.morphAttributes.position = [0, 1].map((finger) => {
    const bend = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let i = fingers[finger]; i < fingers[finger + 1]; i++) {
      const amount = ease((pos.getZ(i) - 0.077) / 0.067)
      bend.setXYZ(i, 0, -0.014 * amount, -0.0035 * amount)
    }
    return bend
  })
  // Curl the fingertips in an arc around the mug handle while the thumb
  // braces its top. Retain the thickness of each finger along the curve.
  const hold = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
  for (let i = thumb; i < pos.count; i++) {
    const y = pos.getY(i),
      z = pos.getZ(i)
    if (i < fingers[0]) {
      const pull = ease((z - 0.035) / 0.059)
      hold.setXYZ(i, 0, -0.015 * pull, -0.025 * pull)
    } else if (z > 0.075) {
      const f = clamp((z - 0.075) / 0.078)
      const bend = f * 1.83,
        radius = 0.033 + y + 0.017 * f * f
      hold.setXYZ(i, 0, radius * cos(bend) - 0.033 - y, 0.075 + radius * sin(bend) - z)
    }
  }
  // Point with the index finger. The others fold and the thumb stays put.
  const point = new THREE.BufferAttribute(hold.array.slice(), 3)
  for (let i = thumb; i < fingers[1]; i++) point.setXYZ(i, 0, 0, 0)
  g.morphAttributes.position.push(hold, point)
  return add(root, new THREE.Mesh(g, cloth), 'Hand')
}

function makeCup(root, p) {
  const c = new Tailor()
  c.pattern(
    [
      [-0.054, 0.001],
      [-0.053, 0.034],
      [-0.045, 0.042],
      [0.044, 0.05],
      [0.052, 0.05],
      [0.054, 0.045],
      [0.037, 0.044],
    ],
    0xf5e8d3,
  )
  c.pattern(
    [
      [0.037, 0.045],
      [0.038, 0],
    ],
    0x4f2a22,
  )
  c.pattern(
    [
      [-0.032, 0.0435],
      [-0.009, 0.046],
    ],
    p.accent,
  )
  c.cord(
    [
      [-0.042, 0.036, 0],
      [-0.078, 0.028, 0],
      [-0.082, -0.004, 0],
      [-0.04, -0.027, 0],
    ],
    0.008,
    0xf4e6d3,
  )
  return c.attach(root, 'Coffee')
}

// Clothbound field guide. The page block curves up out of the gutter, and
// the cover art and the print follow the two different surfaces of the book.
function makeBook(root, index) {
  const b = new Tailor()
  const cover = [0x2e6968, 0xa04935, 0x425486][index % 3]
  const gold = 0xf5c478
  const PI = Math.PI
  const page = (x) => -0.018 - 0.28 * x - 0.013 * sin((PI * x) / 0.155)
  b.cord(
    [
      [0, -0.115, -0.005],
      [0, 0.115, -0.005],
    ],
    0.011,
    cover,
    14,
  )
  for (const y of [-0.098, -0.086, 0.086, 0.098]) {
    b.cord(
      [
        [0, y, -0.005],
        [0, y + 0.003, -0.005],
      ],
      0.0115,
      gold,
      14,
    )
  }
  for (const s of both) {
    // Loft a closed, slightly rounded cross section from bottom to top.
    function block(width, height, front, back, color) {
      const rows = [
        [-height, 0],
        [-height, 1],
        [-height + 0.003, 1],
        [height - 0.003, 1],
        [height, 1],
        [height, 0],
      ]
      const n = 22
      const center = (front(width / 2) + back(width / 2)) / 2
      b.surface(n * 2 + 2, rows.length - 1, color, (u, t) => {
        const [y, scale] = rows[Math.round(t * (rows.length - 1))]
        const i = Math.round((s === 1 ? u : 1 - u) * (2 * n + 2)) % (2 * n + 2)
        const x = (width * (i <= n ? i : 2 * n + 1 - i)) / n
        const z = i <= n ? front(x) : back(x)
        return [s * blend(width / 2, x, scale), y, blend(center, z, scale)]
      })
    }
    const face = (x) => -0.28 * x
    block(0.16, 0.115, face, (x) => face(x) - 0.005, cover)
    block(0.155, 0.11, (x) => face(x) - 0.004, page, 0xffe9bf)
    // Faint horizontal type lines, a chapter heading and a gilt border.
    for (let j = 0; j < 15; j++) {
      const y = 0.064 - j * 0.01
      const end = 0.135 - (j % 5 === 4 ? 0.036 : 0.005 * (j % 3))
      b.surface(
        12,
        1,
        0xac8970,
        (u, t) => {
          const x = blend(0.022, end, u)
          return [x * s, y - t * 0.002 * s, page(x) - 0.0005]
        },
        false,
      )
    }
    for (const y of [-0.104, 0.104]) {
      b.cord(
        [
          [0.016 * s, y, face(0.016)],
          [0.15 * s, y, face(0.15)],
        ],
        0.0014,
        gold,
      )
    }
    for (const x of [0.016, 0.15]) {
      b.cord(
        [
          [x * s, -0.104, face(x)],
          [x * s, 0.104, face(x)],
        ],
        0.0014,
        gold,
      )
    }
    b.round(0.083 * s, 0.075, face(0.083), 0.015, 0.015, 0.005, gold)
    b.round(0.078 * s, 0.085, page(0.078), 0.008, 0.008, 0.003, cover)
    for (let j = 0; j < 4; j++) {
      const y = 0.025 - j * 0.017
      b.cord(
        [
          [s * 0.031, y - 0.008, face(0.031)],
          [s * 0.056, y + 0.01, face(0.056)],
          [s * 0.091, y - 0.002, face(0.091)],
          [s * 0.133, y + 0.013, face(0.133)],
        ],
        0.0023,
        gold,
      )
    }
  }
  b.cord(
    [
      [-0.008, -0.084, -0.012],
      [-0.008, -0.115, -0.011],
      [-0.005, -0.134, 0.004],
      [0.002, -0.149, 0.018],
    ],
    0.004,
    0xc94737,
  )
  return b.attach(root, 'Field guide')
}

export function createPerson(look = 0, { miniature = false } = {}) {
  const index = faceOf(look)
  const theo = index % 2 === 1
  const original = palettes[index]
  const p = { ...original, miniature, frames: glassesOf(look) }
  for (const key of ['knit', 'seam', 'rib']) p[key] = { base: original[key], yarn: key }
  const root = new THREE.Group()
  root.name = p.name
  const pelvis = add(root, new THREE.Bone(), 'Pelvis')
  const { chest, drape, crane, shrug } = makeBody(pelvis, p, theo)
  const head = add(chest, new THREE.Bone(), 'Head')
  head.position.copy(headRest)
  const [width, height] = p.shape ?? [1, 1]
  head.scale.set(0.94 * width, 0.94 * height, 0.94)
  const { gaze, speak } = makeFace(head, p, theo)
  const cup = miniature ? new THREE.Group() : makeCup(root, p)
  const book = miniature ? new THREE.Group() : makeBook(root, index)
  const grip = new THREE.Quaternion()
  const sides = both.map((side) => ({
    side,
    arm: makeLimb(root, p, {
      arm: true,
      theo,
      side,
      trunk: chest,
      anchor: v((theo ? 0.181 : 0.168) * side * (p.fit ?? 1), 0.419, 0),
    }),
    leg: makeLimb(root, p, { arm: false, theo, side, trunk: pelvis, anchor: v(0.091 * side, 0, 0) }),
    hand: makeHand(root, p, side),
    hold: new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(v(-side * 0.87, 0.36, 0.33), v(), v(side * 0.46, 0.17, 0.88)),
    ),
    shoe: makeShoe(root, p, side),
  }))
  // The opaque rigs normally share one material. Give each person a
  // private wash only while crossing the edge of an entrance or exit.
  const wash = fabric(cloth.clone())
  wash.transparent = true
  const parts = []
  root.traverse((part) => {
    if (part.material === cloth) parts.push(part)
  })
  const garments = parts.filter((part) => part.geometry.userData.yarn)
  let wearing = outfit(index)
  function wear(next) {
    const swatch = outfit(next)
    if (wearing === swatch) return
    wearing = swatch
    for (const { geometry } of garments) {
      const colors = geometry.attributes.color
      for (const { offset, key, shade } of geometry.userData.yarn) {
        const c = new THREE.Color(swatch[key] ?? original[key])
        for (let i = 0; i < shade.length; i++)
          colors.setXYZ(offset + i, c.r * shade[i], c.g * shade[i], c.b * shade[i])
      }
      colors.needsUpdate = true
    }
  }
  wear(look)
  const hip = v(),
    shoulder = v(),
    pole = v(),
    target = v(),
    handEuler = new THREE.Euler()
  const pose = ({
    time = 0,
    still = false,
    visitor,
    contact: targetGaze,
    settle = 0,
    pagePause = 0,
    softBlink = 0,
    habit,
    reach: reachWeight = 0,
    handBeat = 0,
    tilt = 0,
    station = 0,
    draft = 0,
    document: notes = 0,
    passing = 0,
    opacity = 1,
    attention = 0,
    nod = 0,
    incline = 0,
    walk = 0,
    stride = 0,
    feet,
    drive = 0,
    sit = 0,
    cushionHeight = 0.46,
    transfer,
    talk = 0,
    ponder = 0,
    listen = 0,
    type = 0,
    mouse = 0,
    wave = 0,
    offer = 0,
    handoff,
    point,
    share,
    stretch = 0,
    coffee = 0,
    brew,
    reading = 0,
    glance = 0,
    look = 0,
  } = {}) => {
    if (wash.opacity !== opacity) {
      for (const part of parts) {
        part.material = opacity < 1 ? wash : cloth
        part.castShadow = opacity >= 0.5
      }
      wash.opacity = opacity
    }
    const t = time * (p.name === 'Ben' ? 0.88 : p.name === 'Iris' ? 1.09 : 1) + index * 1.76,
      breath = sin(2.08 * t)
    const phase = ((stride % TAU) + TAU) % TAU
    const across = sin(phase - 0.04) * walk,
      swing = cos(phase + 0.07) * walk
    const load = cos(2 * phase - 0.36)
    look += passing
    const collect = coffee * (1 - (brew?.lift ?? 1))
    const lean = 0.116 * walk + 0.088 * drive + 0.012 * walk * load + 0.125 * collect + 0.052 * glance
    const crouch = 4 * sit * (1 - sit)
    const fold = transfer?.fold ?? crouch * 0.55
    // On a floor cushion the knees come up in front. Rest things on them.
    const low = sit * clamp((0.4 - cushionHeight) / 0.25)
    const rest = clamp(stretch) * (1 - walk) * (1 - wave) * (1 - coffee)
    const thinking = clamp(ponder) * sit
    const keys = clamp(type + thinking)
    const pointing = mouse * type * sit * (1 - (visitor?.eyes ?? 0))
    const read = clamp(reading) * (1 - coffee)
    const contact = still || visitor || attention || wave ? undefined : targetGaze
    const pause = still ? 0 : pagePause * read
    const shift = still || visitor || contact ? 0 : settle * type * sit
    const releaseBack = abs(shift)
    // In a quiet moment, transfer weight onto one leg, then release the
    // opposite heel. Keep the pelvis on the cushion when seated. Props,
    // directed attention and choreographed steps own their contact points.
    let balance = 0,
      heel = 0
    if (!(still || feet || transfer || visitor || contact || habit || handoff || point || brew)) {
      const task = max(walk, abs(drive), crouch, keys, read, rest, coffee, abs(offer), reachWeight, notes)
      const free = 1 - clamp(max(task, wave, attention, talk, listen, abs(look), glance))
      if (free) {
        const cycle = t % 25
        balance = free * (pulse(cycle, 2, 3.27, 5.35, 6.8) - pulse(cycle, 15, 16.56, 19.14, 20.31))
        heel = free * (pulse(cycle, 2.73, 3.54, 5.21, 6.01) - pulse(cycle, 15.83, 16.76, 18.99, 19.72))
      }
    }
    const stand = balance * (1 - sit)
    const recline = balance * sit
    const engaged = contact?.listen ?? 0
    const sip = brew?.sip ?? coffee * ease((sin(t * 1.69 - 0.65) + 0.45) * 0.85)
    pelvis.position.set(
      0.038 * across + 0.016 * drive + 0.023 * shift + 0.045 * stand + 0.012 * recline,
      blend(0.912 - walk * (0.012 + 0.012 * load) - 0.009 * drive - 0.009 * abs(stand), 0.105 + cushionHeight, sit),
      0.053 * fold - 0.02 * sit + 0.017 * walk + 0.021 * drive,
    )
    pelvis.rotation.set(0.083 * fold, -0.119 * swing, 0.044 * across + 0.055 * stand)
    chest.position.y = 0.0025 * breath + 0.011 * releaseBack
    chest.rotation.set(
      0.02 +
        lean +
        0.085 * sit +
        0.064 * keys +
        0.071 * thinking +
        0.37 * fold +
        0.031 * listen +
        0.062 * engaged +
        0.107 * pause -
        0.083 * abs(recline) -
        0.125 * releaseBack -
        0.14 * rest,
      0.119 * swing +
        0.122 * walk * cos(phase - 0.12) +
        0.19 * look +
        0.052 * shift -
        0.056 * balance -
        0.059 * pause +
        0.046 * sin(3 * t) * talk +
        0.51 * (brew?.lift ?? 0) -
        0.106 * pointing,
      -0.066 * shift -
        0.086 * stand -
        0.06 * recline -
        0.079 * across -
        0.046 * thinking +
        0.014 * sin(1.7 * t) +
        0.063 * rest * sin(t * 1.53),
    )
    // A back rounds over a keyboard or a page and opens out in a stretch.
    drape(
      sit,
      crouch,
      walk,
      draft,
      0.012 * sit + 0.02 * keys + 0.022 * read + 0.03 * fold + 0.016 * listen + 0.02 * collect - 0.03 * rest - 0.022 * releaseBack,
    )
    head.rotation.set(
      (visitor?.pitch ?? 0) +
        (contact?.pitch ?? 0) +
        0.051 * releaseBack -
        0.018 * abs(recline) -
        0.075 -
        0.21 * attention +
        0.22 * nod -
        0.48 * lean +
        incline +
        0.03 * breath -
        0.05 * keys -
        0.032 * thinking -
        0.29 * fold -
        0.025 * sit +
        (contact ? 0 : 0.046 * listen * sin(3 * t)) +
        0.044 * talk * sin(4 * t) -
        0.087 * sip -
        0.095 * rest +
        0.045 * wave * sin(t * 4) +
        0.31 * collect +
        max(0.65 * glance, read * (0.72 + 0.027 * sin(t * 1.84))),
      (visitor?.yaw ?? 0) +
        (contact?.yaw ?? 0) -
        0.097 * balance -
        0.238 * pause -
        0.071 * shift +
        look * 0.81 -
        0.106 * walk * cos(phase - 0.22) +
        0.044 * sin(1.23 * t) +
        read * 0.048 * sin(t * 2.24) +
        0.15 * (brew?.lift ?? 0) +
        0.073 * pointing -
        0.48 * glance * type,
      0.028 * sin(1.8 * t) -
        0.04 * balance -
        0.103 * thinking +
        (contact?.tilt ?? 0.073 * listen) +
        0.071 * wave +
        0.092 * pause +
        0.142 * shift,
      'YXZ',
    )
    // The neck shares every nod and tilt, so the head travels with it
    // instead of turning about its own middle.
    const bow = 0.55 * head.rotation.x,
      sway = 0.5 * head.rotation.z
    head.position.set(-0.12 * sin(sway), 0.683 + 0.018 * max(0, bow), 0.015 + 0.13 * sin(bow))
    crane(head)
    const keysActive = type * (1 - (visitor?.eyes ?? 0)) * (1 - releaseBack)
    gaze(t, {
      look,
      attention,
      listen,
      talk,
      thinking,
      rest,
      read,
      typing: keysActive,
      still,
      visitor,
      contact,
      pause,
      softBlink,
    })
    speak(t, talk, max(pause, contact?.smile ?? 0))
    cup.visible = !!brew || coffee > 0.025
    if (!cup.visible) cup.position.copy(pelvis.position)
    book.visible = read > 0.27
    if (read > 0) {
      const lift = ease((read - 0.32) / 0.68)
      book.scale.setScalar(ease((read - 0.27) / 0.36))
      book.position.set(
        0.008 * sin(t),
        pelvis.position.y + 0.071 + 0.3 * lift + 0.007 * breath - 0.097 * pause,
        0.312 + 0.072 * lift,
      )
      book.rotation.set(
        0.28 + 0.26 * lift + 0.02 * breath + 0.19 * pause,
        0.04 * sin(t * 0.78),
        0.03 * sin(t * 1.1),
      )
      if (share) {
        // Lower the open book, lay it back and turn it to the other reader.
        const open = share.weight * lift
        book.position.y -= 0.085 * open * (1 - low)
        book.position.x += 0.4 * sin(share.yaw) * open
        book.position.z -= 0.4 * (1 - cos(share.yaw)) * open
        book.rotation.x += 0.42 * open * (1 - 0.6 * low)
        book.rotation.y += share.yaw * open
      }
    } else book.position.copy(pelvis.position)
    for (const { side: s, leg, arm, hand, shoe, hold } of sides) {
      const step = feet ? feet[s > 0 ? 1 : 0] : footfall(phase, s)
      const weight = feet ? 1 : walk
      const pitchFoot = step.pitch * weight + max(0, -s * heel) * (0.094 + 0.059 * sit)
      const shoeYaw = step.yaw * weight + s * (0.085 * (1 - walk) + 0.105 * sit)
      const toe = pitchFoot > 0
      // Contact rolls from the sole's flat edge to its rounded outer lip.
      // Keep that pivot fixed in the world throughout the weight transfer.
      const y = cos(pitchFoot),
        z = sin(pitchFoot)
      const edge = toe ? 0.159 : -0.067
      const lip = toe ? 0.181 : -0.085
      const ankleHeight = max(0.086 * y + edge * z, 0.082 * y + lip * z)
      const rollFoot = 0.086 * z + edge * (1 - y)
      const foot = shoe.position
      foot.set(
        blend(0.098 * s, step.x, weight) + rollFoot * sin(shoeYaw) + s * 0.026 * sit,
        ankleHeight + step.lift * weight,
        blend(blend(0.03 * s, step.z, weight), 0.421 + 0.052 * s, sit) +
          rollFoot * cos(shoeYaw) +
          0.128 * crouch,
      )
      shoe.rotation.set(pitchFoot, shoeYaw, 0, 'YXZ')
      if (transfer && transfer.phase < 1) {
        // Set one foot and then the other before the hips leave the seat.
        // Subtract the chair's displacement in world space, including when
        // the playhead is reversed to return to the desk.
        const set = ease((transfer.phase - (s > 0 ? 0.065 : 0.01)) / 0.3)
        foot.z = 0.03 * s + transfer.setback + (1 - set) * (0.421 + s * 0.022)
        foot.x = s * (0.098 + 0.026 * (1 - set))
        foot.y += 0.024 * sin(Math.PI * set)
        shoe.rotation.y = s * (0.085 + 0.105 * (1 - set))
      }
      hip
        .set(0.091 * s, 0, 0)
        .applyQuaternion(pelvis.quaternion)
        .add(pelvis.position)
      leg(hip, foot, pole.set(0.087 * s, 0, 1), sit)

      shoulder
        .set((theo ? 0.181 : 0.168) * s * (p.fit ?? 1), 0.419, 0)
        .applyQuaternion(chest.quaternion)
        .add(chest.position)
        .applyQuaternion(pelvis.quaternion)
        .add(pelvis.position)
      const wrist = hand.position
      // The shoulder leads the hand. The elbow folds a little more on
      // the forward swing and opens as the arm passes behind the hip.
      const pendulum = -s * cos(phase - 0.27) * walk
      const carry = max(0, pendulum)
      wrist.set(
        s * (0.236 * (p.fit ?? 1) + 0.012 * walk - 0.033 * carry) + 0.031 * across + 0.05 * stand,
        shoulder.y - 0.538 + 0.038 * pendulum ** 2 + 0.076 * carry ** 2,
        blend(0.082, shoulder.z + 0.052, walk) + 0.219 * pendulum,
      )
      let pitch = 1.3 + 0.33 * s * cos(phase - 0.43) * walk,
        yaw = -0.053 * s,
        roll = -1.28 * s
      // Blend wrist targets before solving the elbow, to keep gestures continuous.
      // Whatever no gesture has claimed hangs with its fingers together.
      let loose = 1
      function reach(amount, x, y, z, rx, ry, rz) {
        loose *= 1 - amount
        wrist.lerp(target.set(x, y, z), amount)
        pitch = blend(pitch, rx, amount)
        yaw = blend(yaw, ry, amount)
        roll = blend(roll, rz, amount)
      }
      reach(sit, 0.133 * s, 0.285 + cushionHeight + 0.08 * low, 0.134 + 0.13 * low, 0.34, -0.29 * s, -0.18 * s)
      // Hands clear the outer thighs until the knees are safely below the lap.
      wrist.x += s * 0.114 * crouch
      wrist.y += 0.132 * crouch
      wrist.z += 0.105 * fold
      pitch -= 0.36 * crouch
      yaw += 0.15 * s * crouch
      const tap = sin(t * (9.4 + 0.54 * s) + s * 1.4 + 0.73 * sin(t * 3.2 + s))
      const cursor = s < 0 ? pointing : 0
      const tapping = keysActive * (1 - pointing)
      hand.morphTargetInfluences[0] = tapping * max(0, tap) + cursor * 0.34 * max(0, sin(t * 4.8)) ** 8
      hand.morphTargetInfluences[1] = tapping * max(0, -tap)
      reach(
        keys,
        0.111 * s + 0.012 * sin(3 * t + 0.54 * s),
        0.817 + 0.001 * tap,
        0.368 + 0.007 * sin(3 * t + s),
        0.142,
        -0.21 * s,
        0,
      )
      const release = sin(keys * Math.PI)
      wrist.y += 0.079 * release
      wrist.z -= 0.056 * release
      if (cursor) {
        // The mouse is off the left edge of the keyboard. Clear the
        // keycaps in an arc, land the palm, then curl the index finger.
        reach(cursor, -0.284, 0.817, 0.397, 0.1, -0.14, 0.06)
        wrist.y += 0.047 * sin(Math.PI * cursor)
        wrist.z -= 0.024 * sin(Math.PI * cursor)
      }
      if (notes) reach(notes, s * 0.136, 0.924, 0.331, -0.37, -0.1 * s, -0.72 * s)
      if (habit === 'drink' && s < 0) {
        const point = mugPoint(station, handBeat, tilt)
        reach(reachWeight, point.x - 0.055, point.y + 0.049, point.z - 0.041, -0.23, -0.06, 1.44)
      }
      if (habit === 'water' && s > 0)
        reach(
          reachWeight,
          0.476 - 0.048 * handBeat,
          1.066 + 0.058 * handBeat,
          0.411,
          -0.13,
          0.21,
          -1.53 + handBeat * 0.7,
        )
      if (habit === 'tidy' && s > 0)
        reach(reachWeight, 0.193 - 0.125 * handBeat, 0.827, 0.347, 0.19, 0.23, -0.12)
      if (habit === 'glasses' && s > 0) {
        const temple = target
          .set(0.122, 0.005, 0.134)
          .applyQuaternion(head.quaternion)
          .add(head.position)
          .applyQuaternion(chest.quaternion)
          .add(chest.position)
          .applyQuaternion(pelvis.quaternion)
          .add(pelvis.position)
        reach(
          reachWeight,
          temple.x + 0.073,
          temple.y - 0.114 + 0.016 * tilt,
          temple.z + 0.035,
          -1.17,
          -0.47,
          -1.55,
        )
        wrist.x += 0.15 * sin(Math.PI * reachWeight)
      }
      const prop = s > 0 ? thinking : 0
      if (prop) {
        // Follow the chin through the lean and breath, bringing the hand
        // back over the lip of the desk on an arc before turning it up.
        const chin = target
          .set(0.055, -0.139, 0.079)
          .applyQuaternion(head.quaternion)
          .add(head.position)
          .applyQuaternion(chest.quaternion)
          .add(chest.position)
          .applyQuaternion(pelvis.quaternion)
          .add(pelvis.position)
        reach(prop, chin.x + 0.025, chin.y - 0.119, chin.z + 0.014, -1.38, -0.39, -1.29)
        wrist.x += 0.055 * sin(prop * Math.PI)
        wrist.z += 0.029 * sin(prop * Math.PI)
      }
      // Offer an open palm on the leading beat. The other wrist follows
      // a moment later, then both soften between phrases.
      const beat = 0.5 + 0.5 * sin(t * 3.18 - (s > 0 ? 0 : 0.85) + 0.43 * sin(t * 1.2))
      const phrase = ease(0.5 + 0.5 * sin(t * 1.53 - 0.42))
      const gesture = talk * (s > 0 ? 0.95 - 0.15 * phrase : 0.16 + 0.6 * phrase)
      reach(
        gesture,
        s * (0.228 + 0.07 * beat),
        shoulder.y - 0.252 + 0.08 * sit + 0.103 * beat,
        0.356 + 0.043 * beat,
        -0.11 - 0.34 * beat,
        -s * 0.32,
        -s * (2.29 + 0.44 * beat),
      )
      const pass = max(0, s * offer)
      reach(pass, s * 0.448, shoulder.y + 0.012, 0.214, -0.23, s * 0.65, -s * 2.82)
      if (handoff?.side === s)
        reach(handoff.weight, handoff.x, handoff.y, handoff.z, -0.05, handoff.yaw, -s * Math.PI)
      const indicate = point?.side === s ? point.weight : 0
      if (indicate) {
        reach(indicate, point.x, point.y, point.z, point.pitch, point.yaw, 0.12 * s)
        wrist.y += 0.06 * sin(Math.PI * indicate)
      }
      const trace = share?.side === s ? share.point * read : 0
      hand.morphTargetInfluences[3] = max(indicate, trace)
      const hello = s < 0 ? wave : 0
      if (hello) {
        // Two quick waves, then relax the elbow with the hand still up.
        // The wrist trails the forearm by a fraction of a beat.
        const lift = still ? 0.76 : ease((cos(t * 0.89) + 0.12) / 0.78)
        const swing = t * 6 + 0.34 * sin(t * 1.78)
        reach(
          hello,
          -0.356 + 0.058 * lift * sin(swing),
          shoulder.y + 0.159 + lift * (0.109 + 0.014 * sin(t * 4)),
          shoulder.z + 0.159 - 0.034 * lift,
          -1.43,
          0.08 * lift * sin(swing),
          -0.36 * lift * sin(swing - 0.55),
        )
        wrist.x -= 0.12 * sin(Math.PI * hello)
      }
      // Lift outwards in an arc before reaching overhead to clear the face.
      const extend = rest + s * 0.43 * rest * (1 - rest)
      reach(
        extend,
        shoulder.x + s * 0.093,
        shoulder.y + 0.515 + 0.018 * s,
        shoulder.z + 0.058,
        -1.46,
        -0.18 * s,
        -0.31 * s,
      )
      const arc = sin(Math.PI * extend)
      wrist.x += s * 0.292 * arc
      wrist.z += 0.09 * arc
      const carrying = brew?.carry
      const drink = s === (carrying ? -1 : 1) ? coffee : 0
      const holdingHandle = (habit === 'drink' && s < 0) || (habit === 'water' && s > 0)
      hand.morphTargetInfluences[2] = max(drink, prop * 0.9, holdingHandle ? reachWeight : 0)
      if (s === (carrying ? -1 : 1) && cup.visible) {
        const lip = target
          .set(0, -0.094 * height, 0.146)
          .applyQuaternion(head.quaternion)
          .add(head.position)
          .applyQuaternion(chest.quaternion)
          .add(chest.position)
          .applyQuaternion(pelvis.quaternion)
          .add(pelvis.position)
        const lift = brew?.lift ?? 1
        const liftOff = carrying ? mugPoint(station, 0, 0) : null
        const x = blend(carrying ? blend(liftOff.x, -0.232, brew.grip) : blend(brew?.x ?? 0, 0.245, lift), lip.x, sip)
        const y = blend(
          carrying ? blend(liftOff.y + .055,pelvis.position.y + 0.279 + 0.006 * swing,brew.grip) + .075*sin(Math.PI*brew.grip) :
            blend(0.964, 1.17, lift) + 0.052 * sin(lift * Math.PI),
          lip.y - 0.036, sip)
        const z = blend(carrying ? blend(liftOff.z, .278, brew.grip) : blend(brew?.z ?? 0, 0.283, lift), lip.z + 0.049, sip)
        reach(drink, x + s*0.08, y - 0.008, z - 0.063, 0, 0, -s*Math.PI / 2)
        wrist.y += 0.119 * sin(Math.PI * drink)
        cup.position.set(x, y, z)
        cup.rotation.set(-0.33 * sip, carrying ? 0 : Math.PI + (brew?.yaw ?? 0), 0)
        cup.scale.setScalar(brew && !brew.carry ? 1 : ease(drink * 5))
      }
      hand.quaternion.setFromEuler(handEuler.set(pitch, yaw, roll, 'YXZ'))
      if (read > 0) {
        const take = ease(read / 0.65)
        target
          .set(0.199 * s, -0.102, -0.055)
          .applyQuaternion(book.quaternion)
          .add(book.position)
        wrist.lerp(target, take)
        hand.quaternion.slerp(grip.multiplyQuaternions(book.quaternion, hold), take)
        if (trace) {
          // Follow a line down the page with one finger, just off the paper.
          target
            .set(s * (0.13 - 0.02 * sin(t * 2.1)), 0.02 - 0.03 * sin(t * 0.9), -0.17)
            .applyQuaternion(book.quaternion)
            .add(book.position)
          wrist.lerp(target, trace)
          handEuler.set(0.75, -0.35 * s + share.yaw, 0.2 * s, 'YXZ')
          hand.quaternion.slerp(grip.setFromEuler(handEuler), trace)
        }
      }
      const shape = hand.morphTargetInfluences
      if (shape.length > 4) shape[4] = loose * (1 - clamp(read / 0.65)) * (1 - max(shape[2], shape[3]))
      // Support the forearm across the bevel without burying the cuff in
      // the desk. Let the elbow fold inward again as hands return to lap.
      pole.set(
        s * (0.52 + 0.52 * drink + 0.63 * keys - 0.59 * prop),
        -0.84 + (0.835 + 0.46 * abs(look)) * keys - 1.2 * prop + 0.095 * pointing,
        -0.94 + 0.14 * keys + 0.27 * prop,
      )
      shrug(s, arm(shoulder, wrist, pole, sit))
    }
  }
  pose()
  return { root, pose, wear }
}
