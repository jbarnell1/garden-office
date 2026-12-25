import * as THREE from './three.js'
import { fabric, threads, wardrobeKinds } from './fabric.js'

const TAU = Math.PI * 2
const { sin, cos, max, min } = Math
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const cloth = fabric(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }))

// Each moving part shares one indexed, vertex-colored mesh, including its trim.
export class Tailor {
  /** @param {{ miniature?: boolean }} [fabric] @param {{ hair?: boolean, glossy?: boolean }} [cut] hair is rounder, and darker where locks meet. Glossy pieces are eyes. */
  constructor(fabric, { hair = false, glossy = false } = {}) {
    this.small = fabric?.miniature
    this.hair = hair && !this.small
    this.kinds = fabric && !this.small ? wardrobeKinds(fabric) : new Map()
    this.plain = glossy ? 7 : 0
  }
  xyz = []
  colors = []
  yarn = []
  indices = []
  thread = []
  seams = []

  surface(n, m, color, sample, closed = true, keepRows = false) {
    // Preserve every tailoring seam and joint loop in the distant cast,
    // while sampling smooth surfaces at the scale of a gallery window.
    if (this.small) {
      n = max(4, Math.ceil(n * 0.38))
      if (!keepRows) m = Math.ceil(m * 0.42)
    }
    const offset = this.xyz.length / 3
    // The first column is repeated at the end, so a pattern can run all the way
    // round. A figure in a window shows no pattern, and simply joins up.
    const joined = closed && this.small
    const cols = joined ? n : n + 1
    // Record only the garment panels. Preserve the original woven shading
    // when changing colours, including on skinned sleeves and cuffs.
    const c = new THREE.Color(color.base ?? color)
    const tip = color.tip === undefined ? undefined : new THREE.Color(color.tip)
    const mixed = new THREE.Color()
    const panel = color.yarn && { offset, key: color.yarn, shade: [] }
    if (panel) this.yarn.push(panel)
    for (let j = 0; j <= m; ++j) {
      for (let i = 0; i < cols; ++i) {
        const [x, y, z, shade = 1, toTip = 0] = sample(i / n, j / m)
        this.xyz.push(x, y, z)
        const dye = tip && toTip ? mixed.lerpColors(c, tip, toTip) : c
        this.colors.push(dye.r * shade, dye.g * shade, dye.b * shade)
        if (panel) panel.shade.push(shade)
        if (i === n || j === m) continue
        const a = offset + j * cols + i
        const b = joined ? offset + j * cols + ((i + 1) % cols) : a + 1
        this.indices.push(a, b, a + cols, b, b + cols, a + cols)
      }
    }
    if (this.small) return
    if (closed) this.seams.push([offset, n, m])
    this.weave(offset, n, m, this.kinds.get(color.base && !color.yarn ? color.base : color) ?? this.plain)
  }

  /** Run the threads round and along the panel that was just made. */
  weave(offset, n, m, kind) {
    const cols = n + 1
    const between = (a, b) => Math.hypot(this.xyz[3 * a] - this.xyz[3 * b], this.xyz[3 * a + 1] - this.xyz[3 * b + 1], this.xyz[3 * a + 2] - this.xyz[3 * b + 2])
    let around = 0
    for (let j = 0; j <= m; j++) {
      let ring = 0
      for (let i = 0; i < n; i++) ring += between(offset + j * cols + i, offset + j * cols + i + 1)
      around = max(around, ring)
    }
    let along = 0
    for (let j = 0; j <= m; j++) {
      if (j) along += max(between(offset + j * cols, offset + (j - 1) * cols), between(offset + j * cols + (n >> 1), offset + (j - 1) * cols + (n >> 1)))
      const [across, up] = threads(kind, around, along)
      for (let i = 0; i <= n; i++) this.thread.push((i / n) * across, up, kind)
    }
  }

  // Loft a pattern through sections [height, half-width, half-depth, front offset].
  pattern(rows, color, adjust, n = 36) {
    this.surface(
      n,
      rows.length - 1,
      color,
      (u, t) => {
        const [y, w, d = w, z = 0] = rows[Math.round(t * (rows.length - 1))]
        const a = u * TAU
        const p = [sin(a) * w, y, cos(a) * d + z]
        return adjust ? adjust(...p, a, t) : p
      },
      true,
      true,
    )
  }

  round(x, y, z, w, h, d, color, n = 12, tilt = 0) {
    if (this.hair) n = max(n, 10)
    this.surface(n, Math.ceil(n * 0.65), color, (u, t) => {
      const a = TAU * u,
        b = Math.PI * (t - 0.5)
      const i = sin(a) * cos(b) * w,
        j = sin(b) * h
      const to = [cos(tilt) * i - sin(tilt) * j, sin(tilt) * i + cos(tilt) * j, d * cos(a) * cos(b)]
      return [x + to[0], y + to[1], z + to[2], this.hair ? this.lit(x, y, z, ...to) : 1]
    })
  }

  cord(points, radius, color, sides = 6, steps = points.length * 2) {
    if (this.small) steps = max(3, Math.ceil(steps * 0.44))
    if (this.hair) {
      sides = max(sides, 8)
      steps = Math.ceil(steps * 1.35)
    }
    const curve = new THREE.CatmullRomCurve3(points.map((p) => v(...p)))
    const path = curve.getSpacedPoints(steps)
    const { normals, binormals } = curve.computeFrenetFrames(steps, false)
    this.surface(
      sides,
      steps,
      color,
      (u, t) => {
        const i = Math.round(t * steps),
          a = u * TAU
        const r = typeof radius === 'function' ? radius(t) : radius
        const at = path[i]
        const side = v().addScaledVector(normals[i], cos(a) * r).addScaledVector(binormals[i], sin(a) * r)
        // Each lock is a little darker at the root than where it catches light.
        const shade = this.hair ? this.lit(at.x, at.y, at.z, side.x, side.y, side.z) * (0.9 + 0.14 * sin(Math.PI * min(1, t * 1.25))) : 1
        return [at.x + side.x, at.y + side.y, at.z + side.z, shade]
      },
      true,
      true,
    )
  }

  /** The side of a lock that faces the head sits in the shade of the ones around it. */
  lit(x, y, z, dx, dy, dz) {
    const out = (x * dx + (y - 0.02) * dy + z * dz) / (Math.hypot(x, y - 0.02, z) * Math.hypot(dx, dy, dz) || 1)
    return 0.8 + 0.25 * out
  }

  geometry() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    if (!this.small) geo.setAttribute('thread', new THREE.Float32BufferAttribute(this.thread, 3))
    if (this.yarn.length) geo.userData.yarn = this.yarn
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    // Both edges of a closed panel share one normal, so the join never shows.
    const normal = geo.attributes.normal
    for (const [offset, n, m] of this.seams)
      for (let a = offset; a <= offset + m * (n + 1); a += n + 1) {
        const both = [0, 1, 2].map((k) => normal.getComponent(a, k) + normal.getComponent(a + n, k))
        const size = Math.hypot(...both) || 1
        for (const i of [a, a + n]) normal.setXYZ(i, both[0] / size, both[1] / size, both[2] / size)
      }
    return geo
  }

  attach(parent, name) {
    return add(parent, new THREE.Mesh(this.geometry(), cloth), name)
  }
}

export function add(parent, obj, name) {
  obj.name = name
  obj.castShadow = obj.receiveShadow = true
  parent.add(obj)
  return obj
}
