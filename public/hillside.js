import { leafSprays } from './leaf-sprays.js'
import { canopyView } from './canopy-view.js'
import { groundLayer, veilLayer, registerTerrain } from './exterior-depth.js'
import { wingFoundation, wingBelow } from './wing-grounds.js'
import { circulation } from './wing-plan.js'
import { regionalGroves } from './regional-groves.js'
import { hasArcades, hasSashes } from './climate.js'
import { sloop } from './sloop.js'
import { plantBorder } from './meadow.js'
import { bend as path, gardenWalk, grade, trail } from './garden-walk.js'
import { gardenPlaces, letterFlag, plantSign } from './garden-places.js'
import { bayCentre, bayDepth, bayRadius, terracePlan, besideTerrace } from './veranda-plan.js'
import { distanceTo, footprint, within } from './footprint.js'
import { foundation } from './foundation.js'
import { gardenGround } from './garden-ground.js'
import { drawJetty, jettyPlan } from './garden-jetty.js'
import { towerStoreys } from './tower-storeys.js'
import { conservatoryRoof, conservatoryStorey, forecourt } from './hq-grounds.js'
import { detailFragment, detailMap, detailVertex } from './ground-detail.js'
import { inlet, seaLevel } from './inlet.js'
import { finish, detailGeometry } from './architecture.js'
import { sunlight, winterGarden } from './climate.js'
import * as T from './three.js'
import { RoundedBoxGeometry } from './merge.js'

const { sin, cos, PI, exp, max, min } = Math
const vertexShader = `
  varying vec3 world;
  varying vec3 shade;
  varying float glass;
  uniform float gold, dusk, transmission, clock;
  #ifdef CANOPY
    attribute float canopy;
    varying float visibility;
  #endif
  #ifdef BORDER
    attribute float sway;
  #endif
  ${detailVertex}
  uniform vec3 lightDir;
  void main(){
    vec3 local=position;
    grain=texel.x>.5?texel:plantGrain(color);
    #ifdef CANOPY
      visibility=canopy;
    #endif
    #ifdef BORDER
      if(sway>0.){
        float breeze=sin(clock*1.56+position.z*1.2-position.x*.88);
        local.xz+=sway*vec2(.097,.034)*breeze;
      }
    #endif
    world=(modelMatrix*vec4(local,1.)).xyz;
    vec3 n=normalize(normal);
    float light=max(0.,dot(n,lightDir));
    float up=n.y*.5+.5;
    vec3 ambient=mix(vec3(.38,.46,.58),vec3(.68,.76,.87),up);
    vec3 direct=mix(vec3(.44,.405,.30),vec3(.75,.36,.15),gold);
    shade=color*(ambient+direct*light*transmission);
    #ifdef CANOPY
      // Leaves between the viewer and a low sun glow through. Bark stays dark.
      float through=pow(max(0.,dot(normalize(world-cameraPosition),lightDir)),2.);
      float leafy=smoothstep(.0,.12,max(color.g,color.r)-color.b)*smoothstep(.2,.34,max(color.r,color.g));
      shade+=color*vec3(1.05,.88,.42)*through*leafy*transmission*(.34+.5*gold);
    #endif
    shade=mix(shade,shade*vec3(.27,.31,.53),dusk);
    if(color.r>1.5) shade=vec3(1.6,.86,.32);
    glass=step(1.5,color.b);
    if(glass>.5) shade=mix(vec3(.18,.38,.42),vec3(1.,.48,.14),gold*.19+dusk*.72);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
  }
`
const fragmentShader = `
 varying vec3 world;
 varying vec3 shade;
 varying float glass;
 uniform float dusk, gold, vapour, coverage;
 uniform vec2 cloudBand;
 #ifdef CANOPY
   varying float visibility;
 #endif
 ${detailFragment}
 void main(){
   float alpha=coverage;
   #ifdef CANOPY
     #ifdef FADE
       if(visibility<.003 || visibility>.999) discard;
     #else
       if(visibility<.999) discard;
     #endif
     alpha*=visibility;
   #endif
   float distanceFog=smoothstep(10.,29.,length(world.xz));
   float low=smoothstep(.65,6.,-world.y);
   vec3 mist=mix(vec3(.86,.93,1.),vec3(1.,.78,.63),gold);
   mist=mix(mist,vec3(.32,.31,.50),dusk);
   float range=distance(world,cameraPosition);
   float fog=smoothstep(14.,112.,range);
   float haze=.015+low*(.05+.17*vapour)+distanceFog*.14+fog*(.56+.21*vapour);
   float edge=world.x*.009+world.z*.003-cloudBand.x;
   float cloud=cloudBand.y*(1.-smoothstep(.056,.14,abs(edge)));
   vec3 lit=shade;
   lit=groundDetail(lit,world,normalize(world-cameraPosition),range);
   vec3 surface=lit*(1.-cloud*vec3(.39,.32,.23));
   if(glass>.5){
     vec3 eye=normalize(world-cameraPosition);
     float sweep=fract((world.x+world.z)*.27-world.y*.115+eye.x*.6);
     float sky=.06+.105*cos(world.y*1.92+1.3);
     float glint=smoothstep(.68,.71,sweep)-smoothstep(.82,.85,sweep);
     surface+=vec3(.83,.9,.91)*(sky+.105*glint)*(1.-.83*dusk);
   }
   gl_FragColor=vec4(mix(surface,mist,min(.96,haze)),alpha);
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
// Keep a full storey per lift stop. Cap the rendered depth of tall project
// towers so the shoreline stays in the landscape's camera range.
const storey = 3.28
export const storeyHeight = storey
export const floorRise = (level) => storey * min(5, max(0, level))

/** The whole hillside at once. */
export function headland(scene, plan, season, region) {
  const work = raiseHeadland(scene, plan, season, region)
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}
/** The same work, stopping for breath so that nobody walking about feels it. */
export function* raiseHeadland(scene, plan, season, region) {
  const ground = plan.groundFloor ?? plan
  const route = circulation(ground)
  const extra = route?.extension ?? 0
  const pacific = region === 'socal' && season !== 'Winter'
  const w = ground.width / 2,
    d = ground.depth / 2
  // Sheltered coves to the north and west leave an open channel behind
  // the two glazed walls. Scaled from the footprint, not the camera.
  const islands = [
    [w * 0.4, -d - 8.95, 2.35, 1.76, 0.88],
    [-w - 7.23, -d * 1.07, 1.96, 2.6, 0.96],
    [-w - 4.7, -d - 11.1, 3.71, 1.8, 0.75],
    [-w - 11, d * 0.88, 3.21, 1.78, 1.52],
    [w + 4.9, -d - 9.57, 3.62, 2.68, 1.76],
    [-w * 0.38, -d - 13.7, 1.65, 0.86, 0.38],
  ]
  const height = (x, z) => {
    const r = Math.hypot(max(0, Math.abs(x - extra / 2) - w - extra / 2), max(0, Math.abs(z) - d))
    const slope = terrainHeight(x - extra / 2, z, w + extra / 2, d)
    const ripple =
      0.27 * sin(x * 0.49 + 0.3 * z) + 0.36 * cos(z * 0.85 - x * 0.27) + 0.14 * sin(x * 1.8) * sin(z * 0.94)
    const coastalDistance = min(x + w + 0.85 * sin(z * 0.71), z + d + 0.66 * cos(x * 0.86))
    const inland = T.MathUtils.smoothstep(coastalDistance, -5.4, -1.9)
    const valley = -7.2 + inland * 4.21 + ripple
    const flatten = T.MathUtils.smoothstep(r, 2.35, 5.34)
    // The far shore. Only someone looking out from upstairs ever sees it.
    const shore = r + 2.6 * sin(x * 0.13 + 1.1) + 2.1 * cos(z * 0.16)
    let y = slope + (valley - slope) * flatten - 3.4 * T.MathUtils.smoothstep(shore, 27, 37)
    if (coastalDistance < -3.6)
      for (const [a, b, rx, rz, lift] of islands) {
        const hill = ((x - a + 0.37 * sin(z * 1.91)) / rx) ** 2 + ((z - b + 0.29 * cos(x * 1.51)) / rz) ** 2
        if (hill < 3) y = max(y, seaLevel + lift - (lift + 0.17) * hill + ripple * 0.44)
      }
    return grade(x, z - d, y)
  }
  let seed = 84352
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const winter = season === 'Winter',
    dormant = season === 'Dormant',
    cold = dormant || winter,
    fall = season === 'Autumn',
    spring = season === 'Spring'
  const meadow = { Dormant: winterGarden.moss, Winter: 0xe2edf4, Autumn: 0xd8b079, Spring: 0xc4d89f }
  const earth = pacific ? 0xe6bc88 : (meadow[season] ?? 0xaac489)
  const shadow = dormant ? 0x5e7677 : winter ? 0xa6bed1 : fall ? 0xb69772 : 0x739479
  const grass = dormant ? winterGarden.straw : winter ? 0xfffdf2 : fall ? 0xf2cf8f : 0xe1e29a
  const pine = dormant ? winterGarden.spruce : winter ? 0x628589 : fall ? 0x627f6d : 0x5f8876
  const rock = dormant ? 0x8b909e : pacific ? 0xdca57a : winter ? 0x9aabbd : 0xaeaa9c
  let pos = [],
    norm = [],
    rgb = [],
    ind = []
  // The same few colours are asked for thousands of times.
  const mixed = new Map()
  const color = (c) => {
    if (!mixed.has(c)) mixed.set(c, new T.Color(c))
    return mixed.get(c).clone()
  }
  const vertex = (x, y, z, c, n) => {
    pos.push(x, y, z)
    norm.push(n.x, n.y, n.z)
    rgb.push(c.r, c.g, c.b)
    return pos.length / 3 - 1
  }
  const vec = (x, y, z) => new T.Vector3(x, y, z)

  function add(geo, tone, snow = false) {
    const i0 = pos.length / 3
    const p = geo.attributes.position.array,
      n = geo.attributes.normal.array
    const tint =
        tone === 'light' ? new T.Color(2, 1, 0.5) : tone === 'glass' ? new T.Color(0.4, 0.5, 2) : color(tone),
      cap = color(0xfffcf2)
    for (let i = 0; i < p.length; i += 3) {
      const c = winter && snow && n[i + 1] > 0.43 ? cap : tint
      pos.push(p[i], p[i + 1], p[i + 2])
      norm.push(n[i], n[i + 1], n[i + 2])
      rgb.push(c.r, c.g, c.b)
    }
    if (geo.index) for (const i of geo.index.array) ind.push(i0 + i)
    else for (let i = 0; i < p.length / 3; i++) ind.push(i0 + i)
  }
  function box(x, y, z, a, b, c, tone, round = 0) {
    const geo = round ? new RoundedBoxGeometry(a, b, c, 1, round) : new T.BoxGeometry(a, b, c)
    add(geo.translate(x, y, z), tone)
  }
  const shadeSpots = []
  const terrace = bayCentre(ground.width)
  const deck = terracePlan({ ...ground, storey: 0 }, region)
  const shape = footprint({ ...ground, storey: 0 }, region)
  const garden = shape?.wrap ?? deck.bounds
  // Nothing takes root under the building, or against its foundation.
  const covered = (x, z) =>
    shape && (within(shape.outline, x, z) || distanceTo(shape.cafe, x, z) < 0.1 || distanceTo(shape.around, x, z) < 0.1)
  for (let i = -1; i <= 1; i++)
    shadeSpots.push({ x: garden.x + i * garden.width * .33, z: garden.z, r: garden.depth * .62 })
  const clearPath = (x, z) =>
    covered(x, z) ||
    (Math.abs(x - garden.x) < garden.width / 2 + .09 && Math.abs(z - garden.z) < garden.depth / 2 + .18) ||
    (z > d - 0.31 && z < d + 5.75 && Math.abs(x - path(z - d)) < 1.12 + 0.109 * (z - d)) ||
    (!shape && ground.veranda && Math.abs(x - terrace) < bayRadius + 0.16 && z > d - 0.2 && z < d + bayDepth + 0.03)
  if (shape) for (const [x, z] of [...shape.cafe, ...shape.around].filter((_, i) => i % 5 === 0)) shadeSpots.push({ x, z, r: 0.9 })
  else if (ground.veranda)
    for (let i = 0; i < 4; i++) shadeSpots.push({ x: terrace - 1.5 + i, z: d + 0.58, r: 1.28 })
  const treeList = []
  // Whatever a visitor on foot has to walk round.
  const solids = []
  function grove(x, z, h) {
    if (x > w - 1) x += extra
    ;[x, z] = besideTerrace(garden, x, z)
    const y = height(x, z)
    treeList.push({ x, y, z, h })
    solids.push([x, z, 0.14 + h * 0.13])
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
    [-w - 0.6, d + 2.07, 2.6],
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
  const jetty = plan.headquarters ? undefined : jettyPlan({ d, sea: seaLevel, height })
  const scatter = []
  for (let i = 0; i < 106; i++) {
    const along = i % 2
    const x = along ? w + extra + 0.42 + rnd() * 3 : (rnd() - 0.5) * (plan.width + 4)
    const z = along ? (rnd() - 0.5) * (plan.depth + 4) : d + 0.34 + rnd() * 3
    if ((along && Math.abs(z - 0.41) < 1.14) || clearPath(x, z)) continue
    const r = 0.05 + rnd() ** 2 * 0.29
    scatter.push({ x, z, r, tone: [rock, 0xbfb6a7, 0x9fa8a4][i % 3] })
    shadeSpots.push({ x, z, r: r * 1.32 + 0.08 })
  }
  const groups = []
  for (let i = 0; i < 52; i++) {
    const x = i % 2 ? w + extra + 0.33 + rnd() * 1.64 : (rnd() - 0.5) * (plan.width + 0.5)
    const z = i % 2 ? (rnd() - 0.5) * (plan.depth + 0.6) : d + 0.34 + rnd() * 1.85
    if ((i % 2 && Math.abs(z - 0.41) < 1.08) || clearPath(x, z)) continue
    const size = 0.15 + 0.28 * rnd()
    groups.push({ x, z, size })
    shadeSpots.push({ x, z, r: size * 1.56 })
  }
  for (const { x, z, r } of scatter) if (r > 0.13) solids.push([x, z, r])
  for (const { x, z, size } of groups) if (size > 0.2) solids.push([x, z, size])
  wingFoundation(route, region, w, d, { box, add, height, rock, groups, shadeSpots, scatter })
  for (let j = 0; j < 14; j++) shadeSpots.push({ x: path(j * 0.38), z: d + j * 0.38, r: 0.82 })
  // Soft contact shadows are baked into the meadow, including under the eaves.
  // A coarser outer grid continues beyond the crest. The camera can look
  // vertically down and pan without falling off the edge of the meadow.
  const border = 68
  const grid = (i, count, half) => {
    const edge = half + 5
    const outer = (n) => 0.245 * min(n, 40) + max(0, n - 40) * 1.18 + 0.47 * max(0, n - 59) ** 3
    if (i < border) return -edge - outer(border - i)
    if (i > count - border) return edge + outer(i - count + border)
    return edge * ((2 * (i - border)) / (count - 2 * border) - 1)
  }
  const nx = Math.ceil((plan.width + 10) * 5) + 2 * border,
    nz = Math.ceil((plan.depth + 10) * 5) + 2 * border
  const soil = color(earth),
    straw = color(grass),
    bare = color(rock),
    dim = color(shadow),
    sand = color(pacific ? 0xf2d5a5 : 0xb7afa5),
    gravel = color(winter ? 0xcac8bf : 0xd8b389)
  const c = new T.Color(),
    n = new T.Vector3()
  const across = Array.from({ length: nx + 1 }, (_, i) => grid(i, nx, w))
  for (let j = 0; j <= nz; j++) {
    if (j % 8 === 0) yield
    const z = grid(j, nz, d)
    const spots = shadeSpots.filter((p) => Math.abs(z - p.z) <= 2 * p.r)
    for (let i = 0; i <= nx; i++) {
      const x = across[i],
        y = height(x, z)
      const dx = height(x - 0.01, z) - height(x + 0.01, z),
        dz = height(x, z - 0.01) - height(x, z + 0.01)
      n.set(dx, 0.02, dz).normalize()
      let shade = 0.75 * exp(-max(Math.abs(x - extra / 2) - w - extra / 2, Math.abs(z) - d, 0) * 3.8)
      if (Math.abs(x) < w + 6 && Math.abs(z) < d + 6)
        for (const p of spots) {
          if (Math.abs(x - p.x) > 2 * p.r) continue
          const r = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r)
          if (r < 4) shade = max(shade, 0.98 * exp(-r))
        }
      c.copy(soil)
        .lerp(straw, 0.28 + 0.12 * cos(x * 4 + z) + 0.11 * sin(z * 6))
        .lerp(bare, min(1, max(0, 1.4 - 1.64 * n.y)))
        .lerp(dim, shade)
      const beach = 1 - T.MathUtils.smoothstep(y, seaLevel + 0.08, seaLevel + (pacific ? 0.84 : 0.33))
      if (beach > 0) c.lerp(sand, beach * 0.86)
      const lane = z - d - trail(x)
      if (x < -5.6)
        c.lerp(
          gravel,
          (1 - T.MathUtils.smoothstep(Math.abs(lane), 0.3, 0.91)) * T.MathUtils.smoothstep(-x, 5.6, 6.65),
        )
      c.multiplyScalar(
        (1 - 0.2 * shade) *
          (1 + 0.022 * sin(17 * x + cos(9 * z)) * sin(18 * z + sin(11 * x))) *
          (1 +
            T.MathUtils.smoothstep(-y, 1.8, 5) *
              (0.054 * cos(x * 0.86 + z) + 0.08 * sin(z * 0.56 - x * 0.39))),
      )
      const k = vertex(x, y, z, c, n)
      if (i && j) ind.push(k - nx - 2, k - 1, k, k - nx - 2, k, k - nx - 1)
    }
  }
  const grassy = pos.length / 3
  const pieces = []
  const seabed = pos.slice(),
    shoreline = ind.slice()
  if (shape) foundation({ shape, plan: ground, deck, region, height, add, box, w, d })
  else {
    // The projecting joists rest on the hill. Sink each pier separately
    // through its slope, particularly where the outer end meets a cliff.
    const fascia = finish(region)
    const beamZ = deck.z + .12 * deck.sz
    const beamTop = deck.y - .155
    box(deck.x, beamTop - .122, beamZ, deck.sx * 2.97, .244, .214, fascia.shade)
    for (const side of [-1, 1]) {
      const x = deck.x + side * deck.sx * 1.19
      const base = Math.min(beamTop - .26, height(x, beamZ))
      box(x, (base + beamTop) / 2 - .14, beamZ, .182, beamTop - base + .22, .189, fascia.trim)
      box(x, beamTop - .29, beamZ, .254, .101, .255, fascia.post)
      box(x, base - .071, beamZ, .336, .49, .331, 0x8b7e73)
      box(x, base + .18, beamZ, .349, .067, .342, 0xc0a995)
    }
    // A stone plinth with a recessed timber shadow line follows the footprint.
    for (const [y, margin, size, tint] of [[-.58,.08,.68,0x998675],[-.271,.0225,.06,0x785e4d]]) {
      box(0, y, 0, 2 * (w - margin), size, 2 * (d - margin), tint)
    }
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
  }

  // Each whorl has an asymmetric hem, overlapping skirts and fine upturned tips.
  // Side normals are slanted, so the morning and evening light pick out new folds.
  function fir({ x, y, z, h }, small = false) {
    const radius = h * (0.142 + rnd() * 0.087)
    const lean = (rnd() - 0.5) * 0.18
    const base = color(pine).lerp(color(0x314f5a), rnd() * 0.51)
    const lit = color(dormant ? 0xa6c2c7 : winter ? 0xfaffff : fall ? 0xb6b67f : 0xb1ce99)
    add(new T.CylinderGeometry(0.013 * h, 0.027 * h, h * 0.81, 7).translate(x, y + h * 0.33, z), 0x816252)
    const whorls = small ? 6 : h > 3 ? 10 : 8
    for (let k = 0; k < whorls; k++) {
      const t = k / whorls
      const r = radius * (1 - 0.76 * t) * (0.86 + rnd() * 0.26)
      const b = 0.12 + 0.81 * t
      const top = k === whorls - 1 ? 1 : min(1, b + 0.24 * (1 - 0.56 * t))
      const a0 = rnd() * PI
      const count = small ? 12 : k < whorls - 2 && h > 2.5 ? 30 : 18
      const tone = base.clone().lerp(lit, ((winter ? 0.07 : 0.12) * k) / whorls)
      const jitter = Array.from({ length: count / 3 }, () => 0.74 + rnd() * 0.36)
      if (h > 1.6) {
        for (let i = 0; i < count; i += 3) {
          const a = a0 + (2 * PI * (i + 1)) / count
          const reach = r * jitter[i / 3]
          for (const s of [-1, 0, 1]) {
            const mid = reach * 0.51
            leaf(
              x + cos(a) * mid + lean * b,
              y + h * (b + 0.062),
              z + sin(a) * mid,
              a + s * 0.43,
              reach * (s ? 0.54 : 0.68),
              -0.062 * h,
              reach * 0.137,
              0.011 * h,
              tone.clone().lerp(lit, s ? 0.34 : 0.19),
            )
          }
        }
      }
      const start = pos.length / 3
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
  // Tapered, bent fronds follow the same rounded shapes as the coastal skyline.
  function palm({ x, y, z, h }) {
    const trunk = new T.CylinderGeometry(0.019 * h, 0.032 * h, 0.89 * h, 9, 6)
    const p = trunk.attributes.position
    const lean = (rnd() - 0.5) * 0.26
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + lean * h * (p.getY(i) / h + 0.445) ** 2)
    trunk.computeVertexNormals()
    add(trunk.translate(x, y + 0.422 * h, z), 0xb37b51)
    for (let i = 0; i < 9; i++) {
      const frond = new T.SphereGeometry(1, 6, 9)
      const v = frond.attributes.position
      const bend = i % 2 ? 0.36 : 0.24
      for (let j = 0; j < v.count; j++) {
        const t = (v.getY(j) + 1) / 2
        v.setXYZ(j, h * (t * 0.258), h * (bend * t - 0.37 * t * t + 0.023 * v.getX(j)), h * 0.014 * v.getZ(j))
      }
      frond.computeVertexNormals()
      const tint = color([0x78974d, 0xa6b858, 0x64894e][i % 3])
      add(frond.rotateY(i * 2.4).translate(x + lean * h, y + h * 0.86, z), tint)
      const a = -i * 2.4
      for (let j = 1; j <= 10; j++) {
        const t = j / 11
        const l = h * (0.021 + 0.057 * sin(PI * t))
        for (const s of [-1, 1])
          leaf(
            x + lean * h + cos(a) * t * h * 0.258,
            y + h * (0.86 + bend * t - 0.37 * t * t),
            z + sin(a) * t * h * 0.258,
            a + s * (1.29 - 0.62 * t),
            l,
            -l * (0.12 + 0.91 * t),
            0.016 * h,
            0.011 * h,
            tint,
            0.81 + 0.19 * sin(i + j),
          )
      }
    }
  }
  // Layered maples, lagoon cypress and the low silver foliage of the Cape.
  const { leaf, rosette, bloom } = leafSprays(vertex, (...ids) => ind.push(...ids), winter)
  const regionalTree = regionalGroves(region, season, add, vertex, (...ids) => ind.push(...ids))
  const travel = ['kyoto', 'venice', 'cape'].includes(region)
  // Small alpine gardens sit at the two exposed edges of the slab.
  function stone(x, z, r, tone) {
    const g = new T.IcosahedronGeometry(r, 1)
    g.scale(1.12, 0.48 + rnd() * 0.37, 0.71 + rnd() * 0.44).rotateY(rnd() * PI)

    add(g.translate(x, height(x, z) + r * 0.04, z), tone, true)
  }
  yield
  for (const { x, z, r, tone } of scatter) stone(x, z, r, tone)
  yield
  const flowers = pacific
    ? [0xffa24c, 0xff8473, 0xffefaa]
    : region === 'atlantic' && !fall
      ? [0x9eaef4, 0xbad7ff, 0xffc5bc]
      : spring
        ? [0xffe2ea, 0xe88fba, 0xffffff]
        : fall
          ? [0xffbe62, 0xe58548, 0xffffb7]
          : [0xe1c5f9, 0xfff5cf, 0xf9abac]
  // Bent oat grass in the breaks between the winter shrubs. Use folded
  // ribbons in the terrain batch so the stems catch low light on both sides.
  function tussock(x, z, size, angle) {
    const y = height(x, z)
    const stem = color(0xa5754c),
      tip = color(0xffe6b9)
    for (let j = 0; j < 13; j++) {
      const a = angle + j * 2.4
      const h = size * (0.74 + 0.6 * cos(j * 3.2 + angle) ** 2)
      const bend = (0.17 + j * 0.035) * size
      const dx = cos(a),
        dz = sin(a)
      const n = vec(dx, 0.55, dz).normalize()
      for (let k = 0; k <= 5; k++) {
        const t = [0, 0.3, 0.56, 0.73, 0.89, 1][k]
        const reach = (0.16 + t * t) * bend
        const cx = x + dx * reach + t * t * size * 0.18,
          cz = z + dz * reach
        const cy = y + h * (t - 0.09 - (j % 3 ? 0.23 * t ** 4 : 0))
        const c = stem.clone().lerp(tip, t)
        const width = size * (j % 3 === 0 ? [0.038, 0.024, 0.021, 0.075, 0.062, 0.003][k] : 0.072 * (1 - t))
        const start = vertex(cx - dz * width, cy, cz + dx * width, c, n)
        vertex(cx + dz * width, cy, cz - dx * width, c, n)
        if (k) ind.push(start - 2, start - 1, start, start, start - 1, start + 1)
      }
    }
  }
  const bush = dormant
    ? winterGarden.shrubs
    : fall
      ? [0xc1683e, 0xe69140, 0xca8548]
      : [0x859c70, 0x96ad66, 0x628e71]
  for (const [i, { x, z, size }] of groups.entries()) {
    if (i % 10 === 0) yield
    if (dormant && i % 3 !== 1) tussock(x, z, size * 1.36, i * 2.4)
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4
      const u = x + size * 0.77 * cos(a),
        v = z + size * 0.77 * sin(a)
      const h = height(u, v)
      const r = (0.24 + rnd() * 0.51) * size
      rosette(u, h, v, r, color(winter ? pine : bush[j % 3]), a, 14)
      if (!cold || j % 3 === 0)
        for (let n = 0; n < 3; n++) {
          const p = u + cos(n * 2) * r * 0.49,
            q = v + sin(n * 2) * r * 0.49
          const bud = 0.028 + rnd() * 0.029
          const top = h + r * (1.57 + 0.18 * cos(n * 2 + a))
          if (cold) add(new T.IcosahedronGeometry(bud, 0).translate(p, top, q), winterGarden.berry)
          else {
            leaf(u, h, v, n * 2, r * 0.49, top - h, r * 0.034, 0.014, color(bush[j % 3]))
            bloom(p, top, q, bud * 1.28, color(flowers[i % 3]), a + n)
          }
        }
    }
  }
  const mark = (kind, places) => pieces.push({ start: pos.length / 3, kind, places })
  gardenWalk({ mark, add, box, region, d, winter, headquarters: plan.headquarters, first: shape ? 1 : 0 })
  if (plan.headquarters) solids.push(...forecourt({ w, d, path, height, box, add, winter }))
  else {
    plantSign({ add, region, d, height })
    const lamp = (a, b, h) => new T.CylinderGeometry(a, b, h, 8)
    drawJetty(jetty, { box, add, region, winter, height, lamp })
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
    clock: { value: 0 },
    cover: { value: winter ? 1 : pacific ? 2 : 0 },
    coverage: { value: 1 },
    tide: { value: seaLevel },
    cloudBand: { value: new T.Vector2() },
    vapour: { value: 0 },
    transmission: { value: 1 },
    dusk: { value: 0 },
    gold: { value: 0 },
    lightDir: { value: vec(0, 1, 0) },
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
  const sea = inlet(scene, seabed, shoreline, uniforms, region)
  const firstBlade = pos.length / 3
  const weights = plantBorder({ region, season, height, vertex, ind, stones: scatter, clearPath })
  yield
  const mesh = flush('Alpine headland')
  yield
  mesh.layers.enable(groundLayer)
  const sway = new Float32Array(mesh.geometry.attributes.position.count)
  sway.set(weights, firstBlade)
  mesh.geometry.setAttribute('sway', new T.BufferAttribute(sway, 1))
  mesh.geometry.setAttribute('texel', new T.BufferAttribute(detailMap(sway.length, grassy, pieces), 3))
  mesh.material = mat.clone()
  mesh.material.uniforms = uniforms
  mesh.material.defines = { BORDER: 1 }
  const crowns = []
  for (const [i, tree] of treeList.entries()) {
    if (i % 5 === 0) yield
    if (tree.y < seaLevel + 0.15) continue
    const start = pos.length / 3
    if (travel) regionalTree(tree, tree.h > 1.65)
    else if (!pacific) fir(tree)
    else if (tree.h > 3.2 && Math.abs(tree.x) > w * 0.55) palm({ ...tree, h: tree.h * 0.9 })
    else rosette(tree.x, tree.y, tree.z, Math.min(0.76, tree.h * 0.33), color(0x7c9d6b), tree.z, 26)
    const end = pos.length / 3
    let top = -Infinity,
      radius = 0
    for (let j = start * 3; j < end * 3; j += 3) {
      top = max(top, pos[j + 1])
      radius = max(radius, (pos[j] - tree.x) ** 2 + (pos[j + 2] - tree.z) ** 2)
    }
    crowns.push({ ...tree, top, radius: Math.sqrt(radius), start, end })
  }
  const canopy = flush('Near trees')
  yield
  canopy.layers.enable(groundLayer)
  canopy.material = mat.clone()
  canopy.material.uniforms = uniforms
  canopy.material.defines = { CANOPY: 1 }
  canopy.renderOrder = 0
  // A fading crown blends over the finished floor. Writing partial
  // opacity to the exterior depth buffer would cut holes in the room.
  const veil = canopy.clone()
  veil.name = 'Fading trees'
  veil.layers.set(veilLayer)
  veil.material = mat.clone()
  veil.material.uniforms = uniforms
  veil.material.defines = { CANOPY: 1, FADE: 1 }
  scene.add(veil)
  registerTerrain(scene, mesh, canopy)
  const fadeTrees = canopyView(canopy, ground, crowns, region)
  function shadeGround(x, z, size) {
    // Shade the meadow around each crown without a second shadow map.
    const at = mesh.geometry.attributes.position.array,
      tone = mesh.geometry.attributes.color.array
    const nearest = (v, half, mid) =>
      mid +
      Math.round(
        Math.sign(v) *
          (Math.min(Math.abs(v), half) * 5 +
            min(40, max(0, Math.abs(v) - half) / 0.245) +
            max(0, Math.abs(v) - half - 9.8) / 1.18),
      )
    const col = nearest(x, w + 5, nx / 2),
      row = nearest(z, d + 5, nz / 2)
    const reach = 6 * size * size
    for (let j = max(0, row - 11); j <= min(nz, row + 11); j++) {
      // The grid is square to the slab, so a whole row can be out of reach.
      if ((at[3 * j * (nx + 1) + 2] - z) ** 2 > reach) continue
      for (let m = max(0, col - 11); m <= min(nx, col + 11); m++) {
        const id = 3 * (j * (nx + 1) + m)
        const dx = at[id] - x,
          dz = at[id + 2] - z
        const distance = dx * dx + dz * dz
        if (distance > reach) continue
        const factor = 1 - 0.56 * exp((-0.68 * distance) / (size * size))
        tone[id] *= factor
        tone[id + 1] *= factor
        tone[id + 2] *= 0.21 + 0.79 * factor
      }
    }
  }
  // Small groves, outcrops, fishing cabins and piers on the islands.
  for (const [i, [a, b, rx, rz, h]] of islands.entries()) {
    yield
    for (let j = 0; j < 45; j++) {
      const angle = (2 * PI * j) / 45,
        r = 0.83 + 0.25 * rnd()
      const x = a + rx * cos(angle) * r,
        z = b + rz * sin(angle) * r
      if (height(x, z) > seaLevel - 0.32) stone(x, z, 0.085 + rnd() * 0.28, pacific ? 0xd69d68 : 0x948e87)
    }
    for (let j = 0; j < 30; j++) {
      const angle = j * 2.4,
        r = 0.79 * Math.sqrt(rnd())
      const x = a + rx * cos(angle) * r,
        z = b + rz * sin(angle) * r
      const y = height(x, z)
      if (y < seaLevel + 0.13 || (i < 2 && Math.abs(x - a) < 0.88 && z > b - 0.53)) continue
      const size = (0.36 + 1.06 * rnd()) * min(1, h)
      shadeGround(x, z, size * 0.42)
      if (travel) {
        if (j % 3 === 0) regionalTree({ x, y, z, h: size })
        continue
      }
      if (j % 6 === 0) {
        const bush = cold ? winterGarden.juniper : spring ? 0xf1a8a0 : fall ? 0xe18e4c : 0x91b76e
        for (let q = 0; q < 4; q++)
          rosette(x + 0.18 * cos(q * 1.6), y, z + 0.16 * sin(q * 1.6), 0.13 + 0.09 * rnd(), color(bush), q, 8)
      } else if (pacific) {
        if (j % 5 === 0) palm({ x, y, z, h: size * 1.38 })
        else rosette(x, y, z, size * 0.35, color([0x93ae64, 0xed8b75, 0x6c9656][j % 3]), j, 9)
      } else {
        const tint = color(pine).lerp(color(0x365d57), rnd() * 0.61)
        add(new T.CylinderGeometry(0.022, 0.039, size * 0.65, 6).translate(x, y + size * 0.28, z), 0x956650)
        for (let layer = 0; layer < 3; layer++) {
          const r = size * (0.26 - layer * 0.049)
          const shape = new T.ConeGeometry(r, r * 2.38, 10).translate(x, y + size * (0.35 + 0.235 * layer), z)
          add(shape, tint.clone().multiplyScalar(0.71 + 0.22 * layer), true)
        }
      }
    }
    if (i > 1 || region === 'cape') continue
    const y = height(a, b) + 0.02
    if (i === 1) {
      // A solitary lookout shelter across the channel from the cabin.
      shadeGround(a, b, 0.94)
      const sides = 8
      add(new T.CylinderGeometry(0.65, 0.7, 0.19, sides).translate(a, y + 0.032, b), 0xc18b65)
      for (let n = 0; n < sides; n++) {
        const angle = (n * PI) / 4
        box(a + 0.55 * cos(angle), y + 0.38, b + 0.55 * sin(angle), 0.056, 0.61, 0.056, 0xf7dbaa)
      }
      add(new T.ConeGeometry(0.79, 0.39, sides).translate(a, y + 0.844, b), winter ? 0xf0f9fd : 0x407d82)
      add(new T.SphereGeometry(0.062, 9, 7).translate(a, y + 1.05, b), 0xd89b53)
      for (let k = 0; k < 16; k++) {
        const z = b + 0.59 + k * 0.144,
          x = a + 0.46 * sin(0.238 * k)
        add(new T.CylinderGeometry(0.135, 0.149, 0.072, 9).translate(x, height(x, z) + 0.01, z), 0xe3c79d)
      }
      continue
    }
    shadeGround(a, b, 0.67)
    shadeGround(a - 0.3, b + 0.28, 0.38)
    const cladding = pacific ? 0xffefcb : 0xb8533e
    const roof = winter ? 0xf1fafb : pacific ? 0xba5639 : 0x4f5e5b
    box(a, y + 0.13, b, 0.91, 0.63, 0.68, cladding)
    for (const sign of [-1, 1]) {
      const g = new T.BoxGeometry(1.04, 0.072, 0.509)
      g.rotateX(sign * 0.63).translate(a, y + 0.523, b + sign * 0.2)
      add(g, roof)
      box(a + 0.264 * sign, y + 0.236, b + 0.35, 0.177, 0.17, 0.042, 0xffefac)
      box(a + 0.264 * sign, y + 0.236, b + 0.377, 0.018, 0.17, 0.015, 0x906442)
    }
    box(a, y + 0.209, b + 0.359, 0.147, 0.36, 0.036, 0x446160)
    box(a + 0.251, y + 0.626, b - 0.09, 0.132, 0.337, 0.148, 0x995c43)
    // The pier follows the water level and the bank rather than the roof.
    const start = b + rz * 0.79
    for (let k = 0; k < 10; k++) {
      const z = b + 0.36 + ((start - b - 0.36) * k) / 10
      const h = height(a, z)
      if (h > seaLevel + 0.05) box(a, h + 0.012, z, 0.29, 0.056, 0.102, 0xd7bea4)
    }
    for (let j = 0; j < 16; j++) {
      box(a, seaLevel + 0.147, start + j * 0.091, 0.39, 0.052, 0.084, 0xc08a63)
      if (j % 5 === 0)
        for (const dir of [-1, 1])
          box(a + 0.178 * dir, seaLevel - 0.045, start + j * 0.091, 0.051, 0.61, 0.051, 0x785746)
    }
  }
  // Foothill groves below the rise become visible as the sightline drops.
  for (let i = 0; i < 124; i++) {
    if (i % 12 === 0) yield
    const a = rnd() * 2 * PI
    const r = 5.2 + Math.pow(rnd(), 1.45) * 17
    const cx = cos(a) * (w + r),
      cz = sin(a) * (d + r)
    if (Math.abs(cx - extra / 2) < w + 4 + extra / 2 && Math.abs(cz) < d + 4) continue
    for (let k = 0; k < 4; k++) {
      const x = cx + 1.35 * (rnd() - 0.5),
        z = cz + 1.35 * (rnd() - 0.5)
      if ((x < -5.6 && Math.abs(z - d - trail(x)) < 1.15) || clearPath(x, z)) continue
      const y = height(x, z),
        size = 0.37 + 0.54 * rnd()
      if (y < seaLevel + 0.6 || x < -w - 2 || z < -d - 2) continue
      const tint = dormant
        ? winterGarden.shrubs
        : pacific
          ? [0x92b078, 0x618663, 0xe88f71]
          : fall
            ? [0xb86741, 0xc69450, 0x7d9059]
            : [0x699264, 0x86a468, 0x4b7e66]
      shadeGround(x, z, size)
      solids.push([x, z, size * 0.75])
      if (travel && k === 0 && region !== 'cape') {
        regionalTree({ x, y, z, h: size * 2.05 }, true)
      } else if (!travel && !pacific && k % 2 === 0) {
        // Keep detail changes independent of the placement sequence.
        const saved = seed
        fir({ x, y, z, h: size * 3.26 }, true)
        seed = saved
      } else {
        for (let l = 0; l < 4; l++) {
          const r = size * (l ? 0.63 : 0.82)
          const v = l * 2.1
          const center = l ? 0.55 * size : 0
          const tone = color(tint[(i + k) % 3]).multiplyScalar(l ? 0.87 : 1.26)
          rosette(x + center * cos(v), y, z + center * sin(v), r, tone, v + x, 8)
        }
      }
    }
  }
  yield
  const forest = flush('Foothill groves')
  yield
  forest.renderOrder = -1
  mesh.renderOrder = -2
  sloop(add, seaLevel)
  const boat = flush('Moored sloop')
  boat.renderOrder = -1
  if (plan.headquarters)
    scene.userData.ground = gardenGround({ d, w, first: 0, sea: seaLevel, terrain: height, solids })
  else {
    letterFlag(add)
    const places = gardenPlaces({ scene, flag: flush('Letter flag'), boat, d, height })
    scene.userData.places = places
    scene.userData.ground = gardenGround({ d, w, first: ground.frontage ? 1 : 0, sea: seaLevel, terrain: height, jetty, solids: [...solids, ...places.solids] })
  }
  const crossing = boat.clone()
  crossing.name = 'Afternoon crossing'
  crossing.scale.setScalar(1.19)
  scene.add(crossing)
  // Stack whole facades below the occupied slab. Project floors share geometry.
  const tiers = []
  let storeys, crown
  if (plan.headquarters) {
    for (let i = 0; i < 3; i++) {
      conservatoryStorey(i, w, d, storey, { box, add })
      tiers.push(flush(i ? 'Conservatory ' + i : 'Lower storey'))
    }
    // The storeys overhead, for someone standing on the path.
    crown = tiers[2].clone()
    conservatoryRoof(w, d, { box })
    crown.add(flush('Conservatory roof'))
    crown.visible = false
    scene.add(crown)
  } else {
    const { post, trim, highlight, rail } = finish(region)
    const arcade = hasArcades(region) && detailGeometry('spandrel')
    const coastal = hasSashes(region)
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
        facade(p - bay / 2, -0.5, arcade ? 0.137 : 0.095, 1, 0.026, post)
        if (arcade) {
          const arch = arcade.clone().scale(bay, 0.317, 0.048)
          if (side) arch.rotateY(Math.PI / 2)
          add(arch.translate(side ? w - 0.018 : p, -0.221, side ? p : d - 0.018), post)
        } else {
          facade(p, -0.44, 0.033, 0.75, 0.042, coastal ? highlight : rail)
          if (coastal) facade(p, -0.546, bay - 0.08, 0.022, 0.037, highlight)
          else if (i % 4 === 1)
            for (let k = -3; k <= 3; k++) facade(p + k * 0.13, -0.48, 0.062, 0.92, 0.013, highlight)
        }
      }
      const bands = arcade ? [-0.06, -0.81, -0.97] : [-0.03, -0.24, -0.81, -0.97]
      for (const y of bands) facade(0, y, 2 * span - 0.09, 0.038, 0.023, y < -0.9 ? trim : post)
    }
    wingBelow(route, box, { trim, post, rail })
    const below = flush('Lower storey')
    const coverage = { value: 1 }
    below.material = mat.clone()
    below.material.uniforms = { ...uniforms, coverage }
    tiers.push(below)
    storeys = towerStoreys(scene, below, { w, d, front: ground.frontage?.edge, storey, finish: finish(region), box, flush })
    for (let i = 1; i < 5; i++) {
      const copy = below.clone()
      scene.add(copy)
      tiers.push(copy)
    }
  }
  return (enabled, dusk, minutes, rise, air, clock = 0, motion, eye, notice, moving, tower) => {
    uniforms.cloudBand.value.set(air?.offset ?? 0, air?.amount ?? 0)
    uniforms.clock.value = clock
    uniforms.vapour.value = air?.fog ?? 0
    const leg = (clock + 42) % 174
    crossing.visible = enabled && leg < 108 && !air?.snow && !air?.rain
    boat.visible = forest.visible = sea.visible = enabled
    canopy.visible = mesh.visible = enabled
    const height = rise + (motion?.base ?? 0)
    const coverage = motion?.coverage ?? 1
    if (!plan.headquarters) tiers[0].material.uniforms.coverage.value = coverage
    for (const [i, tier] of tiers.entries()) {
      const part = min(storey, height - i * storey)
      tier.visible = enabled && (!tower || !!crown) && rise > 0 && part > 0.001 && coverage > 0
      if (!tier.visible) continue
      tier.position.y = i * storey + part - rise - 0.225
      tier.scale.y = plan.headquarters ? 1 : part
    }
    storeys?.pose(enabled && tower, rise)
    if (crown) {
      crown.visible = !!(enabled && tower?.above && tower.room < 3)
      crown.position.y = 4 * storey - rise - 0.225
      for (const [i, tier] of tiers.entries())
        if (tower?.above && i > tower.room) {
          tier.visible = enabled
          tier.position.y = (i + 1) * storey - rise - 0.225
        }
    }
    veil.visible = scene.userData.veil = false
    scene.userData.places?.pose(enabled, rise, dusk, moving, notice)
    if (!enabled) return
    sea.position.y = forest.position.y = mesh.position.y = canopy.position.y = -rise
    fadeTrees(eye, rise)
    veil.position.y = -rise
    veil.visible = scene.userData.veil = crowns.some(({start})=>{
      const alpha=canopy.geometry.attributes.canopy.array[start]
      return alpha>0 && alpha<255
    })
    boat.position.set(-w - 5.5, -rise + 0.024 * sin(clock * 1.38), -1.7 + 0.32 * sin(clock * 0.25))
    crossing.position.set(
      -38 + 0.7 * leg,
      -rise - 0.19 * seaLevel + 0.044 * sin(clock * 1.39),
      -d - 16 + 1.65 * sin(clock * 0.046),
    )
    crossing.rotation.set(0.024 * sin(clock * 1.2), 0.06 * sin(clock * 0.29), 0.036 * cos(clock * 1.12))
    boat.rotation.y = -0.67 + 0.125 * sin(clock * 0.34)
    sunlight(uniforms.lightDir.value, minutes)
    uniforms.gold.value = max(
      T.MathUtils.smoothstep(minutes, 810, 980),
      0.56 * (1 - T.MathUtils.smoothstep(minutes, 480, 610)),
    )
    uniforms.transmission.value = (air?.direct ?? 1) * (1 - 0.82 * (air?.shade ?? 0))
    uniforms.dusk.value = dusk
  }
}
