import * as T from './three.js'
import { mergeGeometries, RoundedBoxGeometry } from './merge.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
const C = (n) => new T.Color(n)
function noise(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}

// Combine small surfaces before upload. All colors here are linear vertex data.
function batch(root, exterior = false) {
  const buckets = [[], []]
  function geo(g, color, leaves = false) {
    const rgb = C(color)
    const data = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    g.deleteAttribute('uv')
    buckets[leaves ? 1 : 0].push(g.index ? g.toNonIndexed() : g)
  }
  function stick(a, b, r, R, color) {
    const d = b.clone().sub(a)
    const g = new T.CylinderGeometry(R, r, d.length(), 7, 1, true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
    geo(g.translate(...a.clone().lerp(b, 0.5).toArray()), color)
  }
  function box(x, y, z, w, h, d, color, r = 0.012) {
    geo((r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)).translate(x, y, z), color)
  }
  function pot(x, y, z, r, h, color) {
    const p = [
      [0, 0],
      [0.65, 0],
      [0.73, 0.08],
      [0.91, 0.56],
      [0.94, 0.87],
      [1, 0.89],
      [1, 0.98],
      [0.96, 1],
      [0.85, 1],
      [0.85, 0.9],
      [0, 0.9],
    ]
    geo(
      new T.LatheGeometry(
        p.map(([u, v]) => new T.Vector2(u * r, v * h)),
        24,
      ).translate(x, y, z),
      color,
    )
    geo(new T.CylinderGeometry(0.855 * r, 0.85 * r, 0.012, 22).translate(x, y + h * 0.945, z), 0x68513f)
  }
  const coords = [],
    colors = []
  function blade(o, angle, length, lift, width, curl, color) {
    const front = V(Math.cos(angle), 0, Math.sin(angle)),
      side = V(-front.z, 0, front.x)
    const tip = o
      .clone()
      .addScaledVector(front, length)
      .add(V(0, lift, 0))
    const mid = o
      .clone()
      .lerp(tip, 0.48)
      .add(V(0, curl, 0))
    const col = C(color)
    function tri(a, b, c, brightness) {
      for (const p of [a, b, c]) {
        coords.push(p.x, p.y, p.z)
        colors.push(col.r * brightness, col.g * brightness, col.b * brightness)
      }
    }
    const n = exterior ? 2 : 6
    let center = o,
      left = o,
      right = o
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        w = width * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.77)
      const point = o.clone().lerp(tip, t)
      point.y += curl * 4 * t * (1 - t)
      const L = point.clone().addScaledVector(side, w),
        R = point.clone().addScaledVector(side, -w)
      point.y += w * 0.27
      if (i > 1) {
        tri(left, center, L, 0.61 + t * 0.38)
        tri(center, right, R, 0.68 + t * 0.39)
      }
      if (i < n) {
        tri(center, point, L, 0.6 + t * 0.46)
        tri(R, point, center, 0.65 + t * 0.5)
      }
      left = L
      right = R
      center = point
    }
  }
  function finish() {
    if (coords.length) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      g.computeVertexNormals()
      buckets[1].push(g)
    }
    buckets.forEach((parts, i) => {
      if (!parts.length) return
      const mat = exterior
        ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
        : new T.MeshStandardMaterial({
            vertexColors: true,
            side: i ? T.DoubleSide : T.FrontSide,
            roughness: 0.83,
          })
      const obj = new T.Mesh(mergeGeometries(parts), mat)
      obj.receiveShadow = obj.castShadow = !exterior
      root.add(obj)
    })
  }
  return { geo, stick, blade, pot, box, finish }
}

export function growInside(plan) {
  const root = new T.Group()
  const w = plan.width / 2,
    d = plan.depth / 2
  const { blade, geo, stick, box, pot, finish } = batch(root)
  const rnd = noise(674)
  const greens = [0x789b4f, 0x5a783d, 0x759450, 0x92b658, 0x44795a, 0xa6be63]
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
  function plant(x, y, z, size) {
    for (let i = 0; i < 23; i++) {
      const a = i * 2.4
      const t = i / 23
      blade(
        V(x, y, z),
        a,
        size * (0.24 + 0.76 * t),
        size * (1.6 - 1.52 * t) * (0.78 + 0.38 * rnd()),
        size * (0.12 + 0.14 * rnd()),
        size * 0.24,
        pick(greens),
      )
    }
  }
  function palm(x, z, s) {
    pot(x, 0, z, 0.285 * s, 0.45 * s, 0xf3dbb9)
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        l = (0.12 + rnd() * 0.34) * s
      const o = V(x, 0.38 * s, z),
        p = o.clone().add(V(Math.sin(a) * l * 0.6, s * (0.32 + rnd() * 0.73), Math.cos(a) * l * 0.6))
      stick(o, p, 0.013, 0.007, 0x557238)
      blade(p, Math.PI / 2 - a, l, 0.37 * s, s * (0.09 + rnd() * 0.06), s * 0.16, pick(greens))
    }
    plant(x, 0.4 * s, z, 0.26 * s)
  }
  palm(-w + 0.72, d - 0.66, 1.15)
  palm(w - 0.6, -d + 0.63, 0.91)
  if (plan.garden) {
    const [x, z] = plan.bed
    geo(new T.CylinderGeometry(0.73, 0.7, 0.32, 54).translate(x, 0.16, z), 0xe3bc9a)
    geo(new T.CylinderGeometry(0.75, 0.75, 0.06, 54).translate(x, 0.328, z), 0xfce3c7)
    geo(new T.CylinderGeometry(0.678, 0.678, 0.036, 54).translate(x, 0.35, z), 0x675c39)
    const a = V(x, 0.34, z),
      b = V(x - 0.105, 0.92, z + 0.06),
      c = V(x + 0.07, 1.43, z - 0.02)
    stick(a, b, 0.1, 0.07, 0x836344)
    stick(b, c, 0.075, 0.05, 0x806243)
    for (let i = 0; i < 9; i++) {
      const az = i * 2.4,
        L = 0.31 + 0.33 * rnd()
      const start = i < 4 ? b : c
      const p = V(x + Math.cos(az) * L, 1.44 + i * 0.095, z + Math.sin(az) * L)
      const m = start.clone().lerp(p, 0.52)
      m.y += 0.14
      stick(start, m, 0.036, 0.023, 0x886849)
      stick(m, p, 0.024, 0.014, 0x886849)
      for (let j = 0; j < 6; j++) {
        const v = p.clone().add(V((rnd() - 0.5) * 0.67, 0.29 * rnd(), (rnd() - 0.5) * 0.67))
        stick(p, v, 0.012, 0.0038, 0x7c6d40)
        for (let k = 0; k < 19; k++) {
          const f = v.clone().lerp(p, rnd() * 0.8)
          f.y += rnd() * 0.18
          blade(
            f,
            rnd() * 6.28,
            0.08 + rnd() * 0.126,
            rnd() * 0.16 - 0.042,
            0.032 + rnd() * 0.026,
            0.04,
            pick(greens),
          )
        }
      }
    }
    for (let i = 0; i < 17; i++) {
      const az = i * 2.4,
        r = 0.49 * Math.sqrt((i + 1) / 17)
      plant(x + Math.cos(az) * r, 0.36, z + Math.sin(az) * r, 0.13 + 0.109 * rnd())
    }
  }
  box(0.24, 0.132, d - 0.29, 1.92, 0.265, 0.55, 0xf1dac2, 0.04)
  box(0.24, 0.266, d - 0.29, 1.78, 0.016, 0.45, 0x706548)
  for (let i = 0; i < 12; i++) {
    const x = 0.24 + 0.149 * (i - 5.5),
      z = d - 0.29 + (rnd() - 0.5) * 0.19
    plant(x, 0.27, z, rnd() * 0.115 + 0.145)
    for (let k = 0; k < 3; k++) {
      const o = V(x + 0.08 - rnd() * 0.16, 0.28, z + 0.1 - 0.2 * rnd()),
        t = o.clone()
      t.y = 0.51 + 0.2 * rnd()
      stick(o, t, 0.005, 0.003, 0x798452)
      geo(
        new T.IcosahedronGeometry(0.032, 1).scale(0.8, 2, 0.81).translate(...t.toArray()),
        pick([0xe4d1ee, 0xc1acdd, 0xe2a4a6, 0xffeddf]),
      )
    }
  }
  // Vines drape from the lintels, with stems attached to every leaf.
  for (const [x, z] of [
    [-w + 0.18, -d + 2.3],
    [-w + 0.14, d - 0.58],
    [w - 1.35, -d + 0.15],
    [-1.68, -d + 0.16],
  ]) {
    for (let i = 0; i < 6; i++) {
      let o = V(x + i * 0.047, 3.06, z + 0.02 * i)
      const count = 4 + Math.floor(rnd() * 10)
      for (let k = 0; k < count; k++) {
        const p = o.clone().add(V((rnd() - 0.5) * 0.058, -0.067, 0.028 - rnd() * 0.045))
        stick(o, p, 0.006, 0.006, 0x6a8532)
        blade(p, k * 2.4, 0.115, -0.076, 0.05, 0.029, pick(greens))
        o = p
      }
    }
  }
  finish()
  return root
}

// A stencil portal clips the distant grounds to the two window openings.
export function outdoors(plan, season) {
  const scene = new T.Scene(),
    root = new T.Group()
  const w = plan.width / 2,
    d = plan.depth / 2
  const mask = new T.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    depthTest: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: T.AlwaysStencilFunc,
    stencilZPass: T.ReplaceStencilOp,
  })
  function windowPane(x, z, width, theta) {
    const plane = new T.Mesh(new T.PlaneGeometry(width, 3.02), mask)
    plane.position.set(x, 1.56, z)
    plane.rotation.y = theta
    plane.renderOrder = -10
    scene.add(plane)
  }
  windowPane(0, -d, 2 * w, 0)
  windowPane(-w, 0, 2 * d, Math.PI / 2)
  const rnd = noise(127)
  const cold = season === 'Winter'
  const { geo, stick, blade, finish } = batch(root, true)
  const backdrop = new T.Mesh(
    new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: cold ? 0xc9d6e8 : 0xd9e9cc }),
  )
  backdrop.position.y = -1
  root.add(backdrop)
  const leaves = {
    Spring: [0xe6a8c3, 0xffdfdb, 0xfff4e6, 0xbbcd76],
    Summer: [0x90b75a, 0x5b8c49, 0xb6c879, 0x629953],
    Autumn: [0xe18849, 0xffc960, 0xb74926, 0xe58032],
    Winter: [0xf3faff],
  }
  const palette = leaves[season] || leaves.Summer
  function branch(base, end, rad, n) {
    const bark = cold ? 0x8c8186 : 0x826d54
    stick(base, end, rad, rad * 0.56, bark)
    if (cold && n > 0 && rad < 0.07)
      stick(
        base.clone().add(V(0, rad * 0.76, 0)),
        end.clone().add(V(0, rad * 0.66, 0)),
        rad * 0.54,
        rad * 0.3,
        0xffffff,
      )
    if (n > 0) {
      const count = n > 2 ? 5 : 3
      for (let k = 0; k < count; k++) {
        const a = k * 2.4 + rnd() * 2.3
        const L = (0.12 + 0.32 * rnd()) * n
        const point = end.clone().add(V(Math.cos(a) * L, (rnd() * 0.34 + 0.06) * n, Math.sin(a) * L))
        branch(end, point, rad * (cold ? 0.46 : 0.51), n - 1)
      }
    } else if (!cold) {
      for (let i = 0; i < 13; i++) {
        const p = end.clone().add(V((rnd() - 0.5) * 0.48, rnd() * 0.16, (rnd() - 0.5) * 0.48))
        blade(
          p,
          rnd() * 6.28,
          0.16 + rnd() * 0.2,
          rnd() * 0.15 - 0.055,
          0.095,
          0.05,
          palette[Math.floor(rnd() * palette.length)],
        )
      }
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = i < 8 ? w - i * 1.85 - rnd() : -w - 0.75 - rnd() * 1.6
    const z = i < 8 ? -d - 0.9 - rnd() * 1.7 : d - i * 1.76 + 13 - rnd()
    branch(V(x, -1, z), V(x - 0.19, rnd() * 1.55 - 0.12, z + 0.05), cold ? 0.088 : 0.13, 3)
    if (cold)
      for (let j = 0; j < 6; j++) {
        geo(
          new T.IcosahedronGeometry(0.85, 1)
            .scale(1.4, 0.47, 1)
            .translate(x + (rnd() - 0.5) * 2, -0.87, z + rnd()),
          0xffffff,
        )
      }
  }
  // A second ridge is visible between bare branches in winter.
  if (cold) {
    const pine = (x, z, h) => {
      const layer = (y, r, height, tint) => {
        const g = new T.ConeGeometry(r, height, 11)
        const pos = g.getAttribute('position')
        for (let k = 0; k < pos.count; k++) {
          if (pos.getY(k) < 0) pos.setY(k, pos.getY(k) + 0.09 * Math.cos(pos.getX(k) * 7))
        }
        geo(g.translate(x, y, z), tint)
      }
      stick(V(x, -1, z), V(x, h * 0.46, z), 0.065, 0.04, 0x8e7471)
      for (let j = 0; j < 5; j++) {
        const r = h * (0.24 - 0.029 * j),
          y = -1 + h * (0.31 + 0.133 * j)
        layer(y, r, h * 0.39, 0x5e8086)
        layer(y + h * 0.045, r * 0.92, h * 0.395, j % 2 ? 0xe0edfb : 0xfffaff)
      }
      geo(new T.IcosahedronGeometry(1, 1).scale(1.28, 0.25, 0.97).translate(x, -0.88, z), 0xffffff)
    }
    for (let i = 0; i < 19; i++) pine(w + 1 - i * 0.93, -d - 3.1 - rnd() * 2.2, 1.65 + rnd() * 2.9)
    for (let i = 0; i < 10; i++) pine(-w - 3.7 - rnd() * 1.7, d - i * 1.05, 1.6 + rnd() * 2.5)
    for (let i = 0; i < 54; i++) {
      const x = w - rnd() * plan.width - 1,
        z = -d - 0.42 - rnd() * 0.69
      const r = 0.17 + rnd() * 0.3
      geo(new T.IcosahedronGeometry(r, 1).scale(1, 0.74, 1).translate(x, -0.31, z), 0x73919c)
      geo(new T.IcosahedronGeometry(r * 0.98, 1).scale(1, 0.68, 1).translate(x, -0.23, z), 0xfdfaff)
    }
  }
  finish()
  const array = []
  for (let i = 0; i < 1050; i++) array.push((rnd() - 0.5) * 23, rnd() * 7 - 2, (rnd() - 0.5) * 23)
  const flakes = new T.BufferGeometry()
  flakes.setAttribute('position', new T.Float32BufferAttribute(array, 3))
  const particles = new T.Points(
    flakes,
    new T.PointsMaterial({
      color: cold ? 0xffffff : palette[1],
      size: cold ? 3.1 : 3,
      transparent: true,
      opacity: 0.88,
    }),
  )
  root.add(particles)
  const ambient = []
  root.traverse((obj) => {
    if (!obj.material) return
    Object.assign(obj.material, {
      stencilWrite: true,
      stencilFunc: T.EqualStencilFunc,
      stencilRef: 1,
      stencilWriteMask: 0,
    })
    ambient.push([obj.material, obj.material.color.clone()])
  })
  scene.add(root)
  scene.fog = new T.Fog(0xf5f5ff, 23.5, 37.5)
  let last = -1
  return {
    scene,
    update(time, dusk, weather) {
      if (last !== dusk) {
        const hue = C(0xffffff).lerp(C(0x726a98), dusk)
        for (const [mat, base] of ambient) mat.color.copy(base).multiply(hue)
        scene.fog.color.copy(C(cold ? 0xe4f2ff : 0xfff5d3)).lerp(C(0x8477a1), dusk)
        last = dusk
      }
      particles.visible = weather && season !== 'Summer'
      if (particles.visible) {
        const p = flakes.attributes.position
        for (let i = 0; i < p.count; i++) {
          const y = ((((i * 2933.216 - time * 0.52) % 7) + 7) % 7) - 1.5
          p.setY(i, y)
        }
        particles.position.x = Math.sin(time * 0.68) * 0.25
        p.needsUpdate = true
      }
    },
  }
}
