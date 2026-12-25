import { bower, dyed } from './greenery.js'
import { leafBrush } from './leaf-shape.js'

// One set of finishes per room. Batches are released when the floor leaves the cache.
const C = {
  jade: 0x6f9a83,
  deep: 0x426b57,
  sage: 0x9bb58c,
  gold: 0xe2a336,
  oak: 0xd9b98a,
  wood: 0x8e5f3c,
  brass: 0xdda35a,
  peach: 0xeeb08f,
  cream: 0xf6ead5,
  soil: 0x5a4030,
  orange: 0xec8528,
  clay: 0xc8795a,
}
// From shade to sun.
const greens = [0x44795a, 0x5a783d, 0x759450, 0x789b4f, 0x92b658, 0xa6be63]
const leafy = [C.jade, C.deep, C.sage, C.cream, C.peach]

export function centerpiece(T, floor) {
  const mats = new Map()
  const group = new T.Group(),
    PI = Math.PI,
    TAU = PI * 2,
    { sin, cos } = Math
  let foliage,
    on = group,
    seed = 41
  const R = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const V = (x, y, z) => new T.Vector3(x, y, z)
  const mat = (c) => {
    if (!mats.has(c))
      mats.set(
        c,
        new T.MeshStandardMaterial({
          color: c,
          roughness: c === C.brass ? 0.28 : 0.65,
          metalness: c === C.brass ? 0.34 : 0,
          emissive: c === C.brass ? 0x341805 : c === C.gold ? 0x7e3506 : 0,
          side: leafy.includes(c) ? T.DoubleSide : T.FrontSide,
        }),
      )
    return mats.get(c)
  }
  const add = (g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new T.Mesh(g, mat(c))
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    m.castShadow = m.receiveShadow = true
    on.add(m)
    return m
  }
  const box = (w, h, d, c, ...p) => add(new T.BoxGeometry(w, h, d), c, ...p)
  const ball = (r, c, x, y, z, n = 8) => add(new T.SphereGeometry(r, n, Math.ceil(n * 0.7)), c, x, y, z)
  const cyl = (a, b, h, c, x, y, z, ...r) => add(new T.CylinderGeometry(a, b, h, 10), c, x, y, z, ...r)
  const ring = (r, t, c, y, ...q) => add(new T.TorusGeometry(r, t, 6, 56), c, 0, y, 0, PI / 2, ...q)
  const turn = (pts, c, x = 0, y = 0, z = 0, n = 56, flute = 0) => {
    const g = new T.LatheGeometry(
        pts.map((p) => new T.Vector2(...p)),
        n,
      ),
      p = g.attributes.position
    if (flute) {
      for (let i = 0; i < p.count; i++) {
        const k = 1 + flute * cos(16 * Math.atan2(p.getZ(i), p.getX(i)))
        p.setX(i, p.getX(i) * k)
        p.setZ(i, p.getZ(i) * k)
      }
      g.computeVertexNormals()
    }
    return add(g, c, x, y, z)
  }
  const band = (r, w, c, y = 0, t = 0.009) =>
    turn(
      [
        [r + t, -w],
        [r + t, w],
        [r - t, w],
        [r - t, -w],
        [r + t, -w],
      ],
      c,
      0,
      y,
    )
  const tube = (pts, r, c) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), 12, r, 6), c)
  const leaves = {}
  const leaf = (p, d, spin, lift, s, c) => {
    if (!leaves[s]) {
      const g = (leaves[s] = new T.PlaneGeometry(s * 0.55, s, 2, 3)),
        a = g.attributes.position
      for (let i = 0; i < a.count; i++) {
        const v = (a.getY(i) / s) * 2,
          x = a.getX(i) * (1 - v * v)
        a.setX(i, x)
        a.setZ(i, Math.abs(x) * 0.4 - v * v * s * 0.15)
      }
      g.computeVertexNormals()
    }
    const m = add(leaves[s], c, p.x, p.y, p.z)
    m.lookAt(p.clone().add(d))
    m.rotateZ(spin)
    m.translateY(s * 0.4)
    m.rotateX(lift)
  }
  const dir = (i, n) => {
    const y = 1 - (2 * (i + 0.5)) / n,
      q = Math.sqrt(1 - y * y),
      a = i * 2.39996
    return V(cos(a) * q, y, sin(a) * q)
  }
  // The same folded leaves as the tree in every project office. The ones in the
  // middle are short and dark, and fill the head. The rest sit nearly level and turn their faces up to the light.
  const bush = (x, y, z, r, n, s) => {
    const coords = [],
      colors = []
    const grow = leafBrush(coords, colors, 4)
    const heart = Math.ceil(n * 0.3)
    for (let i = 0; i < heart; i++) {
      const d = dir(i, heart)
      const long = r * R(0.62, 0.8)
      grow(V(x, y, z).addScaledVector(d, r * 0.1), Math.atan2(d.z, d.x), long * (0.5 + 0.4 * (1 - d.y * d.y)), long * 0.85 * d.y, long * 0.36, long * 0.1, i % 3 ? 0x2f5a45 : greens[0])
    }
    for (let i = 0; i < n; i++) {
      const d = dir(i, n)
      const long = s * R(0.8, 1.25)
      const level = Math.sqrt(1 - d.y * d.y)
      grow(
        V(x, y, z).addScaledVector(d, r * R(0.3, 0.92)),
        Math.atan2(d.z, d.x) + R(-0.6, 0.6),
        long * (0.45 + 0.55 * level),
        long * (0.62 * d.y - 0.12),
        long * 0.27,
        long * 0.14,
        greens[(R(0, 6) + 0.8 * d.y) | 0] ?? greens[5],
      )
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    plant(g)
  }
  function plant(g) {
    foliage ??= new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.83 })
    const m = new T.Mesh(g, foliage)
    m.castShadow = m.receiveShadow = true
    on.add(m)
  }
  const flower = (p, d, s, c) => {
    for (let i = 0; i < 5; i++) leaf(p, d, (i * TAU) / 5, 0.35, s, c)
    ball(s * 0.22, C.gold, p.x, p.y, p.z, 6)
  }
  const plinth = (r, h, c) => {
    turn(
      [
        [0, 0],
        [r, 0],
        [r, h * 0.55],
        [r - 0.02, h * 0.7],
        [r - 0.04, h],
        [0, h],
      ],
      c,
    )
    ring(r - 0.025, 0.008, C.brass, h * 0.8)
  }

  if (floor === 0) {
    plinth(0.75, 0.09, C.oak)
    for (let i = 0; i < 32; i++) {
      const a = (i * TAU) / 32
      box(0.075, 0.012, 0.075, i % 2 ? C.jade : C.cream, sin(a) * 0.63, 0.093, cos(a) * 0.63, 0, a + PI / 4)
    }
    turn(
      [
        [0, 0],
        [0.25, 0],
        [0.27, 0.04],
        [0.23, 0.08],
        [0.33, 0.2],
        [0.39, 0.36],
        [0.38, 0.46],
        [0.35, 0.5],
      ],
      C.jade,
      0,
      0.09,
      0,
      96,
      0.028,
    )
    ring(0.365, 0.028, C.cream, 0.59)
    ring(0.245, 0.014, C.brass, 0.165)
    turn(
      [
        [0.36, 0],
        [0.2, 0.035],
        [0, 0.05],
      ],
      C.soil,
      0,
      0.56,
    )
    tube(
      [
        [0, 0.56, 0],
        [0.04, 0.8, 0.02],
        [-0.03, 1, 0],
        [0.01, 1.3, 0],
      ],
      0.042,
      C.wood,
    )
    tube(
      [
        [0.06, 0.56, 0.04],
        [-0.04, 0.78, 0.05],
        [0.04, 1, -0.02],
        [0, 1.25, 0],
      ],
      0.026,
      C.wood,
    )
    const crowns = [[0, 1.82, 0, 0.22]]
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7,
        r = i % 2 ? 0.36 : 0.41
      crowns.push([cos(a) * r, 1.4 + (i % 3) * 0.11, sin(a) * r, 0.21])
    }
    crowns.forEach(([x, y, z, r], k) => {
      tube(
        [
          [0, 1.02, 0],
          [x * 0.4, 1.2, z * 0.4],
          [x, y, z],
        ],
        0.016,
        C.wood,
      )
      bush(x, y, z, r, 84, 0.155)
      for (let i = 0; i < 4; i++) {
        const d = V(x * 1.5 + R(-0.7, 0.7), R(-0.8, 0.5), z * 1.5 + R(-0.7, 0.7)).normalize()
        const p = V(x, y, z).addScaledVector(d, r + 0.045)
        if (i < 3) {
          ball(0.04, C.orange, p.x, p.y, p.z, 14)
          ball(0.009, C.deep, p.x, p.y + 0.036, p.z, 5)
        } else flower(p, d, 0.05, C.cream)
      }
    })
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9
      bush(cos(a) * 0.27, 0.6, sin(a) * 0.27, 0.035, 15, 0.1)
      if (i % 3 === 0) flower(V(cos(a) * 0.29, 0.69, sin(a) * 0.29), V(cos(a), 1.4, sin(a)), 0.045, C.peach)
    }
    ;[
      [0.5, 0.3],
      [0.56, 0.22],
      [-0.48, 0.36],
    ].forEach(([x, z]) => ball(0.037, C.orange, x, 0.13, z))
  } else if (floor === 1) {
    plinth(0.66, 0.08, C.wood)
    turn(
      [
        [0.56, 0],
        [0.56, 0.62],
      ],
      C.wood,
      0,
      0.08,
    )
    for (let i = 0; i < 44; i++) {
      const a = (i * TAU) / 44
      box(0.045, 0.6, 0.04, C.oak, sin(a) * 0.58, 0.38, cos(a) * 0.58, 0, a)
    }
    turn(
      [
        [0, 0],
        [0.7, 0],
        [0.76, 0.03],
        [0.76, 0.07],
        [0.74, 0.09],
        [0, 0.09],
      ],
      C.oak,
      0,
      0.68,
    )
    ring(0.755, 0.009, C.brass, 0.73)
    turn(
      [
        [0.69, 0],
        [0.68, 0.015],
        [0, 0.015],
      ],
      C.sage,
      0,
      0.77,
    )
    box(0.16, 0.012, 0.42, C.cream, 0, 0.787, 0.44)
    const bay = (x, y, z, ry) => {
      const old = on
      on = new T.Group()
      on.position.set(x, y, z)
      on.rotation.y = ry
      old.add(on)
      box(0.084, 0.1, 0.008, C.peach, 0, 0.07)
      add(new T.CircleGeometry(0.042, 12, 0, PI), C.peach, 0, 0.12, 0.004)
      add(new T.TorusGeometry(0.046, 0.007, 4, 10, PI), C.oak, 0, 0.12, 0.006)
      for (const s of [-1, 1]) box(0.012, 0.11, 0.016, C.oak, s * 0.046, 0.065, 0.006)
      box(0.005, 0.14, 0.008, C.brass, 0, 0.085, 0.006)
      box(0.112, 0.014, 0.03, C.jade, 0, 0.012, 0.012)
      on = old
    }
    for (let f = 0; f < 4; f++) {
      const n = f === 3 ? 3 : 5,
        w = n * 0.15 + 0.06,
        d = f === 3 ? 0.34 : 0.42,
        y = 0.79 + f * 0.235
      box(w, 0.22, d, f % 2 ? C.cream : C.peach, 0, y + 0.11)
      box(w + 0.04, 0.02, d + 0.04, C.oak, 0, y + 0.222)
      box(w + 0.02, 0.008, d + 0.02, C.brass, 0, y + 0.207)
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.15
        bay(x, y + 0.02, d / 2 + 0.004, 0)
        bay(x, y + 0.02, -d / 2 - 0.004, PI)
      }
      for (const z of [-0.08, 0.08]) {
        bay(w / 2 + 0.004, y + 0.02, z, PI / 2)
        bay(-w / 2 - 0.004, y + 0.02, z, -PI / 2)
      }
    }
    turn(
      [
        [0.15, 0],
        [0.15, 0.05],
        [0.13, 0.12],
        [0.08, 0.18],
        [0, 0.2],
      ],
      C.jade,
      0,
      1.74,
      0,
      32,
    )
    for (let i = 0; i < 4; i++)
      add(new T.TorusGeometry(0.152, 0.005, 4, 20, PI), C.brass, 0, 1.79, 0, 0, (i * PI) / 4)
    cyl(0.004, 0.008, 0.1, C.brass, 0, 1.98, 0)
    ball(0.016, C.gold, 0, 2.04, 0)
    box(0.13, 0.012, 0.07, C.wood, 0, 0.8, 0.25)
    const tree = (x, y, z, s) => {
      cyl(0.006, 0.009, s, C.wood, x, y + s / 2, z)
      // A model of the trees outside, so they are made the same way.
      const head = bower(24)
      head.setAttribute('color', new T.BufferAttribute(dyed(head, greens[1 + (R(0, 3) | 0)]), 3))
      const g = head.toNonIndexed()
      g.deleteAttribute('uv')
      plant(g.rotateY(R(0, TAU)).scale(s * 0.66, s * 0.72, s * 0.66).translate(x, y + s * 1.42, z))
    }
    for (let i = 0; i < 14; i++) {
      const a = PI / 2 + ((i + 0.5) * TAU) / 14
      tree(cos(a) * 0.59, 0.785, sin(a) * 0.59, R(0.07, 0.11))
    }
    for (const s of [-1, 1]) tree(s * 0.34, 1.5, 0.12, 0.05)
  } else if (floor === 2) {
    plinth(0.72, 0.1, C.wood)
    ring(0.5, 0.025, C.brass, 0.12)
    on = new T.Group()
    on.name = 'rotor'
    group.add(on)
    turn(
      [
        [0.3, 0],
        [0.3, 1.5],
      ],
      C.wood,
      0,
      0.15,
    )
    const spines = [C.jade, C.gold, C.peach, C.cream, C.deep, C.clay, C.sage]
    for (let t = 0; t < 4; t++) {
      const y = 0.14 + t * 0.48
      turn(
        [
          [0, 0],
          [0.67, 0],
          [0.69, 0.015],
          [0.69, 0.035],
          [0.67, 0.05],
          [0, 0.05],
        ],
        C.oak,
        0,
        y,
      )
      ring(0.69, 0.006, C.brass, y + 0.025)
      if (t === 3) break
      for (let q = 0; q < 6; q++) {
        const a0 = (q * TAU) / 6 + t * 0.2,
          a1 = a0 + TAU / 6 - 0.06
        box(0.025, 0.43, 0.36, C.oak, sin(a0) * 0.47, y + 0.265, cos(a0) * 0.47, 0, a0)
        cyl(0.014, 0.014, 0.43, C.brass, sin(a0) * 0.655, y + 0.265, cos(a0) * 0.655)
        let a = a0 + 0.06
        const stop = (q + t) % 3 ? a1 : a1 - 0.38
        while (a < stop - 0.06) {
          const w = R(0.026, 0.05),
            h = R(0.25, 0.37),
            k = a + w / 0.98,
            r = R(0.54, 0.56),
            c = spines[R(0, 7) | 0]
          box(w, h, 0.16, c, sin(k) * r, y + 0.05 + h / 2, cos(k) * r, 0, k)
          for (const b of [0.18, 0.8])
            box(w + 0.002, 0.008, 0.162, C.brass, sin(k) * r, y + 0.05 + h * b, cos(k) * r, 0, k)
          a += w / 0.48
        }
        if (stop < a1) {
          const x = sin(a1 - 0.17) * 0.55,
            z = cos(a1 - 0.17) * 0.55
          turn(
            [
              [0, 0],
              [0.04, 0],
              [0.065, 0.06],
              [0.03, 0.13],
              [0.04, 0.15],
            ],
            C.clay,
            x,
            y + 0.05,
            z,
            16,
          )
          bush(x, y + 0.24, z, 0.05, 20, 0.08)
        }
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6,
        r = i ? 0.42 : 0,
        x = sin(a) * r,
        z = cos(a) * r
      turn(
        [
          [0, 0],
          [0.065, 0],
          [0.09, 0.1],
          [0.08, 0.11],
        ],
        i % 2 ? C.peach : C.cream,
        x,
        1.63,
        z,
        20,
      )
      bush(x, i ? 1.78 : 1.87, z, i ? 0.09 : 0.14, i ? 34 : 60, i ? 0.1 : 0.12)
      if (i)
        for (let j = 0; j < 5; j++)
          leaf(
            V(sin(a) * 0.7, 1.68 - j * 0.07, cos(a) * 0.7),
            V(sin(a), 0.2, cos(a)),
            PI + (j % 2 ? 0.5 : -0.5),
            0.2,
            0.07,
            C.sage,
          )
    }
  } else {
    plinth(0.74, 0.09, C.wood)
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16
      box(
        0.018,
        0.008,
        i % 2 ? 0.12 : 0.22,
        i % 2 ? C.oak : C.brass,
        sin(a) * 0.54,
        0.093,
        cos(a) * 0.54,
        0,
        a,
      )
    }
    turn(
      [
        [0, 0],
        [0.36, 0],
        [0.36, 0.05],
        [0.28, 0.09],
        [0.19, 0.15],
        [0.13, 0.3],
        [0.12, 0.42],
        [0.17, 0.5],
        [0.2, 0.53],
        [0, 0.55],
      ],
      C.jade,
      0,
      0.09,
      0,
      96,
      0.03,
    )
    ring(0.2, 0.016, C.brass, 0.61)
    ring(0.31, 0.012, C.brass, 0.18)
    const Y = 1.42
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + (i * PI) / 2,
        x = cos(a),
        z = sin(a)
      tube(
        [
          [x * 0.12, 0.62, z * 0.12],
          [x * 0.38, 0.7, z * 0.38],
          [x * 0.64, 1, z * 0.64],
          [x * 0.71, Y - 0.02, z * 0.71],
        ],
        0.017,
        C.brass,
      )
      ball(0.03, C.gold, x * 0.71, Y - 0.03, z * 0.71)
    }
    turn(
      [
        [0.74, -0.012],
        [0.74, 0.012],
        [0.67, 0.012],
        [0.67, -0.012],
        [0.74, -0.012],
      ],
      C.oak,
      0,
      Y,
    )
    ring(0.742, 0.008, C.brass, Y)
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48
      box(0.005, 0.004, i % 4 ? 0.025 : 0.055, C.wood, sin(a) * 0.705, Y + 0.013, cos(a) * 0.705, 0, a)
    }
    on = new T.Group()
    on.name = 'rotor'
    on.position.y = Y
    on.rotation.z = 0.41
    group.add(on)
    band(0.64, 0.026, C.brass)
    for (const s of [-1, 1]) {
      band(0.587, 0.014, C.brass, s * 0.255)
      band(0.255, 0.012, C.brass, s * 0.587)
    }
    for (let i = 0; i < 3; i++) band(0.65, 0.014, C.brass).rotation.set(PI / 2, 0, (i * PI) / 3)
    band(0.615, 0.04, C.gold).rotation.x = 0.41
    cyl(0.008, 0.008, 1.33, C.brass, 0, 0, 0)
    ball(0.105, C.gold, 0, 0, 0, 20)
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16,
        l = i % 2 ? 0.05 : 0.08
      add(
        new T.ConeGeometry(0.016, l, 6),
        C.brass,
        cos(a) * (0.1 + l / 2),
        sin(a) * (0.1 + l / 2),
        0,
        0,
        0,
        a - PI / 2,
      )
    }
    ;[
      [0.22, 0.025, C.peach],
      [0.31, 0.036, C.jade],
      [0.41, 0.031, C.clay],
      [0.52, 0.052, C.cream],
    ].forEach(([r, s, c], i) => {
      const old = on
      on = new T.Group()
      on.name = 'orbit' + i
      on.rotation.set(0.18 * i - 0.2, i * 1.9, 0.12)
      old.add(on)
      ring(r, 0.004, C.brass, 0)
      ball(s, c, r, 0, 0, 16)
      if (i === 3) add(new T.TorusGeometry(0.075, 0.007, 4, 28), C.gold, r, 0, 0, 1.2)
      if (i === 1) ball(0.011, C.cream, r + 0.05, 0.03, 0, 8)
      on = old
    })
  }
  return group
}
