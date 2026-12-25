import { leafBrush } from './leaf-shape.js'
import { crown, drift as snowcap, dyed } from './greenery.js'
import { winterGarden } from './climate.js'
import { cornerPots } from './architecture.js'
import { rainfall, snowfall } from './snow.js'
import { world } from './world.js'
import { martins } from './martins.js'
import { floorRise, raiseHeadland } from './hillside.js'
import { riser } from './levels.js'
import { panorama } from './vista.js'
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
    g.setAttribute('color', new T.BufferAttribute(dyed(g, color), 3))
    g.deleteAttribute('uv')
    buckets[leaves ? 1 : 0].push(g.index ? g.toNonIndexed() : g)
  }
  // Sweep a tapered profile along each limb. Every fork begins on the parent
  // curve, slightly inside the bark, with its tangent inherited from the trunk.
  function bough(points, base, tip, tone, segments = 12) {
    const curve = new T.CatmullRomCurve3(points)
    const sides = base > 0.035 ? 12 : 7
    const g = new T.TubeGeometry(curve, segments, 1, sides, false)
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal')
    const axis = V(),
      v = V()
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      curve.getPointAt(t, axis)
      const radius = tip + (base - tip) * Math.pow(1 - t, 1.24)
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j
        v.fromBufferAttribute(normal, k).multiplyScalar(radius).add(axis)
        pos.setXYZ(k, v.x, v.y, v.z)
      }
    }
    geo(g, tone)
    return curve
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
  const coords = [],
    colors = []
  const blade = leafBrush(coords, colors, exterior ? 4 : 8)
  function finish() {
    if (coords.length) {
      buckets[1].push(blade.geometry())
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
  return { geo, bough, stick, blade, box, finish }
}

export function growInside(plan) {
  const root = new T.Group()
  const w = plan.width / 2,
    d = plan.depth / 2
  const { blade, geo, bough, stick, box, finish } = batch(root)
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
  function palm(x, z, s, y) {
    // Architectural pots can change glaze without regenerating the foliage.
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        l = (0.12 + rnd() * 0.34) * s
      const o = V(x, y + 0.38 * s, z),
        p = o.clone().add(V(Math.sin(a) * l * 0.6, s * (0.32 + rnd() * 0.73), Math.cos(a) * l * 0.6))
      const heading = Math.PI / 2 - a
      stick(o, p, 0.013, 0.008, 0x557238)
      // The stalk carries on under the leaf as its rib.
      const rib = p.clone().add(V(Math.cos(heading) * l * 0.4, s * (0.37 * 0.4 + 0.1 * 0.96) - 0.004, Math.sin(heading) * l * 0.4))
      const start = p.clone().lerp(o, 0.02)
      stick(start, p.clone().lerp(rib, 0.5).add(V(0, s * 0.012, 0)), 0.008, 0.005, 0x5f7d3d)
      stick(p.clone().lerp(rib, 0.48).add(V(0, s * 0.011, 0)), rib, 0.005, 0.002, 0x678646)
      blade(p, heading, l, 0.37 * s, s * (0.09 + rnd() * 0.06), s * 0.1, pick(greens))
    }
    plant(x, y + 0.4 * s, z, 0.26 * s)
  }
  for (const point of cornerPots(plan.width, plan.depth, plan.frontage)) palm(...point)
  if (plan.garden && !plan.floor && !plan.headquarters) {
    const [x, z] = plan.bed
    geo(new T.CylinderGeometry(0.73, 0.7, 0.32, 54).translate(x, 0.16, z), 0xe3bc9a)
    geo(new T.CylinderGeometry(0.75, 0.75, 0.06, 54).translate(x, 0.328, z), 0xfce3c7)
    geo(new T.CylinderGeometry(0.678, 0.678, 0.036, 54).translate(x, 0.35, z), 0x675c39)
    const a = V(x, 0.34, z),
      b = V(x - 0.105, 0.92, z + 0.06),
      c = V(x + 0.07, 1.43, z - 0.02)
    const canopy = new T.Group()
    canopy.name = 'Citrus canopy'
    root.add(canopy)
    const tree = batch(canopy)
    const trunk = tree.bough(
      [a, b, c, V(x + 0.035, 1.84, z + 0.021), V(x - 0.024, 2.23, z)],
      0.112,
      0.012,
      0x87634a,
      28,
    )
    // Fluted planter, a ring of brass, and moss around the exposed roots.
    for (let j = 0; j < 96; j++) {
      const u = (j * Math.PI) / 48
      const dx = Math.cos(u),
        dz = Math.sin(u)
      stick(
        V(x + 0.698 * dx, 0.025, z + 0.698 * dz),
        V(x + 0.728 * dx, 0.305, z + 0.728 * dz),
        0.018,
        0.018,
        0xe6bf9f,
      )
    }
    geo(new T.TorusGeometry(0.735, 0.009, 8, 96).rotateX(Math.PI / 2).translate(x, 0.293, z), 0xb68b50)
    for (let j = 0; j < 8; j++) {
      const u = (j * Math.PI) / 4
      bough(
        [
          V(x - 0.02, 0.57, z),
          V(x + Math.cos(u) * 0.115, 0.397, z + Math.sin(u) * 0.115),
          V(x + Math.cos(u) * 0.38, 0.356, z + Math.sin(u) * 0.38),
        ],
        0.042,
        0.003,
        0x87634a,
        7,
      )
    }
    const accents = noise(419)
    for (let j = 0; j < 85; j++) {
      const u = j * 2.4,
        r = 0.54 * Math.sqrt(accents()),
        s = 0.068 + accents() * 0.064
      geo(
        new T.SphereGeometry(s, 9, 6)
          .scale(1.04, 0.41, 1)
          .translate(x + r * Math.cos(u), 0.369, z + r * Math.sin(u)),
        [0x96a052, 0x858c48, 0xbaa87c, 0x747a34][j % 4],
      )
    }
    for (let i = 0; i < 11; i++) {
      const az = i * 2.4,
        L = (0.4 + 0.29 * rnd()) * (1 - 0.37 * (i / 11) ** 3)
      const start = trunk.getPointAt(0.24 + i * 0.062)
      const p = V(x + Math.cos(az) * L, 1.42 + i * 0.086, z + Math.sin(az) * L)
      const side = V(-Math.sin(az), 0, Math.cos(az))
      const limb = tree.bough(
        [
          start,
          start
            .clone()
            .lerp(p, 0.22)
            .add(V(0, 0.1, 0)),
          start.clone().lerp(p, 0.67).addScaledVector(side, 0.07),
          p,
        ],
        0.043 - i * 0.0018,
        0.003,
        0x896348,
      )
      for (let j = 0; j < 6; j++) {
        const base = limb.getPointAt(0.39 + j * 0.11)
        const v = p.clone().add(V((rnd() - 0.5) * 0.63, 0.105 + 0.18 * rnd(), (rnd() - 0.5) * 0.61))
        const twig = tree.bough(
          [base, base.clone().lerp(v, 0.58).addScaledVector(side, 0.035), v],
          0.013,
          0.0015,
          0x826b3b,
          6,
        )
        if ((i + j) % 3 === 0) {
          const f = twig.getPointAt(0.76)
          tree.stick(f, f.clone().add(V(0, -0.061, 0)), 0.003, 0.002, 0x668034)
          tree.geo(
            new T.SphereGeometry(0.048, 14, 10).scale(1, 0.94, 1).translate(f.x, f.y - 0.095, f.z),
            j % 2 ? 0xffaf39 : 0xf38a26,
          )
        }
        for (let k = 0; k < 16; k++) {
          const f = twig.getPointAt(0.18 + rnd() * 0.82)
          tree.blade(
            f,
            rnd() * 6.28,
            0.089 + rnd() * 0.115,
            rnd() * 0.11 - 0.036,
            0.028 + rnd() * 0.019,
            0.034,
            pick(greens),
          )
        }
      }
    }
    tree.finish()
    for (const part of canopy.children) {
      part.material.transparent = true
      part.material.forceSinglePass = true
      part.renderOrder = 1
    }
    for (let i = 0; i < 17; i++) {
      const az = i * 2.4,
        r = 0.49 * Math.sqrt((i + 1) / 17)
      plant(x + Math.cos(az) * r, 0.36, z + Math.sin(az) * r, 0.13 + 0.109 * rnd())
    }
  }
  const [bedX, bedZ] = plan.frontage?.bed ?? [0.24, d - 0.29]
  const bedLength = plan.frontage?.bedLength ?? 1.92,
    ground = plan.frontage ? -riser : 0
  const run = bedLength / 1.92
  box(bedX, ground + 0.132, bedZ, bedLength, 0.265, 0.55, 0xf1dac2, 0.04)
  box(bedX, ground + 0.266, bedZ, bedLength - 0.14, 0.016, 0.45, 0x706548)
  const flowers = new T.Group()
  flowers.name = 'Planter blooms'
  flowers.userData.unfelt = true
  root.add(flowers)
  const stems = batch(flowers)
  for (let i = 0; i < 12; i++) {
    const x = bedX + 0.149 * run * (i - 5.5),
      z = bedZ + (rnd() - 0.5) * 0.19
    plant(x, ground + 0.27, z, rnd() * 0.115 + 0.145)
    for (let k = 0; k < 3; k++) {
      const o = V(x + 0.08 - rnd() * 0.16, ground + 0.28, z + 0.1 - 0.2 * rnd()),
        t = o.clone()
      t.y = ground + 0.51 + 0.2 * rnd()
      stems.stick(o, t, 0.005, 0.003, 0x798452)
      stems.geo(
        new T.IcosahedronGeometry(0.032, 1).scale(0.8, 2, 0.81).translate(...t.toArray()),
        pick([0xe4d1ee, 0xc1acdd, 0xe2a4a6, 0xffeddf]),
      )
    }
  }
  stems.finish()
  // Vines drape from the lintels, with stems attached to every leaf.
  for (const [x, z] of [
    [-w + 0.18, -d + 2.3],
    [-w + 0.14, d - 0.58 - (plan.frontage?.wallCut ?? 0)],
    ...(plan.telescope ? [] : [[w - 1.35, -d + 0.15]]),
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
export function outdoors(plan, season, region) {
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
  const snow = season === 'Winter'
  const cold = snow || season === 'Dormant'
  const { geo, bough, stick, blade, finish } = batch(root, true)
  const landscape = panorama(scene, plan, season)
  const fly = martins(scene, plan)
  let hillside, coast
  const leaves = {
    Spring: [0xe6a8c3, 0xffdfdb, 0xfff4e6, 0xbbcd76],
    Summer: [0x90b75a, 0x5b8c49, 0xb6c879, 0x629953],
    Autumn: [0xe18849, 0xffc960, 0xb74926, 0xe58032],
    Winter: [0xf3faff],
    Dormant: winterGarden.shrubs,
  }
  const palette = leaves[season] || leaves.Summer
  const foliage = noise(284)
  const bark = cold ? 0x928280 : 0x8b7155
  function deciduous(x, z) {
    const h = 1.9 + 1.26 * rnd(),
      sway = (rnd() - 0.5) * 0.7
    const trunk = bough(
      [
        V(x, -1, z),
        V(x + sway * 0.26, -0.25, z + 0.11),
        V(x + sway, 0.47, z - 0.01),
        V(x + sway * 0.9, h * 0.72, z + 0.05),
        V(x + sway - 0.23, h + 0.62, z + 0.17),
      ],
      0.109,
      0.002,
      bark,
      21,
    )
    for (let i = 0; i < 10; i++) {
      const angle = i * 2.399 + rnd() * 0.54
      const radial = V(Math.cos(angle), 0, Math.sin(angle)),
        side = V(-radial.z, 0, radial.x)
      const start = trunk.getPointAt(0.28 + i * 0.061)
      const length = (0.68 + rnd() * 0.69) * (1 - 0.045 * i)
      const at = (r, y, s) =>
        start
          .clone()
          .addScaledVector(radial, r * length)
          .addScaledVector(side, s)
          .add(V(0, y, 0))
      const limb = bough(
        [start, at(0.21, 0.23, 0.04), at(0.62, 0.43, -0.052), at(0.88, 0.67, 0), at(1, 0.99, 0.025)],
        0.046 - i * 0.0028,
        0.0017,
        bark,
        12,
      )
      for (let j = 0; j < 5; j++) {
        const a = limb.getPointAt(0.29 + j * 0.135),
          dir = j % 2 ? 1 : -1
        const end = a
          .clone()
          .addScaledVector(side, dir * (0.21 + rnd() * 0.35))
          .addScaledVector(radial, 0.18)
          .add(V(0, 0.3 + rnd() * 0.47, 0))
        const twig = bough(
          [a, a.clone().lerp(end, 0.48).addScaledVector(radial, 0.095), end],
          0.012,
          0.0008,
          bark,
          5,
        )
        if (cold) {
          if (j % 2 === 0) {
            const f = twig.getPointAt(0.5)
            bough(
              [
                f,
                f
                  .clone()
                  .lerp(end, 0.38)
                  .addScaledVector(side, -0.068 * dir),
                end.clone().addScaledVector(side, -0.21 * dir),
              ],
              0.005,
              0.0006,
              bark,
              4,
            )
          }
          continue
        }
        for (let k = 0; k < 20; k++) {
          const p = twig.getPointAt(0.19 + foliage() * 0.81)
          p.add(V((foliage() - 0.5) * 0.27, foliage() * 0.12, (foliage() - 0.5) * 0.27))
          blade(
            p,
            foliage() * 6.28,
            0.126 + foliage() * 0.16,
            foliage() * 0.16 - 0.06,
            0.048 + foliage() * 0.045,
            0.057,
            palette[Math.floor(foliage() * palette.length)],
          )
        }
      }
    }
  }
  // Leave a gap in the foreground so the horizon is visible from both floors.
  for (const [x, z] of [
    [-w - 1.2, -d - 1.12],
    [w - 1.38, -d - 1.3],
    [-w - 0.76, d - 1.32],
    [-w - 0.82, -d + 1.38],
  ]) {
    deciduous(x, z)
    for (let j = 0; j < 6; j++) {
      geo(
        new T.SphereGeometry(0.76, 10, 7)
          .scale(1.42, 0.24 + rnd() * 0.28, 1)
          .translate(x + (rnd() - 0.5) * 2, -0.88, z + rnd()),
        snow ? 0xffffff : palette[j % palette.length],
      )
    }
  }
  if (snow) {
    const hedge = crown(),
      cap = snowcap()
    for (let i = 0; i < 54; i++) {
      const x = w - rnd() * plan.width - 1,
        z = -d - 0.26 - rnd() * 0.48
      const r = 0.17 + rnd() * 0.3
      geo(hedge.clone().scale(r, r * 0.8, r).rotateY(i).translate(x, -0.43, z), i % 3 ? 0x587d73 : 0x73919c)
      geo(cap.clone().scale(r * 0.94, r * 0.58, r * 0.94).rotateY(i * 2).translate(x, -0.43 + r * 0.42, z), 0xfdfaff)
    }
  }
  finish()
  const nearbyTrees = [...root.children]
  const drift = snow ? snowfall(scene, noise(182)) : cold ? null : petals(root, rnd, palette[1])
  let shower
  if (plan.floor) root.position.y = -0.74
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
  const studioFog = new T.Fog(0xf5f5ff, 23.5, 37.5)
  let last = -1
  const build = () => {
    while (!prepare());
  }
  let raising
  /** One small step towards the open landscape. True once it's all there. */
  function prepare() {
    if (!hillside) {
      raising ??= raiseHeadland(scene, plan, season, region)
      const step = raising.next()
      if (step.done) hillside = step.value
      return false
    }
    if (!coast) {
      coast = world(scene, region, season)
      return false
    }
    return true
  }
  return {
    scene,
    prepare,
    /** Where someone on foot can walk outside, once the hill has been made. */
    get ground() {
      build()
      return scene.userData.ground
    },
    update(time, dusk, weather, minutes, az, el, quiet = false, view, climate) {
      const moving = weather && !quiet
      const clock = quiet ? 0 : time
      landscape(clock, dusk, minutes, az, el, view, climate, moving)
      if (view) build()
      // Someone inside a tall building sees every storey of the drop.
      const rise = view?.rise ?? floorRise(view?.level ?? 0)
      scene.fog = studioFog
      coast?.(clock, dusk, minutes, view, climate)
      fly(
        clock,
        !!view,
        moving && !climate?.rain && !climate?.snow && dusk < 0.8,
        rise,
      )
      hillside?.(!!view, dusk, minutes, rise, climate, clock, view?.motion, view?.camera?.position, view?.notice, moving, view?.tower)
      for (const child of nearbyTrees) child.visible = !view
      if (last !== dusk) {
        const hue = C(0xffffff).lerp(C(0x726a98), dusk)
        for (const [mat, base] of ambient) mat.color.copy(base).multiply(hue)
        studioFog.color.copy(C(cold ? 0xe4f2ff : 0xfff5d3)).lerp(C(0x8477a1), dusk)
        last = dusk
      }
      const enabled = moving && season !== 'Summer' && !climate?.rain
      drift?.(clock, view, enabled && (!snow || !climate || climate.snow))
      // Studio has its own rain in the panorama. In the open landscape
      // draw the shower only in the exterior pass, behind both rooms.
      const raining = !!(moving && view && climate?.rain)
      if (raining && !shower) shower = rainfall(scene, noise(316))
      shower?.(clock, view, raining, dusk)
    },
  }
}

function petals(root, rnd, color) {
  const array = []
  for (let i = 0; i < 1050; i++) array.push((rnd() - 0.5) * 23, rnd() * 7 - 2, (rnd() - 0.5) * 23)
  const flakes = new T.BufferGeometry()
  flakes.setAttribute('position', new T.Float32BufferAttribute(array, 3))
  const particles = new T.Points(
    flakes,
    new T.PointsMaterial({
      color,
      size: 3,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.88,
    }),
  )
  // A petal is a share of the picture. On a phone it is smaller too.
  let fit = 1
  const canvas = new T.Vector2()
  particles.onBeforeRender = (renderer) => {
    fit = T.MathUtils.clamp(renderer.getSize(canvas).y / 720, 0.42, 1)
  }
  root.add(particles)
  return (time, view, enabled) => {
    particles.visible = enabled
    particles.material.stencilWrite = !view
    particles.material.opacity = view ? 0.52 : 0.88
    particles.material.size = (view ? 2.35 : 3) * fit
    if (!enabled) return
    const p = flakes.attributes.position
    for (let i = 0; i < p.count; i++) {
      const y = ((((i * 2933.216 - time * 0.52) % 7) + 7) % 7) - 1.5
      p.setY(i, y)
    }
    particles.position.x = Math.sin(time * 0.68) * 0.25
    p.needsUpdate = true
  }
}
