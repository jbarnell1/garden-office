import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'
import { atelierKit, turn } from './atelier-kit.js'
import { studios } from './regional-interiors.js'

const brass = 0xd9a25c,
  cream = 0xffefd4,
  walnut = 0x704028
const round = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r)
const tube = (points, radius) =>
  new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 12, radius, 7)

function boiler({ add }, { enamel }) {
  add(round(0.575, 0.132, 0.415, 0.022), enamel, 0, 0.38, -0.002)
  add(round(0.589, 0.013, 0.419, 0.006), brass, 0, 0.446, -0.002)
  // Spun copper steam dome with a turned wooden finial.
  add(
    turn(
      [
        [0, 0, enamel],
        [136, 0, enamel],
        [136, 10, brass],
        [130, 16, brass],
        [128, 17, enamel],
        [119, 58, enamel],
        [116, 60, brass],
        [116, 68, brass],
        [108, 80, brass],
        [79, 105, 0xe4b777],
        [31, 117, brass],
        [15, 121, brass],
        [21, 139, walnut],
        [18, 148, walnut],
        [0, 150, walnut],
      ],
      24,
    ),
    null,
    0,
    0.452,
    -0.033,
  )
  for (const side of [-1, 1]) {
    const x = side * 0.196
    add(new T.CylinderGeometry(0.032, 0.043, 0.071, 12), brass, x, 0.484, 0.071)
    add(new T.CylinderGeometry(0.024, 0.024, 0.077, 12), walnut, x, 0.516, 0.071, 0, 0, Math.PI / 2)
    add(new T.CylinderGeometry(0.011, 0.011, 0.122, 12), brass, x, 0.54, 0.124, 1.15)
    add(new T.CylinderGeometry(0.023, 0.017, 0.104, 12), walnut, x, 0.583, 0.222, 1.15)
  }
}

function diner({ add }, { enamel }) {
  // Swept-back fins, whitewall trim and a curved coral hood.
  add(round(0.616, 0.15, 0.412, 0.074), enamel, 0, 0.387, 0.002)
  add(round(0.549, 0.143, 0.347, 0.071), cream, 0, 0.401, -0.024)
  for (const side of [-1, 1]) {
    const x = 0.279 * side
    add(round(0.071, 0.096, 0.358, 0.034), cream, x, 0.417, -0.022, 0.17)
    add(round(0.041, 0.066, 0.339, 0.02), enamel, x + side * 0.007, 0.44, -0.014, 0.19)
    for (let i = 0; i < 3; i++)
      add(
        new T.BoxGeometry(0.005, 0.009, 0.157 - 0.029 * i),
        brass,
        side * 0.309,
        0.376 + i * 0.016,
        0.004,
        0.03,
      )
  }
  for (let i = -3; i <= 3; i++)
    add(
      new T.CylinderGeometry(0.009, 0.009, 0.322 - i * i * 0.008, 10),
      enamel,
      0,
      0.473,
      i * 0.031 - 0.024,
      0,
      0,
      Math.PI / 2,
    )
}

function warmer({ add }, { enamel, clay }) {
  add(round(0.586, 0.132, 0.411, 0.016), enamel, 0, 0.378, 0)
  add(round(0.605, 0.019, 0.421, 0.009), brass, 0, 0.45, 0)
  for (let i = 0; i < 4; i++) {
    const color = i % 2 ? cream : clay
    const x = (i - 1.5) * 0.123
    const cup = turn(
      [
        [0, 0, color],
        [29, 0, color],
        [35, 8, color],
        [40, 15, color],
        [47, 55, color],
        [46, 65, brass],
        [41, 64, cream],
        [40, 58, cream],
        [33, 19, cream],
        [0, 12, cream],
      ],
      15,
    )
    add(cup, null, x, 0.459, 0.01)
    add(new T.TorusGeometry(0.022, 0.005, 6, 14), color, x + 0.04, 0.493, 0.019, 0, -0.32)
  }
  for (const side of [-1, 1]) {
    const x = 0.267 * side
    add(
      tube(
        [
          [x, 0.456, 0.147],
          [x, 0.508, 0.134],
          [x, 0.523, 0],
          [x, 0.508, -0.134],
          [x, 0.456, -0.147],
        ],
        0.007,
      ),
      brass,
      0,
      0,
      0,
    )
    add(new T.CylinderGeometry(0.006, 0.006, 0.528, 8), brass, 0, 0.496, side * 0.146, 0, 0, Math.PI / 2)
  }
}

// A single draw for all the fittings above the shared pressure gauge.
// A lift preview and the live counter share the material visibility flag.
export function espressoHousing(region) {
  const kit = atelierKit()
  const build = {
    cascadia: boiler,
    socal: diner,
    atlantic: warmer,
    kyoto: warmer,
    venice: boiler,
    cape: diner,
  }[region]
  build(kit, studios[region])
  const top = kit.bake()
  top.name = 'Espresso housing · ' + region
  top.material.roughness = 0.32
  top.material.metalness = 0.16
  return top
}
