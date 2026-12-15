import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'

const { sin, cos, PI, exp, max, min } = Math
const vertexShader = `
  varying vec3 world;
  varying vec3 shade;
  uniform float gold, dusk;
  uniform vec3 lightDir;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    vec3 n=normalize(normal);
    float light=max(0.,dot(n,lightDir));
    float up=n.y*.5+.5;
    vec3 ambient=mix(vec3(.38,.46,.58),vec3(.68,.76,.87),up);
    vec3 direct=mix(vec3(.44,.405,.30),vec3(.75,.36,.15),gold);
    shade=color*(ambient+direct*light);
    shade=mix(shade,shade*vec3(.27,.31,.53),dusk);
    if(color.r>1.5) shade=vec3(1.6,.86,.32);
    if(color.b>1.5) shade=mix(vec3(.39,.57,.59),vec3(1.,.52,.19),gold*.29+dusk*.62);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const fragmentShader = `
 varying vec3 world;
 varying vec3 shade;
 uniform float dusk, gold;
 uniform vec2 halfSlab;
 void main(){
   float distanceFog=smoothstep(24.,39.,distance(cameraPosition,world));
   float low=smoothstep(.65,6.,-world.y);
   vec3 mist=mix(vec3(.86,.93,1.),vec3(1.,.78,.63),gold);
   mist=mix(mist,vec3(.32,.31,.50),dusk);
   // The crest stays solid, while the foot of the slope dissolves into the
   // lake when the camera looks down over the edge of the model.
   vec2 falloff=abs(world.xz)-halfSlab;
   float rim=length(max(vec2(0.),falloff));
   float alpha=1.-smoothstep(3.4,7.8,rim+.14*sin(3.*world.x+world.z));
   gl_FragColor=vec4(mix(shade,mist,.04+distanceFog*.47+low*(.75-.36*distanceFog)),alpha);
   #include <colorspace_fragment>
 }
`

// Distance from the slab, with a steep escarpment beyond the glazed facades.
// Low foreground contours leave the open sides of the cutaway unobstructed.
export function terrainHeight(x, z, w, d) {
  const dx = max(0, Math.abs(x) - w),
    dz = max(0, Math.abs(z) - d)
  const radius = Math.hypot(dx, dz)
  const cliff = Math.hypot(max(0, -x - w), max(0, -z - d))
  const ripple =
    0.24 * sin(0.94 * x + 0.51 * z) + 0.13 * cos(z * 1.72 - x * 0.84) + 0.065 * sin(2.4 * x + z * 2.1)
  return -0.58 - 0.095 * radius - 0.115 * radius * radius - 0.9 * cliff + min(1, radius * 0.72) * ripple
}
export function headland(scene, plan, season) {
  const w = plan.width / 2,
    d = plan.depth / 2
  const path = (t) => -1.59 - 0.19 * t * t
  const height = (x, z) => {
    const y = terrainHeight(x, z, w, d)
    const t = z - d
    if (t <= 0) return y
    const edge = Math.abs(x - path(t)) / Math.sqrt(1 + (0.38 * t) ** 2)
    const blend = (1 - T.MathUtils.smoothstep(edge, 0.56, 1.53)) * (1 - T.MathUtils.smoothstep(t, 3.4, 4.75))
    return y + (min(-0.58, -0.22 - 0.53 * t) - y) * blend
  }
  let seed = 84352
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const winter = season === 'Winter',
    fall = season === 'Autumn',
    spring = season === 'Spring'
  const earth = winter ? 0xe2edf4 : fall ? 0xd8b079 : spring ? 0xc4d89f : 0xaac489
  const shadow = winter ? 0xa6bed1 : fall ? 0xb69772 : 0x739479
  const grass = winter ? 0xfffdf2 : fall ? 0xf2cf8f : 0xe1e29a
  const pine = winter ? 0x628589 : fall ? 0x627f6d : 0x5f8876
  const rock = winter ? 0x9aabbd : 0xaeaa9c
  let pos = [],
    norm = [],
    rgb = [],
    ind = []
  const color = (c) => new T.Color(c)
  const vertex = (x, y, z, c, n) => {
    pos.push(x, y, z)
    norm.push(n.x, n.y, n.z)
    rgb.push(c.r, c.g, c.b)
    return pos.length / 3 - 1
  }
  const vec = (x, y, z) => new T.Vector3(x, y, z)

  function add(geo, tone, snow = false) {
    const i0 = pos.length / 3
    const p = geo.attributes.position,
      n = geo.attributes.normal
    const tint =
        tone === 'light' ? new T.Color(2, 1, 0.5) : tone === 'glass' ? new T.Color(0.4, 0.5, 2) : color(tone),
      cap = color(0xfffcf2)
    for (let i = 0; i < p.count; i++) {
      const normal = new T.Vector3().fromBufferAttribute(n, i)
      vertex(p.getX(i), p.getY(i), p.getZ(i), winter && snow && normal.y > 0.43 ? cap : tint, normal)
    }
    if (geo.index) for (const i of geo.index.array) ind.push(i0 + i)
    else for (let i = 0; i < p.count; i++) ind.push(i0 + i)
  }
  function box(x, y, z, a, b, c, tone, round = 0) {
    const geo = round ? new RoundedBoxGeometry(a, b, c, 1, round) : new T.BoxGeometry(a, b, c)
    add(geo.translate(x, y, z), tone)
  }
  const shadeSpots = []
  const clearPath = (x, z) => z > d - 0.31 && Math.abs(x - path(z - d)) < 1.12 + 0.109 * (z - d)
  const treeList = []
  function grove(x, z, h) {
    const y = height(x, z)
    treeList.push({ x, y, z, h })
    shadeSpots.push({ x, z, r: h * 0.25 })
  }
  // Scale from the wall, keeping a broad view along the middle of both facades.
  for (const [x, z, h] of [
    [-w - 1.1, -d - 0.6, 4.2],
    [-w - 1.95, -d + 0.7, 4.8],
    [-w - 0.92, -d + 1.67, 3.25],
    [-w - 1.35, d - 1.84, 4.1],
    [-w - 0.68, d - 0.45, 2.3],
    [w - 0.7, -d - 1.28, 4.6],
    [w + 0.5, -d - 0.8, 3.4],
    [w + 1.32, -d - 0.36, 2.8],
    [w + 2.36, -d + 0.72, 3.6],
    [w + 1.88, -d + 1.38, 2.34],
    [-w + 0.46, d + 1.62, 2.6],
    [-w + 1.24, d + 2.46, 2.87],
    [w + 1.95, d - 0.8, 2.3],
    [w + 2.92, d - 0.09, 3.3],
    [w + 1.21, d + 0.96, 1.87],
    [w - 0.3, d + 2.65, 2.1],
  ])
    grove(x, z, h)
  for (let i = 0; i < 58; i++) {
    const x = i % 2 ? -w - 1.6 - rnd() * 2.2 : (rnd() - 0.5) * (plan.width + 6)
    const z = i % 2 ? (rnd() - 0.5) * (plan.depth + 6) : -d - 1.38 - rnd() * 2.4
    grove(x, z, max(1, -height(x, z) - 1.48 + rnd() * 1.28))
  }
  // Sink each stone and planting into its own little pocket of shade.
  const scatter = []
  for (let i = 0; i < 106; i++) {
    const along = i % 2
    const x = along ? w + 0.42 + rnd() * 3 : (rnd() - 0.5) * (plan.width + 4)
    const z = along ? (rnd() - 0.5) * (plan.depth + 4) : d + 0.34 + rnd() * 3
    if ((along && Math.abs(z - 0.41) < 1.14) || clearPath(x, z)) continue
    const r = 0.048 + rnd() ** 2 * 0.38
    scatter.push({ x, z, r, tone: [rock, 0xbfb6a7, 0x9fa8a4][i % 3] })
    shadeSpots.push({ x, z, r: r * 1.32 + 0.08 })
  }
  const groups = []
  for (let i = 0; i < 52; i++) {
    const x = i % 2 ? w + 0.33 + rnd() * 1.64 : (rnd() - 0.5) * (plan.width + 0.5)
    const z = i % 2 ? (rnd() - 0.5) * (plan.depth + 0.6) : d + 0.34 + rnd() * 1.85
    if ((i % 2 && Math.abs(z - 0.41) < 1.08) || clearPath(x, z)) continue
    const size = 0.15 + 0.28 * rnd()
    groups.push({ x, z, size })
    shadeSpots.push({ x, z, r: size * 1.56 })
  }
  for (let j = 0; j < 10; j++) shadeSpots.push({ x: path(j * 0.38), z: d + j * 0.38, r: 0.82 })
  // Soft contact shadows are baked into the meadow, including under the eaves.
  const nx = Math.ceil((plan.width + 16) * 5),
    nz = Math.ceil((plan.depth + 16) * 5)
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * (plan.width + 16),
        z = (j / nz - 0.5) * (plan.depth + 16),
        y = height(x, z)
      const dx = height(x - 0.01, z) - height(x + 0.01, z),
        dz = height(x, z - 0.01) - height(x, z + 0.01)
      const n = vec(dx, 0.02, dz).normalize()
      let shade = 0.75 * exp(-max(Math.abs(x) - w, Math.abs(z) - d, 0) * 3.8)
      for (const p of shadeSpots) {
        if (Math.abs(x - p.x) > 2 * p.r || Math.abs(z - p.z) > 2 * p.r) continue
        const r = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r)
        if (r < 4) shade = max(shade, 0.98 * exp(-r))
      }
      const c = color(earth)
        .lerp(color(grass), 0.28 + 0.12 * cos(x * 4 + z) + 0.11 * sin(z * 6))
        .lerp(color(rock), min(1, max(0, 1.4 - 1.64 * n.y)))
        .lerp(color(shadow), shade)
      c.multiplyScalar(1 - 0.16 * shade)
      const k = vertex(x, y, z, c, n)
      if (i && j) ind.push(k - nx - 2, k - 1, k, k - nx - 2, k, k - nx - 1)
    }
  // A stone plinth with a recessed timber shadow line follows the footprint.
  box(0, -0.58, 0, 2 * w - 0.16, 0.68, 2 * d - 0.16, 0x998675)
  box(0, -0.271, 0, 2 * w - 0.045, 0.06, 2 * d - 0.045, 0x785e4d)
  for (const side of [false, true]) {
    const span = side ? d : w
    const count = Math.ceil((span * 2) / 0.67)
    for (let i = 0; i < count; i++) {
      const p = (-1 + (2 * (i + 0.5)) / count) * (span - 0.04)
      const l = (2 * span - 0.08) / count - 0.014
      box(
        side ? w - 0.063 : p,
        -0.506,
        side ? p : d - 0.063,
        side ? 0.081 : l,
        0.39,
        side ? l : 0.081,
        [0xc8b6a2, 0xcdbba4, 0xdac9b2][i % 3],
        0.012,
      )
    }
  }

  // Each whorl has an asymmetric hem, overlapping skirts and fine upturned tips.
  // Side normals are slanted, so the morning and evening light pick out new folds.
  function fir({ x, y, z, h }) {
    const radius = h * (0.142 + rnd() * 0.087)
    const lean = (rnd() - 0.5) * 0.18
    const base = color(pine).lerp(color(0x314f5a), rnd() * 0.51)
    const lit = color(winter ? 0xfaffff : fall ? 0xb6b67f : 0xb1ce99)
    add(new T.CylinderGeometry(0.013 * h, 0.027 * h, h * 0.81, 7).translate(x, y + h * 0.33, z), 0x816252)
    const whorls = h > 3 ? 10 : 8
    for (let k = 0; k < whorls; k++) {
      const t = k / whorls
      const r = radius * (1 - 0.76 * t) * (0.86 + rnd() * 0.26)
      const b = 0.12 + 0.81 * t
      const top = k === whorls - 1 ? 1 : min(1, b + 0.24 * (1 - 0.56 * t))
      const a0 = rnd() * PI
      const count = k < whorls - 2 && h > 2.5 ? 30 : 18
      const start = pos.length / 3
      const tone = base.clone().lerp(lit, ((winter ? 0.07 : 0.12) * k) / whorls)
      const jitter = Array.from({ length: count / 3 }, () => 0.74 + rnd() * 0.36)
      for (let row = 0; row <= 4; row++) {
        for (let i = 0; i < count; i++) {
          const a = a0 + (2 * PI * i) / count
          const tip = i % 3 === 1
          const variation = jitter[Math.floor(i / 3)] * (tip ? 1 : 0.76)
          const width = r * [0.32, variation, 0.82 * variation, 0.52 * variation, 0.015][row]
          const point = [0.04, tip ? 0 : 0.09, 0.18, 0.44, 1][row]
          const v = b + (top - b) * point + (0.018 * sin(3 * a) + 0.014 * cos(5 * a)) * (1 - point)
          const tint = tone
            .clone()
            .lerp(lit, [0, 0, winter ? 0.77 : 0.26, winter ? 0.95 : 0.43, winter ? 1 : 0.52][row])
          const n = vec(cos(a), row === 0 ? -0.82 : row === 1 ? 0.06 : 0.63, sin(a)).normalize()
          vertex(x + cos(a) * width + lean * v, y + h * v, z + sin(a) * width, tint, n)
          if (row) {
            const m = start + row * count + i,
              l = start + row * count + ((i + 1) % count)
            ind.push(m - count, m, l, l, l - count, m - count)
          }
        }
      }
    }
  }
  for (const tree of treeList) fir(tree)
  // Small alpine gardens sit at the two exposed edges of the slab.
  function stone(x, z, r, tone) {
    const g = new T.IcosahedronGeometry(r, 1)
    g.scale(1, 0.58 + rnd() * 0.38, 0.74 + rnd() * 0.44).rotateY(rnd() * PI)

    add(g.translate(x, height(x, z) + r * 0.04, z), tone, true)
  }
  for (const { x, z, r, tone } of scatter) stone(x, z, r, tone)
  const flowers = spring
    ? [0xffe2ea, 0xe88fba, 0xffffff]
    : fall
      ? [0xffbe62, 0xe58548, 0xffffb7]
      : [0xe1c5f9, 0xfff5cf, 0xf9abac]
  for (const [i, { x, z, size }] of groups.entries()) {
    const bush = fall ? [0xc1683e, 0xe69140, 0xca8548] : [0x859c70, 0x96ad66, 0x628e71]
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4
      const u = x + size * 0.77 * cos(a),
        v = z + size * 0.77 * sin(a)
      const h = height(u, v)
      const r = (0.24 + rnd() * 0.51) * size
      add(
        new T.IcosahedronGeometry(r, 1).scale(1, 1.24, 0.91).translate(u, h + r * 0.41, v),
        winter ? pine : bush[j % 3],
        true,
      )
      if (!winter || j % 3 === 0)
        for (let n = 0; n < 3; n++) {
          const p = u + cos(n * 2) * r * 0.49,
            q = v + sin(n * 2) * r * 0.49
          add(
            new T.IcosahedronGeometry(0.021 + rnd() * 0.023, 0).translate(p, h + r * 1.57, q),
            winter ? 0xc65f43 : flowers[i % 3],
          )
        }
    }
  }
  // Curved sandstone steps to the garden, with low brass path lights.
  // Warp the two ends of each tread onto the same cross sections as
  // its neighbours. The inside of the bend has the shorter run.
  function tread(i, y, thickness, width, tone) {
    const stone = new RoundedBoxGeometry(width, thickness, 0.326, 1, 0.018)
    const p = stone.attributes.position
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j),
        t = i * 0.32 + 0.16 + p.getZ(j),
        a = Math.atan(0.38 * t)
      p.setXYZ(j, path(t) + u * cos(a), y + p.getY(j), d + t + u * sin(a))
    }
    stone.computeVertexNormals()
    add(stone, tone)
  }
  for (let i = 0; i < 11; i++) {
    const y = -0.153 * (i + 1)
    tread(i, y - 0.252, 0.49, 1.23, 0x948675)
    tread(i, y, 0.076, 1.32, i % 2 ? 0xd9c2a3 : 0xe1cdb4)
  }
  for (const t of [0.35, 1.81, 2.97]) {
    const a = Math.atan(0.38 * t)
    for (const side of [-1, 1]) {
      const x = path(t) + side * 0.83 * cos(a),
        z = d + t + side * 0.83 * sin(a)
      const y = height(x, z)
      box(x, y + 0.148, z, 0.104, 0.46, 0.104, 0x466158, 0.014)
      box(x, y + 0.425, z, 0.116, 0.143, 0.116, 'light', 0.017)

      box(x, y + 0.52, z, 0.162, 0.05, 0.162, 0xa97c4a, 0.018)
    }
  }
  function flush(name) {
    const geo = new T.BufferGeometry()
    for (const [attr, array] of [
      ['position', pos],
      ['normal', norm],
      ['color', rgb],
    ])
      geo.setAttribute(attr, new T.Float32BufferAttribute(array, 3))
    geo.setIndex(ind)
    pos = []
    norm = []
    rgb = []
    ind = []
    const mesh = new T.Mesh(geo, mat)
    mesh.name = name
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  const uniforms = {
    dusk: { value: 0 },
    gold: { value: 0 },
    lightDir: { value: vec(0, 1, 0) },
    halfSlab: { value: new T.Vector2(w, d) },
  }
  const mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    vertexColors: true,
    uniforms,
    transparent: true,
    forceSinglePass: true,
    side: T.DoubleSide,
  })
  const mesh = flush('Alpine headland')
  mesh.renderOrder = -2
  // A cutaway of the storey below is enough to cue the changing floor height.
  box(0, -0.51, 0, 2 * w - 0.16, 1, 2 * d - 0.16, 0x5a6662)
  for (const side of [false, true]) {
    const span = side ? d : w,
      count = Math.ceil((span * 2) / 1.4)
    const bay = (span * 2 - 0.17) / count
    function facade(p, y, wide, high, inset, tone) {
      box(side ? w - inset : p, y, side ? p : d - inset, side ? 0.05 : wide, high, side ? wide : 0.05, tone)
    }
    for (let i = 0; i < count; i++) {
      const p = (i - (count - 1) / 2) * bay
      facade(p, -0.44, bay - 0.084, 0.735, 0.071, 'glass')
      facade(p - bay / 2, -0.5, 0.095, 1, 0.026, 0xb89975)
      facade(p, -0.44, 0.025, 0.75, 0.042, 0x6e776b)
      if (i % 4 === 1) for (let k = -3; k <= 3; k++) facade(p + k * 0.13, -0.48, 0.062, 0.92, 0.013, 0xcda679)
    }
    for (const y of [-0.03, -0.24, -0.81, -0.97]) facade(0, y, 2 * span - 0.09, 0.038, 0.025, 0x9e886e)
  }
  const below = flush('Lower storey')
  return (enabled, dusk, minutes, level = 0) => {
    mesh.visible = enabled
    below.visible = enabled && level > 0
    if (!enabled) return
    const rise = 2.87 * (1 - exp(-level * 0.72))
    mesh.position.y = -rise
    below.position.y = -0.225
    below.scale.y = rise || 1
    const t = T.MathUtils.clamp((minutes - 480) / 520, 0, 1),
      a = -1.35 + t * 2.62
    uniforms.lightDir.value.set(sin(a), 0.38 + sin(PI * t), -cos(a)).normalize()
    uniforms.gold.value = max(
      T.MathUtils.smoothstep(minutes, 810, 980),
      0.56 * (1 - T.MathUtils.smoothstep(minutes, 480, 610)),
    )
    uniforms.dusk.value = dusk
  }
}
