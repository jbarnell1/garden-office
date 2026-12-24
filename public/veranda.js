import * as T from './three.js'

// Planted boxes hang outside the café rail. The trailing stems leave the
// deck and meet the meadow, and the middle of the view stays open.
export function windowBoxes(spots, rail, palette, kit) {
  const { coastal, patio, cream } = palette
  const { block, place, metal, ash, clay } = kit
  const frame = coastal ? 0xf6eedc : patio ? 0xf5d0a5 : 0xa57048
  const accent = coastal ? 0x456577 : patio ? 0x318d8d : 0x477064
  // The box was drawn for a rail 0.65 m above its own deck.
  const lift = rail - 0.653
  const at = (y) => y + lift
  spots.forEach(({ x, z, normal: [s, c] }, n) => {
    const side = n % 2 ? 1 : -1
    const angle = Math.atan2(s, c)
    const here = (u, v) => [x + c * u + s * v, z - s * u + c * v]
    const [px, pz] = here(0, 0.135)
    for (const off of [-0.238, 0.238]) {
      const [bx, bz] = here(off, 0.025)
      block(metal, accent, bx, at(0.48), bz, 0.028, 0.336, 0.033, angle)
      const [mx, mz] = here(off, 0.143)
      block(metal, accent, mx, at(0.31), mz, 0.029, 0.032, 0.254, angle)
    }
    const vessel = coastal ? 0xdbe6e1 : patio ? 0xce714c : 0xc88655
    const plank = (tint, y, w, h, d) => block(ash, tint, px, at(y), pz, w, h, d, angle)
    plank(vessel, 0.433, 0.84, 0.216, 0.234)
    plank(accent, 0.342, 0.86, 0.046, 0.237)
    plank(frame, 0.542, 0.902, 0.048, 0.271)
    plank(0x684530, 0.565, 0.817, 0.012, 0.219)
    const foliage = patio
      ? [0x6e927f, 0xa5b681, 0x527d6c]
      : coastal
        ? [0x637862, 0x91a778, 0x6d937c]
        : [0x6c985e, 0x456e56, 0x95ae6a]
    const blossom = coastal ? 0x90b4d5 : patio ? 0xf67e78 : 0xffc09b
    const leaves = foliage.map((green, i) => [
      green,
      [0xc76a40, 0xe8aa51, 0x9f503a][i],
      [0x63796a, 0x87a08c, 0x486357][i],
      [0x40635d, 0xaac6c8, 0x53797b][i],
    ])
    const petals = [blossom, 0xcb522e, 0xcb4c39, 0xecf3ff]
    const centers = [cream, 0xf8ca59, 0xf28a57, 0xfafcff]
    const leaf = new T.IcosahedronGeometry(1, 0)
    const bloom = new T.IcosahedronGeometry(0.04, 0)
    for (let j = 0; j < 8; j++) {
      const a = (j - 3.5) * 0.104,
        h = 0.6 + 0.04 * Math.sin(2.6 * j + side)
      for (let k = 0; k < 5; k++) {
        const t = k * 2.4 + j
        const [u, v] = here(a + 0.06 * Math.sin(t), 0.134 + 0.081 * Math.cos(t))
        const g = leaf
          .clone()
          .scale(0.059, patio ? 0.123 : 0.093, 0.049)
          .rotateX(0.78)
          .rotateY(t + angle)
        place(g, clay, leaves[(j + k) % 3], u, at(h), v)
      }
      if (j % 2 === 0) {
        for (let k = 0; k < 5; k++) {
          const [u, v] = here(a + 0.04 * Math.cos(k * 1.257), 0.14 + 0.05 * Math.sin(k * 1.257))
          place(bloom.clone(), clay, k === 4 ? centers : petals, u, at(h + 0.074 + 0.016 * (k % 3)), v)
        }
      } else {
        for (let k = 0; k < 5 + (j % 4); k++) {
          const [u, v] = here(a + 0.027 * Math.sin(1.5 * k), 0.3 + 0.01 * Math.cos(k))
          const g = leaf
            .clone()
            .scale(0.045, 0.071, 0.026)
            .rotateZ((k % 2 ? 1 : -1) * 0.65)
            .rotateY(angle)
          place(g, clay, leaves[k % 3], u, at(0.58 - 0.052 * k), v)
        }
      }
    }
    leaf.dispose()
    bloom.dispose()
  })
}
