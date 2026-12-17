export function refractor(T) {
  const assembly = new T.Group(),
    mount = new T.Group(),
    tube = new T.Group(),
    pi = Math.PI
  const mat = (color, metalness, roughness, emissive = 0) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, emissive })
  const ivory = mat(0xf3e6c8, 0.05, 0.38),
    enamel = mat(0x268681, 0.14, 0.28, 0x042021),
    brass = mat(0xe5ad54, 0.33, 0.28, 0x351803),
    walnut = mat(0x6b3d22, 0.02, 0.55),
    lens = mat(0x7fd6dc, 0.25, 0.08, 0x0c3a40)
  const point = (x, y, z) => new T.Vector3(x, y, z)
  const mesh = (p, m, g, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(g, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    p.add(o)
    return o
  }
  // Lathe profile: [radius, station]
  const lathe = (p, m, a, along) => {
    const g = new T.LatheGeometry(
      a.map(([r, y]) => new T.Vector2(r, y)),
      28,
    )
    if (along) g.rotateZ(-pi / 2)
    return mesh(p, m, g)
  }
  const rod = (p, m, a, b, r, q = r, s = 12) => {
    const d = b.clone().sub(a),
      o = mesh(p, m, new T.CylinderGeometry(q, r, d.length(), s))
    o.position.copy(a).add(b).multiplyScalar(0.5)
    o.quaternion.setFromUnitVectors(point(0, 1, 0), d.normalize())
    return o
  }
  const bead = (p, m, x, y, z, r, k = 1) => {
    const o = mesh(p, m, new T.SphereGeometry(r, 12, 8), x, y, z)
    o.scale.x = k
    return o
  }
  const collar = (p, x, y, r, w) => {
    mesh(p, brass, new T.TorusGeometry(r, w, 6, 24), x, y).rotation.y = pi / 2
  }
  assembly.add(mount)
  mount.rotation.y = 0.26
  mount.add(tube)
  tube.position.y = 1.42
  tube.rotation.z = pi / 5

  // optical tube, eyepiece to dew shield
  lathe(
    tube,
    brass,
    [
      [0, -1],
      [0.045, -1],
      [0.058, -0.98],
      [0.058, -0.955],
      [0.036, -0.92],
      [0.036, -0.7],
    ],
    1,
  )
  bead(tube, lens, -1, 0, 0, 0.034, 0.4)
  collar(tube, -0.84, 0, 0.037, 0.006)
  lathe(
    tube,
    enamel,
    [
      [0.036, -0.76],
      [0.06, -0.75],
      [0.076, -0.7],
      [0.076, -0.58],
    ],
    1,
  )
  lathe(
    tube,
    ivory,
    [
      [0.076, -0.6],
      [0.086, -0.59],
      [0.1, 0.8],
    ],
    1,
  )
  lathe(
    tube,
    enamel,
    [
      [0.094, -0.17],
      [0.101, -0.16],
      [0.104, 0.16],
      [0.096, 0.17],
    ],
    1,
  )
  lathe(
    tube,
    enamel,
    [
      [0.098, 0.69],
      [0.106, 0.7],
      [0.109, 0.91],
      [0.1, 0.92],
    ],
    1,
  )
  lathe(
    tube,
    brass,
    [
      [0.1, 0.9],
      [0.114, 0.91],
      [0.114, 0.95],
      [0.108, 0.96],
      [0.116, 1.11],
      [0.125, 1.12],
      [0.125, 1.15],
      [0.108, 1.15],
      [0.108, 1.09],
      [0, 1.09],
    ],
    1,
  )
  bead(tube, lens, 1.1, 0, 0, 0.107, 0.25)
  ;[
    [-0.75, 0.061],
    [-0.59, 0.084],
    [-0.17, 0.097],
    [0.17, 0.101],
    [0.45, 0.099],
    [0.69, 0.105],
    [1.03, 0.112],
  ].forEach(([x, r]) => collar(tube, x, 0, r, 0.009))
  for (let i = 0; i < 10; i++) {
    const a = (i * pi) / 5
    bead(tube, brass, 0.93, Math.cos(a) * 0.114, Math.sin(a) * 0.114, 0.007)
  }
  // brass constellation inlay
  ;[
    [0.73, 0.03],
    [0.77, -0.025],
    [0.81, 0.02],
    [0.85, -0.01],
    [0.88, 0.045],
  ].forEach(([x, y], i) => {
    mesh(
      tube,
      brass,
      new T.OctahedronGeometry(i % 2 ? 0.011 : 0.016),
      x,
      y,
      Math.sqrt(0.0116 - y * y),
    ).scale.z = 0.4
  })
  // rack focuser
  rod(tube, brass, point(-0.66, -0.04, -0.12), point(-0.66, -0.04, 0.12), 0.01)
  for (const s of [-1, 1])
    rod(tube, brass, point(-0.66, -0.04, s * 0.105), point(-0.66, -0.04, s * 0.13), 0.032, 0.032, 16)

  // finder scope
  const finder = new T.Group()
  tube.add(finder)
  finder.position.y = 0.18
  lathe(
    finder,
    brass,
    [
      [0, -0.68],
      [0.022, -0.68],
      [0.026, -0.65],
      [0.015, -0.62],
      [0.015, -0.55],
    ],
    1,
  )
  lathe(
    finder,
    ivory,
    [
      [0.015, -0.57],
      [0.025, -0.56],
      [0.027, -0.12],
    ],
    1,
  )
  lathe(
    finder,
    brass,
    [
      [0.027, -0.13],
      [0.036, -0.11],
      [0.038, -0.04],
      [0.031, -0.04],
      [0.031, -0.06],
      [0, -0.06],
    ],
    1,
  )
  bead(finder, lens, -0.055, 0, 0, 0.03, 0.3)
  for (const x of [-0.48, -0.22]) {
    collar(finder, x, 0, 0.031, 0.008)
    rod(tube, brass, point(x, 0.08, 0), point(x, 0.152, 0), 0.016, 0.009)
    collar(tube, x, 0, x < -0.4 ? 0.089 : 0.092, 0.007)
  }

  // fork, trunnions and altitude circle
  mesh(mount, brass, new T.TorusGeometry(0.165, 0.02, 8, 24, pi), 0, 1.42).rotation.set(0, pi / 2, pi)
  rod(mount, brass, point(0, 1.42, -0.2), point(0, 1.42, 0.2), 0.026)
  for (const s of [-1, 1])
    rod(mount, brass, point(0, 1.42, s * 0.14), point(0, 1.42, s * 0.19), 0.04, 0.04, 20)
  rod(mount, enamel, point(0, 1.42, 0.188), point(0, 1.42, 0.2), 0.085, 0.085, 28)
  mesh(mount, brass, new T.TorusGeometry(0.085, 0.008, 6, 28), 0, 1.42, 0.2)
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6,
      c = Math.cos(a),
      s = Math.sin(a)
    rod(
      mount,
      brass,
      point(c * 0.06, 1.42 + s * 0.06, 0.201),
      point(c * 0.077, 1.42 + s * 0.077, 0.201),
      0.003,
      0.003,
      5,
    )
  }
  bead(mount, brass, 0, 1.42, 0.21, 0.024)

  // azimuth head and plumb bob
  lathe(mount, brass, [
    [0, 0.93],
    [0.07, 0.93],
    [0.1, 0.96],
    [0.1, 1.04],
    [0.06, 1.07],
    [0.045, 1.12],
    [0.045, 1.2],
    [0.06, 1.22],
    [0.035, 1.26],
    [0, 1.26],
  ])
  lathe(mount, enamel, [
    [0.05, 1.075],
    [0.088, 1.08],
    [0.088, 1.13],
    [0.044, 1.14],
  ])
  rod(mount, brass, point(0, 0.64, 0), point(0, 0.94, 0), 0.004, 0.004, 6)
  lathe(mount, brass, [
    [0, 0.54],
    [0.026, 0.61],
    [0.02, 0.64],
    [0, 0.655],
  ])

  // tripod
  for (let i = 0; i < 3; i++) {
    const a = pi / 2 + (i * pi * 2) / 3,
      c = Math.cos(a),
      s = Math.sin(a),
      q = (k) => point(c * (0.13 + 0.5 * k), 1 - 0.95 * k, s * (0.13 + 0.5 * k))
    rod(mount, walnut, q(0.02), q(0.95), 0.046, 0.025, 10)
    rod(mount, brass, q(-0.03), q(0.09), 0.05, 0.049)
    rod(mount, brass, q(0.55), q(0.61), 0.039, 0.037)
    rod(mount, brass, q(0.88), q(0.985), 0.031, 0.022)
    rod(
      mount,
      brass,
      point(c * 0.125 - s * 0.065, 1, s * 0.125 + c * 0.065),
      point(c * 0.125 + s * 0.065, 1, s * 0.125 - c * 0.065),
      0.024,
    )
    rod(mount, brass, point(c * 0.08, 1, s * 0.08), q(0), 0.03)
    rod(mount, brass, point(c * 0.1, 0.449, s * 0.1), q(0.58), 0.01)
    bead(mount, brass, c * 0.63, 0.045, s * 0.63, 0.028)
    rod(mount, brass, point(c * 0.63, 0, s * 0.63), point(c * 0.63, 0.024, s * 0.63), 0.052, 0.04, 18)
  }
  lathe(mount, walnut, [
    [0, 0.435],
    [0.13, 0.435],
    [0.145, 0.45],
    [0.145, 0.462],
    [0, 0.462],
  ])
  mesh(mount, brass, new T.TorusGeometry(0.143, 0.009, 6, 28), 0, 0.462).rotation.x = pi / 2
  return assembly
}
