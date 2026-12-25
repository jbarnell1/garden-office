import * as T from './three.js'
import { mergeGeometries } from './merge.js'

// Shared waterline model for the garden and the campus. Keep the local
// origin on the keel, so rocking never describes a wide arc around the mast.
export function sloop(add, tide = 0) {
  const cream = 0xfff2d2,
    teal = 0x275368,
    red = 0xc75039
  const block = (x, y, z, w, h, d, c) => add(new T.BoxGeometry(w, h, d).translate(x, tide + y, z), c)
  const pole = (x, y, r, h, c) => add(new T.CylinderGeometry(r, r, h, 9).translate(x, tide + y, 0), c)
  // Three strakes follow the same waterline. Round at the stern, sharp
  // at the bow. Put a slight sheer back into the gunwale at either end.
  for (const [bottom, top, a, b, tone] of [
    [-0.13, 0.097, 0.54, 1, red],
    [0.097, 0.119, 1, 1, teal],
    [0.119, 0.15, 1, 1.03, cream],
  ]) {
    const shape = new T.CylinderGeometry(b, a, 1, 32)
    const p = shape.attributes.position
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j),
        z = p.getZ(j)
      p.setXYZ(j, x * 0.72, tide + (p.getY(j) > 0 ? top : bottom) + 0.052 * x * x, z * 0.225 * (1 - 0.37 * x))
    }
    shape.computeVertexNormals()
    add(shape, tone)
  }
  block(-0.136, 0.212, 0, 0.33, 0.127, 0.253, 0xe3b07b)
  block(-0.136, 0.287, 0, 0.39, 0.046, 0.3, cream)
  for (const side of [-1, 1])
    for (const x of [-0.209, -0.069]) block(x, 0.216, side * 0.129, 0.105, 0.064, 0.012, teal)
  pole(0.055, 0.83, 0.014, 1.37, 0x824c35)
  block(-0.206, 0.357, 0, 0.612, 0.023, 0.029, 0xa06e4b)
  for (const dir of [-1, 1]) {
    const sail = new T.PlaneGeometry(1, 1, 10, 12)
    const p = sail.attributes.position
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j) + 0.5,
        t = p.getY(j) + 0.5
      p.setXYZ(
        j,
        0.055 + dir * (0.03 + (0.015 + 0.532 * (1 - t)) * u),
        tide + 0.38 + t * (dir < 0 ? 1.01 : 0.86) + 0.028 * u,
        (1 - t) * 0.165 * Math.sin(Math.PI * u),
      )
    }
    sail.computeVertexNormals()
    add(sail, dir < 0 ? 0xfff9e2 : 0xffae67)
  }
  const pennant = new T.Shape()
  pennant.moveTo(0.046, 1.51)
  pennant.lineTo(-0.226, 1.438)
  pennant.lineTo(0.046, 1.39)
  add(new T.ShapeGeometry(pennant).translate(0, tide, 0), red)
}

// Merge plainly coloured solids into one mesh and one draw.
/** @param {Array<[T.BufferGeometry, number]>} pieces */
export function painted(pieces) {
  const parts = pieces.map(([part, tone]) => {
    const g = part.index ? part.toNonIndexed() : part
    g.deleteAttribute('uv')
    const paint = new Float32Array(g.attributes.position.count * 3)
    const c = new T.Color(tone)
    for (let i = 0; i < paint.length; i += 3) c.toArray(paint, i)
    g.setAttribute('color', new T.BufferAttribute(paint, 3))
    return g
  })
  return new T.Mesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
}

export function campusSloop() {
  const pieces = []
  sloop((part, tone) => pieces.push([part, tone]))
  const boat = painted(pieces)
  boat.name = 'Harbor sloop'
  boat.scale.setScalar(3)
  return boat
}
