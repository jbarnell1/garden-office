import * as T from './three.js'

const { sin, exp, floor, min, max, PI } = Math
const TAU = 2 * PI

// One tile of timber is about a metre and a half long and half a metre across.
// Every board takes its own piece of it, so knots are few and far between.
// Along and across, how wide the grain opens, and how long it takes to close.
const knots = [
  [0.21, 0.17, 0.013, 0.05],
  [0.68, 0.61, 0.018, 0.065],
  [0.87, 0.36, 0.008, 0.035],
]
// The heart of a plain sawn board, where the rings stack into pointed arches.
const hearts = [
  [0.45, 0.38, 0.06],
  [0.93, 0.84, 0.05],
]
const nearest = (d) => d - Math.round(d)

/** Smooth noise that meets itself at the edges of the tile. */
function mist(across, along, seed) {
  const cells = Float32Array.from({ length: across * along }, (_, k) => {
    const x = sin(k * 127.1 + seed * 74.7) * 43758.5453
    return x - floor(x)
  })
  return (u, v) => {
    const x = u * across,
      y = v * along
    const i = floor(x),
      j = floor(y)
    let a = x - i,
      b = y - j
    a *= a * (3 - 2 * a)
    b *= b * (3 - 2 * b)
    const near = (j % along) * across,
      far = ((j + 1) % along) * across
    const p = i % across,
      q = (i + 1) % across
    return (cells[near + p] * (1 - a) + cells[near + q] * a) * (1 - b) + (cells[far + p] * (1 - a) + cells[far + q] * a) * b
  }
}

function timber() {
  const sway = mist(3, 4, 1),
    drift = mist(6, 11, 2),
    pores = mist(26, 230, 3),
    fibre = mist(10, 170, 4),
    tone = mist(2, 7, 5)
  return (u, v) => {
    let ring = 21 * v + 2.1 * sway(u, v) + 0.5 * drift(u, v)
    let dark = 0
    for (const [a, b, wide] of hearts) {
      const x = nearest(u - a),
        y = nearest(v - b)
      if (Math.abs(y) > 3 * wide) continue
      ring += 3.4 * exp(-((y / wide) ** 2)) * (0.5 + 0.5 * sin(TAU * x + PI / 2))
    }
    for (const [a, b, wide, long] of knots) {
      const x = nearest(u - a) / long,
        y = nearest(v - b) / wide
      if (x * x + y * y > 16) continue
      const near = exp(-(x * x + y * y) * 0.5)
      // The grain parts round a knot and closes again further along.
      ring += 1.7 * near * Math.sign(y) * min(1, Math.abs(y))
      dark += 30 * exp(-(x * x * 5 + y * y * 2.4))
    }
    // A ring is pale spring growth that darkens to a thin line, then starts again.
    const t = ring - floor(ring)
    const late = t < 0.86 ? (t / 0.86) ** 4 : (1 - t) / 0.14
    return 241 - 23 * late + 7 * (tone(u, v) - 0.5) + 7 * (fibre(u, v) - 0.5) - 26 * max(0, pores(u, v) - 0.76) * (0.5 + late) * 2.2 - dark
  }
}

function plaster() {
  const cloud = mist(3, 3, 6),
    patch = mist(9, 9, 7),
    trowel = mist(24, 60, 8),
    chips = mist(150, 150, 9)
  return (u, v) => {
    const chip = chips(u, v)
    return 240 + 9 * (cloud(u, v) - 0.5) + 6 * (patch(u, v) - 0.5) + 5 * (trowel(u, v) - 0.5) - (chip > 0.84 ? 170 * (chip - 0.84) : 0) + (chip < 0.1 ? 70 * (0.1 - chip) : 0)
  }
}

let tiles
/** The two tiles the whole office shares, cut once and kept. */
export function sharedTiles() {
  if (!tiles) {
    tiles = { stone: surface(false, 512), ash: surface(true, 512) }
    tiles.stone.userData.shared = tiles.ash.userData.shared = true
  }
  return tiles
}
/** Where a point on a piece falls on its tile, in metres along the grain and across it. */
export const alongGrain = (along, across) => [along * 0.68, across * 1.8]

/** A pale tile of timber or of plaster and stone, to be tinted by whatever wears it. */
export function surface(wood, size = 192) {
  const pixels = new Uint8Array(size * size * 4)
  const at = wood ? timber() : plaster()
  let seed = 7
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0
      const color = at(col / size, row / size) + 5 * ((seed >>> 0) / 4294967296 - 0.5)
      const start = (row * size + col) * 4
      pixels.fill(max(0, min(color, 255)), start, start + 3)
      pixels[start + 3] = 255
    }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}
