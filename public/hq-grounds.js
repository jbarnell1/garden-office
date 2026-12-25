import { liftDock } from './blocking.js'
import { bower, tuft } from './greenery.js'
import { planks } from './planks.js'
import { skywalk } from './wing-plan.js'
import * as T from './three.js'

// The same limestone, teal enamel and brass repeat from the approach to
// the cutaway. Bake the detail into the hillside's existing geometry batches.
const stone = 0xffebc9,
  brass = 0xd39a58,
  teal = 0x30645d,
  shade = 0x234949
const tau = Math.PI * 2
const shrub = bower(34),
  leaves = tuft(),
  petals = tuft(8)

/** Lanterns and rose beds to walk round. */
export function forecourt({ w, d, path, height, box, add, fit = add, wall = box, winter }) {
  const solids = []
  const [liftX, liftZ] = liftDock(w + skywalk)
  box(liftX, -0.75, liftZ, 1.38, 1.07, 1.56, 0xa08c78, 0.046)
  box(liftX, -0.235, liftZ, 1.47, 0.066, 1.64, brass, 0.025)
  for (const t of [0.32, 2.05]) {
    const bend = Math.atan(0.38 * t)
    for (const s of [-1, 1]) {
      const x = path(t) + s * 1.05 * Math.cos(bend)
      const z = d + t + s * 1.05 * Math.sin(bend)
      const y = height(x, z)
      solids.push([x, z, 0.19])
      const post = (a, b, h, k, color) =>
        add(new T.CylinderGeometry(a, b, h, 8).translate(x, y + k, z), color)
      post(0.11, 0.15, 0.58, 0.29, stone)
      fit(new T.CylinderGeometry(0.053, 0.074, 1.29, 8).translate(x, y + 1.1, z), teal)
      for (const k of [0.56, 0.69, 1.68, 1.78]) post(0.084, 0.084, 0.045, k, brass)
      post(0.174, 0.085, 0.092, 1.864, teal)
      post(0.18, 0.14, 0.34, 2.08, 'light')
      post(0.039, 0.24, 0.17, 2.335, teal)
      post(0.025, 0.049, 0.098, 2.45, brass)
    }
  }
  // Stepped rose beds on either side of the stairs.
  for (const x of [-3.9, 0.47, 2.18]) {
    const z = d + 0.69,
      y = height(x, z)
    for (const u of [-0.45, 0, 0.45]) solids.push([x + u, z, 0.48])
    wall(x, y - 0.12, z, 1.6, 0.93, 0.76, 0xc19e7e, 0.065)
    box(x, y + 0.35, z, 1.66, 0.12, 0.83, stone, 0.04)
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4,
        u = x + (i - 4.5) * 0.145,
        v = z + 0.17 * Math.sin(a)
      const top = y + 0.49 + 0.05 * Math.sin(2 * a)
      add(shrub.clone().scale(0.225, 0.2, 0.225).rotateY(a).translate(u, top, v), i % 2 ? 0x648766 : 0x86a06a, true)
      if (!winter)
        for (let j = 0; j < 4; j++) {
          const b = a + j * 1.57
          add(
            petals.clone().scale(0.082, 0.06, 0.082).rotateY(b).translate(
              u + 0.147 * Math.cos(b),
              top + 0.17,
              v + 0.147 * Math.sin(b),
            ),
            [0xffc6a8, 0xffddab, 0xdd8b86][(i + j) % 3],
          )
        }
    }
  }
  return solids
}

/** A shallow roof on the last storey, for anyone looking up from the path. */
export function conservatoryRoof(w, d, { box }) {
  box(0, 0.06, 0, 2 * w + 0.5, 0.17, 2 * d + 0.5, stone)
  box(0, 0.17, 0, 2 * w + 0.6, 0.06, 2 * d + 0.6, brass)
  box(0, 0.32, 0, 2 * w - 0.5, 0.3, 2 * d - 0.5, teal)
}

export function conservatoryStorey(level, w, d, rise, { box, add }) {
  // The open lift runs on continuous rails all the way to its stone footing.
  const [liftX, liftZ] = liftDock(w + skywalk)
  const spanX = w + skywalk / 2
  box(spanX, -rise + 0.056, liftZ, skywalk, 0.122, 1.56, stone)
  // Boarded underneath, for whoever waits for the lift on the floor below.
  for (const { from, to, at, size, tone } of planks(skywalk, 1.4, 0.17, 3 + level))
    box(w + (from + to) / 2, -rise - 0.016, liftZ - 0.7 + at, to - from - 0.008, 0.026, size - 0.012, [0xc79a6b, 0xb98859, 0xd3aa7c][tone % 3])
  for (let i = 0; i < 4; i++) box(w + 0.2 + (i * (skywalk - 0.4)) / 3, -rise - 0.05, liftZ, 0.08, 0.075, 1.48, teal)
  for (const s of [-1, 1]) {
    const z = liftZ + s * 0.74
    box(spanX, -rise, z, skywalk, 0.15, 0.08, teal)
    box(spanX, -rise + 1.11, z, skywalk, 0.054, 0.055, brass)
    for (const fraction of [0.18, 0.5, 0.82])
      box(w + fraction * skywalk, -rise / 2, z, 0.023, rise, 0.023, brass)
  }
  for (const s of [-1, 1]) {
    const z = liftZ + s * 0.74
    for (const x of [liftX - 0.61, liftX + 0.66]) {
      box(x, -rise / 2, z, 0.086, rise, 0.086, teal)
      box(x + 0.042, -rise / 2, z, 0.026, rise, 0.03, brass)
    }
    box(liftX, -rise + 0.11, z, 1.38, 0.142, 0.082, teal)
    box(liftX, -rise + 0.203, z, 1.38, 0.044, 0.082, brass)
    box(liftX, -rise + 1.11, z, 1.38, 0.065, 0.072, teal)
  }
  for (const y of [0.11, 1.11]) box(liftX + 0.66, y - rise, liftZ, 0.084, 0.078, 1.48, teal)
  box(liftX, -rise + 0.06, liftZ, 1.39, 0.072, 1.53, 0x97724f)
  // Windows are recessed. The floor above casts a dark band under each cornice.
  box(0, -rise / 2, 0, w * 2 - 0.28, rise, d * 2 - 0.28, shade)
  const accent = [teal, 0x486b7b, 0xa05f48][level]
  for (const side of [false, true]) {
    const span = side ? d : w
    const count = side ? 5 : 7,
      bay = (2 * span - 0.1) / count
    const at = (u, v, r) => (side ? [w + r, v, u] : [u, v, d + r])
    function beam(u, v, r, width, height, depth, color) {
      box(...at(u, v, r), side ? depth : width, height, side ? width : depth, color)
    }
    for (let i = 0; i < count; i++) {
      const p = (i - (count - 1) / 2) * bay
      const door = !side && i === 2 && level === 0
      const low = door ? -rise : -rise + 0.56
      const high = -0.95
      const mid = (low + high) * 0.5
      beam(p, mid, -0.114, bay - 0.13, high - low, 0.05, 'glass')
      if (!door) beam(p, -rise + 0.31, -0.079, bay, 0.57, 0.12, accent)
      beam(p, -0.49, -0.083, bay, 0.97, 0.14, accent)
      const radius = (bay - 0.2) * 0.5
      const arch = new T.CircleGeometry(radius, 24, 0, Math.PI)
      const rim = new T.TorusGeometry(radius, 0.043, 6, 24, Math.PI)
      for (const obj of [arch, rim]) {
        if (side) obj.rotateY(Math.PI / 2)
        add(obj.translate(...at(p, high, obj === arch ? -0.008 : 0.033)), obj === arch ? 'glass' : brass)
      }
      for (let n = -1; n <= 1; n++) {
        const rib = new T.BoxGeometry(0.031, radius, 0.041).translate(0, radius / 2, 0).rotateZ(n * 0.81)
        if (side) rib.rotateY(Math.PI / 2)
        add(rib.translate(...at(p, high, 0.022)), teal)
      }
      beam(p, mid, -0.049, 0.062, high - low, 0.102, accent)
      beam(p, high, 0.005, bay - 0.12, 0.082, 0.125, brass)
      for (const s of [-1, 1]) {
        const u = p + s * bay * 0.5
        beam(u, -rise * 0.5, -0.017, 0.145, rise, 0.18, stone)
        for (const h of [-0.93, -rise + 0.49]) beam(u, h, 0.008, 0.198, 0.105, 0.226, brass)
        if (door) beam(p + s * 0.083, mid, 0.047, 0.035, 0.37, 0.06, brass)
      }
      if (door) {
        // A shallow entrance canopy, clear of the stair lanterns.
        beam(p, -0.86, 0.28, bay + 0.18, 0.1, 0.94, teal)
        beam(p, -0.91, 0.75, bay + 0.21, 0.065, 0.057, brass)
        for (const s of [-1, 1]) {
          const brace = new T.CylinderGeometry(0.021, 0.021, 0.91, 8).rotateX(-0.79)
          add(brace.translate(p + s * bay * 0.44, -0.53, d + 0.38), brass)
        }
        continue
      }
      if (level === 1 && !side && i === 3) {
        const y = -rise * 0.5
        beam(p, y, 0.024, bay - 0.07, 1.76, 0.116, accent)
        const dial = (r, v, tone) => add(new T.CircleGeometry(r, 48).translate(p, y, d + v), tone)
        dial(0.69, 0.091, brass)
        dial(0.616, 0.096, stone)
        for (let n = 0; n < 12; n++) {
          const a = (n * tau) / 12
          beam(p + 0.51 * Math.sin(a), y + 0.51 * Math.cos(a), 0.109, 0.05, 0.05, 0.018, teal)
        }
        for (const [a, length] of [
          [1.06, 0.31],
          [-0.92, 0.47],
        ]) {
          const hand = new T.BoxGeometry(0.043, length, 0.021).translate(0, length / 2, 0).rotateZ(a)
          add(hand.translate(p, y, d + 0.12), shade)
        }
        dial(0.065, 0.142, brass)
        continue
      }
      beam(p, low, -0.016, bay - 0.07, 0.093, 0.21, stone)
      beam(p, low + 0.66, -0.023, bay - 0.13, 0.033, 0.041, accent)
      if ((i + level) % 2 === 0) {
        beam(p, low + 0.085, 0.085, bay * 0.79, 0.22, 0.29, 0xba7556)
        beam(p, low + 0.181, 0.091, bay * 0.81, 0.041, 0.31, brass)
        for (let j = -3; j <= 3; j++) {
          const u = p + j * bay * 0.094
          add(
            leaves.clone().scale(0.15, 0.16, 0.15).rotateY(j * 2.4).translate(...at(u, low + 0.258, 0.119)),
            j % 2 ? 0x5a8865 : 0x759754,
          )
          add(
            petals.clone().scale(0.07, 0.052, 0.07).rotateY(j).translate(...at(u, low + 0.36, 0.192)),
            j % 2 ? 0xf8ac95 : 0xffddab,
          )
        }
      }
    }
    for (const [h, deep, color] of [
      [-0.05, 0.32, stone],
      [-0.163, 0.23, brass],
      [-rise + 0.072, 0.24, stone],
    ]) {
      beam(0, h, -0.017, 2 * span + 0.19, 0.114, deep, color)
    }
  }
}
