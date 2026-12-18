import { hasArcades, hasSashes } from './climate.js'
import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'
import { atelierKit } from './atelier-kit.js'
import { sleepingCat } from './marmalade.js'
import { finish } from './architecture.js'

const porcelain = 0xfff1cf
const top = 1.072

// Turned stoneware and curled leaf blades. The edges of the plant crop
// naturally into one corner, leaving the middle of the print for the sitter.
function plant(region) {
  const { add, bake } = atelierKit()
  const coastal = hasSashes(region),
    patio = hasArcades(region)
  const glaze = patio ? 0xc96849 : coastal ? 0x477698 : 0xf1d6aa
  const paint = coastal || patio ? porcelain : 0x41827d
  const profile = [
    [0, 0],
    [0.07, 0],
    [0.078, 0.011],
    [0.086, 0.045],
    [0.093, 0.12],
    [0.097, 0.13],
    [0.098, 0.144],
    [0.086, 0.144],
    [0.081, 0.119],
    [0, 0.119],
  ]
  add(
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      40,
    ),
    glaze,
    0,
    0,
    0,
  )
  add(new T.CylinderGeometry(0.084, 0.081, 0.011, 40), 0x634833, 0, 0.122, 0)
  for (const y of [0.115, 0.13])
    add(new T.TorusGeometry(y > 0.12 ? 0.097 : 0.093, 0.0025, 6, 48), paint, 0, y, 0, Math.PI / 2)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    add(
      new T.PlaneGeometry(0.012, 0.012).rotateZ(Math.PI / 4).rotateX(0.1),
      paint,
      0.09 * Math.sin(a),
      0.077,
      0.09 * Math.cos(a),
      0,
      a,
    )
  }
  const leaves = patio
    ? [0x3a9980, 0x77b09b, 0x97c781]
    : coastal
      ? [0x347c63, 0x5b885c, 0x6f9c71]
      : [0x29695a, 0x57926b, 0x83b16a]
  for (let i = 0; i < (patio ? 26 : 14); i++) {
    const f = i / (patio ? 25 : 13),
      a = i * 2.4
    const spread = 0.028 + 0.144 * f
    const reach = (0.263 - 0.175 * f + 0.022 * Math.cos(a * 3)) * (coastal ? 0.54 : 1)
    const color = leaves[i % 3]
    const tip = patio ? 0xed9c6d : 0xb5ca77
    add(blade(0.047, reach, spread, color, tip, patio).rotateY(a), null, 0, 0.125, 0)
  }
  if (coastal) hydrangeas(add)
  if (!coastal && !patio) {
    // Dotted sprays on fine bending stems stand proud of the fern.
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.051,
        y = 0.36 + 0.087 * Math.cos(i - 1.5)
      const curve = new T.QuadraticBezierCurve3(
        new T.Vector3(0, 0.123, 0),
        new T.Vector3(x * 0.29, 0.34, -0.032),
        new T.Vector3(x, y, 0),
      )
      add(new T.TubeGeometry(curve, 16, 0.0022, 6, false), 0x6b7936, 0, 0, 0)
      for (let j = 0; j < 9; j++) {
        const c = curve.getPoint(1 - j * 0.023)
        const s = j % 2 ? -1 : 1
        add(
          new T.SphereGeometry(0.009, 8, 6).scale(0.85, 1.4, 1),
          j % 3 === 1 ? 0xffce6a : porcelain,
          c.x + s * 0.006,
          c.y,
          c.z,
          0,
          0,
          -s * 0.66,
        )
      }
    }
  }
  const pot = bake()
  pot.material.side = T.DoubleSide
  pot.castShadow = false
  pot.name = 'Window garden'
  return pot
}

function blade(width, rise, spread, color, tip, succulent) {
  const g = new T.PlaneGeometry(1, 1, 6, 15)
  const { uv, position } = g.attributes
  const shades = new Float32Array(position.count * 3)
  const base = new T.Color(color),
    accent = new T.Color(tip),
    c = new T.Color()
  for (let i = 0; i < position.count; i++) {
    const t = uv.getY(i),
      u = 2 * uv.getX(i) - 1
    const span = width * (0.035 + Math.sin(Math.PI * t) ** (succulent ? 0.88 : 0.65))
    const x = u * span
    const bend = (succulent ? 0.25 : 1.01) * spread * Math.sin(t * Math.PI)
    position.setXYZ(i, x, rise * t + bend + 0.33 * Math.abs(x), spread * t * t + 0.46 * span * u * u)
    c.copy(base).lerp(accent, t ** (succulent ? 11 : 2) * 0.8)
    c.multiplyScalar(0.51 + 0.48 * t + 0.18 * Math.abs(u) + 0.15 * (Math.abs(u) < 0.05)).toArray(
      shades,
      i * 3,
    )
  }
  g.setAttribute('color', new T.BufferAttribute(shades, 3))
  g.computeVertexNormals()
  return g
}

function hydrangeas(add) {
  const up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.082,
      y = i === 1 ? 0.34 : 0.272,
      z = 0.044 * Math.cos(i * 3.2)
    const stem = new T.LineCurve3(new T.Vector3(0, 0.12, 0), new T.Vector3(x, y, z))
    add(new T.TubeGeometry(stem, 2, 0.005, 8, false), 0x38634e, 0, 0, 0)
    for (let j = 0; j < 40; j++) {
      const a = j * 2.4,
        t = (2 * (j + 0.5)) / 40 - 1
      const r = Math.sqrt(1 - t * t)
      const normal = new T.Vector3(r * Math.cos(a), t, r * Math.sin(a))
      const turn = new T.Quaternion().setFromUnitVectors(up, normal)
      const center = normal
        .clone()
        .multiplyScalar(0.06)
        .add(new T.Vector3(x, y, z))
      const color = [0x8596d7, 0xb9bfed, 0xe3dbfb][j % 3]
      for (let k = 0; k < 4; k++) {
        const petal = new T.CircleGeometry(0.013, 9).rotateX(-Math.PI / 2).scale(0.81, 1, 1.22)
        petal
          .rotateX(-0.32)
          .translate(0, 0.004, 0.012)
          .rotateY(a + (k * Math.PI) / 2)
          .applyQuaternion(turn)
        add(petal, color, ...center.toArray())
      }
      add(new T.SphereGeometry(0.005, 6, 4), 0xffdd97, ...center.toArray())
    }
  }
}

// Faint grain and contact shadows in the wood beneath the pot and cushion
// keep the still life grounded without dropping sharp leaves across a face.
function counter(tint, pot, cat) {
  const shelf = new T.PlaneGeometry(1.2, 0.63, 90, 64).rotateX(-Math.PI / 2)
  const { position: p } = shelf.attributes
  const rgb = new Float32Array(p.count * 3)
  const c = new T.Color(),
    base = new T.Color(tint)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i) + 0.573
    const grain = Math.sin(613 * z + 1.5 * Math.sin(x * 11 + z * 59))
    const shadow = ((x - pot.position.x) / (0.099 * pot.scale.x)) ** 2 + ((z - 0.464) / 0.104) ** 2
    const pillow = (Math.max(0, Math.abs(x - 0.143) - 0.245) / 0.084) ** 2 + ((z - 0.474) / 0.194) ** 2
    const light = 1 + 0.043 * grain - 0.52 * Math.exp(-shadow) - (cat ? 0.51 * Math.exp(-pillow) : 0)
    c.copy(base)
      .multiplyScalar(light)
      .toArray(rgb, i * 3)
  }
  shelf.setAttribute('color', new T.BufferAttribute(rgb, 3))
  return shelf
}

export function latte(cup) {
  const { add, bake } = atelierKit()
  add(new T.CircleGeometry(0.044, 44), 0x955332, 0, 0.049, 0, -Math.PI / 2)
  const cream = new T.Shape()
  cream.moveTo(0, -0.026)
  cream.bezierCurveTo(-0.055, 0.018, -0.013, 0.034, 0, 0.016)
  cream.bezierCurveTo(0.013, 0.034, 0.055, 0.018, 0, -0.026)
  add(new T.ShapeGeometry(cream), porcelain, 0, 0.0496, 0, -Math.PI / 2)
  cup.add(bake())
  const steam = new T.Group()
  steam.position.copy(cup.localToWorld(new T.Vector3(0, 0.05, 0)))
  const material = new T.MeshBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false })
  for (const side of [-1, 1]) {
    const strand = new T.PlaneGeometry(1, 1, 8, 30)
    const { uv, position: p } = strand.attributes
    const colors = new Float32Array(p.count * 4)
    for (let i = 0; i < p.count; i++) {
      const t = uv.getY(i),
        u = uv.getX(i) * 2 - 1
      const x = 0.018 * side + 0.018 * Math.sin(t * 7 + side * 0.72)
      p.setXYZ(i, x + u * (0.005 + 0.021 * t), t * (0.177 + 0.029 * side), 0.006)
      colors.set([1, 0.93, 0.74, (1 - u * u) * Math.sin(t * Math.PI) * (1 - t) * 0.76], 4 * i)
    }
    strand.setAttribute('color', new T.BufferAttribute(colors, 4))
    steam.add(new T.Mesh(strand, material))
  }
  return steam
}

export function portraitProps(region, pose, catId) {
  const palette = finish(region)
  const group = new T.Group()
  const { add, bake } = atelierKit()
  const pot = plant(region)
  pot.position.set(pose === 'wave' ? 0.386 : -0.376, top, 0.464)
  if (pose === 'cat') pot.scale.setScalar(0.81)
  add(counter(palette.floor[0], pot, pose === 'cat'), null, 0, top, 0.573)
  add(new T.BoxGeometry(1.57, 0.002, 0.004), palette.post, 0, top, 0.791)
  if (pose === 'cat') {
    const cat = sleepingCat(catId)
    cat.root.scale.setScalar(0.865)
    cat.root.position.set(0.113, top + 0.056, 0.47)
    cat.root.rotation.y = -0.19
    cat.update(1.2, 0.33)
    group.add(cat.root)
    add(new RoundedBoxGeometry(0.585, 0.06, 0.372, 4, 0.029), palette.trim, 0.143, top + 0.031, 0.474)
    for (let i = 0; i < 3; i++)
      add(
        new RoundedBoxGeometry(0.005, 0.053, 0.373, 1, 0.002),
        porcelain,
        0.334 + 0.017 * i,
        top + 0.031,
        0.474,
      )
  }
  group.add(bake())
  group.add(pot)
  return group
}
