import * as T from './three.js'
import { finish } from './architecture.js'
import { offsetLine } from './footprint.js'
import { riser } from './levels.js'
import { moulding, slab, stations } from './groundworks.js'

const floor = -3 * riser
const fabrics = {
  cascadia: [0x5f8a7d, 0x7ba394, 0xf3dfc0, 0xe29a62],
  kyoto: [0x6f7f86, 0x8c9ba0, 0xf0d9b8, 0xc8593f],
  atlantic: [0x4f7391, 0x7396ad, 0xfff3dc, 0xe98f76],
  socal: [0xd7825a, 0xe9a47a, 0xffeccb, 0x3f8f8a],
  venice: [0xb75b4c, 0xd07f6a, 0xffe7c8, 0x4b8a84],
  cape: [0x4c857d, 0x73a69b, 0xfff0d3, 0xef9b7c],
}

// Built-in seating under the café rail. It follows the outer wall round the
// corner and stops before the review chairs, which need room to roll back.
export function buildLounge(plan, region, { cafe }, { place, block, ash, clay, cloth = clay, metal, turned }) {
  const { lounge } = plan.frontage
  const f = finish(region)
  const [base, seat, pale, accent] = fabrics[region] ?? fabrics.cascadia
  const line = cafe.filter(([x, z]) => z > lounge.z + 0.62 && x > lounge.left + 0.2)
  const put = (g, mat, tint) => place(g, mat, tint, 0, 0, 0)
  const ring = (from, to) => [...offsetLine(line, -from), ...offsetLine(line, -to).reverse()]
  put(slab(ring(0.1, 0.56), [], floor + 0.3, 0.3), ash, f.post)
  put(slab(ring(0.1, 0.6), [], floor + 0.335, 0.035), ash, f.highlight)
  put(slab(ring(0.2, 0.585), [], floor + 0.41, 0.075), cloth, base)
  put(slab(ring(0.21, 0.575), [], floor + 0.424, 0.014), cloth, seat)
  put(moulding(line, floor + 0.56, 0.32, 0.09, -0.155), cloth, base)
  put(moulding(line, floor + 0.725, 0.022, 0.07, -0.155), cloth, seat)
  // Cushion seams, then a few loose pillows and one folded blanket.
  const places = stations(offsetLine(line, -0.39), 0.62)
  for (const { x, z, yaw } of places.slice(1, -1))
    block(cloth, base, x, floor + 0.4255, z, 0.012, 0.004, 0.37, yaw)
  for (const [i, { x, z, yaw }] of stations(offsetLine(line, -0.27), 0.62).entries()) {
    if (i % 3 === 1) continue
    const pillow = new T.SphereGeometry(1, 12, 8)
      .scale(0.17, 0.135, 0.062)
      .rotateX(-0.32)
      .rotateY(yaw + Math.PI + 0.2 * Math.sin(i * 5))
    place(pillow, cloth, [pale, accent, seat][i % 3], x, floor + 0.55, z)
  }
  const rest = places[Math.floor(places.length / 2)]
  if (rest) {
    block(cloth, pale, rest.x, floor + 0.434, rest.z, 0.36, 0.018, 0.4, rest.yaw)
    for (const s of [-0.1, 0, 0.1])
      block(cloth, accent, rest.x + s * Math.cos(rest.yaw), floor + 0.4445, rest.z - s * Math.sin(rest.yaw), 0.026, 0.003, 0.4, rest.yaw)
  }
  // Low lamps under the bench light the last step at dusk.
  for (const { x, z, yaw } of stations(offsetLine(line, -0.575), 0.9).slice(1, -1)) {
    block(metal, 0xc49352, x, floor + 0.17, z, 0.13, 0.05, 0.02, yaw)
  }
  // A side table for cups in the corner nobody walks through.
  const [tx, tz] = [plan.width / 2 - 0.46, lounge.back + 0.34]
  turned(ash, f.highlight, tx, floor, tz, [[0.13, 0], [0.13, 0.03], [0.03, 0.06], [0.03, 0.44], [0.2, 0.46], [0.2, 0.49], [0, 0.49]], 24)
  turned(clay, accent, tx - 0.06, floor + 0.49, tz + 0.03, [[0.05, 0], [0.066, 0.02], [0.07, 0.11], [0.06, 0.11], [0.05, 0.03], [0, 0.03]], 18)
  turned(clay, pale, tx + 0.08, floor + 0.49, tz - 0.05, [[0.03, 0], [0.042, 0.01], [0.044, 0.07], [0.036, 0.07], [0.03, 0.02], [0, 0.02]], 16)
}
