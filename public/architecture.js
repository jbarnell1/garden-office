import { ball, bower, crown, drift, tuft } from './greenery.js'
import * as T from './three.js'
import { riser } from './levels.js'
import { winterGarden } from './climate.js'

// The cutaway floor, room below and building directory are different views
// of the same structure. Keep their masonry, joinery and trim in one place.
const finishes = {
  cascadia: {
    name: 'Cedar pavilion',
    trim: 0x355651,
    post: 0xc88355,
    highlight: 0xe8b57d,
    shade: 0x59433a,
    wall: 0xf4dfc5,
    rail: 0x52685e,
    light: 0xffae64,
    glass: 0xb9e7dd,
    bookcase: [0x735039, 0xae7351, 0xdaa16b],
    gallery: [0xd4a777, 0x91876e],
    swatches: [0xe58c6a, 0xf2b85b, 0x769887, 0x355651],
    offices: [0xffd8a7, 0xf7c294, 0xffe2ba],
    floor: [0xf0d9bc, 0xf2dec5, 0xf1d5b6, 0xf7e4cd, 0xf4ddbf],
    loft: [0xedd4b8, 0xe7c6a2, 0xeacaa5, 0xf2d9bc, 0xe4bf9f],
    walk: [0xdfa674, 0xe5b183, 0xdba06c, 0xe9b98c],
  },
  atlantic: {
    name: 'Shingled boathouse',
    trim: 0x426580,
    post: 0xfff8e4,
    highlight: 0xfff9ee,
    shade: 0x627d97,
    wall: 0x91b0bd,
    rail: 0x35556b,
    light: 0xffcf89,
    glass: 0xb1d7f2,
    bookcase: [0x42637b, 0xfdf6e1, 0xf4ead6],
    gallery: [0x7092a4, 0x85a6b4],
    swatches: [0xce674f, 0xf5e8cd, 0x87bfc4, 0x365c7a],
    offices: [0xe1eaf6, 0xffead5, 0xcddedb],
    floor: [0xf0e8d8, 0xece0cb, 0xf6eada, 0xf7efde, 0xe9dfcf],
    loft: [0xe5cfaf, 0xefd5b6, 0xe2c6ac, 0xe6d2b9, 0xf3ddc6],
    walk: [0xd9bf9c, 0xe2c8a6, 0xd3b893, 0xe6cfb1],
  },
  socal: {
    name: 'Courtyard casita',
    trim: 0x448c8d,
    post: 0xffedd0,
    highlight: 0xfff6df,
    shade: 0xaf5839,
    wall: 0xffedd0,
    rail: 0x605054,
    light: 0xffb171,
    glass: 0xf5e3ce,
    bookcase: [0xc26d4f, 0xefae75, 0xffe1b6],
    gallery: [0xffead3, 0xecc7a3],
    swatches: [0xd16945, 0xffb24d, 0x4bada3, 0x415f78],
    offices: [0xffd2b6, 0xffe5bc, 0xffc0a8],
    floor: [0xf0c9af, 0xecc3ab, 0xf4d1b4, 0xf5d6bc, 0xf6d2b5],
    loft: [0xf0d4b7, 0xf3e0c9, 0xf4d6be, 0xf5dbc3, 0xf8e2ce],
    walk: [0xe9b18a, 0xeebf9b, 0xe6a980, 0xf1c8a6],
  },
}
finishes.kyoto = {
  ...finishes.cascadia,
  name: 'Maple teahouse',
  post: 0x955136,
  trim: 0x33474a,
  shade: 0x503530,
  rail: 0x703e32,
  highlight: 0xeab98a,
  wall: 0xffeed2,
  bookcase: [0x623b34, 0xb27652, 0xe8bd83],
  swatches: [0xc54a37, 0xf7c9be, 0x82a774, 0x3b5961],
  floor: [0xeace9f, 0xf0d8ac, 0xf4debc, 0xe6cda8, 0xefd6b3],
  walk: [0xe0ab70, 0xe7b67e, 0xdca468, 0xebbf8a],
}
finishes.venice = {
  ...finishes.socal,
  name: 'Lagoon palazzo',
  post: 0xffeed3,
  trim: 0x437876,
  rail: 0x2e6566,
  shade: 0xab5444,
  wall: 0xf3b29a,
  glass: 0x9accc6,
  highlight: 0xffe1ac,
  swatches: [0xefad6c, 0xd47165, 0x68b1a5, 0x456779],
  floor: [0xffe2c0, 0xf6d7ba, 0xecba9d, 0xf5c9b2, 0xffe8d5],
  walk: [0xeec9a6, 0xf6d8b8, 0xe3b896, 0xf2cfae],
}
finishes.cape = {
  ...finishes.atlantic,
  name: 'Fynbos house',
  post: 0xfff9e9,
  trim: 0x346662,
  rail: 0x265753,
  shade: 0x495359,
  wall: 0xfff4e0,
  glass: 0x9bdada,
  bookcase: [0x427669, 0xfef1d6, 0xe0a978],
  swatches: [0xe87e8b, 0xfbd385, 0x6eaa8c, 0x225360],
  floor: finishes.cascadia.floor,
  walk: [0xcfc2b0, 0xd9cdb9, 0xc6b8a7, 0xdfd4c2],
}
export function finish(region) {
  return Object.hasOwn(finishes, region) ? finishes[region] : finishes.cascadia
}
export const archLight = { spring: 2.081, height: 0.922, radius: 0.455, rise: 0.89 }

// On a compact floor the review room shares the gallery's last post.
export const galleryEdge = (width, glass) => (glass ? Math.min(1.18, width / 2 - 4.08) : 1.18)

export function cornerPots(width, depth, frontage) {
  return [
    // The palm stands outside the café wall, on the gallery.
    [...(frontage?.palm ?? [-width / 2 + 0.72, depth / 2 - 0.66]), 1.15, frontage ? -riser : 0],
    [width / 2 - 0.6, -depth / 2 + 0.63, 0.91, 0],
  ]
}

// Unit solids serve as stamps for the detailed room and as instances in
// the exterior. The three views use the very same arch and pediment.
function extrude(shape, curveSegments = 14) {
  return new T.ExtrudeGeometry(shape, { depth: 1, curveSegments, bevelEnabled: false }).translate(0, 0, -0.5)
}
export function detailGeometry(kind) {
  const shape = new T.Shape()
  switch (kind) {
    case 'ogee':
    case 'lagoon': {
      // Match the moulding to the cusped opening in the plaster.
      const arch = (r, h) => {
        shape.moveTo(-r, -0.5)
        shape.bezierCurveTo(-r, h * 0.79 - 0.5, -r * 0.26, h * 0.54 - 0.5, 0, h - 0.5)
        shape.bezierCurveTo(r * 0.26, h * 0.54 - 0.5, r, h * 0.79 - 0.5, r, -0.5)
      }
      if (kind === 'lagoon') {
        arch(0.451, 0.903)
        shape.lineTo(0.5, -0.5)
        shape.lineTo(0.5, 0.5)
        shape.lineTo(-0.5, 0.5)
        shape.lineTo(-0.5, -0.5)
      } else {
        arch(0.49, 0.988)
        shape.lineTo(0.445, -0.5)
        shape.bezierCurveTo(0.445, 0.187, 0.116, -0.03, 0, 0.37)
        shape.bezierCurveTo(-0.116, -0.03, -0.445, 0.187, -0.445, -0.5)
      }
      shape.closePath()
      return extrude(shape, 10)
    }
    case 'spandrel':
      shape.moveTo(-0.5, 0.5)
      shape.lineTo(-0.5, -0.5)
      shape.absellipse(0, -0.5, archLight.radius, archLight.rise, Math.PI, 0, true)
      shape.lineTo(0.5, -0.5)
      shape.lineTo(0.5, 0.5)
      return extrude(shape)
    case 'arch':
      shape.absellipse(0, -0.5, 0.493, 0.985, Math.PI, 0, true)
      shape.absellipse(0, -0.5, 0.452, 0.883, 0, Math.PI, false)
      return extrude(shape)
    case 'gable':
      shape.moveTo(-0.5, -0.5)
      shape.lineTo(0, 0.5)
      shape.lineTo(0.5, -0.5)
      return extrude(shape)
    case 'tile':
      shape.absellipse(0, -0.5, 0.5, 1, Math.PI, 0, true)
      return extrude(shape, 4)
    case 'rim':
      return new T.TorusGeometry(0.441, 0.059, 6, 22)
    case 'pane':
      return new T.CylinderGeometry(0.5, 0.5, 1, 22).rotateX(Math.PI / 2)
    case 'leaf':
      return tuft()
    case 'crown':
      return crown()
    case 'bower':
      return bower()
    case 'snow':
      return drift()
    case 'ball':
      return ball()
    case 'stone':
      return new T.IcosahedronGeometry(1, 1)
    case 'stem':
      return new T.CylinderGeometry(0.264, 0.5, 1, 7)
    case 'lamp':
    case 'box':
      return new T.BoxGeometry()
    default:
      throw new Error('Unknown architectural detail')
  }
}

// Place a cross-gable above the gallery or as a dormer on the full roof.
// z marks the painted face; the triangular volume runs away from the viewer.
export function pediment(part, x, base, z, width, height, depth, snow = false) {
  const { trim, wall, post } = finishes.atlantic
  const run = width / 2
  const slope = Math.atan2(height, run)
  const center = base + height / 2
  const length = Math.hypot(run, height)
  const board = Math.min(0.106, height * 0.088)
  part('gable', wall, x, center, z - depth / 2, width, height, depth)
  const courses = Math.round(height / 0.15)
  for (let i = 1; i < courses; i++)
    part('box', 0x7797aa, x, base + (height * i) / courses, z + 0.005, width * (1 - i / courses), 0.02, 0.016)
  part('box', post, x, base, z + 0.047, width + 0.11, board, 0.125)
  for (const side of [-1, 1]) {
    const a = -side * slope
    // Offset the rake toward the overhang so its top meets the other half.
    const p = x + side * (run * 0.5 + 0.048 * Math.cos(slope))
    const y = center - 0.048 * Math.sin(slope)
    part(
      'box',
      snow ? 0xf4faff : trim,
      p,
      y + board * 0.74,
      z - depth / 2 + 0.068,
      length + 0.127,
      board * 0.91,
      depth + 0.14,
      0,
      0,
      a,
    )
    part('box', post, p, y, z + 0.081, length + 0.109, board * 1.35, 0.106, 0, 0, a)
  }
  const diameter = height * 0.51
  const y = base + height * 0.395
  part('pane', trim, x, y, z + 0.031, diameter, diameter, 0.039)
  part('rim', post, x, y, z + 0.059, diameter, diameter, diameter)
  part('box', post, x, y, z + 0.066, diameter * 0.032, diameter * 0.82, 0.016)
  part('box', post, x, y, z + 0.067, diameter * 0.82, diameter * 0.032, 0.016)
}

// Exposed glulam knee braces, with dark steel shoes where they meet the post.
export function brackets(part, x, top, z, width, timber) {
  const size = Math.min(0.45, width * 0.195)
  for (const side of [-1, 1]) {
    const u = x + side * (width / 2 - 0.048)
    part(
      'box',
      timber,
      u - (side * size) / 2,
      top - size / 2,
      z,
      Math.SQRT2 * size,
      0.093,
      0.092,
      0,
      0,
      (-side * Math.PI) / 4,
    )
    part('box', finishes.cascadia.trim, u, top - size + 0.04, z, 0.123, 0.112, 0.112)
  }
}

export function arcade(part, x, spring, z, width, height, depth, region) {
  if (region === 'venice') {
    const mid = spring + height / 2
    part('lagoon', 0xe69580, x, mid, z, width, height, depth)
    part('ogee', 0xffefce, x, mid, z + depth / 2, width, height, 0.076)
    for (const side of [-1, 1]) {
      const u = x + side * width * 0.356
      part('rim', 0xffefd3, u, spring + height * 0.766, z + depth / 2 + 0.012, 0.181, 0.181, 0.032)
      part('pane', 0x518986, u, spring + height * 0.766, z + depth / 2 + 0.011, 0.136, 0.136, 0.022)
    }
    return
  }
  const { wall, highlight } = finishes.socal
  part('spandrel', wall, x, spring + height / 2, z, width, height, depth)
  part('arch', highlight, x, spring + height / 2, z + depth / 2, width, height, 0.066)
}

const firedClay = [0xc86a48, 0xdd8056, 0xc86c47, 0xd7764c, 0xd97650, 0xc7694a]
export function barrelTiles(part, x, y, z, width, depth, pitch, snow = false) {
  const n = Math.round(width / 0.198)
  const span = width / n
  for (let i = 0; i < n; i++) {
    const tile = firedClay[(i + Math.floor((i * i) / 7)) % firedClay.length]
    part(
      'tile',
      snow ? 0xfff9f2 : tile,
      x - width / 2 + span * (i + 0.5),
      y,
      z,
      span,
      span * 0.51,
      depth,
      pitch,
    )
  }
}

// Each kit owns its meshes and materials. An overview can be discarded
// without touching a full-size neighbour, even if they use the same style.
export function facadeKit(region, season = 'Spring') {
  const snow = season === 'Winter'
  const dormant = season === 'Dormant'
  const accent = dormant || snow ? winterGarden.juniper : 0x9aa565
  const coastal = region === 'atlantic'
  const patio = region === 'socal'
  const leaf = {
    Dormant: winterGarden.spruce,
    Winter: 0x587d73,
    Spring: 0x8ba968,
    Summer: 0x588057,
    Autumn: 0xb35835,
  }[season]
  const pieces = new Map()
  let lamps
  function part(kind, c, a, b, f, u, v, r, pitch = 0, turn = 0, roll = 0) {
    if (!pieces.has(kind)) pieces.set(kind, [])
    pieces.get(kind).push([c, a, b, f, u, v, r, pitch, turn, roll])
  }
  const box = (...args) => part('box', ...args)
  const lamp = (...args) => part('lamp', 0xffefc3, ...args)
  const bloom = coastal ? [0xa9b8f0, 0xc4b2e4, 0xffc5d4] : patio ? [0xff8da6, 0xfe736e, 0xffbb9a] : [0xffb296]
  function trough(a, b, f, length) {
    box(coastal ? 0x466982 : 0x96533b, a, b + 0.14, f, length, 0.28, 0.42)
    box(coastal ? 0xffefd8 : 0xc8885c, a, b + 0.28, f, length + 0.055, 0.068, 0.48)
    for (let j = 0; j < length * 7; j++) {
      const X = a - length / 2 + 0.1 + j / 7
      const y = b + 0.37 + Math.cos(7 * j) * 0.07
      const tall = 0.19 + (j % 4) * 0.05
      // Turn each plant about its own stem, so no two neighbours match.
      part('leaf', j % 3 ? leaf : accent, X, y, f, 0.19, tall, 0.24, 0, j * 2.4)
      if (snow) part('snow', 0xfffaf4, X, y + tall * 0.55, f, 0.17 + 0.03 * Math.sin(j * 5), 0.105, 0.2, 0, j)
      else if (j % 3 === 0)
        for (let k = 0; k < 3; k++)
          part('leaf', dormant ? winterGarden.berry : bloom[(j / 3) % bloom.length], X + 0.07 * Math.sin(k * 2.1 + j), y + tall * 0.68 + 0.02 * k, f + 0.08 * Math.cos(k * 2.1 + j), 0.062, 0.048, 0.062, 0, k + j)
      if (j % 6 === 0)
        for (let k = 0; k < 4; k++)
          part('leaf', leaf, X + 0.055 * Math.sin(k), y - k * 0.117, f + 0.26, 0.095, 0.12, 0.08, 0, k * 2)
    }
  }
  function assemble(parent) {
    // One draw per solid profile, shared across all storeys.
    for (const [kind, parts] of pieces) {
      const geometry = detailGeometry(kind)
      const batch = new T.InstancedMesh(geometry, new T.MeshLambertMaterial({ vertexColors: !!geometry.attributes.color }), parts.length)
      const item = new T.Object3D()
      parts.forEach(([c, a, b, f, u, v, r, pitch, turn, roll], i) => {
        item.position.set(a, b, f)
        item.rotation.set(pitch, turn, roll)
        item.scale.set(u, v, r)
        item.updateMatrix()
        batch.setMatrixAt(i, item.matrix)
        batch.setColorAt(i, new T.Color(c))
      })
      batch.castShadow = batch.receiveShadow = kind !== 'lamp'
      if (kind === 'lamp') {
        lamps = batch.material
        lamps.emissive.set(finish(region).light)
        lamps.emissiveIntensity = 0
      }
      batch.name = 'Facade ' + kind
      parent.add(batch)
    }
    pieces.clear()
    return parent
  }
  function lighting(dusk) {
    if (lamps) lamps.emissiveIntensity = T.MathUtils.smoothstep(dusk, 0, 1) * 0.8
  }
  return { box, part, leaf, accent, trough, lamp, lighting, finish: assemble }
}
