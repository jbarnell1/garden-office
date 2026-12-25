import * as T from './three.js'
import { footprint, within } from './footprint.js'
import { groundHeight } from './levels.js'
import { terracePlan } from './veranda-plan.js'
import { shore, waterLevel } from './garden-water.js'

const { sin, cos, PI, floor, max, min } = Math
const count = 96
const cycle = 15
const mix = (a, b, t) => a + (b - a) * t
const roll = (n) => {
  const v = sin(n * 127.1) * 43758.5453
  return v - floor(v)
}
const palettes = {
  Spring: { kyoto: [0xffc9cf, 0xf7a7b4, 0xffe3e1], atlantic: [0xffe9ec, 0xf6bcc4, 0xfffaf3], cascadia: [0xfff2ee, 0xf3c5d3, 0xe7d2f2], socal: [0xf05a93, 0xff9bbd, 0xffd2dd], venice: [0xffb39c, 0xffdccb, 0xf48d78], cape: [0xfff4df, 0xffd9a8, 0xf5b6a8] },
  Autumn: { kyoto: [0xd2512d, 0xe98a3c, 0xb23a28], atlantic: [0xd9762f, 0xe9b04a, 0xa94a2a], cascadia: [0xe0a13d, 0xc9682f, 0xf0c566], venice: [0xd69243, 0xb8632f, 0xe9bd62] },
}

// Where one petal is after `time` seconds. It falls on a slow curl, comes to
// rest on the deck or floats on the pond, then makes room for the next one.
// Past the handrail it carries on down the hill.
export function petalPose(i, time, scene) {
  const { bounds, ground } = scene
  const life = time / cycle + roll(i)
  const turn = floor(life),
    t = life - turn
  const seed = i + 97 * (turn % 53)
  const x0 = mix(bounds.left, bounds.right, roll(seed + 0.3)),
    z0 = mix(bounds.back, bounds.front, roll(seed + 0.7))
  const top = 3.1 + 0.9 * roll(seed + 1.1)
  const phase = roll(seed + 2.3) * 2 * PI
  // Find the resting place first, so the fall can end exactly on it.
  const reach = 0.62
  const at = (f) => [
    x0 + 1.35 * f + 0.3 * sin(5.2 * f + phase) * min(1, (reach - min(f, reach)) * 6),
    z0 - 0.35 * f + 0.24 * cos(4.4 * f + phase) * min(1, (reach - min(f, reach)) * 6),
  ]
  const end = at(reach)
  const floorAt = ground(end[0], end[1])
  const landing = floorAt?.y ?? -1.6
  const fall = min(1, t / reach)
  const [x, z] = fall < 1 ? at(t) : end
  const resting = max(0, t - reach)
  const drift = floorAt?.water ? resting * 0.5 : 0
  const settle = 1 - (1 - fall) ** 1.35
  const spin = (1 - settle) * (6 + 5 * roll(seed + 4))
  return {
    x: x + drift * cos(phase),
    y: mix(top, landing + 0.008, settle),
    z: z + drift * 0.4 * sin(phase),
    tilt: spin * sin(phase + 3 * t) * 0.5 + (1 - settle) * 0.7,
    turn: phase + spin,
    roll: spin * 0.6,
    size: min(1, t * 12, (1 - t) * 9),
    resting: fall === 1,
    water: !!floorAt?.water,
  }
}

export function petalScene(plan, region) {
  const shape = footprint(plan, region)
  if (!shape) return
  const { garden, wrap } = shape
  const profile = terracePlan(plan, region)
  const d = plan.depth / 2,
    w = plan.width / 2
  return {
    bounds: { left: wrap.x - wrap.width / 2 - 1, right: w - 0.4, back: plan.frontage.edge - 0.2, front: d + 2.4 },
    ground(x, z) {
      if (!within(shape.outline, x, z)) return
      if (x > garden.left && x < garden.right && z > garden.rear && z < garden.front) {
        // Furniture fills the other gardens. Only open water takes a petal.
        if (!profile.pond || (plan.storey ?? 0)) return
        const u = (x - profile.x) / profile.sx,
          v = (z - profile.z) / profile.sz
        // The gondola keeps the middle of its landing.
        if (shore(region, u, v) > 0.84 || (region === 'venice' && Math.abs(v) < 0.34)) return
        return { y: profile.y + waterLevel, water: true }
      }
      return { y: groundHeight(plan, x, z) }
    },
  }
}

// One instanced draw. A cupped petal is six triangles.
export function driftingPetals(room, plan) {
  if (!plan.frontage) return () => {}
  const shape = new T.PlaneGeometry(0.052, 0.074, 2, 2).rotateX(-PI / 2)
  const p = shape.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / 0.026,
      v = p.getZ(i) / 0.037
    p.setXYZ(i, p.getX(i) * (v < -0.5 ? 0.45 : v > 0.5 ? 0.62 : 1), 0.012 * u * u + 0.007 * v * v, p.getZ(i))
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(p.count * 3).fill(1), 3))
  shape.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.9 })
  const mesh = new T.InstancedMesh(shape, material, count)
  mesh.name = 'Drifting petals'
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  room.add(mesh)
  const place = new T.Object3D()
  place.rotation.order = 'YXZ'
  const tint = new T.Color()
  let painted, scene, home
  return ({ region, time, season, quiet, rain, snow, dusk }) => {
    const palette = palettes[season]?.[region]
    mesh.visible = !!palette && !rain && !snow && dusk < 0.96
    if (!mesh.visible) return
    // A room keeps its furniture when the region around it changes.
    if (home !== region) scene = petalScene(plan, (home = region))
    if (painted !== palette) {
      painted = palette
      for (let i = 0; i < count; i++) mesh.setColorAt(i, tint.set(palette[i % palette.length]))
      mesh.instanceColor.needsUpdate = true
    }
    // Reduced motion keeps the petals that have landed, and nothing in the air.
    const still = quiet ? 40 : time
    for (let i = 0; i < count; i++) {
      const q = petalPose(i, still, scene)
      place.position.set(q.x, q.y, q.z)
      place.rotation.set(q.tilt, q.turn, q.roll)
      const size = quiet && !q.resting ? 0 : q.size * (season === 'Autumn' ? 1.35 : 1)
      place.scale.setScalar(max(0.0001, size))
      place.updateMatrix()
      mesh.setMatrixAt(i, place.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}
