// Hairstyles are fitted to the shared head rig, in metres. Use the same
// swept paths at both scales so silhouettes survive in the office windows.
const { sin, cos, PI } = Math
const sweep = (width) => (t) => 0.002 + width * sin(PI * t) ** 0.62
function ribbon(h, p) {
  // Straight fringe, tied ponytail and a saffron ribbon.
  for (let j = -6; j <= 6; j++) {
    const x = j * 0.017
    h.cord(
      [
        [x * 0.37, 0.183, 0],
        [x * 0.81, 0.146, 0.083],
        [x, 0.093, 0.134 - 0.039 * (j / 6) ** 2],
        [x + 0.006, 0.067 + 0.009 * cos(j * 1.46), 0.143 - 0.043 * (j / 6) ** 2],
      ],
      sweep(0.019),
      j % 4 ? p.curl : p.hair,
      7,
      12,
    )
  }
  for (const s of [-1, 1]) {
    h.cord(
      [
        [s * 0.079, 0.138, 0.057],
        [s * 0.134, 0.065, 0.068],
        [s * 0.139, -0.01, 0.067],
        [s * 0.117, -0.084, 0.055],
      ],
      sweep(0.022),
      p.hair,
      8,
      14,
    )
    h.round(s * 0.129, -0.061, 0.018, 0.009, 0.014, 0.009, 0xeab459, 10)
    h.cord(
      [
        [0, 0.148, -0.13],
        [s * 0.059, 0.184, -0.13],
        [s * 0.073, 0.139, -0.138],
        [0, 0.138, -0.142],
      ],
      sweep(0.019),
      p.accent,
    )
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8
    h.cord(
      [
        [0, 0.141, -0.117],
        [0.04 * cos(a), 0.137 + 0.041 * sin(a), -0.186],
        [0.069 * cos(a), 0.04, -0.199 + 0.054 * sin(a)],
        [0.048 * cos(a) + 0.028, -0.083, -0.187 + 0.041 * sin(a)],
        [0.056, -0.138, -0.222 + 0.021 * sin(a)],
      ],
      sweep(0.024),
      i % 5 ? p.hair : p.curl,
      7,
      16,
    )
  }
}
function waves(h, p) {
  // A tapered crown with a dense wave over the brow.
  for (let i = 0; i < 57; i++) {
    const a = i * 2.4,
      u = i / 57,
      r = Math.sqrt(1 - u * u),
      d = 0.044 + 0.011 * cos(i * 13)
    const x = 0.123 * r * sin(a),
      y = 0.066 + 0.116 * u + 0.038 * sin(a) * r,
      z = 0.139 * r * cos(a) - 0.01
    h.cord(
      [
        [x * 0.77, y - 0.034, z * 0.8],
        [x - d * 0.54, y + 0.01, z],
        [x, y + d * 0.54, z + 0.014],
        [x + d * 0.42, y, z + 0.03],
        [x, y - 0.018, z + 0.018],
      ],
      sweep(d * 0.64),
      i % 7 === 0 ? p.highlight : i % 3 ? p.curl : p.hair,
      6,
      12,
    )
  }
}
function silver(h, p) {
  for (const s of [-1, 1]) {
    h.round(0.128 * s, -0.058, 0.021, 0.011, 0.012, 0.011, 0xffe1a5, 12)
    for (let j = 0; j < 9; j++) {
      const z = 0.063 - 0.018 * j
      h.cord(
        [
          [-0.06, 0.151, z],
          [s * 0.047, 0.179, z + 0.014],
          [s * 0.121, 0.116, z + 0.031],
          [s * 0.144, 0.039, z - 0.043],
          [s * 0.117, 0.001, z - 0.067],
        ],
        sweep(0.025),
        [p.hair, p.curl, p.highlight][j % 3],
        8,
        13,
      )
    }
  }
  for (let j = 0; j < 7; j++) {
    const u = j * 0.008
    h.cord(
      [
        [-0.079, 0.146, 0.038],
        [0.007, 0.168 - u, 0.109 + u * 0.55],
        [0.107, 0.137 - u, 0.094 + u * 0.36],
        [0.135, 0.066 - u, 0.022],
      ],
      sweep(0.019),
      j % 3 ? p.curl : p.highlight,
      8,
      15,
    )
  }
}
function cap(h, p) {
  // Rib-knit watch cap with a folded cuff and a little woven label.
  for (const cuff of [false, true]) {
    h.surface(80, 12, cuff ? p.accent : p.hat, (u, t) => {
      const a = 2 * PI * u
      const r = cuff ? 0.161 + 0.007 * sin(t * PI) : 0.157 * Math.cos(t * PI * 0.5)
      const y =
        (cuff ? 0.044 + 0.061 * t : 0.086 + 0.159 * sin((t * PI) / 2)) +
        0.033 * cos(a) * (1 - t * (cuff ? 0 : 1))
      return [r * sin(a), y, r * cos(a) - 0.01, 0.903 + 0.094 * cos(40 * a)]
    })
  }
  h.round(0.092, 0.101, 0.131, 0.018, 0.021, 0.008, 0xffddab, 12)
  for (let j = -3; j <= 3; j++) {
    const a = j * 0.26
    h.cord(
      [
        [0.141 * sin(a), 0.104, 0.141 * cos(a)],
        [0.149 * sin(a + 0.061), 0.063, 0.149 * cos(a)],
        [0.143 * sin(a + 0.149), 0.047, 0.143 * cos(a)],
      ],
      sweep(0.013),
      p.curl,
    )
  }
}
export const newStyles = [
  {
    name: 'Mei',
    cut: { clumps: 30, swirl: 0, depth: 0.005 },
    coif: ribbon,
    skin: 0xeab38a,
    blush: 0xe19279,
    lip: 0x994b4e,
    hair: 0x211e30,
    curl: 0x383042,
    highlight: 0x60505d,
    knit: 0x416f96,
    rib: 0x2d5371,
    seam: 0xa4c1ce,
    pants: 0xc7aa86,
    hem: 0xa88a66,
    sock: 0xf2c889,
    shoes: 0xffefdc,
    accent: 0xe99a3e,
  },
  {
    name: 'Samir',
    cut: { clumps: 24, curl: 1, depth: 0.008, nape: -0.01 },
    coif: waves,
    skin: 0x9d5738,
    blush: 0xa5503d,
    lip: 0x703129,
    hair: 0x241c24,
    curl: 0x37252a,
    highlight: 0x513435,
    beard: 0x3c2827,
    knit: 0xbc6246,
    rib: 0x98412d,
    seam: 0xe18e6c,
    pants: 0x365968,
    hem: 0x314251,
    sock: 0x657377,
    shoes: 0x633d31,
    accent: 0xe8cda4,
  },
  {
    name: 'Alba',
    cut: { clumps: 24, swirl: -1.5 },
    coif: silver,
    skin: 0xc38360,
    blush: 0xae6554,
    lip: 0x893343,
    hair: 0x888192,
    curl: 0xbcb8be,
    highlight: 0xe5deda,
    knit: 0x804e72,
    rib: 0x673953,
    seam: 0xd59eac,
    pants: 0xe3c4a0,
    hem: 0xd2ae84,
    sock: 0xa77772,
    shoes: 0x584546,
    accent: 0xf7d588,
  },
  {
    name: 'Niko',
    cut: { clumps: 22, swirl: 0.7, nape: 0.012 },
    coif: cap,
    skin: 0xe9a878,
    blush: 0xcc7156,
    lip: 0x933834,
    hair: 0x532e24,
    curl: 0x874b34,
    highlight: 0xae6844,
    hat: 0xd99242,
    knit: 0x508879,
    rib: 0x36675e,
    seam: 0xb1cab5,
    pants: 0x525674,
    hem: 0x404262,
    sock: 0xcf7443,
    shoes: 0x944b33,
    accent: 0xc46235,
  },
]
