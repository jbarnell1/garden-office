import * as T from './three.js'

// Which way the grain runs in a piece of joinery. A board is cut along its
// longest side and a bent rail along its curve, whichever way they are fixed.
const at = new T.Vector3(),
  normal = new T.Vector3(),
  middle = new T.Vector3(),
  around = new T.Vector3()

function longest(position) {
  middle.set(0, 0, 0)
  for (let i = 0; i < position.count; i++) middle.add(at.fromBufferAttribute(position, i))
  middle.divideScalar(position.count)
  // The direction the corners spread furthest, found by letting each of them pull.
  const axis = new T.Vector3(0.61, 0.53, 0.59).normalize()
  for (let turn = 0; turn < 24; turn++) {
    around.set(0, 0, 0)
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i).sub(middle)
      around.addScaledVector(at, at.dot(axis))
    }
    if (around.lengthSq() < 1e-16) break
    axis.copy(around).normalize()
  }
  return axis
}

/** Where every corner of a piece lies along and across its grain, in metres. */
export function sawn(geometry) {
  const { position, normal: normals, uv } = geometry.attributes
  if (geometry.type === 'TubeGeometry') {
    const { path, radius } = geometry.parameters
    const length = path.getLength()
    return Array.from({ length: position.count }, (_, i) => [uv.getX(i) * length, uv.getY(i) * 2 * Math.PI * radius])
  }
  const axis = longest(position)
  return Array.from({ length: position.count }, (_, i) => {
    at.fromBufferAttribute(position, i)
    normal.fromBufferAttribute(normals, i).cross(axis)
    return [at.dot(axis), at.dot(normal)]
  })
}
