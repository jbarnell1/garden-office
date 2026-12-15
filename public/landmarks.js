import * as T from './three.js'
import { RoundedBoxGeometry, mergeGeometries } from './merge.js'

const { PI, sin, cos } = Math
const cream = 0xffefd4,
  coral = 0xc85c45,
  wood = 0x97674e,
  slate = 0x465b6d,
  snow = 0xeff7ff
const glow = Symbol('window')

// Bake each headland in its own local frame. Only the lanterns and the warm
// windows need a separate material, so the pair costs four draw calls.
function miniature(root, bearing, lamps) {
  const group = new T.Group()
  group.position.set(-52 * sin(bearing), 0, -52 * cos(bearing))
  group.rotation.y = bearing
  root.add(group)
  const stone = new T.MeshLambertMaterial({ vertexColors: true })
  const batches = new Map([
    [stone, []],
    [lamps, []],
  ])
  function place(geo, color, x, y, z) {
    geo.translate(x, y, z)
    geo.deleteAttribute('uv')
    const count = geo.attributes.position.count
    // RoundedBoxGeometry is the only unindexed primitive in the batch.
    if (!geo.index) geo.setIndex(Array.from({ length: count }, (_, i) => i))
    if (color !== glow) {
      const colors = new Float32Array(count * 3)
      const tint = new T.Color(color)
      for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
      geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    }
    batches.get(color === glow ? lamps : stone).push(geo)
  }
  function finish() {
    for (const [mat, parts] of batches) {
      if (!parts.length) continue
      group.add(new T.Mesh(mergeGeometries(parts), mat))
      for (const geo of parts) geo.dispose()
      parts.length = 0
    }
  }
  return { place, finish }
}

export function landmarks(root, region, season) {
  const winter = season === 'Winter' && region !== 'sandiego'
  const fall = season === 'Autumn'
  const grass = winter ? snow : fall ? 0xd3a05e : 0x96b778
  const sand = 0xf3ce98
  const lamps = new T.MeshBasicMaterial()
  let place

  function oval(c, x, y, z, rx, ry, rz) {
    const small = Math.max(rx, ry, rz) < 1
    place(new T.SphereGeometry(1, small ? 8 : 16, small ? 5 : 8).scale(rx, ry, rz), c, x, y, z)
  }
  function block(c, x, y, z, w, h, d, r = 0, tilt = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    place(g.rotateZ(tilt), c, x, y, z)
  }
  function stack(c, x, y, z, r, h, top = r, n = 16) {
    place(new T.CylinderGeometry(top, r, h, n), c, x, y + h / 2, z)
  }
  function beam(c, x, y, z, X, Y, Z, r) {
    const v = new T.Vector3(X - x, Y - y, Z - z)
    const g = new T.CylinderGeometry(r, r, v.length(), 8)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()))
    place(g, c, (x + X) / 2, (y + Y) / 2, (z + Z) / 2)
  }

  function island(x, z, w, d, h, turf = grass) {
    // Exposed granite, warm beach, and a rounded turf cap above the tideline.
    oval(turf === sand ? sand : 0xaa9385, x, -0.24, z, w, h + 0.06, d)
    oval(turf, x, 0, z, w * 0.95, h, d * 0.96)
    for (let i = 0; i < 14; i++) {
      const a = (2 * PI * i) / 14,
        r = 0.2 + 0.17 * sin(i * 2.4) ** 2
      oval(
        turf === sand ? 0xe1ac80 : i % 2 ? 0xb2aaa0 : 0x8e8791,
        x + w * 0.96 * sin(a),
        0,
        z + d * 0.95 * cos(a),
        r * 1.45,
        r * 0.86,
        r,
      )
      if (turf !== sand && i % 3 !== 0) {
        const buds = winter ? 0xcedfe5 : fall ? 0xd17a4d : i % 2 ? 0x789e70 : 0x5e8d73
        oval(buds, x + w * 0.85 * sin(a), h * 0.36, z + d * 0.85 * cos(a), r * 1.65, r, r * 1.25)
      }
    }
  }
  function pine(x, y, z, h, i) {
    const c = [0x537c75, 0x366665, 0x71967b, 0x609185][i % 4]
    stack(wood, x, -0.08, z, h * 0.053, y + h * 0.4 + 0.08, h * 0.034, 7)
    // Use one curved silhouette for all three whorls to avoid intersecting
    // cones and bands of flickering snow at the far end of the bay.
    const profile = [
      [0, 0.14],
      [0.19, 0.14],
      [0.235, 0.18],
      [0.161, 0.43],
      [0.196, 0.42],
      [0.2, 0.46],
      [0.112, 0.68],
      [0.139, 0.67],
      [0.14, 0.71],
      [0.036, 0.976],
      [0, 1],
    ].map(([r, t]) => new T.Vector2(r * h, t * h))
    const boughs = new T.LatheGeometry(profile, 9)
    place(boughs, c, x, y, z)
    if (winter) {
      const leaf = new T.Color(c),
        frost = new T.Color(snow),
        tone = new T.Color()
      const colors = boughs.attributes.color
      const coverage = [0, 0.01, 0.15, 0.84, 0.13, 0.29, 0.92, 0.35, 0.7, 1, 1]
      for (let j = 0; j < colors.count; j++) {
        tone.lerpColors(leaf, frost, coverage[j % profile.length])
        colors.setXYZ(j, tone.r, tone.g, tone.b)
      }
    }
  }
  function grove(x, y, z, s = 1) {
    for (let i = 0; i < 8; i++) {
      const a = 2.4 * i,
        r = 0.44 * Math.sqrt(i)
      pine(x + sin(a) * r * s, y - 0.036 * i, z + cos(a) * r * s, s * (1.65 + 0.76 * cos(i * 3.8)), i)
    }
  }

  function cottage(x, y, z, s, color, roof, balcony = false) {
    block(color, x, y + 0.32 * s, z, 1.18 * s, 1.26 * s, 1.2 * s, 0.035 * s)
    // Triangular gable with a pitched, overhanging roof.
    place(
      new T.CylinderGeometry(0.8 * s, 0.8 * s, 1.19 * s, 3).rotateX(-PI / 2).scale(0.85, 0.48, 1),
      color,
      x,
      y + 1.13 * s,
      z,
    )
    for (const side of [-1, 1]) {
      block(
        winter ? snow : roof,
        x + side * 0.36 * s,
        y + 1.2 * s,
        z,
        1.02 * s,
        0.135 * s,
        1.5 * s,
        0,
        -side * 0.72,
      )
      block(glow, x + side * 0.34 * s, y + 0.52 * s, z + 0.6 * s, 0.22 * s, 0.29 * s, 0.06 * s)
      block(glow, x + side * 0.59 * s, y + 0.52 * s, z, 0.06 * s, 0.28 * s, 0.34 * s)
    }
    block(wood, x, y + 0.26 * s, z + 0.6 * s, 0.24 * s, 0.58 * s, 0.07 * s)
    block(glow, x, y + 1.1 * s, z + 0.6 * s, 0.2 * s, 0.22 * s, 0.07 * s)
    block(wood, x + 0.4 * s, y + 1.35 * s, z - 0.3 * s, 0.19 * s, 0.6 * s, 0.19 * s)
    if (balcony) {
      block(wood, x, y + 0.45 * s, z + 0.72 * s, 1.36 * s, 0.26 * s, 0.32 * s)
      block(0xd56758, x, y + 0.6 * s, z + 0.83 * s, 1.14 * s, 0.09 * s, 0.16 * s)
    }
  }

  function wharf(x, z, length) {
    block(wood, x, 0.53, z, length, 0.2, 0.88)
    for (let i = 0; i <= Math.ceil(length); i++) {
      const u = x + length * (i / Math.ceil(length) - 0.5)
      for (const v of [-0.33, 0.33]) stack(wood, u, -0.1, z + v, 0.085, 1.03, 0.085, 8)
    }
  }

  function seattle() {
    island(0, 0, 5.7, 2.6, 1.05)
    const glass = [0x729ba9, 0xa0b6c4, 0x70969f, 0xb0a2aa, 0x7d8fa1]
    const towers = [
      [-4, 2.4],
      [-3, 3.3],
      [-1.9, 4.6],
      [-0.72, 3.4],
      [0.5, 5.8],
      [1.7, 4.7],
      [2.8, 3.3],
      [3.85, 2.2],
    ]
    towers.forEach(([x, h], i) => {
      const z = -0.78 + (i % 2) * 0.47
      block(glass[i % 5], x, h / 2 + 0.64, z, 1.02, h, 1, 0.09)
      block(glass[(i + 1) % 5], x, h + 0.7, z, 0.7, 0.35, 0.7, 0.05)
      if (i === 4 || i === 2) stack(cream, x, h + 0.78, z, 0.045, 1, 0.016, 8)
      for (let y = 1.27; y < h + 0.46; y += 0.43) {
        block(i % 3 === 0 ? 0xcedbd4 : 0xadc5cb, x, y, z, 1.04, 0.08, 1.035)
        if ((Math.floor(y * 4) + i) % 3 === 0) block(glow, x + 0.2, y + 0.17, z + 0.51, 0.25, 0.115, 0.026)
      }
    })
    for (let i = 0; i < 7; i++) {
      const x = i * 1.05 - 3
      const h = 1 + 0.7 * (i % 3)
      block([0xc78873, 0xe7c9a2, 0xabbbb8][i % 3], x, 1.1, 1, 0.97, h, 0.87, 0.06)
      block(cream, x, 1.1 + h / 2, 1, 0.98, 0.1, 0.9)
      for (const u of [-0.21, 0.21]) block(slate, x + u, 0.86 + h / 2, 1.44, 0.16, 0.22, 0.05)
    }
    grove(4, 0.53, 0.33, 0.86)
    grove(-4, 0.48, 0.36, 0.74)
    for (let i = 0; i < 12; i++)
      pine(-3 + i * 0.56, 0.32, 1.93 - 0.044 * (i - 6) ** 2, 0.78 + 0.53 * sin(i) ** 2, i)

    // The Needle's open tripod narrows before flaring into the saucer.
    const x = -1.47,
      z = 1.28
    stack(slate, x, 0.7, z, 0.17, 7.54, 0.13)
    for (let i = 0; i < 3; i++) {
      const u = sin((i * 2 * PI) / 3 + 0.45),
        v = cos((i * 2 * PI) / 3 + 0.45)
      beam(cream, x + 0.85 * u, 0.62, z + 0.85 * v, x + 0.21 * u, 5.5, z + 0.21 * v, 0.095)
      beam(cream, x + 0.21 * u, 5.5, z + 0.21 * v, x + 0.8 * u, 8.05, z + 0.8 * v, 0.095)
    }
    stack(cream, x, 7.74, z, 0.56, 0.46, 1.3, 24)
    stack(slate, x, 8.2, z, 1.06, 0.39, 1.16, 24)
    stack(glow, x, 8.31, z, 1.102, 0.086, 1.128, 24)
    stack(cream, x, 8.59, z, 1.41, 0.16, 0.94, 24)
    stack(0xd78555, x, 8.75, z, 1, 0.28, 0.48, 24)
    stack(cream, x, 9.01, z, 0.16, 2.18, 0.028)
    oval(glow, x, 11.2, z, 0.084, 0.084, 0.084)
  }

  function crossing() {
    for (const side of [-1, 1]) {
      island(4.83 * side, 0, 1.92, 2.21, 1.7)
      grove(5.12 * side, 1.47, -0.34, 1.13)
      pine(4.76 * side, 1.14, 1.18, 1.54, 1)
      block(0xb49d90, 3.33 * side, 0.54, 0, 0.45, 1.62, 1.24, 0.045)
      block(0xb49d90, 4.16 * side, 1.66, 0, 0.51, 2.08, 1.19, 0.05)
      stack(cream, side * 3.49, 2.83, 0, 0.045, 0.55)
      oval(glow, side * 3.49, 3.38, 0, 0.104, 0.105, 0.104)
    }
    block(coral, 0, 2.72, 0, 8.92, 0.22, 1)
    for (const z of [-0.46, 0.46]) {
      const arch = (x) => 1.16 + 3.24 * (1 - (x / 3.34) ** 2)
      for (let i = -8; i <= 8; i++) {
        const x = i * 0.418,
          next = x + 0.418
        if (i < 8) beam(coral, x, arch(x), z, next, arch(next), z, 0.132)
        if (i % 2 === 0) beam(coral, x, arch(x), z, x, 2.72, z, 0.052)
        if (z < 0) beam(coral, x, arch(x), -0.46, x, arch(x), 0.46, 0.049)
      }
      beam(coral, -4.22, 2.99, z, 4.22, 2.99, z, 0.045)
    }
  }

  function beacon() {
    island(0.45, 0, 4.81, 2.84, 1.66)
    grove(3.26, 0.88, -0.32, 0.93)
    cottage(1.31, 1.53, 0.36, 1.12, cream, coral)
    const x = -0.49
    for (let i = 0; i < 5; i++)
      stack(i % 2 ? coral : cream, x, 1.42 + i * 0.99, 0, 0.91 - 0.071 * i, 0.99, 0.91 - 0.071 * (i + 1))
    for (let i = 0; i < 3; i++) block(slate, x, 2 + i * 1.6, 0.86 - 0.115 * i, 0.18, 0.31, 0.08)
    stack(slate, x, 6.37, 0, 0.66, 0.24, 0.91)
    stack(slate, x, 6.61, 0, 0.91, 0.12)
    stack(glow, x, 6.73, 0, 0.49, 0.89)
    for (let i = 0; i < 8; i++)
      stack(slate, x + 0.51 * sin((i * PI) / 4), 6.71, 0.51 * cos((i * PI) / 4), 0.039, 0.94, 0.039, 6)
    stack(coral, x, 7.62, 0, 0.74, 0.6, 0.096)
    stack(slate, x, 8.22, 0, 0.058, 0.42)
    oval(coral, x, 8.64, 0, 0.094, 0.094, 0.094)
    pine(-2.88, 1.18, 0.35, 1.69, 0)
    pine(-3.22, 0.87, 0.81, 1.32, 2)
    // A little lobster boat beyond the rocks.
    oval(coral, -4.23, 0.12, 2.31, 1.19, 0.34, 0.48)
    block(cream, -4.23, 0.392, 2.31, 1.84, 0.1, 0.67, 0.048)
    block(cream, -4.05, 0.68, 2.31, 0.81, 0.54, 0.65, 0.06)
    block(slate, -4.05, 0.75, 2.31, 0.84, 0.18, 0.67)
    block(coral, -4.05, 0.99, 2.31, 1, 0.12, 0.8, 0.046)
    stack(wood, -4.33, 1, 2.31, 0.039, 0.72)
    oval(glow, -4.33, 1.72, 2.31, 0.072, 0.072, 0.072)
  }
  function village(alpine) {
    const colors = alpine ? [0xc79b6f, 0xb68464, cream] : [0xcb5b4c, 0xe1aa57, 0x73a5ae, cream, 0xc2513c]
    island(0, -0.87, 5.62, 3, 2.22)
    grove(-3.65, 1.38, -1.42, 1.24)
    grove(3.59, 1.39, -1.28, 1)
    for (let i = -1; i <= 1; i++) {
      cottage(
        i * 1.87,
        2.03 - 0.21 * i * i,
        -0.51,
        1.16 + 0.33 * (i === 0),
        colors[i + 1],
        i === 0 ? coral : slate,
        alpine,
      )
    }
    island(0.16, 1.18, 4.04, 1.7, 1.25)
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 1.42
      cottage(
        x,
        1.17 - 0.06 * x * x,
        1.68 - 0.045 * x * x,
        0.83 + 0.16 * sin(i * 2),
        colors[(i + 2) % colors.length],
        i % 2 ? coral : slate,
        alpine,
      )
    }
    wharf(0.48, 2.74, 5.25)
  }

  function palm(x, y, z, h, lean) {
    beam(wood, x, y - 0.14, z, x + lean * h, y + h, z, h * 0.039)
    for (let i = 0; i < 9; i++) {
      const angle = 2.4 * i,
        tilt = 0.37 * cos(i * 2.67) - 0.24
      const length = h * (0.245 + 0.032 * cos(3 * i))
      const frond = new T.SphereGeometry(1, 9, 6).scale(length, h * 0.041, h * 0.076)
      const p = frond.attributes.position
      for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) - (0.44 * p.getX(j) ** 2) / length)
      frond.computeVertexNormals()
      frond
        .translate(0.84 * length, 0, 0)
        .rotateZ(tilt)
        .rotateY(angle)
      place(frond, i % 2 ? 0x49937c : 0x81ab67, x + lean * h, y + h, z)
    }
  }
  function bluff() {
    island(0, 0, 5.77, 2.71, 2.05, sand)
    for (let i = -2; i <= 2; i++) {
      const x = 1.51 * i
      cottage(x, 1.94 - 0.054 * x * x, -0.07, 1 + 0.26 * (i % 2 === 0), i % 2 ? 0xf4c387 : cream, coral)
    }
    palm(-3.62, 1.32, 0.61, 3.93, -0.15)
    palm(-3.42, 1.26, 1.04, 2.88, 0.22)
    palm(1.36, 1.44, 1.61, 4.33, -0.15)
    palm(3.94, 1.03, 0.97, 3.24, 0.19)
  }
  function beach() {
    island(-2.9, -0.08, 3.3, 3.21, 1.15, sand)
    palm(-3.86, 0.83, -0.85, 3.58, -0.21)
    palm(-3.01, 0.86, 0.24, 4.55, 0.17)
    palm(-1.94, 0.94, -0.49, 2.93, 0.32)
    wharf(2.38, 1.31, 6.28)
    cottage(4.55, 0.69, 1.31, 1.05, 0x80bcc7, coral)
    for (let i = 0; i < 3; i++) {
      const x = -4 + i * 1.28
      stack(wood, x, 0.42, 1.78, 0.037, 1.04)
      stack(i % 2 ? 0xf6b648 : coral, x, 1.46, 1.78, 0.68, 0.31, 0.04, 10)
    }
  }
  function chapel() {
    island(0, 0, 5.39, 2.6, 1.77)
    grove(-3.43, 1.23, -0.48, 1.27)
    grove(3.29, 1.19, -0.32, 1.46)
    cottage(0.57, 1.51, -0.43, 1.85, cream, slate)
    block(cream, -0.87, 3.18, 0.23, 1.27, 4, 1.27, 0.045)
    block(wood, -0.87, 4.89, 0.23, 1.35, 0.78, 1.35)
    block(glow, -0.87, 4.9, 0.91, 0.26, 0.47, 0.05)
    place(new T.ConeGeometry(1.26, 2.97, 4).rotateY(PI / 4), winter ? snow : slate, -0.87, 6.75, 0.23)
    oval(0xefbd6c, -0.87, 8.28, 0.23, 0.13, 0.13, 0.13)
    for (let i = 0; i < 5; i++) pine(-2 + i * 0.98, 0.92, 1.88, 1.03 + 0.59 * sin(i * 2) ** 2, i)
  }
  const [left, right] = {
    cascadia: [crossing, seattle],
    atlantic: [beacon, () => village(false)],
    sandiego: [beach, bluff],
    alpine: [() => village(true), chapel],
  }[region] ?? [crossing, seattle]
  for (const [bearing, build] of [
    [1.008, left],
    [-0.025, right],
  ]) {
    const frame = miniature(root, bearing, lamps)
    place = frame.place
    build()
    frame.finish()
  }
  const noon = new T.Color(0xffedc6),
    night = new T.Color(0xffb04b).multiplyScalar(1.74)
  return (_time, dusk = 0) => lamps.color.copy(noon).lerp(night, dusk)
}
