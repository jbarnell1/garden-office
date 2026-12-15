// Solve for the distance at which all eight corners fit. In perspective
// the closest corners need more space than the ones on the rear wall.
export function fitLens(aspect, az, tilt, width, depth, height, centre, fill = 0.82) {
  const tangent = Math.min(0.58, Math.max(0.315, 0.54 / aspect))
  const u = Math.cos(az),
    v = Math.sin(az),
    c = Math.cos(tilt),
    s = Math.sin(tilt)
  let distance = 0
  for (const x of [-width / 2, width / 2])
    for (const z of [-depth / 2, depth / 2]) {
      const along = x * v + z * u
      const lateral = Math.abs(x * u - z * v) / (aspect * tangent * fill)
      for (const y of [-centre, height - centre]) {
        const vertical = Math.abs(y * c - along * s) / (tangent * Math.min(0.77, fill))
        distance = Math.max(distance, along * c + y * s + Math.max(lateral, vertical))
      }
    }
  return { aspect, tangent, distance, x: v * c, y: s, z: u * c }
}

export function aimLens(camera, lens, target, zoom) {
  const { aspect, tangent, distance, x, y, z } = lens
  camera.fov = (2 * Math.atan(tangent) * 180) / Math.PI
  camera.aspect = aspect
  camera.zoom = zoom
  camera.position.set(x, y, z).multiplyScalar(distance).add(target)
  camera.lookAt(target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
