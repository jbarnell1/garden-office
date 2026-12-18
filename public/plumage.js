import { Color, SphereGeometry, CylinderGeometry } from './three.js'
import { loft } from './garden-craft.js'

const { sin, cos, PI, sqrt, abs } = Math
const cream = 0xfff5db,
  ink = 0x252e3d
const tint = (c) => new Color(c)
const oval = (t) => sqrt(Math.max(0, 4 * t * (1 - t)))

// A stack of cross-sections along the spine. Stations describe height,
// half-width, half-depth and centre of the section in side elevation.
export function contour(kit, profile, sides, paint, mask = false) {
  const g = loft(profile.length - 1, sides, (f, a) => {
    const [y, w, d, z] = profile[Math.round(f * (profile.length - 1))]
    // Redistribute the cheek samples to give the white band a clean edge
    // without adding an extra tube on top of the head.
    if (mask) {
      const edge = Math.max(0.38, 1.59 - 97 * y * y)
      const step = Math.round((a * 14) / PI)
      const i = Math.min(step, 28 - step)
      const angle =
        i <= 5
          ? ((edge - 0.26) * i) / 5
          : i === 6
            ? edge - 0.214
            : i === 7
              ? edge
              : i === 8
                ? edge + 0.2
                : edge + 0.25 + ((PI - edge - 0.25) * (i - 9)) / 5
      const stripe = i >= 6 && i <= 8 && y < 0.106
      const white = stripe || (y < -0.066 && i <= 8)
      return [(step <= 14 ? 1 : -1) * sin(angle) * w, -z - d * cos(angle), y, tint(white ? cream : ink)]
    }
    const front = -sin(a)
    return [cos(a) * w, -z - d * front, y, tint(paint(y, front, cos(a)))]
  })
  kit.add(g, ink, 0, 0, 0, -PI / 2)
}

function mantle(kit, south) {
  if (south) {
    // A high nape, a forward keel and a low trailing rump. Bend the
    // boundary rings of the dark bib so that the markings turn with the keel.
    const profile = [
      [0.036, 0, 0, -0.024],
      [0.047, 0.066, 0.084, -0.028],
      [0.071, 0.105, 0.123, -0.028],
      [0.109, 0.133, 0.155, -0.022],
      [0.16, 0.146, 0.163, -0.012],
      [0.216, 0.147, 0.161, -0.006],
      [0.253, 0.142, 0.147, 0.008],
      [0.269, 0.14, 0.142, 0.012],
      [0.302, 0.135, 0.132, 0.02],
      [0.312, 0.132, 0.129, 0.022],
      [0.35, 0.117, 0.113, 0.037],
      [0.395, 0.098, 0.094, 0.047],
      [0.445, 0.085, 0.083, 0.058],
      [0.476, 0, 0, 0.059],
    ]
    kit.add(
      loft(profile.length - 1, 32, (t, a) => {
        const j = Math.round(t * (profile.length - 1))
        const [y, w, d, z] = profile[j],
          front = -sin(a)
        const stripe = j >= 6 && j <= 9
        const white = front > 0.16 && j < 12 && j !== 7 && j !== 8
        const drop = stripe ? 0.047 * front * front * Math.max(0, front) : 0
        return [w * cos(a), -z - front * d, y - drop, tint(white ? cream : front < -0.15 ? 0x344254 : ink)]
      }),
      ink,
      0,
      0,
      0,
      -PI / 2,
    )
    for (const [x, y, z] of [
      [-0.044, 0.159, 0.145],
      [0.024, 0.135, 0.143],
      [0.05, 0.163, 0.143],
    ])
      kit.add(new SphereGeometry(0.006, 6, 4), ink, x, y, z)
    return
  }
  contour(
    kit,
    [
      [0.114, 0, 0, 0.014],
      [0.125, 0.05, 0.089, 0.012],
      [0.142, 0.079, 0.141, 0.009],
      [0.178, 0.108, 0.189, -0.004],
      [0.223, 0.117, 0.219, -0.012],
      [0.245, 0.115, 0.226, -0.018],
      [0.274, 0.103, 0.202, 0.004],
      [0.292, 0.096, 0.153, 0.044],
      [0.319, 0.082, 0.097, 0.098],
      [0.362, 0.073, 0.075, 0.131],
      [0.381, 0, 0, 0.138],
    ],
    20,
    (y, front) => (y > 0.22 && front < -0.4 ? 0xa6b6c1 : 0xfff7df),
  )
  for (let i = -2; i <= 2; i++)
    feather(kit, 0, 0.225, -0.135, 0.21 - 0.015 * abs(i), 0.029, i * 0.116, 0.22, 0xf3e9da)
}

// Broad shoulders, a cambered leading edge and increasingly narrow
// vanes. Feather tips overlap at rest and fan with the shoulder joint.
export function feather(kit, x, y, z, len, width, sweep, pitch, color) {
  const g = loft(5, 4, (t, a) => {
    const u = 1 - t
    const r = width * oval(t) * (0.66 + 0.61 * u)
    return [
      r * cos(a) + sweep * len * u * u,
      r * 0.36 * sin(a) + width * 0.56 * sin(u * PI) + pitch * u * len,
      -len * u,
      tint(color).multiplyScalar(0.74 + 0.31 * u),
    ]
  })
  kit.add(g, color, x, y, z)
}

function wing(kit, s, south) {
  if (south) {
    const g = loft(12, 10, (u, a) => {
      const t = 1 - u
      const r = oval(t) * (1.24 - 0.68 * t)
      const bend = 0.126 + 0.083 * t - 0.031 * t * t
      return [
        s * bend + 0.028 * r * cos(a),
        -0.062 + 0.174 * t * t + 0.062 * r * sin(a),
        0.359 - 0.266 * t,
        tint(sin(a) < -0.79 && t > 0.58 ? 0x566479 : ink),
      ]
    })
    kit.add(g, ink, 0, 0, 0, -PI / 2)
    return
  }
  kit.add(
    loft(10, 12, (u, a) => {
      const t = 1 - u,
        r = oval(t) * (1.43 - 0.84 * t)
      return [
        s * (0.081 + 0.026 * r) + 0.031 * cos(a) * r,
        0.241 + 0.066 * t + 0.077 * r * sin(a),
        0.103 - 0.354 * t,
        tint(t > 0.82 ? ink : sin(a) > 0.1 ? 0x98afbf : 0x73869c),
      ]
    }),
    ink,
    0,
    0,
    0,
  )
  for (let i = 0; i < 6; i++)
    feather(
      kit,
      s * (0.068 + 0.012 * i),
      0.28 - 0.011 * i,
      -0.097 + 0.012 * i,
      0.24 - 0.014 * i,
      0.018,
      s * (0.04 * i - 0.1),
      0.11,
      i === 0 ? cream : 0x303e53,
    )
  for (let i = 0; i < 5; i++)
    feather(
      kit,
      s * (0.124 + 0.003 * i),
      0.295 - 0.019 * i,
      0.033,
      0.221 - 0.012 * i,
      0.021,
      s * 0.027,
      0.044,
      i === 4 ? cream : 0x9db3c3,
    )
}

function web(kit, s, south) {
  const color = south ? 0x875351 : 0xed8e39
  if (south) {
    // White feathered breeches narrow into the dark ankle above each foot.
    kit.add(new CylinderGeometry(0.035, 0.019, 0.095, 9), color, s * 0.06, 0.061, -0.004, -0.16)
    kit.add(new CylinderGeometry(0.045, 0.032, 0.069, 10), cream, s * 0.06, 0.093, -0.011, -0.16)
  } else kit.add(new CylinderGeometry(0.011, 0.014, 0.147, 7), color, s * 0.06, 0.084, 0)
  // Scallops at the three toe tips cut into a continuous web.
  kit.add(
    loft(6, 16, (t, a) => {
      const r = oval(t),
        toe = cos(a)
      const notch = 0.025 * sin(PI * toe) ** 2 * t * t
      return [
        0.06 * s + 0.014 * s * t + 0.053 * toe * r * (0.63 + 0.68 * t),
        0.014 + 0.013 * r * sin(a) + 0.009 * (1 - t) ** 3,
        0.144 * t - 0.024 - notch,
        tint(color).multiplyScalar(1 - (0.31 * notch) / 0.021),
      ]
    }),
    color,
    0,
    0,
    0,
  )
  for (const toe of [-1, 0, 1]) {
    const g = new CylinderGeometry(0.003, 0.007, 0.101, 6)
    g.rotateX(PI / 2).rotateY(toe * 0.37 + s * 0.083)
    kit.add(g, color, s * 0.07 + toe * 0.023, 0.021, 0.066)
  }
}

function bill(face, south) {
  const top = south ? 0x303644 : 0xffb13d
  const bottom = south ? 0x845559 : 0xe8832e
  face.add(
    loft(9, 12, (t, a) => {
      const run = south ? 0.143 : 0.137
      const w = 0.039 * (1 - 0.73 * t) * Math.min(1, 5 * (1 - t))
      const y = sin(a),
        tip = t ** 6
      const h = w * (y > 0 ? 0.84 : 0.55)
      return [
        cos(a) * w,
        -0.005 + h * y + 0.009 * sin(PI * t) - 0.014 * tip,
        0.084 + run * t,
        tint(Math.abs(y) < 0.02 ? ink : y < 0 ? bottom : top),
      ]
    }),
    top,
    0,
    0,
    0,
  )
}

export function plumage(kit, face, south) {
  mantle(kit, south)
  for (const side of [-1, 1]) {
    kit.wing(side)
    wing(kit, side, south)
    kit.foot(side)
    web(kit, side, south)
  }
  const plumage = south ? ink : 0xfff8e8
  // Tuck the back of the skull into the neck. White cheek feathers are
  // part of the skin, keeping the marking flush through every head turn.
  contour(
    face,
    [
      [-0.103, 0, 0, -0.02],
      [-0.094, 0.061, 0.073, -0.018],
      [-0.077, 0.088, 0.094, -0.009],
      [-0.055, 0.101, 0.111, -0.007],
      [-0.034, 0.109, 0.121, -0.005],
      [-0.011, 0.113, 0.127, -0.003],
      [0.011, 0.115, 0.128, -0.002],
      [0.039, 0.113, 0.124, -0.003],
      [0.058, 0.106, 0.115, -0.004],
      [0.077, 0.097, 0.104, -0.008],
      [0.092, 0.082, 0.084, -0.009],
      [0.107, 0.058, 0.057, -0.012],
      [0.115, 0.032, 0.032, -0.014],
      [0.118, 0, 0, -0.014],
    ],
    28,
    () => plumage,
    south,
  )
  const dot = (color, x, y, z, w, h, d) =>
    face.add(new SphereGeometry(1, 9, 6).scale(w, h, d), color, x, y, z)
  for (const s of [-1, 1]) {
    if (south) dot(0xf39984, 0.069 * s, 0.059, 0.085, 0.021, 0.014, 0.015)
    face.lids(true)
    dot(south ? 0xd6a66e : 0xef993d, 0.069 * s, 0.041, 0.095, 0.022, 0.023, 0.018)
    dot(0x18212b, 0.071 * s, 0.041, 0.101, 0.019, 0.021, 0.017)
    dot(0xffffff, 0.075 * s, 0.048, 0.117, 0.0058, 0.0058, 0.0058)
    face.lids(false)
  }
  bill(face, south)
}
