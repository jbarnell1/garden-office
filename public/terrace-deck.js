import * as T from './three.js'
import { finish } from './architecture.js'

// A tapered plank, with the mitre carried through to the underside.
// Keep the normals discontinuous at the cut edges and the batch indexed.
function cut(k, tint, x0, x1, back, leftZ, rightZ, top, height) {
  const shape = new T.BoxGeometry(x1 - x0, height, 1)
  const p = shape.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) < 0 ? back : p.getX(i) < 0 ? leftZ : rightZ)
  shape.computeVertexNormals()
  k.add(shape, tint, (x0 + x1) / 2, top - height / 2, 0)
}

function boards(k, a, b, from, to, y, count, palette) {
  const step = (to - from) / count
  k.box(0x694839, (a + b) / 2, y - 0.101, (from + to) / 2, b - a, 0.13, to - from)
  for (let i = 0; i < count; i++)
    k.box(
      palette[i % palette.length],
      (a + b) / 2,
      y - 0.033,
      from + step * (i + 0.5),
      b - a + 0.008,
      0.066,
      step - 0.006,
    )
}

// The engawa turns the corner and receives both ends of the crossing.
// At the coast the return is a quay or a low rock shelf instead.
function bank(k, region, { rear, left, front }, f) {
  const timber = [0xd89759, 0xe3aa69, 0xe0a065, 0xeab275]
  const japan = region === 'kyoto'
  const palette = japan
    ? timber
    : region === 'venice'
      ? [0xe8c49f, 0xffdeb9, 0xcb997a]
      : [0xb9aba1, 0xd2c5b0, 0xddd1bd]
  const top = 0.213
  k.box(f.shade, 0, -0.061, 0, 3.18, 0.143, 1.769)
  for (const side of [-1, 1]) {
    k.box(f.trim, 0, 0.02, side * 0.881, 3.212, 0.176, 0.042)
    k.box(f.trim, side * 1.587, 0.02, 0, 0.042, 0.176, 1.768)
    k.box(f.highlight, 0, -0.026, side * 0.902, 3.206, 0.019, 0.008)
  }
  boards(k, left, 1.6, rear, -0.803, top, japan ? 4 : 3, palette)
  boards(k, left, -1.561, -0.803, 0.824, top, japan ? 10 : 6, palette)
  const end = japan ? -0.242 : region === 'cape' ? -0.66 : -1.22
  boards(k, left, end, 0.824, front, top, japan ? 4 : 2, palette)
  for (const x of [left + 0.071, end - 0.07]) {
    k.box(f.trim, x, 0.021, front - 0.08, 0.115, 0.266, 0.115)
    k.box(f.shade, x, -0.08, (rear + front) / 2, 0.092, 0.134, front - rear)
  }
  if (japan) {
    // A low handrail leaves the water and stone lantern visible.
    for (const z of [rear + 0.06, -0.48, 0.48, front - 0.055]) {
      k.box(f.shade, left + 0.054, 0.431, z, 0.075, 0.51, 0.076)
      k.box(0xcc9657, left + 0.054, 0.673, z, 0.086, 0.031, 0.087)
    }
    for (const h of [0.353, 0.597])
      k.box(f.post, left + 0.054, h, (front + rear) / 2, 0.071, 0.064, front - rear)
    k.box(f.trim, (left + end) / 2, 0.128, front - 0.026, end - left, 0.092, 0.072)
    for (const x of [left + 0.194, end - 0.18]) k.box(0x9a5736, x, 0.216, 1.1, 0.027, 0.007, 0.53)
  }
}

function bay(k, region, { rear, front, y: drop }, f) {
  const sun = region === 'socal',
    cedar = region === 'cascadia'
  const shades = sun
    ? [0xe8ac80, 0xeebb94, 0xe9b58f, 0xf3c89d]
    : cedar
      ? [0xd48952, 0xc8814b, 0xda9660, 0xcd824b]
      : f.loft
  const y = cedar && rear < -0.9 ? 0 : 0.043
  const count = sun ? 10 : 16
  const edge = (x) =>
    front - (front - 0.88) * (sun ? 1 - Math.sqrt(Math.max(0, 1 - (x / 1.6) ** 2)) : (x / 1.6) ** 4)
  for (let i = 0; i < count; i++) {
    const l = (i * 3.2) / count - 1.6,
      r = ((i + 1) * 3.2) / count - 1.6
    const u = edge(l),
      v = edge(r)
    cut(k, f.shade, l, r, rear, u, v, y - 0.055, 0.132)
    if (sun) {
      const n = 7
      for (let j = 0; j < n; j++) {
        const from = rear + (j * (1.57 - rear)) / n
        if (from >= Math.min(u, v)) break
        const to = rear + ((j + 1) * (1.57 - rear)) / n
        const last = to >= Math.min(u, v)
        cut(
          k,
          shades[(i + 3 * j + Math.floor(i / 2)) % 4],
          l + 0.003,
          r - 0.003,
          from,
          last ? u : to - 0.007,
          last ? v : to - 0.007,
          y,
          0.061,
        )
        if (last) break
      }
    } else cut(k, shades[i % shades.length], l + 0.003, r - 0.003, rear, u, v, y, 0.061)
    const a = -Math.atan2(v - u, r - l),
      w = Math.hypot(r - l, v - u)
    k.box(f.trim, (l + r) / 2, y - 0.139, (u + v) / 2, w + 0.009, 0.159, 0.068, 0, a)
    k.box(f.highlight, (l + r) / 2, y - 0.046, (u + v) / 2, w + 0.009, 0.038, 0.083, 0, a)
    if (!sun) k.box(f.highlight, (l + r) / 2, y + 0.0005, (u + v) / 2 - 0.126, 0.012, 0.002, 0.012)
  }
  for (const side of [-1, 1])
    k.box(f.trim, side * 1.59, y - 0.132, (rear + 0.89) / 2, 0.064, 0.178, 0.89 - rear)
  if (cedar && rear < -0.9) {
    boards(k, -1.6, 1.6, rear, -0.824, .005-drop, 3, [0xf2bd85, 0xeab279, 0xd99861])
    if (drop < -.2) {
      k.box(f.shade, 0,.085,-.93,3.19,.17,.218)
      for (const [top,back,front] of [[.20,-.824,-.59],[.10,-.59,-.405]]) {
        k.box(f.post,0,top/2,(back+front)/2,1.42,top,front-back)
        k.box(f.highlight,0,top-.018,front,1.43,.034,.029)
      }
      return
    }
    k.box(f.post, 0, 0.048, -0.724, 1.34, 0.091, 0.24)
    k.box(f.highlight, 0, 0.079, -0.604, 1.347, 0.033, 0.025)
  }
}

export function terraceDeck(k, profile, region) {
  const f = finish(region)
  const { rear, front, left } = profile
  if (profile.pond) bank(k, region, profile, f)
  else bay(k, region, profile, f)
  // Running joists share a header with the room, including the portion
  // of the landing that overhangs a narrow studio's left wall.
  k.box(f.trim, (left + 1.6) / 2, -0.165, rear + 0.066, 1.6 - left, 0.182, 0.15)
  for (const u of [-1.25, 0, 1.25]) {
    const tip = Math.min(front - 0.1, 0.91)
    k.box(f.shade, u, -0.2, (rear + tip) / 2, 0.129, 0.143, tip - rear)
    if (!u) continue
    const reach = tip - rear - 0.31,
      rise = 0.826
    k.box(f.trim, u, -0.61, rear + 0.096, 0.148, 1.022, 0.155)
    k.box(f.highlight, u, -1.036, rear + 0.096, 0.17, 0.066, 0.174)
    k.box(
      f.shade,
      u,
      -0.636,
      rear + 0.096 + reach / 2,
      0.105,
      Math.hypot(reach, rise),
      0.112,
      Math.atan2(reach, rise),
    )
  }
}
