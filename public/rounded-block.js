import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'

// Joinery is hundreds of blocks with softened edges. The curve of those edges
// is the same on every one, so work it out once and only place its corners.
// Same shape as RoundedBoxGeometry, without the texture coordinates.
const patterns = new Map()
function pattern(segments) {
  if (!patterns.has(segments)) {
    const { position, normal } = new RoundedBoxGeometry(2, 2, 2, segments, 0.5).attributes
    patterns.set(segments, { corner: Float32Array.from(position.array, Math.sign), normal: normal.array })
  }
  return patterns.get(segments)
}
export function roundedBlock(width, height, depth, segments, radius) {
  const { corner, normal } = pattern(segments)
  const r = Math.min(width / 2, height / 2, depth / 2, radius)
  const reach = [width / 2 - r, height / 2 - r, depth / 2 - r]
  const position = new Float32Array(corner.length)
  for (let i = 0; i < corner.length; i++) position[i] = reach[i % 3] * corner[i] + normal[i] * r
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(position, 3))
  g.setAttribute('normal', new T.BufferAttribute(normal.slice(), 3))
  return g
}

/** Turn and move a shape, skipping whatever would change nothing. Stretched
 * shapes can arrive with normals of the wrong length, so set those right. */
export function place(g, x, y, z, rx = 0, ry = 0, rz = 0) {
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  if (rz) g.rotateZ(rz)
  const { array } = g.attributes.position
  for (let i = 0; i < array.length; i += 3) {
    array[i] += x
    array[i + 1] += y
    array[i + 2] += z
  }
  const { array: n } = g.attributes.normal
  for (let i = 0; i < n.length; i += 3) {
    const size = n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]
    if (Math.abs(size - 1) < 1e-5 || !size) continue
    const by = 1 / Math.sqrt(size)
    n[i] *= by
    n[i + 1] *= by
    n[i + 2] *= by
  }
  return g
}
