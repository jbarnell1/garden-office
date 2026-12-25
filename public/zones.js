import * as T from './three.js'
import { mergeGeometries, RoundedBoxGeometry } from './merge.js'
import { postcardUV } from './regional-interiors.js'
import { weave } from './weave.js'

// All details live in front of the shared desk, clear of the sitter and tools.
// A rug's last thread is at 11 mm, below the contact shadows at 14 mm.
const colors = {
  intake: [0xf0c7ad, 0xbe795b],
  studio: [0xe9d8aa, 0xa87a41],
  planning: [0xc3d6d6, 0x507f8d],
  review: [0xb6cbbb, 0x43665e],
  github: [0xb7c5d6, 0x465e70],
  teams: [0xd7c8df, 0x88618a],
}
export const deskLinen = (zone) => colors[zone] ?? colors.studio
const oak = 0xe3b07a,
  birch = 0xf4d3a2,
  walnut = 0x965e42,
  gold = 0xd09a52
const ivory = 0xfff3d9,
  ink = 0x2c4149,
  jade = 0x588977
const paints = [0xe18368, 0xe9b455, 0xb7c6a1, 0x729d99, 0x638396, 0xa48ca4]

function roundedRect(w, h, r) {
  const s = new T.Shape()
  const x = w / 2 - r,
    y = h / 2 - r
  for (const [a, b, i] of [
    [x, y, 0],
    [-x, y, 1],
    [-x, -y, 2],
    [x, -y, 3],
  ])
    s.absarc(a, b, r, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2)
  return s
}

// Each zone contributes a contiguous run of triangles to the two shared
// furniture meshes. Keep the seat boundaries without splitting draw calls.
const owners = new WeakMap()
export function fittingSeat({ object, faceIndex }) {
  return owners.get(object)?.find(({ end }) => faceIndex < end)?.seat
}

export function furnishZones(room, plan, album) {
  const gallery = plan.zones.includes('studio') && album
  const makeBatch = () => ({ parts: [], faces: 0, ends: [] })
  const solids = makeBatch(),
    metal = makeBatch(),
    textile = makeBatch()
  let ox, oz
  function put(g, color, x, y, z, bin = solids, print) {
    g.translate(ox + x, y, oz + z)
    const rgb = new T.Color(color)
    const c = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < c.length; i += 3) rgb.toArray(c, i)
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    if (gallery && bin === solids) {
      if (print === undefined) g.attributes.uv.array.fill(0.5)
      else postcardUV(g, print)
    }
    const part = g.index ? g.toNonIndexed() : g
    bin.parts.push(part)
    bin.faces += part.attributes.position.count / 3
  }
  function box(color, x, y, z, w, h, d, r = 0, a = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    put(g.rotateZ(a), color, x, y, z, color === gold ? metal : solids)
  }
  function rod(color, start, end, r) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end)
    const mid = a.clone().lerp(b, 0.5)
    const g = new T.CylinderGeometry(r, r, a.distanceTo(b), 8)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize()))
    put(g, color, ...mid.toArray(), color === gold ? metal : solids)
  }
  function disc(color, x, y, z, r) {
    put(
      new T.CylinderGeometry(r, r, 0.007, 20).rotateX(Math.PI / 2),
      color,
      x,
      y,
      z,
      color === gold ? metal : solids,
    )
  }
  function lathe(color, x, y, z, points) {
    put(
      new T.LatheGeometry(
        points.map((p) => new T.Vector2(...p)),
        20,
      ),
      color,
      x,
      y,
      z,
      color === gold ? metal : solids,
    )
  }
  function rug(zone) {
    const [field, edge] = deskLinen(zone)
    const round = zone === 'teams' || zone === 'intake'
    const radius = round ? 0.78 : zone === 'review' ? 0.12 : 0.29
    const layer = (color, inset, y) => {
      const shape = roundedRect(2.25 - inset * 2, 2.04 - inset * 2, radius - inset)
      put(new T.ShapeGeometry(shape, 6).rotateX(-Math.PI / 2), color, 0, y, -0.3, textile)
    }
    layer(field, 0, 0.003)
    layer(edge, 0.022, 0.005)
    layer(ivory, 0.05, 0.007)
    layer(field, 0.08, 0.009)
    // Short woven repeats across the exposed ends of the runner. A single
    // flat chevron avoids overlapping layers or changing the picking mesh.
    for (const s of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const motif = new T.Shape()
        motif.moveTo(-0.069, 0)
        motif.lineTo(0, 0.056)
        motif.lineTo(0.069, 0)
        motif.lineTo(0.069, -0.038)
        motif.lineTo(0, 0.019)
        motif.lineTo(-0.069, -0.038)
        motif.closePath()
        const thread = new T.ShapeGeometry(motif).rotateX(-Math.PI / 2).rotateY(s < 0 ? Math.PI : 0)
        put(thread, i % 2 ? ivory : edge, i * 0.169, 0.011, -0.3 + s * 0.862, textile)
      }
    }
    // Woven diamond lozenges running along the two selvedges.
    for (const s of [-1, 1])
      for (let i = -3; i <= 3; i++) {
        const g = new T.PlaneGeometry(0.044, 0.044).rotateZ(Math.PI / 4).scale(1, 1.82, 1)
        put(
          g.rotateX(-Math.PI / 2),
          i % 2 ? edge : ivory,
          s * 0.991,
          0.011,
          -0.3 + i * (round ? 0.115 : 0.19),
          textile,
        )
      }
  }
  function sprig(x, y, z, scale) {
    rod(gold, [x - scale * 0.23, y - scale * 0.36, z], [x + scale * 0.21, y + scale * 0.34, z], scale * 0.016)
    for (let i = 0; i < 5; i++) {
      const sign = i % 2 ? -1 : 1
      const leaf = new T.Shape()
      leaf.moveTo(0, 0)
      leaf.quadraticCurveTo(0.025, 0.3, 0.28, 0.21)
      leaf.quadraticCurveTo(0.216, 0.021, 0, 0)
      const g = new T.ShapeGeometry(leaf, 6).scale(scale, scale, 1)
      if (sign < 0) g.rotateZ(1.57)
      put(g, ivory, x + scale * (i - 2) * 0.077, y + scale * (i - 2) * 0.126, z + 0.005)
    }
  }
  function reception() {
    // Bentwood apron with a pill-shaped return at both ends and a stone cap.
    function wrap(y, h, outside, inside, color) {
      const section = new T.Shape()
      section.moveTo(-0.7 - outside, -0.231)
      section.absarc(-0.7, -0.319, outside, Math.PI, Math.PI * 1.5)
      section.absarc(0.7, -0.319, outside, -Math.PI / 2, 0)
      section.lineTo(0.7 + outside, -0.231)
      section.lineTo(0.7 + inside, -0.231)
      section.absarc(0.7, -0.319, inside, 0, -Math.PI / 2, true)
      section.absarc(-0.7, -0.319, inside, -Math.PI / 2, -Math.PI, true)
      section.lineTo(-0.7 - inside, -0.231)
      const geo = new T.ExtrudeGeometry(section, { depth: h, bevelEnabled: false, curveSegments: 10 })
      put(geo.rotateX(-Math.PI / 2), color, 0, y, 0)
    }
    wrap(0.013, 0.088, 0.183, 0.166, walnut)
    wrap(0.098, 0.736, 0.198, 0.169, oak)
    wrap(0.831, 0.046, 0.251, 0.134, ivory)
    for (let i = -16; i <= 16; i++) box(birch, i * 0.042, 0.465, 0.526, 0.023, 0.73, 0.023)
    for (const side of [-1, 1])
      for (let j = 0; j < 8; j++) {
        const t = j * 0.2
        rod(
          birch,
          [side * (0.7 + 0.203 * Math.sin(t)), 0.098, 0.319 + 0.203 * Math.cos(t)],
          [side * (0.7 + 0.203 * Math.sin(t)), 0.831, 0.319 + 0.203 * Math.cos(t)],
          0.012,
        )
      }
    disc(gold, 0, 0.491, 0.544, 0.186)
    disc(0x476f5c, 0, 0.491, 0.552, 0.171)
    sprig(0, 0.493, 0.561, 0.268)
    lathe(ink, 0.41, 0.877, 0.501, [
      [0.071, 0],
      [0.068, 0.016],
      [0, 0.016],
    ])
    lathe(gold, 0.41, 0.893, 0.501, [
      [0.061, 0],
      [0.058, 0.023],
      [0.048, 0.045],
      [0.024, 0.057],
      [0.007, 0.057],
      [0.007, 0.076],
      [0.021, 0.077],
      [0.021, 0.085],
      [0, 0.085],
    ])
    box(0xc98163, -0.413, 0.886, 0.505, 0.263, 0.018, 0.125, 0.008)
    box(ivory, -0.413, 0.9, 0.505, 0.244, 0.011, 0.107)
    rod(gold, [-0.52, 0.915, 0.471], [-0.36, 0.915, 0.538], 0.008)
  }
  function workshop() {
    // Enamel branch diagram. Illustrative, with no implied live check status.
    for (const x of [-0.846, -0.317]) {
      box(gold, x, 0.87, 0.435, 0.022, 0.36, 0.028)
      box(walnut, x, 0.707, 0.418, 0.059, 0.067, 0.093, 0.009)
    }
    box(oak, -0.584, 1.161, 0.461, 0.686, 0.445, 0.054, 0.025)
    box(0x274756, -0.584, 1.161, 0.489, 0.645, 0.406, 0.015, 0.007)
    const path = (color, points) => {
      for (let i = 1; i < points.length; i++)
        rod(color, [...points[i - 1], 0.503], [...points[i], 0.503], 0.009)
    }
    path(0x99d5bf, [
      [-0.839, 1.226],
      [-0.34, 1.226],
    ])
    path(0xffb97b, [
      [-0.743, 1.226],
      [-0.679, 1.088],
      [-0.519, 1.088],
      [-0.443, 1.226],
    ])
    for (const [x, y] of [
      [-0.832, 1.226],
      [-0.743, 1.226],
      [-0.574, 1.226],
      [-0.443, 1.226],
      [-0.341, 1.226],
      [-0.679, 1.088],
      [-0.519, 1.088],
    ]) {
      disc(y > 1.1 ? 0x99d5bf : 0xffb97b, x, y, 0.514, 0.027)
      disc(ink, x, y, 0.521, 0.012)
    }
    for (let i = 0; i < 3; i++) box(paints[i], -0.852 + i * 0.043, 1.319, 0.502, 0.026, 0.014, 0.007)
    for (const x of [-0.563, 0.493]) box(gold, x, 0.65, 0.401, 0.054, 0.173, 0.071, 0.007)
    box(0x3b5766, -0.02, 0.49, 0.44, 1.37, 0.253, 0.058, 0.024)
    for (let i = 0; i < 12; i++) box(0x69818a, 0.318 + i * 0.024, 0.49, 0.473, 0.011, 0.141, 0.007)
    for (let i = 0; i < 3; i++) disc(paints[i], -0.614 + i * 0.088, 0.492, 0.471, 0.023)
  }
  function easel() {
    for (const side of [-1, 1])
      rod(oak, [-0.587 + side * 0.312, 0.013, 0.526], [-0.587 + side * 0.022, 1.617, 0.43], 0.024)
    rod(walnut, [-0.587, 0.013, 0.426], [-0.587, 1.615, 0.448], 0.023)
    box(oak, -0.587, 1.137, 0.488, 0.697, 0.796, 0.038, 0.014)
    box(0x668ca0, -0.587, 1.137, 0.509, 0.635, 0.723, 0.013)
    box(gold, -0.587, 1.494, 0.52, 0.151, 0.061, 0.022)
    box(birch, -0.587, 0.736, 0.502, 0.772, 0.052, 0.146)
    for (let i = 0; i < 9; i++) {
      box(0x8facb6, -0.828 + i * 0.06, 1.153, 0.516, 0.004, 0.555, 0.003)
      box(0x8facb6, -0.587, 0.919 + i * 0.058, 0.516, 0.565, 0.004, 0.003)
    }
    for (let s of [-1, 1]) {
      box(ivory, -0.587 + s * 0.218, 1.167, 0.521, 0.012, 0.396, 0.004)
      box(ivory, -0.587, 1.167 + s * 0.19, 0.521, 0.433, 0.012, 0.004)
    }
    box(ivory, -0.531, 1.224, 0.521, 0.012, 0.273, 0.004)
    box(ivory, -0.675, 1.245, 0.521, 0.258, 0.012, 0.004)
    disc(ivory, -0.675, 1.119, 0.524, 0.066)
    disc(jade, -0.675, 1.119, 0.531, 0.055)
    for (let i = 0; i < 5; i++) box(paints[i], -0.769 + i * 0.085, 0.864, 0.521, 0.075, 0.072, 0.004)
  }
  function library() {
    const center = -0.084
    box(walnut, center, 0.037, 0.459, 1.228, 0.06, 0.124, 0.012)
    box(walnut, center, 0.333, 0.379, 1.297, 0.52, 0.031)
    for (const y of [0.076, 0.348, 0.62]) box(oak, center, y, 0.461, 1.33, 0.024, 0.181)
    for (const x of [-0.737, -0.095, 0.565]) box(oak, x, 0.346, 0.458, 0.024, 0.521, 0.175)
    for (const [x, y] of [
      [-0.696, 0.088],
      [-0.054, 0.36],
    ])
      for (let i = 0; i < 10; i++) {
        const h = 0.175 + 0.052 * Math.sin(i * 1.8)
        box([ink, walnut, jade, ivory, 0x974c38][i % 5], x + i * 0.055, y + h / 2, 0.466, 0.051, h, 0.132)
        for (const k of [0.026, h - 0.031]) box(gold, x + i * 0.055, y + k, 0.534, 0.047, 0.009, 0.004)
      }
    for (const [x, y] of [
      [-0.416, 0.483],
      [0.233, 0.211],
    ]) {
      box(0x4c7668, x, y, 0.47, 0.603, 0.218, 0.139, 0.009)
      box(gold, x, y, 0.544, 0.186, 0.068, 0.012, 0.005)
      box(ivory, x, y, 0.551, 0.158, 0.044, 0.005)
    }
    // Brass mantel clock above the cabinet.
    box(walnut, -0.605, 0.739, 0.457, 0.335, 0.061, 0.119, 0.014)
    for (const side of [-1, 1]) box(gold, -0.605 + 0.133 * side, 0.669, 0.447, 0.024, 0.075, 0.024)
    disc(gold, -0.605, 0.889, 0.462, 0.145)
    disc(ivory, -0.605, 0.889, 0.471, 0.13)
    rod(ink, [-0.605, 0.889, 0.481], [-0.662, 0.919, 0.481], 0.007)
    rod(ink, [-0.605, 0.889, 0.482], [-0.534, 0.946, 0.482], 0.006)
    disc(gold, -0.605, 0.889, 0.494, 0.014)
  }
  function studio() {
    // A shallow picture rail with a rotating series of screen prints.
    for (const x of [-0.685, 0.685]) box(gold, x, 0.559, 0.426, 0.031, 0.28, 0.093)
    box(oak, 0, 0.414, 0.482, 1.527, 0.032, 0.16, 0.009)
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.476
      box(walnut, x, 0.623, 0.458, 0.426, 0.387, 0.042, 0.01)
      box(ivory, x, 0.623, 0.482, 0.403, 0.363, 0.009)
      put(
        new T.PlaneGeometry(0.368, 0.288),
        gallery ? 0xffffff : paints[i + 2],
        x,
        0.635,
        0.488,
        solids,
        i + 1,
      )
      box(gold, x, 0.466, 0.49, 0.103, 0.009, 0.004)
    }
  }
  function lounge() {
    // Plush ribbed acoustic panel. Pins and small photos face the gallery.
    for (let i = 0; i < 11; i++)
      box(i % 2 ? 0xb19ab6 : 0xbfa4b9, (i - 5) * 0.14, 0.522, 0.436, 0.14, 0.483, 0.115, 0.055)
    box(oak, 0, 0.748, 0.471, 1.589, 0.029, 0.131, 0.011)
    box(gold, 0, 0.318, 0.495, 1.514, 0.016, 0.016)
    for (const s of [-1, 1]) {
      box(ivory, s * 0.565, 0.53, 0.501, 0.194, 0.213, 0.012, 0, -s * 0.13)
      box(s === 1 ? jade : 0xdb9376, s * 0.565, 0.539, 0.511, 0.16, 0.15, 0.009, 0, -s * 0.13)
      disc(gold, s * 0.565, 0.62, 0.522, 0.016)
      sprig(s * 0.565, 0.535, 0.524, 0.129)
    }
    for (const s of [-1, 1]) {
      box(
        s === 1 ? 0x72547a : 0x906c91,
        s * 0.068,
        0.56 - s * 0.037,
        0.523 + s * 0.017,
        0.216,
        0.151,
        0.032,
        0.016,
      )
      box(
        s === 1 ? 0x72547a : 0x906c91,
        s * 0.115,
        0.498 - s * 0.037,
        0.523 + s * 0.017,
        0.06,
        0.06,
        0.026,
        0.009,
        Math.PI / 4,
      )
    }
    for (let i = -1; i < 2; i++) disc(ivory, 0.068 + 0.047 * i, 0.518, 0.565, 0.013)
    // Porcelain tea service.
    for (let s of [-1, 1]) {
      const x = -0.42 + s * 0.086
      lathe(ivory, x, 0.763, 0.468, [
        [0.039, 0],
        [0.052, 0.047],
        [0.052, 0.058],
        [0.044, 0.058],
        [0.044, 0.04],
        [0, 0.04],
      ])
      lathe(0x8d5d32, x, 0.804, 0.468, [
        [0.044, 0],
        [0, 0],
      ])
      put(new T.TorusGeometry(0.021, 0.006, 5, 14), ivory, x + 0.054, 0.794, 0.468)
    }
  }
  const kits = {
    intake: reception,
    planning: easel,
    github: workshop,
    studio,
    review: library,
    teams: lounge,
  }
  for (const [i, desk] of plan.desks.entries()) {
    const zone = plan.zones[i]
    if (!Object.hasOwn(kits, zone)) continue
    ;[ox, oz] = desk
    rug(zone)
    kits[zone]()
    for (const bin of [solids, metal]) bin.ends.push({ end: bin.faces, seat: i })
  }
  for (const batch of [solids, metal, textile]) {
    if (!batch.parts.length) continue
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      map: batch === solids && gallery ? gallery : null,
      roughness: batch === metal ? 0.29 : 0.82,
      metalness: batch === metal ? 0.41 : 0.02,
    })
    if (batch === textile) weave(material)
    const mesh = new T.Mesh(mergeGeometries(batch.parts), material)
    if (batch !== textile) owners.set(mesh, batch.ends)
    mesh.name = batch === textile ? 'Woven rugs' : batch === metal ? 'Brass fittings' : 'Workshop details'
    mesh.receiveShadow = true
    mesh.castShadow = batch !== textile
    room.add(mesh)
  }
}
