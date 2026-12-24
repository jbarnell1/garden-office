import * as T from './three.js'
import { mergeGeometries } from './merge.js'
import { finish } from './architecture.js'
import { planks } from './planks.js'

// A floor with another floor on top of it has a real ceiling. It hangs just
// under the storey above and just over the pendant cords, and each landscape
// builds it the way its rooms are built. Only someone inside ever sees it.
export const ceilingHeight = 2.968
const fir = [0xd9a06c, 0xe2ad7a, 0xcf9560, 0xe6b686]
const styles = {
  cascadia: { board: 0.172, along: 'x', tones: fir, seam: 0x7d4f33, beam: [0.13, 0.15], gap: 1.55 },
  kyoto: { board: 0.43, along: 'z', tones: [0xe6c79b, 0xdfbd8f, 0xebcfa6], seam: 0x6d4a35, batten: [0.036, 0.034, 0.43] },
  atlantic: { board: 0.088, along: 'z', tones: [0xf8f3e6, 0xf3eee0, 0xfbf7ec], seam: 0xb9bdb8, beam: [0.15, 0.11], gap: 2.1, cross: 2.1 },
  cape: { board: 0.2, along: 'z', tones: [0xf1e6d2, 0xe9dcc5, 0xf5ecdb, 0xe3d6bf], seam: 0xa99c88, beam: [0.09, 0.15], gap: 1.5 },
  socal: { plaster: 0xfff0d6, viga: 0.082, gap: 1.08 },
  venice: { coffer: 1.28, beam: [0.12, 0.13], panels: [0xd6a18a, 0x9dbdb2], leaf: 0xdcb878 },
  headquarters: { board: 0.19, along: 'z', tones: [0xefd2a8, 0xe8c79a, 0xf3dab4], seam: 0x9a7a5c, slit: 0.03 },
}

/**
 * @param {{x0: number, x1: number, z0: number, z1: number}[]} rooms
 * @param {string} region
 * @param {{ash: T.Texture, stone: T.Texture}} surfaces the grain the furniture already uses
 */
export function walkCeiling(rooms, region, surfaces, headquarters = false) {
  const style = headquarters ? styles.headquarters : (styles[region] ?? styles.cascadia)
  const { post, trim, highlight } = finish(region)
  const wood = [],
    lime = []
  const y = ceilingHeight
  function add(list, g, color, shift = 0) {
    const c = new T.Color(color),
      rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    const { uv } = g.attributes
    if (shift) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + shift * 0.37, uv.getY(i) + shift * 0.61)
    list.push(g.index ? g.toNonIndexed() : g)
  }
  // Grain follows the long side of every piece.
  function grain(g, long) {
    const { position: p, normal: n, uv } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const [a, b] = long === 'x' ? [p.getX(i), p.getZ(i)] : [p.getZ(i), p.getX(i)]
      uv.setXY(i, a * 0.68, (Math.abs(n.getY(i)) > 0.5 ? b : p.getY(i)) * 1.8)
    }
    return g
  }
  const sheet = (list, color, w, d, x, at, z, long = 'x', shift = 0) =>
    add(list, grain(new T.PlaneGeometry(w, d).rotateX(Math.PI / 2), long).translate(x, at, z), color, shift)
  const bar = (color, w, h, d, x, z, drop = 0, shift = x + z) =>
    add(wood, grain(new T.BoxGeometry(w, h, d), w > d ? 'x' : 'z').translate(x, y - drop - h / 2, z), color, shift)
  /** Even spacing with a piece against both walls. */
  const lines = (from, to, gap) => {
    const n = Math.max(1, Math.round((to - from) / gap))
    return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
  }
  for (const [index, { x0, x1, z0, z1 }] of rooms.entries()) {
    const w = x1 - x0,
      d = z1 - z0,
      cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2
    if (style.board) {
      const long = style.along === 'x' ? w : d
      sheet(wood, style.seam, w, d, cx, y + 0.012, cz)
      const slit = style.slit ?? 0.007
      for (const { from, to, at, size, tone } of planks(long, style.along === 'x' ? d : w, style.board, index + 3)) {
        const middle = (from + to) / 2,
          l = to - from - 0.005
        const color = style.tones[tone % style.tones.length]
        if (style.along === 'x') sheet(wood, color, l, size - slit, x0 + middle, y, z0 + at, 'x', tone)
        else sheet(wood, color, size - slit, l, x0 + at, y, z0 + middle, 'z', tone)
      }
    } else if (style.plaster) sheet(lime, style.plaster, w, d, cx, y, cz)
    if (style.batten) {
      const [bw, bh, gap] = style.batten
      for (const z of lines(z0, z1, gap).slice(1, -1)) bar(post, w, bh, bw, cx, z)
    }
    if (style.beam && style.gap) {
      const [bw, bh] = style.beam
      for (const x of lines(x0, x1, style.gap).slice(1, -1)) bar(post, bw, bh, d, x, cz)
      if (style.cross) for (const z of lines(z0, z1, style.cross).slice(1, -1)) bar(post, w, bh - 0.004, bw, cx, z)
    }
    if (style.viga)
      for (const x of lines(x0, x1, style.gap).slice(1, -1)) {
        // Peeled logs, half buried in the plaster, resting on carved ends.
        const log = new T.CylinderGeometry(style.viga, style.viga * 0.93, d, 18, 1, true)
        const { uv } = log.attributes
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * d * 0.68, uv.getX(i) * 0.9)
        add(wood, log.rotateX(Math.PI / 2).translate(x, y - 0.03, cz), 0xc08352, x)
        for (const [z, side] of [[z0, 1], [z1, -1]]) bar(0xa96f45, 0.13, 0.07, 0.34, x, z + side * 0.17, 0.095)
      }
    if (style.coffer) {
      const xs = lines(x0, x1, style.coffer),
        zs = lines(z0, z1, style.coffer),
        [bw, bh] = style.beam
      for (let i = 1; i < xs.length; i++)
        for (let j = 1; j < zs.length; j++) {
          const px = (xs[i] + xs[i - 1]) / 2,
            pz = (zs[j] + zs[j - 1]) / 2,
            pw = xs[i] - xs[i - 1],
            pd = zs[j] - zs[j - 1]
          // A painted field, a gilded line and a small rosette in each.
          sheet(lime, 0xfff0d8, pw, pd, px, y, pz)
          sheet(lime, style.leaf, pw - 0.3, pd - 0.3, px, y - 0.003, pz)
          sheet(lime, style.panels[(i + j) % 2], pw - 0.34, pd - 0.34, px, y - 0.006, pz)
          for (const [r, tone, drop] of [[0.15, style.leaf, 0.009], [0.125, 0xfff0d8, 0.012], [0.05, style.leaf, 0.015]])
            add(lime, new T.CircleGeometry(r, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8).translate(px, y - drop, pz), tone)
        }
      for (const x of xs.slice(1, -1)) bar(post, bw, bh, d, x, cz)
      for (const z of zs.slice(1, -1)) bar(post, w, bh - 0.004, bw, cx, z)
    }
    // A cornice hides where the boards meet the walls.
    const edge = style.slit ? highlight : trim
    for (const [z, s] of [[z0, 1], [z1, -1]]) {
      bar(edge, w, 0.13, 0.07, cx, z + s * 0.035)
      bar(highlight, w - 0.14, 0.05, 0.035, cx, z + s * 0.0875)
    }
    for (const [x, s] of [[x0, 1], [x1, -1]]) {
      bar(edge, 0.07, 0.13, d, x + s * 0.035, cz)
      bar(highlight, 0.035, 0.05, d - 0.14, x + s * 0.0875, cz)
    }
  }
  const root = new T.Group()
  root.name = 'Ceiling'
  for (const [parts, map, roughness] of [[wood, surfaces?.ash, 0.66], [lime, surfaces?.stone, 0.9]]) {
    if (!parts.length) continue
    // Light comes back up off the floor, which a plain material cannot know.
    const material = new T.MeshStandardMaterial({ vertexColors: true, map: map ?? null, roughness, emissive: 0xffffff, emissiveIntensity: 1 })
    bounce(material)
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.receiveShadow = false
    root.add(mesh)
  }
  return root
}

/** Glow with the piece's own colour, so a dark beam stays darker than its boards. */
function bounce(material) {
  material.customProgramCacheKey = () => 'ceiling'
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb * emissiveStrength;',
    )
    shader.fragmentShader = 'const float emissiveStrength = .16;\n' + shader.fragmentShader
  }
}
