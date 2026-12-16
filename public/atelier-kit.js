import * as T from './three.js'
import { RoundedBoxGeometry, mergeGeometries } from './merge.js'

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
  function add(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    if (!g.attributes.color) {
      const c = new T.Color(color),
        rgb = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
      g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    }
    g.deleteAttribute('uv')
    parts.push(g)
  }
  const block = (w, h, d, r, ...rest) => add(new RoundedBoxGeometry(w, h, d, 3, r), ...rest)
  const ovoid = (a, b, c, ...rest) => add(new T.SphereGeometry(1, 24, 16).scale(a, b, c), ...rest)
  const spindle = (r, s, h, ...rest) => add(new T.CylinderGeometry(r, s, h, 32), ...rest)
  const cord = (points, r, c) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => v(...p))), 30, r, 9, false), c, 0, 0, 0)
  function bake() {
    // Preserve shared vertices for the curved surfaces. Only expand a
    // mixed batch when a non-indexed solid requires it.
    const mixed = parts.some((g) => !g.index)
    const geometry = mixed ? parts.map((g) => (g.index ? g.toNonIndexed() : g)) : parts
    const m = new T.Mesh(
      mergeGeometries(geometry),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
    )
    m.castShadow = m.receiveShadow = true
    return m
  }
  return { add, block, ovoid, spindle, cord, bake }
}
