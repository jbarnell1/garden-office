import * as T from './three.js'
import { RoundedBoxGeometry, mergeGeometries } from './merge.js'
import { weave } from './weave.js'

// Paint the rings of a turned profile so thin stripes stay flush with
// the surface at grazing angles. Radius and height in millimetres.
export function turn(profile, segments = 40) {
  const points = profile.map(([r, h]) => new T.Vector2(r / 1000, h / 1000))
  const shape = new T.LatheGeometry(points, segments)
  const colours = profile.map(([, , colour]) => new T.Color(colour))
  const count = shape.attributes.position.count
  const rgb = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) colours[i % points.length].toArray(rgb, 3 * i)
  shape.setAttribute('color', new T.BufferAttribute(rgb, 3))
  return shape
}

// Bake the static parts of a prop or an articulated joint into one draw.
const v = (...p) => new T.Vector3(...p)
export function atelierKit() {
  const parts = []
  let woven = false,
    anyCloth = false
  function add(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    if (!g.attributes.color) {
      const c = new T.Color(color),
        rgb = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
      g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    }
    g.deleteAttribute('uv')
    g.userData.cloth = woven
    parts.push(g)
  }
  const block = (w, h, d, r, ...rest) => add(new RoundedBoxGeometry(w, h, d, 3, r), ...rest)
  const ovoid = (a, b, c, ...rest) => add(new T.SphereGeometry(1, 24, 16).scale(a, b, c), ...rest)
  const spindle = (r, s, h, ...rest) => add(new T.CylinderGeometry(r, s, h, 32), ...rest)
  const cord = (points, r, c) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => v(...p))), 30, r, 9, false), c, 0, 0, 0)
  /** Everything added from here on is cloth, or stops being cloth. */
  const cloth = (on) => {
    woven = on
    anyCloth ||= on
  }
  /** Lay a texture along the longest side of each piece, one square metre at a time. */
  function wrap(g) {
    g.computeBoundingBox()
    const size = g.boundingBox.getSize(v()).toArray(),
      long = size.indexOf(Math.max(...size))
    const { position: p, normal: n } = g.attributes
    const uv = new Float32Array(p.count * 2)
    const at = [p.getX, p.getY, p.getZ].map((read) => read.bind(p))
    for (let i = 0; i < p.count; i++) {
      const face = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs)
      const flat = face.indexOf(Math.max(...face))
      const across = [0, 1, 2].find((axis) => axis !== long && axis !== flat)
      uv[2 * i] = at[long](i) * 0.68 + at[(long + 1) % 3](0)
      uv[2 * i + 1] = at[across](i) * 1.8
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  }
  function bake({ map } = {}) {
    if (map) parts.forEach(wrap)
    if (anyCloth)
      for (const g of parts)
        g.setAttribute('cloth', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(+g.userData.cloth), 1))
    // Preserve shared vertices for the curved surfaces. Only expand a
    // mixed batch when a non-indexed solid requires it.
    const mixed = parts.some((g) => !g.index)
    const geometry = mixed ? parts.map((g) => (g.index ? g.toNonIndexed() : g)) : parts
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, map: map ?? null })
    const m = new T.Mesh(mergeGeometries(geometry), anyCloth ? weave(material, { parts: true }) : material)
    m.castShadow = m.receiveShadow = true
    return m
  }
  return { add, block, ovoid, spindle, cord, cloth, bake, empty: () => !parts.length }
}
