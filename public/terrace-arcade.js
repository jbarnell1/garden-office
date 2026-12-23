import { BoxGeometry } from './three.js'

// Sweep the cut stone from spring to spring. Shared by the adobe courtyard
// and the narrower limestone arches on the lagoon. Closed ends, indexed faces.
export function arch(k, x, y, z, r, R, rise, depth, tint, segments = 28) {
  const mesh = new BoxGeometry(1, 1, depth, segments, 1, 1)
  const p = mesh.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = (0.5 - p.getX(i)) * Math.PI
    const radius = p.getY(i) > 0 ? R : r
    p.setXY(i, Math.cos(a) * radius, Math.sin(a) * radius * rise)
  }
  mesh.computeVertexNormals()
  k.add(mesh, tint, x, y, z)
}
