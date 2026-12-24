import * as T from './three.js'

const wool = ['#b9674a', '#f3e3c8', '#c98d5c'].map((c) => new T.Color(c))

// A folded wool shawl over the chair back. It says a person has this desk
// and is away. The chair stays empty, so nobody looks present or at work.
export function shawl() {
  const across = 18,
    along = 30
  const positions = [],
    colors = [],
    index = []
  // Height and depth beside the upholstered back, from the front over the top.
  const drape = [
    [0.7, 0.064],
    [0.84, 0.06],
    [0.945, 0.052],
    [0.985, 0.012],
    [0.972, -0.04],
    [0.84, -0.058],
    [0.6, -0.066],
  ]
  const path = new T.CatmullRomCurve3(drape.map(([y, z]) => new T.Vector3(0, y, z)))
  for (let j = 0; j <= along; j++) {
    const v = j / along
    const point = path.getPoint(v)
    // Soft folds open towards the loose ends.
    const loose = Math.abs(v - 0.46) * 2
    for (let i = 0; i <= across; i++) {
      const u = i / across - 0.5
      const x = 0.035 + u * (0.33 + 0.05 * loose)
      const t = (point.y - 0.685) / 0.552 + 0.5
      const fold = 0.007 * loose * Math.sin(u * 21 + v * 2)
      const side = v < 0.46 ? 1 : -1
      positions.push(
        x,
        point.y - 0.016 * loose * Math.cos(u * 9),
        -0.225 + point.z + x * x * 1.45 - 0.07 * t * t + side * Math.abs(fold),
      )
      const edge = Math.min(v, 1 - v)
      const band =
        edge < 0.05
          ? wool[1]
          : edge > 0.12 && edge < 0.17
            ? wool[1]
            : edge > 0.2 && edge < 0.225
              ? wool[2]
              : wool[0]
      colors.push(band.r, band.g, band.b)
      if (i < across && j < along) {
        const a = j * (across + 1) + i,
          b = a + across + 1
        index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide }),
  )
  mesh.name = 'Shawl'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.visible = false
  return mesh
}
