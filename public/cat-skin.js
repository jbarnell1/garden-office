import * as T from './three.js'
import { tabbyCoat, tabbyColors } from './marmalade.js'
import { limbs } from './cat-trip.js'
import { smooth } from './blocking.js'

const { PI, sin, cos, abs } = Math
const v = (...args) => new T.Vector3(...args)
const fur = Object.fromEntries(Object.entries(tabbyColors).map(([k, color]) => [k, new T.Color(color)]))

// Continuous skin, one draw. Each station is a bone in model coordinates.
// The section's local XY plane follows the tangent of the bone chain. The
// two neighbouring stations share the skin in between, even on tight bends.
export function catSkin(body) {
  const bones = [],
    xyz = [],
    rgb = [],
    normals = [],
    triangles = [],
    indices = [],
    weights = []
  function chain(name, count) {
    const start = bones.length
    const links = Array.from({ length: count }, (_, i) => {
      const bone = new T.Bone()
      bone.name = name + ' ' + i
      bones.push(bone)
      return bone
    })
    const bind = (u) => {
      const n = Math.max(0, Math.min(1, u)) * (count - 1)
      const i = Math.min(count - 2, Math.floor(n))
      indices.push(start + i, start + i + 1, 0, 0)
      weights.push(1 - (n - i), n - i, 0, 0)
    }
    return { links, bind }
  }
  // The sleeping coat supplies the actual folded belly, bib and stripes.
  // Turn its long axis towards +Z and weight it along the lumbar spine.
  const spine = chain('Back', 9)
  const { position, normal, color } = body.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    xyz.push(position.getZ(i), position.getY(i) - 0.094, 0)
    normals.push(normal.getZ(i), normal.getY(i), -normal.getX(i))
    rgb.push(color.getX(i), color.getY(i), color.getZ(i))
    spine.bind(0.5 - position.getX(i) / 0.456)
  }
  for (const i of body.geometry.index.array) triangles.push(i)
  function loft(name, count, sides, profile) {
    const { links, bind } = chain(name, count)
    const length = (count - 1) * 3
    const c = new T.Color()
    for (let i = 0; i <= length; i++) {
      const u = i / length
      for (let j = 0; j < sides; j++) {
        const a = (2 * PI * j) / sides
        const x = cos(a),
          y = sin(a)
        const [w, h] = profile(u, x, y, c)
        const k = xyz.length / 3
        xyz.push(x * w, y * h, 0)
        c.toArray(rgb, rgb.length)
        const cap = 2 * (smooth(u, 0.92, 1) - smooth(1 - u, 0.94, 1))
        v(x, y, cap).normalize().toArray(normals, normals.length)
        bind(u)
        if (i === length) continue
        const next = j === sides - 1 ? k - j : k + 1
        triangles.push(k, next, k + sides, next, next + sides, k + sides)
      }
    }
    return links
  }
  const neck = loft('Ruff', 4, 20, (u, x, y, c) => {
    c.copy(fur.honey).lerp(fur.cream, smooth(-y, 0.12, 0.7))
    const width = 0.094 - 0.022 * u
    return [width, width]
  })
  const tail = loft('Tail', 17, 14, (u, x, y, c) => {
    c.copy(fur.marmalade)
      .lerp(fur.stripe, smooth(cos(u * PI * 10), 0.07, 0.74))
      .lerp(fur.cream, smooth(u, 0.77, 0.81))
    const r = (0.041 - 0.01 * u) * Math.sqrt(1 - Math.max(0, (u - 0.92) / 0.08) ** 2)
    return [r, r]
  })
  const paws = limbs.map(({ front, side }) => {
    const leg = loft((front ? 'Fore' : 'Hind') + (side < 0 ? ' L' : ' R'), 11, 24, (u, x, y, c) => {
      const upper = 1 - smooth(u, 0.14, front ? 0.52 : 0.6)
      const toe = smooth(u, 0.68, 0.86)
      const taper = Math.sqrt(smooth(u, 0, 0.12) * (1 - Math.max(0, (u - 0.87) / 0.13) ** 2))
      const w = (0.026 + upper * (front ? 0.028 : 0.035) + 0.012 * toe) * taper
      const seam = toe * (1 - smooth(abs(abs(x) - 0.35), 0.01, 0.17))
      const h =
        (0.025 + upper * (front ? 0.03 : 0.045) + 0.005 * sin(PI * u) ** 2 + 0.006 * toe) *
        (1 - 0.14 * seam) *
        taper
      c.copy(fur.honey)
        .lerp(fur.marmalade, upper * 0.63)
        .lerp(fur.stripe, 0.38 * smooth(abs(x), 0.32, 0.8) * smooth(cos(u * PI * 12 + y * 0.52), 0.06, 0.96))
        .lerp(fur.cream, smooth(u, 0.53, 0.64))
        .lerp(fur.stripe, 0.29 * seam)
      return [w, h]
    })
    return { leg, side, front }
  })
  const g = new T.BufferGeometry()
  g.setIndex(triangles)
  for (const [name, array] of [
    ['position', xyz],
    ['normal', normals],
    ['color', rgb],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(array, 3))
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  // Unfold the belly in bone space without stretching the legs or
  // changing meshes. Only the torso needs a second cross section.
  const standing = tabbyCoat(true).attributes
  g.morphTargetsRelative = true
  for (const name of ['position', 'normal', 'color']) {
    const delta = new T.BufferAttribute(new Float32Array(xyz.length), 3)
    const a = g.attributes[name]
    const b = standing[name]
    for (let i = 0; i < position.count; i++) {
      const x = name === 'color' ? b.getX(i) : b.getZ(i)
      const y = b.getY(i) - (name === 'position' ? 0.094 : 0)
      const z = name === 'color' ? b.getZ(i) : name === 'normal' ? -b.getX(i) : 0
      delta.setXYZ(i, x - a.getX(i), y - a.getY(i), z - a.getZ(i))
    }
    g.morphAttributes[name] = [delta]
  }
  const mesh = new T.SkinnedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }))
  mesh.name = 'Marmalade · coat'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.add(...bones)
  mesh.bind(new T.Skeleton(bones))
  // The local reach includes her extended tail. Raycasting must not reuse
  // a tiny bounding sphere cached while she was asleep.
  mesh.boundingSphere = new T.Sphere(v(0, 0.28, 0), 0.93)
  return { mesh, spine: spine.links, neck, tail, paws }
}

// Keep a section upright as its tangent follows the back, neck or a
// digitigrade leg. Use the local left/right axis to prevent twist at a bend.
const axis = v(),
  across = v(),
  normal = v(),
  basis = new T.Matrix4()
export function orient(links, yaw = 0) {
  for (let i = 0; i < links.length; i++) {
    const link = links[i]
    axis.subVectors((links[i + 1] ?? link).position, (links[i - 1] ?? link).position).normalize()
    across.set(cos(yaw), 0, -sin(yaw))
    normal.crossVectors(axis, across)
    if (normal.lengthSq() < 1e-6) normal.set(0, 1, 0)
    normal.normalize()
    across.crossVectors(normal, axis).normalize()
    link.quaternion.setFromRotationMatrix(basis.makeBasis(across, normal, axis))
  }
}
