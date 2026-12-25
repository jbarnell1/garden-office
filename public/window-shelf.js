import { finish } from './architecture.js'
import { deskLinen } from './zones.js'

// A small relief print or still life on the left side of the bay. The
// room's work area, not the current occupant, determines the collection.
export function windowShelf(kit, region, zone, { x, y, z, span, seat }) {
  const { box, part } = kit
  const { swatches, trim, post, shade } = finish(region)
  const [field, edge] = deskLinen(zone)
  const s = Math.min(1, span / 2.58)
  const left = x - span * 0.275
  const at = (shape, c, u, v, d, w, h, r, roll = 0) =>
    part(shape, c, left + u * s, y + 1.48 + v * s, z - 1.755 + d * s, w * s, h * s, r * s, 0, 0, roll)
  const block = (...args) => at('box', ...args)
  // Carry the room's woven colour up to the visible sill.
  const breadth = Math.min(2.42, span - 0.32)
  box(edge, x, y + 0.304, z - 0.8, breadth, 0.009, 1.51)
  box(field, x, y + 0.31, z - 0.8, breadth - 0.071, 0.006, 1.43)
  box(edge, x, y + 0.314, z - 0.163, breadth - 0.14, 0.004, 0.029)
  const cream = 0xffefcf
  const brass = 0xe9ac57
  const sky = region === 'socal' ? 0xffb879 : region === 'atlantic' ? 0x97c6db : 0xffc8a5
  const wave = region === 'socal' ? 0x429d9d : region === 'atlantic' ? 0x46779b : 0x487a73
  function books(base, offset) {
    block(post, 0, base, 0.142, 0.97, 0.073, 0.31)
    for (let i = 0; i < 5; i++) {
      const a = offset + i * 0.12,
        h = 0.29 + 0.065 * Math.cos(i * 4 + seat)
      block(swatches[(i + seat) % 4], a, base + 0.038 + h / 2, 0.147, 0.106, h, 0.18)
      block(cream, a, base + 0.097, 0.243, 0.081, 0.022, 0.01)
    }
    const u = offset < -0.32 ? 0.298 : -0.313
    at('ball', edge, u, base + 0.156, 0.15, 0.126, 0.128, 0.115)
    at('leaf', 0x4e8365, u, base + 0.33, 0.155, 0.15, 0.2, 0.13)
    at('leaf', 0x93ad68, u, base + 0.375, 0.155, 0.09, 0.16, 0.08)
  }
  function landscape() {
    block(shade, 0, 0.494, 0.04, 1.027, 0.865, 0.068)
    block(cream, 0, 0.494, 0.08, 0.955, 0.787, 0.03)
    block(sky, 0, 0.494, 0.102, 0.838, 0.682, 0.024)
    at('ball', 0xffea98, 0.183, 0.634, 0.122, 0.122, 0.122, 0.012)
    if (region === 'kyoto') {
      for (let i = 0; i < 3; i++) {
        block(0xb54833, -0.115, 0.288 + i * 0.154, 0.134, 0.211, 0.143, 0.022)
        at('gable', trim, -0.115, 0.394 + i * 0.154, 0.155, 0.586 - i * 0.08, 0.114, 0.022)
      }
    } else if (region === 'venice') {
      block(0xdb694c, -0.117, 0.422, 0.13, 0.149, 0.439, 0.029)
      at('gable', trim, -0.117, 0.709, 0.15, 0.188, 0.167, 0.022)
      block(cream, 0.136, 0.328, 0.125, 0.251, 0.191, 0.022)
      at('ball', 0x4d8884, 0.136, 0.436, 0.135, 0.133, 0.172, 0.019)
    } else if (region === 'cape') {
      block(0x58577a, -0.048, 0.408, 0.134, 0.349, 0.286, 0.022)
      at('gable', trim, 0.174, 0.331, 0.157, 0.32, 0.343, 0.023)
    } else if (region === 'cascadia') {
      at('gable', trim, -0.13, 0.476, 0.132, 0.569, 0.419, 0.018)
      at('gable', cream, -0.13, 0.633, 0.152, 0.147, 0.11, 0.014)
    } else if (region === 'atlantic') {
      at('gable', cream, -0.067, 0.51, 0.137, 0.333, 0.414, 0.028)
      block(0xcf6043, -0.067, 0.376, 0.16, 0.178, 0.069, 0.016)
    } else {
      block(shade, -0.167, 0.421, 0.13, 0.033, 0.457, 0.026, -0.11)
      for (let i = -1; i <= 1; i++)
        at(
          'ball',
          trim,
          -0.189 + 0.093 * i,
          0.642 - 0.03 * Math.abs(i),
          0.144,
          0.137,
          0.05,
          0.019,
          -0.45 * i,
        )
    }
    block(wave, 0, 0.252, 0.168, 0.84, 0.198, 0.02)
    block(cream, 0.133, 0.266, 0.182, 0.293, 0.031, 0.011)
  }
  if (zone === 'studio' || zone === 'intake') landscape()
  else if (zone === 'github' || zone === 'planning') {
    block(shade, 0, 0.434, 0.037, 1.007, 0.8, 0.072)
    block(zone === 'planning' ? 0xc88e5b : 0x315052, 0, 0.437, 0.079, 0.928, 0.716, 0.028)
    for (let i = 0; i < 5; i++) {
      const u = -0.292 + (i % 3) * 0.287,
        v = 0.583 - 0.291 * Math.floor(i / 3)
      block(
        [cream, field, brass, swatches[0], cream][i],
        u,
        v,
        0.11,
        0.204,
        0.232,
        0.013,
        0.13 * Math.sin(i + seat),
      )
      block(shade, u, v + 0.021, 0.124, 0.122, 0.024, 0.01)
    }
  } else {
    books(0, -0.07)
    if (zone === 'review') books(0.509, -0.397)
  }
  if (seat % 3 === 1 || zone === 'teams') {
    const px = x + span * 0.335,
      pz = z - 0.484
    const py = y + 2.057
    for (const sign of [-1, 1])
      box(brass, px + sign * 0.069 * s, py + 0.59, pz, 0.014, 1.198, 0.016, 0, 0, sign * 0.12 * s)
    part('stem', field, px, py, pz, 0.352 * s, 0.25 * s, 0.352 * s, 0, 0, Math.PI)
    part('leaf', 0x46705b, px, py + 0.2 * s, pz, 0.27 * s, 0.2 * s, 0.25 * s)
    // Two trailing stems, each pair of leaves turned from the last.
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1
      const taper = 1 - i * 0.045
      part(
        'leaf',
        i % 3 ? 0x74a25f : 0x9aba68,
        px + s * (0.165 + 0.04 * Math.cos(i * 4)) * side,
        py + s * (0.13 - 0.072 * i),
        pz + 0.122 * s,
        0.125 * s * taper,
        0.13 * s * taper,
        0.11 * s * taper,
        0.35,
        i * 2.4,
        -0.5 * side,
      )
    }
  }
}
