// Authored in metres, +Y up. The actor's forward direction is local +Z.
import * as THREE from './three.js'

const TAU = Math.PI * 2
const { sin, cos, sqrt, exp, abs, max, min } = Math
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const blend = (a, b, t) => a + (b - a) * t
const clamp = (t) => min(1, max(0, t))
const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))
const both = [-1, 1]
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 })
const palettes = [
  {
    name: 'Maya',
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
]

// Each moving part shares one indexed, vertex-colored mesh, including its trim.
class Tailor {
  xyz = []
  colors = []
  indices = []

  surface(n, m, color, sample, closed = true) {
    const offset = this.xyz.length / 3
    const cols = closed ? n : n + 1
    const c = new THREE.Color(color)
    for (let j = 0; j <= m; ++j) {
      for (let i = 0; i < cols; ++i) {
        const [x, y, z, shade = 1] = sample(i / n, j / m)
        this.xyz.push(x, y, z)
        this.colors.push(c.r * shade, c.g * shade, c.b * shade)
        if (i === n || j === m) continue
        const a = offset + j * cols + i
        const b = offset + j * cols + ((i + 1) % cols)
        this.indices.push(a, b, a + cols, b, b + cols, a + cols)
      }
    }
  }

  // Loft a pattern through sections [height, half-width, half-depth, front offset].
  pattern(rows, color, adjust, n = 36) {
    this.surface(n, rows.length - 1, color, (u, t) => {
      const [y, w, d = w, z = 0] = rows[Math.round(t * (rows.length - 1))]
      const a = u * TAU
      const p = [sin(a) * w, y, cos(a) * d + z]
      return adjust ? adjust(...p, a, t) : p
    })
  }

  round(x, y, z, w, h, d, color, n = 12, tilt = 0) {
    this.surface(n, Math.ceil(n * 0.65), color, (u, t) => {
      const a = TAU * u,
        b = Math.PI * (t - 0.5)
      const i = sin(a) * cos(b) * w,
        j = sin(b) * h
      return [x + cos(tilt) * i - sin(tilt) * j, y + sin(tilt) * i + cos(tilt) * j, z + d * cos(a) * cos(b)]
    })
  }

  cord(points, radius, color, sides = 6, steps = points.length * 2) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => v(...p)))
    const path = curve.getSpacedPoints(steps)
    const { normals, binormals } = curve.computeFrenetFrames(steps, false)
    this.surface(sides, steps, color, (u, t) => {
      const i = Math.round(t * steps),
        a = u * TAU
      const r = typeof radius === 'function' ? radius(t) : radius
      return path[i]
        .clone()
        .addScaledVector(normals[i], cos(a) * r)
        .addScaledVector(binormals[i], sin(a) * r)
        .toArray()
    })
  }

  geometry() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    return geo
  }

  attach(parent, name) {
    return add(parent, new THREE.Mesh(this.geometry(), cloth), name)
  }
}

function add(parent, obj, name) {
  obj.name = name
  obj.castShadow = obj.receiveShadow = true
  parent.add(obj)
  return obj
}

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
    0.024 * gaussian(0, -0.05, 0.021, 0.018) +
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

function makeFace(head, p, theo) {
  const f = new Tailor(),
    eyes = new Tailor(),
    mouth = new Tailor()
  f.surface(72, 46, p.skin, (u, t) => {
    const a = TAU * u,
      y = blend(-0.158, 0.168, t)
    const i = max(
      1,
      cheek.findIndex((row) => row[0] >= y),
    )
    const lo = cheek[i - 1],
      hi = cheek[i],
      s = (y - lo[0]) / (hi[0] - lo[0])
    const x = sin(a) * blend(lo[1], hi[1], s)
    const z = blend(lo[3] || 0, hi[3] || 0, s) + cos(a) * blend(lo[2], hi[2], s)
    return [x, y, z + (cos(a) > 0 ? sculpt(x, y) : 0)]
  })
  for (const side of both) {
    f.round(0.133 * side, -0.035, 0.001, 0.024, 0.038, 0.019, p.skin, 14, side * -0.25)
    f.round(0.141 * side, -0.035, 0.015, 0.011, 0.021, 0.006, p.blush, 12, side * -0.22)
    if (!theo) {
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
    const z = faceZ(x0, y0)
    eyes.round(x0, y0 + 0.001, z + 0.005, 0.0155, 0.0155, 0.0076, 0x48291e, 16)
    eyes.round(x0, y0 + 0.002, z + 0.01, 0.0115, 0.0125, 0.004, 0x211c23)
    eyes.round(x0 - 0.004, y0 + 0.008, z + 0.014, 0.004, 0.004, 0.0025, 0xfffdf1, 8)
    const lid = Array.from({ length: 9 }, (_, i) =>
      arc(x0 + side * (i / 8 - 0.5) * 0.061, y0 + 0.017 * sin((i / 8) * Math.PI) ** 0.72, 0.0036),
    )
    eyes.cord(lid, (t) => 0.001 + 0.0025 * sin(t * Math.PI), 0x321c21)
    f.cord(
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
    f.round(0.012 * side, -0.059, 0.157, 0.0045, 0.002, 0.003, 0x72372a, 8)
    if (theo) {
      const lens = Array.from({ length: 29 }, (_, i) => {
        const a = (i * TAU) / 28,
          power = (x) => Math.sign(x) * abs(x) ** 0.83
        return [x0 + 0.043 * power(sin(a)), -0.01 + 0.037 * power(cos(a)), 0.15 - 0.009 * side * sin(a)]
      })
      f.cord(lens, 0.0043, 0x392f32, 7, 35)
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
  if (theo) {
    f.cord(
      [
        [-0.01, -0.006, 0.156],
        [0, -0.002, 0.158],
        [0.01, -0.006, 0.156],
      ],
      0.0038,
      0x463736,
    )
    f.surface(
      42,
      10,
      0x51352b,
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
  mouth.cord(smiles(-0.01, 0.0045), (t) => 0.001 + 0.003 * sin(t * Math.PI), p.lip)
  f.attach(head, 'Face')
  return { eyes: eyes.attach(head, 'Lids'), mouth: mouth.attach(head, 'Smile') }
}

function makeHair(head, p, theo) {
  const hair = new Tailor()
  const line = (a) => 0.108 * cos(a) - 0.021 + 0.011 * sin(2 * a)
  hair.surface(54, 15, p.hair, (u, t) => {
    const a = u * TAU,
      y = blend(line(a), 0.19, t)
    const r = sqrt(max(0.0001, 1 - ((y - 0.016) / 0.174) ** 2))
    return [0.143 * r * sin(a), y, 0.148 * r * cos(a) - 0.01]
  })
  if (!theo) {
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
    hair.surface(54, 8, 0x90bba3, (u, t) => {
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
  hair.attach(head, 'Hair')
}

function makeBody(parent, p, theo) {
  const b = new Tailor()
  const rib = (x, y, z, a) => [x, y, z, 0.92 + 0.08 * cos(36 * a)]
  b.pattern(
    [
      [0.407, 0.074],
      [0.49, 0.065],
      [0.568, 0.056],
      [0.601, 0.064],
    ],
    p.skin,
  )
  b.pattern(
    [
      [0.03, 0.181, 0.125],
      [0.073, 0.182, 0.125],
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
    ],
    p.knit,
    (x, y, z, a) => {
      const fold = 0.0027 * cos(8 * a + 1.1 * sin(42 * y)) + 0.0014 * sin(63 * y + 3 * a)
      return [x * (theo ? 1.08 : 0.95) + fold * sin(a), y, z + fold * cos(a), 1 + 0.025 * sin(28 * a)]
    },
    64,
  )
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
      [-0.042, 0.144, 0.091],
      [-0.04, 0.19, 0.131],
      [-0.032, 0.195, 0.132],
      [0.036, 0.195, 0.135],
      [0.045, 0.16, 0.11],
    ],
    p.rib,
    (x, y, z, a) => rib(x * (theo ? 1.05 : 1), y + 0.009 * sin(3 * a), z, a),
    72,
  )
  if (!theo) {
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
  const pants = new Tailor()
  pants.pattern(
    [
      [-0.091, 0.037, 0.027, -0.019],
      [-0.072, 0.133, 0.068, -0.019],
      [-0.059, 0.163, 0.088, -0.019],
      [-0.029, 0.178, 0.098, -0.014],
      [0.02, 0.175, 0.109, -0.01],
      [0.062, 0.164, 0.108],
      [0.077, 0.144, 0.099],
    ],
    p.pants,
  )
  pants.attach(parent, 'Waist')
  return chest
}

// Each limb is a single skinned garment. The extra bone bisects the bend
// at the knee or elbow and preserves the fabric volume on the outside.
function makeLimb(root, p, arm, theo) {
  const part = new Tailor()
  const a = arm ? 0.297 : 0.42,
    b = arm ? 0.267 : 0.413
  if (arm) {
    part.pattern(
      [
        [-0.062, 0],
        [-0.056, 0.039],
        [-0.037, 0.063],
        [0, 0.074],
        [0.045, 0.074],
        [0.09, 0.07],
        [0.165, 0.066],
        [0.222, 0.062],
        [0.255, 0.064],
        [0.27, 0.065],
        [0.286, 0.06],
        [0.297, 0.061],
        [0.313, 0.062],
        [0.334, 0.059],
        [0.353, 0.063],
        [0.417, 0.06],
        [0.452, 0.057],
        [0.466, 0.061],
        [0.478, 0.06],
        [0.494, 0.054],
        [0.503, 0.047],
        [0.507, 0.04],
      ],
      p.knit,
      (x, y, z, k) => {
        const fold = 0.002 * sin(8 * k + 51 * y)
        return [x + fold * sin(k), y, z + fold * cos(k)]
      },
      24,
    )
    part.pattern(
      [
        [0.497, 0.043],
        [0.502, 0.047],
        [0.55, 0.039],
        [0.553, 0.027],
      ],
      p.rib,
      (x, y, z, k) => [x, y, z, 0.88 + 0.12 * cos(20 * k)],
      40,
    )
    part.pattern(
      [
        [0.54, 0.032],
        [0.564, 0.031],
        [0.576, 0.027],
        [0.584, 0.019],
        [0.587, 0],
      ],
      p.skin,
    )
  } else {
    part.pattern(
      [
        [-0.064, 0],
        [-0.054, 0.055],
        [-0.025, 0.086],
        [0.024, 0.097],
        [0.08, 0.102],
        [0.14, 0.097],
        [0.195, 0.094],
        [0.24, 0.091],
        [0.296, 0.089],
        [0.346, 0.085],
        [0.375, 0.085],
        [0.391, 0.08],
        [0.406, 0.084],
        [0.42, 0.086],
        [0.436, 0.084],
        [0.462, 0.078],
        [0.478, 0.082],
        [0.493, 0.078],
        [0.542, 0.079],
        [0.623, 0.076],
        [0.706, 0.071],
        [0.743, 0.072],
        [0.756, 0.067],
        [0.764, 0.063],
      ],
      p.pants,
      (x, y, z, k) => {
        const taper = clamp((y - 0.12) / 0.65)
        const fold = 0.002 * sin(8 * k + 5 * sin(16 * y))
        return [
          x * (1 + taper * (theo ? -0.13 : 0.1)) + sin(k) * fold,
          y,
          z * (1.09 + taper * (theo ? -0.15 : 0)) + cos(k) * fold,
          1 + 0.02 * sin(k * 18),
        ]
      },
      28,
    )
    const r = theo ? 0.071 : 0.083
    part.pattern(
      [
        [0.731, r],
        [0.735, r + 0.003],
        [0.768, r + 0.002],
        [0.772, r],
        [0.772, 0.042],
      ],
      p.hem,
    )
    part.pattern(
      [
        [0.74, 0.042],
        [0.801, 0.044],
        [0.854, 0.039],
      ],
      p.sock,
    )
  }
  const g = part.geometry()
  const index = [],
    weight = []
  for (let i = 1; i < part.xyz.length; i += 3) {
    const d = part.xyz[i] - a,
      k = ease(abs(d) / (arm ? 0.094 : 0.125))
    index.push(d < 0 ? 0 : 2, 1, 0, 0)
    weight.push(k, 1 - k, 0, 0)
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4))
  const mesh = add(root, new THREE.SkinnedMesh(g, cloth), arm ? 'Sleeve' : 'Trouser leg')
  mesh.frustumCulled = false
  const bones = ['upper', 'hinge', 'lower'].map((name) => {
    const bone = add(mesh, new THREE.Bone(), name)
    bone.position.y = name === 'upper' ? 0 : a
    return bone
  })
  mesh.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones))
  const axis = v(),
    pole = v(),
    normal = v(),
    joint = v(),
    dir = v(),
    tangent = v()
  const frame = new THREE.Matrix4()
  function orient(bone, start, stop, rest) {
    dir.subVectors(stop, start)
    bone.position.copy(start)
    bone.scale.y = dir.length() / rest
    dir.normalize()
    tangent.crossVectors(normal, dir)
    bone.quaternion.setFromRotationMatrix(frame.makeBasis(normal, dir, tangent))
  }
  return (start, end, bend, sit) => {
    const length = max(0.01, axis.subVectors(end, start).length())
    axis.normalize()
    // A projected pole fixes the bending plane without sliding the target.
    pole.copy(bend).addScaledVector(axis, -bend.dot(axis)).normalize()
    normal.crossVectors(axis, pole).normalize()
    const lower = b + (arm ? 0 : 0.034 * sit)
    const along = min(length * 0.985, (a * a - lower * lower + length * length) / (2 * length))
    joint
      .copy(start)
      .addScaledVector(axis, along)
      .addScaledVector(pole, sqrt(max(0.00008, a * a - along * along)))
    orient(bones[0], start, joint, a)
    orient(bones[2], joint, end, b)
    bones[1].position.copy(joint)
    bones[1].quaternion.slerpQuaternions(bones[0].quaternion, bones[2].quaternion, 0.5)
  }
}

function makeShoe(root, p, side) {
  const f = new Tailor()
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

function makeHand(root, p, side) {
  const h = new Tailor()
  h.round(0, 0, 0.044, 0.043, 0.024, 0.061, p.skin, 16, 0.11 * side)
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
  for (let i = 0; i < 4; i++) {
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
  return h.attach(root, 'Hand')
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

export function createPerson(index = 0) {
  const theo = index % 2 === 1
  const p = palettes[Number(theo)]
  const root = new THREE.Group()
  root.name = p.name
  const pelvis = add(root, new THREE.Bone(), 'Pelvis')
  const chest = makeBody(pelvis, p, theo)
  const head = add(chest, new THREE.Bone(), 'Head')
  head.position.set(0, 0.683, 0.015)
  head.scale.setScalar(0.94)
  const { eyes, mouth } = makeFace(head, p, theo)
  makeHair(head, p, theo)
  const cup = makeCup(root, p)
  const sides = both.map((side) => ({
    side,
    arm: makeLimb(root, p, true, theo),
    leg: makeLimb(root, p, false, theo),
    hand: makeHand(root, p, side),
    shoe: makeShoe(root, p, side),
  }))
  const hip = v(),
    shoulder = v(),
    pole = v(),
    target = v(),
    handEuler = new THREE.Euler()
  const pose = ({
    time = 0,
    walk = 0,
    stride = 0,
    sit = 0,
    talk = 0,
    listen = 0,
    type = 0,
    wave = 0,
    coffee = 0,
    look = 0,
  } = {}) => {
    const t = time + index * 1.76,
      breath = sin(2.08 * t)
    const phase = ((stride % TAU) + TAU) % TAU
    const across = sin(phase) * walk,
      swing = cos(phase) * walk
    const crouch = 4 * sit * (1 - sit)
    const sip = coffee * ease((sin(t * 1.69 - 0.65) + 0.45) * 0.85)
    pelvis.position.set(
      0.021 * across,
      blend(0.912 - 0.012 * walk - 0.045 * swing * swing, 0.565, sit),
      0.058 * crouch - 0.02 * sit,
    )
    pelvis.rotation.set(0, -0.111 * swing, 0.033 * across)
    chest.position.y = 0.0025 * breath
    chest.rotation.set(
      0.02 + 0.085 * sit + 0.108 * type + 0.25 * crouch + 0.031 * listen,
      0.232 * swing + 0.19 * look + 0.046 * sin(3 * t) * talk,
      -0.053 * across + 0.014 * sin(1.7 * t),
    )
    head.rotation.set(
      -0.075 +
        0.03 * breath -
        0.05 * type -
        0.115 * crouch -
        0.025 * sit +
        0.116 * listen * sin(5 * t) +
        0.044 * talk * sin(4 * t) -
        0.087 * sip,
      look * 0.81 - 0.114 * swing + 0.044 * sin(1.23 * t),
      0.028 * sin(1.8 * t) + 0.073 * listen,
      'YXZ',
    )
    const blink = 1 - 0.95 * ease(1 - abs((t % 3.79) - 2.2) / 0.125)
    eyes.scale.y = blink
    eyes.position.y = -0.009 * (1 - blink)
    mouth.scale.y = 1 + talk * (0.76 + 0.55 * sin(15 * t) + 0.19 * sin(22 * t))
    mouth.position.y = -0.088 * (1 - mouth.scale.y)
    cup.visible = coffee > 0.025
    if (!cup.visible) cup.position.copy(pelvis.position)
    for (const { side: s, leg, arm, hand, shoe } of sides) {
      const gait = (phase / Math.PI + (s < 0 ? 1 : 0)) % 2
      const flight = max(0, gait - 1)
      // During stance, move exactly opposite the actor's travel at 1.28 m/cycle.
      const advance = (gait < 1 ? 0.32 - 0.64 * gait : -0.32 + 0.64 * ease(flight)) * walk
      const lift = walk * sin(flight * Math.PI)
      const foot = shoe.position
      foot.set(
        s * (0.098 + 0.026 * sit),
        0.086 + 0.114 * lift,
        blend(advance + 0.03 * s * (1 - walk), 0.421 + 0.052 * s, sit) + 0.128 * crouch,
      )
      shoe.rotation.set(0.5 * lift * cos(flight * Math.PI), s * (0.085 + 0.105 * sit), 0)
      hip
        .set(0.091 * s, 0, 0)
        .applyQuaternion(pelvis.quaternion)
        .add(pelvis.position)
      leg(hip, foot, pole.set(0.087 * s, 0, 1), sit)

      shoulder
        .set((theo ? 0.181 : 0.168) * s, 0.419, 0)
        .applyQuaternion(chest.quaternion)
        .add(chest.position)
        .applyQuaternion(pelvis.quaternion)
        .add(pelvis.position)
      const wrist = hand.position
      wrist.set(
        s * (0.236 + 0.014 * walk),
        shoulder.y - 0.538 + 0.039 * abs(swing),
        0.082 - s * 0.182 * swing,
      )
      let pitch = 1.3,
        yaw = -0.053 * s,
        roll = -1.28 * s
      // Blend wrist targets before solving the elbow, to keep gestures continuous.
      function reach(amount, x, y, z, rx, ry, rz) {
        wrist.lerp(target.set(x, y, z), amount)
        pitch = blend(pitch, rx, amount)
        yaw = blend(yaw, ry, amount)
        roll = blend(roll, rz, amount)
      }
      reach(sit, 0.133 * s, 0.745, 0.134, 0.34, -0.29 * s, -0.18 * s)
      const tap = sin(t * 17 + s * 1.4) + 0.34 * sin(t * 25)
      reach(
        type,
        0.111 * s + 0.012 * sin(3 * t),
        0.797 + 0.003 * tap + 0.041 * sin(type * Math.PI),
        0.389 + 0.011 * sin(3 * t + s),
        0.089 + 0.044 * tap,
        -0.21 * s,
        0,
      )
      const beat = 0.5 + 0.5 * sin(t * 3.18)
      const gesture = talk * (s > 0 ? 1 : 0.25)
      reach(
        gesture,
        s * (0.228 + 0.07 * beat),
        shoulder.y - 0.252 + 0.08 * sit + 0.103 * beat,
        0.356 + 0.043 * beat,
        -0.11 - 0.34 * beat,
        -s * 0.32,
        -s * 2.68,
      )
      const hello = s < 0 ? wave : 0
      reach(
        hello,
        -0.344 + 0.048 * sin(t * 6),
        shoulder.y + 0.228 + 0.014 * sin(t * 4),
        0.125,
        -1.38,
        0.38 * sin(t * 6),
        -0.13,
      )
      const drink = s < 0 ? coffee : 0
      if (drink > 0) {
        const lip = target
          .set(0, -0.094, 0.146)
          .applyQuaternion(head.quaternion)
          .add(head.position)
          .applyQuaternion(chest.quaternion)
          .add(chest.position)
          .applyQuaternion(pelvis.quaternion)
          .add(pelvis.position)
        const x = blend(-0.124, lip.x, sip),
          y = blend(shoulder.y - 0.223, lip.y - 0.036, sip)
        const z = blend(0.335, lip.z + 0.049, sip)
        reach(drink, x - 0.08, y - 0.012, z - 0.063, 0, 0, Math.PI / 2)
        cup.position.copy(wrist).add(target.set(0.08, 0.012, 0.063))
        cup.rotation.x = -0.33 * sip
        cup.scale.setScalar(ease(drink * 5))
      }
      hand.quaternion.setFromEuler(handEuler.set(pitch, yaw, roll, 'YXZ'))
      arm(shoulder, wrist, pole.set(s * (0.52 + 0.52 * drink), -0.84, -0.94), sit)
    }
  }
  pose()
  return { root, pose }
}
