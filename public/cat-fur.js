import { BufferAttribute, Color, MathUtils } from './three.js'
import { officeCat } from './contracts-cat.js'
import { fabric } from './fabric.js'

const { smoothstep: smooth } = MathUtils
const { abs, atan2, cos, hypot, PI } = Math

// The head and torso use normalized, unposed coordinates. Match the
// leggings, ears and tail to the same markings on both rigs.
function palette(base, back, ink, bib, iris, left, right, tail = 1) {
  const [honey, mantle, stripe, cream, eyes] = [base, back, ink, bib, iris].map((c) => new Color(c))
  return { honey, mantle, stripe, cream, eyes, left, right, tail }
}
const palettes = {
  marmalade: palette(0xf3a15a, 0xe68040, 0xa84b2b, 0xffe7c1, 0xf3a15a, 0xe88a48, 0xe88a48),
  juniper: palette(0x51505d, 0x323443, 0x2c2c38, 0xfff4dc, 0x9ecaa0, 0x464552, 0x343645, 0.94),
  poppy: palette(0xffedcf, 0xe48a42, 0x54404a, 0xfff4df, 0xd8b059, 0xe58f4e, 0x53434e, 1.06),
  harbor: palette(0xffedda, 0xd7c6be, 0x706780, 0xfff8e9, 0x69bbe6, 0x67607a, 0x67607a, 1.22),
}

// Which way the coat lies: how far round, how far along, and that it is fur.
// The parting hides under the chin and the belly.
const hair = 0.0026
export const brushed = (around, along) => [around / hair, along / hair, 8]
const lie = {
  body: (x, y, z) => brushed(atan2(z, y) * 0.12, x * 0.228),
  head: (x, y, z) => brushed(atan2(x, y) * 0.085, atan2(hypot(x, y), z) * 0.108),
}
/** Comb a coat given as a unit ball, before it is shaped. */
export function brush(g, part) {
  const { position } = g.attributes
  const thread = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++)
    thread.set(lie[part](position.getX(i), position.getY(i), position.getZ(i)), 3 * i)
  g.userData.thread = thread
  return g
}
/** Give a finished mesh its coat. Whatever comes after the fur stays smooth. */
export function wearFur(mesh, thread) {
  const all = new Float32Array(mesh.geometry.attributes.position.count * 3)
  all.set(thread)
  mesh.geometry.setAttribute('thread', new BufferAttribute(all, 3))
  fabric(mesh.material)
  return mesh
}

export const catFur = (id) => palettes[officeCat(id).id]

// A light muzzle and bib leave a negative-space blaze between two ears.
// The calico parting runs off centre and wraps around the back of her head.
export function faceMarkings(c, fur, x, y, z) {
  const { honey, mantle, stripe, cream } = fur
  if (fur === palettes.harbor) {
    const mask = Math.hypot(0.82 * x, y + 0.15)
    c.copy(honey).lerp(stripe, smooth(z, 0.04, 0.64) * (1 - smooth(mask, 0.28, 0.86)))
  } else if (fur === palettes.marmalade) {
    c.copy(honey).lerp(mantle, smooth(y, -0.2, 0.86))
    const crown = smooth(y, 0.24 + abs(x) * 0.46, 0.55 + abs(x) * 0.32)
    for (const k of [-1, 0, 1]) {
      const band = abs(x - k * (0.22 + 0.19 * y))
      c.lerp(stripe, crown * (1 - smooth(band, 0.024, 0.16)))
    }
    const cheek = smooth(abs(x), 0.65, 0.88)
    c.lerp(stripe, cheek * (1 - smooth(abs(abs(y + 0.13) - 0.105), 0.02, 0.09)))
  } else {
    const calico = fur === palettes.poppy
    if (calico) c.copy(mantle).lerp(stripe, smooth(x - 0.19 * y, -0.2, -0.06))
    else c.copy(honey).lerp(mantle, smooth(y, -0.42, 0.73))
    const blaze = abs(x + (calico ? 0.14 * y : 0)) + 0.32 * y
    const chin = Math.max(-y - 0.22 + 0.13 * x, 0.38 - blaze)
    c.lerp(cream, smooth(chin, 0.07, 0.22) * smooth(z, -0.26, 0.7))
    return
  }
  c.lerp(cream, smooth(0.12 - y - 0.9 * abs(x), 0.01, 0.14) * smooth(z, 0.2, 0.88))
}

export function bodyMarkings(c, fur, x, y, z, standing) {
  const { honey, mantle, stripe } = fur
  c.copy(honey).lerp(mantle, smooth(y, -0.5, 0.8))
  if (fur === palettes.poppy) {
    // Three asymmetrical saddles, one sweeping down to the right haunch.
    const patch = (dx, dz, width, depth) => 1 - smooth(Math.hypot(dx / width, dz / depth), 0.67, 1.13)
    const top = smooth(y, -0.6, 0.06)
    c.copy(honey)
      .lerp(mantle, top * patch(x + 0.49, z + 0.27, 0.42, 0.85))
      .lerp(stripe, top * patch(x - 0.1, z - 0.57, 0.37, 0.74))
      .lerp(stripe, top * patch(x - 0.47, z + 0.55, 0.38, 0.5))
      .lerp(mantle, top * patch(x - 0.76, z - 0.25, 0.32, 0.54))
  }
  if (fur !== palettes.marmalade) return
  const back = standing ? smooth(y, -0.29, 0.84) : smooth(y - z * 0.52, 0.05, 0.92)
  for (const k of [-1, 0, 1, 2]) {
    const curve = k * 0.32 - 0.12 + (standing ? 0.075 * z * z : 0.1 * z + 0.11 * z * z)
    const width = back * (0.08 + 0.025 * cos(3 * k))
    c.lerp(stripe, back * (1 - smooth(abs(x - curve), 0.28 * width, width + 0.061)))
  }
  if (!standing) {
    const leg = smooth(z, 0.25, 0.76) * smooth(0.66 - y, 0, 0.4)
    c.lerp(stripe, leg * 0.68 * (1 - smooth(abs(x - 0.38 - 0.76 * y * y), 0.03, 0.105)))
  }
}

export function tailMarkings(c, fur, u) {
  if (fur === palettes.harbor) return c.copy(fur.mantle).lerp(fur.stripe, smooth(u, 0.04, 0.63))
  if (fur === palettes.poppy)
    return c
      .copy(fur.stripe)
      .lerp(fur.mantle, smooth(u, 0.35, 0.41))
      .lerp(fur.cream, smooth(u, 0.82, 0.89))
  return c
    .copy(fur.mantle)
    .lerp(fur.stripe, smooth(cos(u * PI * 10), 0.07, 0.74))
    .lerp(
      fur.cream,
      smooth(u, fur === palettes.juniper ? 0.89 : 0.77, fur === palettes.juniper ? 0.95 : 0.81),
    )
}

export function legMarkings(c, fur, u, x, y, upper, side) {
  c.copy(fur.honey)
  if (fur === palettes.harbor) c.lerp(fur.stripe, smooth(u, 0.2, 0.62))
  else if (fur === palettes.poppy) c.lerp(side < 0 ? fur.mantle : fur.stripe, smooth(u, 0.15, 0.36))
  else
    c.lerp(fur.mantle, upper * 0.63).lerp(
      fur.stripe,
      0.38 * smooth(abs(x), 0.32, 0.8) * smooth(cos(u * PI * 12 + y * 0.52), 0.06, 0.96),
    )
  const sock = fur === palettes.harbor ? 0.69 : fur === palettes.poppy ? 0.48 + 0.085 * side : 0.53
  c.lerp(fur.cream, smooth(u, sock, sock + 0.11))
}
