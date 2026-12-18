import * as T from './three.js'
import { finish } from './architecture.js'
const { sin, cos } = Math

export function wingFoundation(route, region, w, d, { box, add, height, rock, groups, shadeSpots, scatter }) {
  if (route?.wing) {
    const { wing, court } = route
    // The headland is also the foundation in building view. Seat each pier
    // on the actual grade, including under the small, recessed pavilion.
    const { trim, post, highlight } = finish(region)
    const support = (x, z) => {
      const y = height(x, z)
      box(x, y + 0.023, z, 0.48, 0.212, 0.48, 0x938578, 0.051)
      box(x, y + 0.129, z, 0.368, 0.059, 0.368, trim, 0.017)
      box(x, (y - 0.18) / 2, z, 0.212, -y - 0.12, 0.217, post, 0.024)
      box(x, -0.287, z, 0.347, 0.113, 0.342, highlight, 0.019)
      shadeSpots.push({ x, z, r: 0.67 })
    }
    for (const sign of [-1, 1]) {
      const x = wing.x + sign * (wing.width / 2 - 0.23)
      for (const z of [wing.front - 0.26, wing.z, wing.z - wing.depth / 2 + 0.26]) support(x, z)
      box(x, -0.257, wing.z, 0.172, 0.147, wing.depth - 0.32, trim)
      support(sign * (w - 0.29), d - 0.245)
      support(sign * (w - 0.29), -d + 0.245)
    }
    for (const x of [wing.x, 0, w * 0.54, -w * 0.54]) support(x, x === wing.x ? wing.front - 0.26 : d - 0.245)
    box(wing.x, -0.257, wing.front - 0.24, wing.width - 0.26, 0.147, 0.168, trim)
    box(0, -0.257, d - 0.245, 2 * w - 0.27, 0.147, 0.168, trim)
    // Follow a rain chain down into a planted swale. Keep mature plants
    // below the sightline to the meeting chairs and the front gallery.
    for (let i = 0; i < 18; i++) {
      const t = i / 17,
        sign = i % 2 ? 1 : -1
      const z = 1.58 + t * (d - 1.34)
      const x = court.x + 0.17 * sin(t * 7.3) + sign * (0.64 + 0.18 * cos(i * 2.7))
      const size = 0.19 + (0.21 * (1 + cos(i * 2.1))) / 2
      groups.push({ x, z, size })
      shadeSpots.push({ x, z, r: size * 1.75 })
      if (i % 3 === 0) scatter.push({ x: x - sign * 0.21, z: z + 0.08, r: 0.14 + 0.014 * i, tone: rock })
    }
    for (let i = 0; i < 8; i++) {
      const z = 1.56 + ((d - 1.12) * i) / 7,
        x = court.x + 0.17 * sin(i * 1.2)
      const paving = new T.CylinderGeometry(0.255, 0.29, 0.11, 9).scale(1.23, 1, 0.89).rotateY(i * 0.89)
      add(paving.translate(x, height(x, z) + 0.012, z), i % 2 ? 0xb6ae90 : 0xd6c9b4, true)
      shadeSpots.push({ x, z, r: 0.41 })
    }
    for (let i = 0; i < 10; i++) {
      const x = wing.x + (i - 4.5) * 0.43,
        z = wing.front + 0.43 + 0.17 * cos(i * 2.36)
      const size = 0.16 + 0.17 * sin(0.57 * i) ** 2
      groups.push({ x, z, size })
      shadeSpots.push({ x, z, r: size * 1.68 })
    }
  }
}

// Match the scaled lower-storey model, in the same normalized units.
export function wingBelow(route, box, { trim, post, rail }) {
  if (route?.wing) {
    const { x, z, width, depth, front } = route.wing
    box(x, -0.5, z, width - 0.14, 1, depth - 0.16, 'glass')
    for (const y of [-0.08, -0.84, -0.966]) box(x, y, z, width, 0.05, depth, y === -0.08 ? trim : post)
    for (let i = 0; i <= 4; i++)
      box(x + (width - 0.11) * (i / 4 - 0.5), -0.5, front - 0.05, 0.095, 1, 0.093, post)
    for (let i = 0; i <= 7; i++)
      box(x + width / 2 - 0.05, -0.5, z + (depth - 0.11) * (i / 7 - 0.5), 0.094, 1, 0.095, post)
    for (const bridge of route.bridges) {
      box(bridge.x, -0.95, bridge.z, bridge.width, 0.07, bridge.depth, trim)
      for (const s of [-1, 1]) {
        const z = bridge.z + s * 0.73
        box(bridge.x, -0.68, z, bridge.width, 0.021, 0.059, post)
        for (let i = -3; i <= 3; i++) box(bridge.x + i * 0.33, -0.82, z, 0.038, 0.28, 0.035, rail)
      }
    }
  }
}
