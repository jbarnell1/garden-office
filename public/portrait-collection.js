// Hairstyles use the same head surface and curve sweep at both distances.
// The torso fit changes the garment and the shoulder anchors together.
const { cos, sin, PI } = Math
const sweep = (r) => (t) => 0.002 + r * sin(PI * t) ** 0.55
function coils(h, p) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = 0.102 - i * 0.03
      h.cord(
        [
          [0, 0.18 - 0.2 * Math.abs(z), z],
          [s * 0.077, 0.15, z],
          [s * 0.131, 0.086, z * 0.7],
          [s * 0.137, 0.119, -0.059],
        ],
        sweep(0.021),
        i % 2 ? p.curl : p.hair,
        7,
        9,
      )
    }
    const count = h.small ? 13 : 38
    for (let i = 0; i < count; i++) {
      const a = i * 2.4,
        y = ((i + 0.5) / count) * 2 - 1,
        r = 0.067 * Math.sqrt(1 - y * y)
      h.round(
        s * 0.131 + r * cos(a),
        0.136 + y * 0.065,
        -0.061 + r * sin(a),
        0.042,
        0.044,
        0.045,
        i % 9 === 0 ? p.highlight : i % 3 ? p.hair : p.curl,
        8,
      )
    }
    h.round(0.128 * s, -0.066, 0.024, 0.012, 0.016, 0.009, 0x83d6cd, 10)
  }
}
function brushed(h, p) {
  for (let i = 0; i < 14; i++) {
    const x = (i - 6.5) / 6.5
    const y = 0.074 - 0.06 * x * x
    h.cord(
      [
        [x * 0.115, y, 0.116 - 0.047 * x * x],
        [x * 0.135 - 0.021, 0.159 - 0.056 * x * x, 0.107 - 0.05 * x * x],
        [x * 0.088 + 0.029, 0.193 - 0.05 * x * x, 0.01],
        [x * 0.106 + 0.051, 0.124 - 0.084 * x * x, -0.092],
      ],
      sweep(0.028),
      i === 1 || i === 10 ? p.highlight : i % 3 ? p.curl : p.hair,
      8,
      14,
    )
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const z = i * 0.016
      h.cord(
        [
          [s * 0.104, 0.125, 0.049 - z],
          [s * 0.139, 0.061, 0.055 - z],
          [s * 0.137, -0.013, 0.045 - z],
        ],
        sweep(0.016),
        i % 2 ? p.highlight : p.curl,
        7,
        10,
      )
    }
}
function wrap(h, p) {
  // A fabric crown, crossed folds and a tuck under the back of the neck.
  h.surface(48, 18, p.hair, (u, t) => {
    const a = u * 2 * PI,
      b = t * PI * 0.5
    return [
      0.159 * sin(a) * cos(b),
      0.032 + 0.181 * sin(b) + 0.041 * cos(a) * cos(b),
      0.166 * cos(a) * cos(b) - 0.02,
    ]
  })
  for (let i = 0; i < 5; i++) {
    const y = i * 0.015
    h.cord(
      [
        [-0.126, 0.016 + y, -0.105],
        [-0.14, 0.046 + y, 0.065],
        [-0.041, 0.08 + y, 0.137 - y * 0.49],
        [0.097, 0.106 + y, 0.101 - y * 0.56],
        [0.144, 0.067 + y, 0],
        [0.083, 0.011 + y, -0.15],
      ],
      sweep(0.025),
      i === 1 ? p.highlight : i % 2 ? p.hair : p.curl,
      9,
      23,
    )
  }
  for (const s of [-1, 1]) {
    h.cord(
      [
        [s * 0.118, 0.087, 0.067],
        [s * 0.147, 0.011, 0.044],
        [s * 0.142, -0.068, -0.005],
        [s * 0.094, -0.122, -0.09],
        [0, -0.166, -0.084],
      ],
      sweep(0.032),
      p.hair,
      9,
      17,
    )
  }
  h.round(0.114, 0.076, 0.105, 0.017, 0.018, 0.012, 0xe8aa51)
  h.round(0.115, 0.077, 0.114, 0.01, 0.011, 0.007, 0xffeed1)
}
function tousled(h, p) {
  for (let j = 0; j < 3; j++) {
    const n = j === 2 ? 7 : 14
    for (let i = 0; i < n; i++) {
      const a = (2 * PI * (i + 0.3 * j)) / n
      const r = 0.128 - j * 0.041
      const x = sin(a) * r,
        z = cos(a) * r
      const y = 0.045 + j * 0.048 + 0.031 * cos(a) + 0.011 * sin(i * 7.1)
      h.cord(
        [
          [x * 0.82, y + 0.023, z * 0.82],
          [x - 0.026, y + 0.053, z],
          [x + 0.011, y + 0.027, z + 0.008],
          [x + 0.022, y - 0.015, z + 0.003],
          [x - 0.002, y - 0.023, z],
        ],
        sweep(0.035),
        i % 5 === 0 ? p.highlight : i % 2 ? p.curl : p.hair,
        7,
        11,
      )
    }
  }
}
// Part the hair at the crown, draw it behind the ears and cross three
// tapered strands around each other. Keep the tips clear of the shoulders.
function braids(h, p) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const z = 0.098 - i * 0.023
      h.cord(
        [
          [0, 0.185 - 4.8 * z * z, z],
          [s * 0.069, 0.17 - 3.6 * z * z, z + 0.021],
          [s * 0.129, 0.106 - i * 0.006, z * 0.84],
          [s * 0.138, 0.041, z * 0.43 - 0.035],
          [s * 0.123, 0.009, -0.077],
        ],
        sweep(0.022),
        i % 3 ? p.curl : p.hair,
        7,
        12,
      )
    }
    for (let i = 0; i < 3; i++) {
      const points = Array.from({ length: 25 }, (_, j) => {
        const t = j / 24
        const a = PI * (4 * t + (i * 2) / 3)
        return [
          s * (0.124 + 0.022 * sin(a) + 0.027 * t),
          0.034 - 0.205 * t,
          -0.077 + 0.08 * t + 0.012 * sin(2 * a),
        ]
      })
      h.cord(points, (t) => 0.023 - t * 0.008, i ? p.hair : p.curl, 7, 32)
    }
    h.round(s * 0.151, -0.172, 0.004, 0.03, 0.013, 0.026, p.accent)
    h.cord(
      [
        [s * 0.151, -0.17, 0.004],
        [s * 0.158, -0.19, 0.012],
        [s * 0.147, -0.218, 0.027],
      ],
      sweep(0.02),
      p.curl,
    )
    h.round(s * 0.128, -0.055, 0.03, 0.009, 0.01, 0.009, 0xffdfaf)
  }
}

function part(h, p) {
  for (let i = 0; i < 15; i++) {
    const z = 0.096 - 0.015 * i
    const crown = 0.193 - 6.8 * z * z
    for (const s of [-1, 1]) {
      const lifted = s === 1 ? 0.018 : 0
      h.cord(
        [
          [-0.063, crown - 0.04, z],
          [-0.053 + s * 0.038, crown + lifted, z + 0.014],
          [s * 0.105, crown * 0.65 + lifted, z + 0.032],
          [s * 0.141, 0.071, 0.65 * z],
          [s * 0.119, -0.024, 0.55 * z - 0.05],
        ],
        sweep(0.02),
        i % 8 === 2 ? p.highlight : i % 2 ? p.hair : p.curl,
        7,
        14,
      )
    }
  }
}

// These details share the pullover mesh and its fabric swatches. Keep the
// placket above the rows that compress against the lap while sitting.
function collar(b, p) {
  for (const s of [-1, 1]) {
    b.surface(
      10,
      8,
      0xffe8c3,
      (u, t) => {
        const v = s > 0 ? 1 - u : u
        const x = 0.007 + v * 0.078 + 0.02 * t
        const y = 0.484 + 0.008 * v - (0.034 + 0.047 * Math.sin(PI * v)) * t
        return [s * x, y, 0.104 + 0.045 * t - 0.034 * v ** 2, 0.86 + 0.14 * v]
      },
      false,
    )
  }
  b.cord(
    [
      [0, 0.365, 0.144],
      [0, 0.423, 0.128],
      [0, 0.478, 0.098],
    ],
    0.014,
    p.rib,
  )
  for (const [y, z] of [
    [0.38, 0.155],
    [0.42, 0.142],
  ])
    b.round(0, y, z, 0.008, 0.008, 0.005, p.accent)
}

function shawl(b, p) {
  b.pattern(
    [
      [0.459, 0.112, 0.126],
      [0.489, 0.156, 0.146],
      [0.518, 0.124, 0.116],
      [0.529, 0.086, 0.089],
      [0.524, 0.061, 0.061],
    ],
    p.seam,
    (x, y, z, a, t) => [
      x,
      y - 0.052 * (1 - t) * Math.max(0, cos(a)) * (1 + 0.42 * sin(a)),
      z,
      0.88 + 0.09 * sin(28 * a),
    ],
    72,
  )
  // A small enamel blossom, pinned at the fold.
  for (let i = 0; i < 5; i++) {
    const a = PI * 0.4 * i
    b.round(0.082 + 0.014 * cos(a), 0.413 + 0.014 * sin(a), 0.119, 0.014, 0.008, 0.008, 0xffeac4, 8, a)
  }
  b.round(0.082, 0.413, 0.126, 0.011, 0.011, 0.007, p.accent)
}

export const collection = [
  {
    name: 'Zuri',
    cut: { clumps: 32, swirl: 0, depth: 0.005, parted: true },
    trim: shawl,
    coif: coils,
    shape: [1.049, 0.974],
    fit: 1.103,
    skin: 0x754331,
    blush: 0x854538,
    lip: 0x431d25,
    hair: 0x241a25,
    curl: 0x332432,
    highlight: 0x4e3641,
    knit: 0x558685,
    rib: 0x40666d,
    seam: 0xa4cdad,
    pants: 0x8b5851,
    hem: 0x714c44,
    sock: 0xf2c268,
    shoes: 0x674337,
    accent: 0xf5be57,
  },
  {
    name: 'Hugo',
    cut: { clumps: 26, swirl: 1.9, nape: 0.01 },
    trim: collar,
    coif: brushed,
    shape: [1.083, 1.018],
    fit: 1.123,
    beard: 0x92867c,
    skin: 0xda9c72,
    blush: 0xbd7657,
    lip: 0x814233,
    hair: 0x847773,
    curl: 0x9e9188,
    highlight: 0xcabfb1,
    knit: 0x677fa3,
    rib: 0x475777,
    seam: 0xa3b7cc,
    pants: 0x66504a,
    hem: 0x47383b,
    sock: 0xc97847,
    shoes: 0x463031,
    accent: 0xc49559,
  },
  {
    name: 'Lina',
    cut: { clumps: 14, swirl: 3.5, depth: 0.006 },
    coif: wrap,
    shape: [0.966, 1.04],
    fit: 0.968,
    skin: 0xb5754e,
    blush: 0xaf6048,
    lip: 0x7e3836,
    hair: 0x466b77,
    curl: 0x51848b,
    highlight: 0x6c999c,
    knit: 0xcc8356,
    rib: 0x9d5641,
    seam: 0xe7aa71,
    pants: 0x575575,
    hem: 0x4b4865,
    sock: 0xf2c891,
    shoes: 0x674539,
    accent: 0xe9bd65,
  },
  {
    name: 'Rowan',
    cut: { clumps: 20, swirl: 1, curl: 1 },
    coif: tousled,
    shape: [0.96, 1.05],
    fit: 0.935,
    freckles: true,
    skin: 0xf1bb94,
    blush: 0xe38c74,
    lip: 0x9a5441,
    hair: 0x783823,
    curl: 0x97462b,
    highlight: 0xb86236,
    knit: 0x8a9052,
    rib: 0x666c42,
    seam: 0xd4c785,
    pants: 0x585f6c,
    hem: 0x4d5463,
    sock: 0xeaa16f,
    shoes: 0x6e4733,
    accent: 0xf4b360,
  },
  {
    name: 'Leila',
    cut: { clumps: 28, swirl: 0, depth: 0.006, parted: true },
    trim: shawl,
    coif: braids,
    shape: [1.04, 0.974],
    fit: 1.05,
    skin: 0x915239,
    blush: 0xa95446,
    lip: 0x682738,
    hair: 0x331d29,
    curl: 0x502d37,
    knit: 0xb65868,
    rib: 0x953e54,
    seam: 0xffb6a7,
    pants: 0x49425b,
    hem: 0x39344c,
    sock: 0xebb458,
    shoes: 0xe4c1a0,
    accent: 0xecaa50,
  },
  {
    name: 'Ravi',
    cut: { clumps: 24, swirl: -1.3, nape: -0.006 },
    trim: collar,
    coif: part,
    shape: [0.98, 1.07],
    fit: 1.08,
    beard: 0x41303a,
    skin: 0xb3714c,
    blush: 0xa55648,
    lip: 0x833b39,
    hair: 0x211f2b,
    curl: 0x34303e,
    highlight: 0x4b4048,
    knit: 0x376483,
    rib: 0x264456,
    seam: 0x79a5b1,
    pants: 0xb89a75,
    hem: 0x997c5e,
    sock: 0xcb8337,
    shoes: 0x704438,
    accent: 0xe7ad69,
  },
]
