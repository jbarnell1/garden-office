import * as T from './three.js'
import { facadeKit, finish } from './architecture.js'
import { roofline } from './roof.js'
import { headquarters } from './headquarters-model.js'
import { campusSloop } from './sloop.js'
import { harborLight } from './harbor-light.js'
import { openGround, survey } from './open-ground.js'
import { campusPlan } from './campus.js'
import { spring } from './spring.js'

const tau = Math.PI * 2
const v = (x, y, z) => new T.Vector3(x, y, z)
const heightOf = (office) => Math.min(3, Math.max(1, office.floors || 1)) * 3.22
const radius = (angle, seed) =>
  1 +
  0.043 * Math.sin(angle * 5 + seed) +
  0.028 * Math.sin(angle * 8 + seed * 2) +
  0.018 * Math.cos(angle * 13)

// A stepped section from the sea floor to a pale beach and a garden terrace.
// Vary the shoreline without changing the radius available to each house.
export function headland(parent, region, seed, snow) {
  const lawn = snow ? 0xf4f6f9 : region === 'socal' ? 0xbaca81 : region === 'atlantic' ? 0x97bd9a : 0x91b883
  const slope = region === 'atlantic' ? 0x75979a : 0x759269
  const rings = [
    [0, 0xeee6bf, 0],
    [0.8, lawn, 0],
    [0.88, lawn, -0.25],
    [0.9, slope, -0.58],
    [0.925, 0xd7be95, -0.94],
    [1, 0xffdfab, -1.24],
    [1.045, 0xffedc6, -1.59],
    [1.072, 0xe3f7e9, -1.72],
    [1.13, 0x79b0ac, -2.25],
  ]
  const positions = [],
    colors = [],
    indices = [],
    n = 96
  for (const [r, tone, y] of rings) {
    const color = new T.Color(tone)
    const offset = positions.length / 3
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n
      const rad = r * radius(a, seed)
      positions.push(10.9 * rad * Math.cos(a), y, 8.9 * rad * Math.sin(a))
      colors.push(color.r, color.g, color.b)
      if (offset) {
        const k = offset + i,
          next = offset + ((i + 1) % n)
        indices.push(k - n, next, k, k - n, next - n, next)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const land = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  land.receiveShadow = true
  parent.add(land)
}

export function garden(kit, region, seed, snow) {
  const { part, box } = kit
  const bush = region === 'socal' ? 0x89a05c : 0x528369
  const flowers = region === 'atlantic' ? 0x9dafe1 : region === 'socal' ? 0xff8f79 : 0xffc483
  for (let i = 0; i < 61; i++) {
    const a = (tau * i) / 61 + seed
    const r = 0.79 + 0.06 * Math.sin(i * 7)
    const x = Math.cos(a) * 10.8 * r,
      z = Math.sin(a) * 8.9 * r
    const side = Math.abs(x) > 6.7
    if (z > 4 && Math.abs(x) < 2.6) continue
    if (z < 0 || side || i % 4 !== 0) {
      const s = 0.25 + 0.09 * (i % 5)
      part('crown', i % 2 ? bush : 0x97ad67, x, 0.16, z, s, s * 0.88, s, i)
      if (snow) part('crown', 0xf6fcff, x, 0.38, z, s * 0.89, s * 0.66, s * 0.91, i)
      else if (i % 3 === 0)
        for (let j = 0; j < 5; j++)
          part('leaf', flowers, x + 0.4 * Math.sin(j), s * 0.75, z + 0.3 * Math.cos(j), 0.17, 0.19, 0.17, j)
    }
  }
  for (const [x, z, h] of [
    [-7.6, -2, 6.4],
    [-8.4, 0.6, 4.5],
    [7.2, 2, 4.6],
    [8, -1.4, 6.3],
    [-5, 5.22, 3.35],
    [4, -5.7, 5.2],
  ]) {
    box(0x936349, x, h * 0.36, z, 0.22, h * 0.72, 0.22)
    if (region === 'socal') {
      for (let j = 0; j < 9; j++) {
        const a = (j * tau) / 9
        const len = 0.22 * h,
          dx = Math.sin(a),
          dz = Math.cos(a)
        part(
          'crown',
          j % 2 ? 0x7aa653 : 0x4b8358,
          x + dx * len * 0.63,
          h * 0.72 + Math.sin(j) * 0.12,
          z + dz * len * 0.63,
          len * 0.29,
          0.18,
          len * 0.87,
          0,
          a,
          0,
        )
        part(
          'crown',
          0x6d954b,
          x + dx * len * 1.24,
          h * 0.72 - 0.32,
          z + dz * len * 1.24,
          len * 0.2,
          0.155,
          len * 0.49,
          0.64,
          a,
          0,
        )
      }
    } else if (region === 'kyoto' && !snow) {
      for (let j = 0; j < 6; j++) {
        const a = j * 2.4
        part(
          'crown',
          j % 2 ? 0xffc9bd : 0xe89a96,
          x + h * 0.17 * Math.sin(a),
          h * (0.53 + 0.048 * j),
          z + h * 0.162 * Math.cos(a),
          h * 0.232,
          h * 0.194,
          h * 0.234,
        )
      }
    } else if (region === 'cape') {
      for (let j = 0; j < 4; j++) {
        const a = j * 2.4
        part(
          'crown',
          j % 2 ? 0x6c9c81 : 0x89ab73,
          x + 0.72 * Math.cos(a),
          h * 0.283,
          z + 0.82 * Math.sin(a),
          1.02,
          h * 0.265,
          0.997,
        )
      }
      part('crown', 0xec9585, x, h * 0.61, z, 0.5, h * 0.132, 0.5)
    } else if (region === 'venice') {
      part('crown', 0x386653, x, h * 0.638, z, h * 0.133, h * 0.561, h * 0.124)
    } else if (region === 'atlantic' && !snow) {
      part('crown', x > 0 ? 0xefab61 : 0xcdb366, x, h * 0.62, z, h * 0.27, h * 0.38, h * 0.27, z)
      part('crown', x > 0 ? 0xf5be76 : 0x95aa6f, x + 0.54, h * 0.64, z + 0.56, h * 0.2, h * 0.31, h * 0.22, x)
    } else {
      if (snow)
        for (let j = 0; j < 4; j++)
          part(
            'leaf',
            0xe7f3f6,
            x,
            h * (0.44 + 0.15 * j),
            z,
            h * (0.218 - 0.033 * j),
            h * 0.245,
            h * (0.22 - 0.034 * j),
            0,
            j,
          )
      for (let j = 0; j < 4; j++)
        part(
          'leaf',
          [0x296657, 0x357865, 0x528b72, 0x679b80][j],
          x,
          h * (0.36 + 0.15 * j),
          z,
          h * (0.24 - 0.033 * j),
          h * 0.28,
          h * (0.245 - 0.034 * j),
          0,
          j,
        )
    }
  }
  // Little granite breakwaters sit across the sand/water seam.
  for (const angle of [0.61, 2.45, 3.92, 5.36]) {
    for (let i = 0; i < 7; i++) {
      const a = angle + (i - 3) * 0.062
      const r = radius(a, seed) * (1.027 + 0.058 * Math.sin(i * 17 + seed))
      const size = (0.41 + 0.27 * Math.sin(i * 5 + angle) ** 2) * (1 - 0.18 * Math.abs(i - 3))
      const x = 10.9 * r * Math.cos(a),
        z = 8.9 * r * Math.sin(a)
      kit.part(
        'crown',
        region === 'socal' ? [0xb77c5c, 0xd3a175, 0xe4b481][i % 3] : [0x66767a, 0x869393, 0xae9b87][i % 3],
        x,
        -1.416,
        z,
        size * 1.31,
        size,
        size,
        0,
        i,
        0.23,
      )
      if (snow)
        kit.part(
          'crown',
          0xf5fbff,
          x,
          -1.416 + 0.57 * size,
          z,
          size * 1.06,
          size * 0.56,
          size * 0.86,
          0,
          i,
          0.23,
        )
    }
  }
  for (let j = 0; j < 6; j++) box(0xe6c49e, 0, 0.27 - j * 0.046, 4.45 + j * 0.47, 2.38, 0.13, 0.46)
  for (const sign of [-1, 1]) {
    box(0x3f6960, sign * 1.5, 0.54, 6.1, 0.12, 1.16, 0.12)
    box(0xffefaf, sign * 1.5, 1.24, 6.1, 0.37, 0.39, 0.37)
    box(0x466e66, sign * 1.5, 1.48, 6.1, 0.5, 0.12, 0.5)
  }
}

function house(parent, office, seed) {
  const region = office.region ?? 'cascadia'
  const { wall, post, trim, highlight, shade } = finish(region)
  const height = heightOf(office)
  const season = office.snow ? 'Winter' : 'Spring'
  const kit = facadeKit(region, season)
  const { box, part, trough } = kit
  const w = 11.5,
    d = 7.6
  box(shade, 0, 0.07, 0, w + 0.48, 0.26, d + 0.56)
  box(wall, 0, height / 2 + 0.15, 0, w, height - 0.08, d)
  for (let y = 0; y < height - 0.1; y += 3.22) {
    box(post, 0, y + 0.23, 0, w + 0.56, 0.27, d + 0.68)
    for (let j = -2; j <= 2; j++) {
      const x = j * 2.2
      const entry = j === 0 && y === 0
      const glass = entry ? trim : (j + Math.round(y) + seed) % 3 === 0 ? 0xffd490 : 0x769694
      box(trim, x, y + 1.7, 3.81, 1.93, 2.65, 0.13)
      box(glass, x, y + 1.7, 3.91, 1.8, 2.43, 0.12)
      box(post, x, y + 1.7, 4, 0.08, 2.54, 0.095)
      box(post, x, y + 2.33, 4, 1.82, 0.088, 0.095)
      box(highlight, x - 1.09, y + 1.74, 3.97, 0.19, 3.16, 0.24)
      if (region === 'socal' || region === 'venice') part('spandrel', wall, x, y + 2.69, 4, 2.22, 1.07, 0.3)
      if (!entry && Math.abs(j) === 1) trough(x, y + 0.69, 4, 1.74)
    }
    for (const sign of [-1, 1])
      for (const z of [-2.3, 0, 2.3]) {
        box(trim, sign * 5.77, y + 1.75, z, 0.15, 2.27, 1.8)
        box(0x95b9b7, sign * 5.85, y + 1.75, z, 0.1, 2.05, 1.62)
        box(post, sign * 5.92, y + 1.75, z, 0.12, 2.11, 0.09)
        box(post, sign * 5.92, y + 2.25, z, 0.12, 0.09, 1.67)
      }
  }
  box(post, 0, height + 0.15, 0, w + 0.54, 0.32, d + 0.58)
  roofline(region, { width: w, depth: d, height }, season, kit)
  garden(kit, region, seed, office.snow)
  kit.finish(parent)
  headland(parent, region, seed, office.snow)
}

function pier(kit, a, b) {
  const theta = Math.atan2(b.x - a.x, b.z - a.z)
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const count = 4 * Math.ceil((length - 15) / 2.16)
  const span = (length - 15) / count
  const deck = (i) => 0.36 * Math.sin((Math.PI * i) / count) + 0.04
  const rope = (i) => deck(i) + 0.823 - 0.29 * Math.sin((Math.PI * (i % 4)) / 4)
  for (let i = 0; i <= count; i++) {
    const t = (7.5 + span * i) / length
    const x = a.x + (b.x - a.x) * t,
      z = a.z + (b.z - a.z) * t
    const y = deck(i)
    kit.box(i % 3 === 0 ? 0xc58a5b : 0xe4b37d, x, y, z, 1.8, 0.18, span - 0.014, 0, theta)
    for (const sign of [-1, 1]) {
      const u = x + sign * 0.8 * Math.cos(theta)
      const v = z - sign * 0.8 * Math.sin(theta)
      if (i < count) {
        const dy = rope(i + 1) - rope(i)
        const dx = span * Math.sin(theta),
          dz = span * Math.cos(theta)
        const length = Math.hypot(span, dy)
        kit.box(
          0x915938,
          u + dx / 2,
          rope(i) + dy / 2,
          v + dz / 2,
          0.065,
          0.065,
          length + 0.014,
          Math.atan2(-dy, dz),
          Math.asin(dx / length),
        )
      }
      if (i % 4) continue
      kit.box(0x845947, u, y - 0.71, v, 0.183, 3.27, 0.183)
      kit.box(0xffebc1, u, y + 0.79, v, 0.215, 0.14, 0.215)
      kit.box(0x34615e, u, y + 0.969, v, 0.284, 0.108, 0.284)
      if (i % 8 === 0 || i === count) {
        kit.lamp(u, y + 1.168, v, 0.246, 0.313, 0.246)
        kit.box(0x35635c, u, y + 1.355, v, 0.353, 0.099, 0.353)
        kit.part('crown', 0xe7a84f, u, y + 1.467, v, 0.088, 0.095, 0.088)
      }
    }
  }
}

const ringCount = 6
// Shallow inlet. World-space ripples and the shore bands follow the islands
// when the viewport changes. The distant water fades into the morning mist.
export function inlet() {
  const material = new T.ShaderMaterial({
    uniforms: {
      clock: { value: 0 },
      mooring: { value: new T.Vector2(-400, -400) },
      tide: { value: Array.from({ length: 8 }, () => new T.Vector2(-400, -400)) },
      // Rings on the water. Centre, age in seconds and the radius they left from.
      rings: { value: Array.from({ length: ringCount }, () => new T.Vector4(0, 0, 9, 0)) },
    },
    vertexShader: `varying vec3 p;
   void main() {
     p=(modelMatrix*vec4(position,1.)).xyz;
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
    fragmentShader: `varying vec3 p;
   uniform float clock;
   uniform vec2 tide[8],mooring;
   uniform vec4 rings[${ringCount}];
   void main(){
     vec2 q=p.xz;
     float d=150.;
     for(int i=0;i<8;i++)d=min(d,length((q-tide[i])*vec2(.89,1.07)));
     float t=clock*.65;
     float r=sin(q.x*.92+sin(q.y*.67+t))*sin(q.y*1.35+sin(q.x*.43+t))+sin(q.y*4.2-t+sin(q.x*1.32+t)+sin(q.y*.7));
     float s=sin(q.y*6.2+sin(q.x*.95)*2.3+t);
     float foam=sin(d*3.3-t*1.55+r*.38);
     float ashore=smoothstep(6.4,8.2,d);
     vec3 deep=mix(vec3(.23,.55,.62),vec3(.43,.74,.72),.54+.39*sin(.18*q.x+sin(q.y*.23)));
     vec3 c=mix(vec3(.39,.79,.67),deep,smoothstep(9.,17.,d+r*.48));
     float inlet=smoothstep(7.6,11.9,d+r*.18);
     c*=mix(vec3(.42,.66,.74),vec3(1.),inlet);
     c=mix(c,vec3(.96,.97,.85),smoothstep(.83,1.,foam)*.55*ashore*(1.-smoothstep(9.,14.,d)));
     c=mix(c,vec3(1.,.96,.84),smoothstep(2.24,2.65,s+r)*.64);
     c+=r*.012;
     for(int i=0;i<${ringCount};i++){
       vec4 g=rings[i];
       if(g.z>2.4)continue;
       float reach=length((q-g.xy)*vec2(.89,1.07))-g.w;
       float front=reach-g.z*(4.6-.7*g.z)+.13*r;
       float crest=exp(-9.*front*front)+.45*exp(-13.*(front+1.15)*(front+1.15));
       float ease=(1.-smoothstep(.5,2.4,g.z))*step(-.4,reach);
       c=mix(c,vec3(.94,.99,.91),crest*ease*.5);
     }
     vec2 local=q-mooring;
     local.y-=.26*local.x;
     float radius=length(local*vec2(.51,1.25));
     float shade=exp(-.54*radius*radius);
     float foamline=(1.-smoothstep(.035,.11,abs(radius-1.38-.1*r)))*smoothstep(-.5,1.4,s+r);
     c=mix(c,vec3(.045,.29,.35),shade*.61);
     c=mix(c,vec3(.95,.98,.88),foamline*.72);
     c=mix(c,vec3(.96,.91,.81),(1.-smoothstep(-48.,-6.,q.y))*.74);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(600, 600), material)
  plane.rotation.x = -Math.PI / 2
  plane.position.y = -1.75
  return plane
}

// Look for open water with room for the boat to swing on its mooring.
// Work in the same world coordinates as the house footprints and piers.
export function anchorage(sites, width, depth, { taken = [], below = true } = {}) {
  const zmin = Math.min(...sites.map((s) => s.z))
  const zmax = Math.max(...sites.map((s) => s.z))
  const mid = (zmin + zmax) / 2
  const port = Math.min(Math.max(0, width / 2 - 6), Math.max(...sites.map((s) => Math.abs(s.x))) + 18)
  const roomBelow = below && (zmax - mid + 19) * 0.6 + 17 < depth / 2
  const candidates = [
    ...(roomBelow ? [[-width * 0.223, zmax + 19]] : []),
    [-port, mid + 1],
    [port, mid + 4],
    [-port, zmax + 4],
    [port, zmin - 3],
    [width * 0.23, zmin - 19],
  ]
  return candidates.find(
    ([x, z]) =>
      Math.abs(z - mid) * 0.6 + 6 < depth / 2 &&
      taken.every(([a, b]) => Math.hypot(a - x, b - z) > 14) &&
      sites.every((site) => Math.hypot((site.x - x) / 15, (site.z - z) / 17) > 1) &&
      (Math.abs(x) > Math.max(...sites.map((site) => Math.abs(site.x))) + 4 ||
        z > zmax + 12 ||
        z < zmin - 12),
  )
}

export function createCampus(renderer, resize, offices) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-40, 40, 24, -24, 1, 420)
  const water = inlet()
  const sun = new T.DirectionalLight(0xffe2bd, 2.04)
  sun.position.set(-38, 70, 38)
  sun.castShadow = true
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  const restore = () => {
    sun.shadow.needsUpdate = true
  }
  renderer.domElement.addEventListener('webglcontextrestored', restore)
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.00012
  sun.shadow.intensity = 0.65
  Object.assign(sun.shadow.camera, { left: -64, right: 64, top: 64, bottom: -64, far: 200 })
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(water, new T.HemisphereLight(0xfff8f1, 0xe3b5a8, 1.93), sun)
  let ground
  const open = offices.findIndex((office) => office.plot)
  const islands = offices.map((office, i) => {
    const group = new T.Group()
    if (office.plot) {
      house(group, { region: office.region, floors: 1 }, i)
      ground = openGround(group)
      const stakes = facadeKit('cascadia')
      survey(stakes)
      stakes.finish(group)
    } else if (office.headquarters) {
      const kit = facadeKit('atlantic', 'Spring')
      headquarters(kit)
      kit.finish(group)
      headland(group, 'atlantic', 2, false)
    } else house(group, office, i)
    scene.add(group)
    return group
  })
  const boat = campusSloop()
  const light = harborLight()
  scene.add(boat, light.root)
  let bridges, berth, rock, w, h
  // Whatever is pointed at gives a little, like something afloat.
  const buoys = islands.map(() => spring({ duration: 0.55, bounce: 0.45 }))
  const heel = spring({ duration: 0.9, bounce: 0.7 })
  const rings = water.material.uniforms.rings.value
  let ring = 0,
    lively = false
  function ripple(x, z, from = 0) {
    rings[ring].set(x, z, 0, from)
    ring = (ring + 1) % ringCount
  }
  const stirred = new T.Vector2(-400, -400)
  const ray = new T.Raycaster()
  const surface = new T.Plane(new T.Vector3(0, 1, 0), 1.75)
  let looking = false,
    lit = false,
    last = 0,
    sailing
  const marks = {}
  const positions = []
  function clear(group) {
    if (!group) return
    group.traverse((obj) => {
      if (obj.isInstancedMesh) obj.dispose()
      obj.geometry?.dispose()
      obj.material?.dispose()
    })
    group.removeFromParent()
  }
  function layout(width, height) {
    w = width
    h = height
    const n = offices.length
    const plan = campusPlan(n, w / h, { extra: 2, open })
    const { sites, links, cols } = plan
    // The dome rises above a project roof. Let it clear the label on the
    // preceding island even when two columns share a phone's width.
    if (offices.at(-1).headquarters && plan.rows > 1) sites.at(-1).z += Math.max(0, 4 - w / (cols * 100))
    clear(bridges)
    const kit = facadeKit('cascadia')
    for (const [a, b] of links) pier(kit, sites[a], sites[b])
    bridges = kit.finish(new T.Group())
    scene.add(bridges)
    const zmin = Math.min(...sites.map((site) => site.z))
    const zmax = Math.max(...sites.map((site) => site.z))
    const heightSpan = (zmax - zmin) * 0.6 + 22
    const horizontal = cols * 25 + 1 + (cols === 1 && n > 1 ? 8 : 0)
    // On narrow displays the check button occupies a second row below
    // the readout. Keep the last island's label clear of that dock.
    const stacked = h > 502 && w <= 650
    const reserve = h <= 502 ? 134 : stacked ? 246 : 175
    const scale = Math.min((w - 18) / horizontal, Math.max(120, h - reserve) / heightSpan)
    const ww = w / scale,
      hh = h / scale
    berth = anchorage(sites, ww, hh, { below: !stacked })
    rock = anchorage(sites, ww, hh, { below: !stacked, taken: berth ? [berth] : [] })
    light.root.visible = !!rock
    if (rock) light.root.position.set(rock[0], 0, rock[1])
    Object.assign(camera, { left: -ww / 2, right: ww / 2, top: hh / 2, bottom: -hh / 2 })
    const aim = v(0, 2.55 - (stacked ? 32 / scale : h <= 502 ? 15 / scale : 0), (zmin + zmax) / 2)
    camera.position.copy(aim).add(v(0, 90, 120))
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const [i, group] of islands.entries()) {
      const { x, z, turn } = sites[i]
      group.position.set(x, 0, z)
      group.rotation.y = turn
      water.material.uniforms.tide.value[i].set(x, z)
      const screen = v(x, -0.2, z + 8.1).project(camera)
      const center = v(x, offices[i].headquarters ? 3.29 : 2.6, z).project(camera)
      positions[i] = {
        x: ((screen.x + 1) * w) / 2,
        y: ((1 - screen.y) * h) / 2,
        center: ((1 - center.y) * h) / 2,
        width: Math.min(247, Math.max(80, 23 * scale)),
      }
    }
    const screen = (spot, y) => {
      if (!spot) return
      const p = v(spot[0], y, spot[1]).project(camera)
      return { x: ((p.x + 1) * w) / 2, y: ((1 - p.y) * h) / 2 }
    }
    // A small screen has water for the boat but none for its name.
    const roomy = w > 650 && h > 502
    const mooring = screen(berth, -1.7)
    boat.visible = !!berth
    marks.boat = roomy ? mooring : undefined
    marks.light = roomy ? screen(rock, -1.7) : undefined
    sun.shadow.needsUpdate = true
  }
  function render(time, motion) {
    const rect = resize()
    if (!rect) return []
    if (w !== rect.w || h !== rect.h) layout(rect.w, rect.h)
    const dt = Math.min(0.1, Math.max(0, time - last))
    last = time
    lively = motion
    ground?.pose(looking, dt, motion)
    for (const [i, buoy] of buoys.entries()) {
      buoy.step(0, dt, motion)
      // Taller and slimmer, then back. The shoreline keeps its place.
      islands[i].scale.set(1 - buoy.value * 0.4, 1 + buoy.value, 1 - buoy.value * 0.4)
    }
    heel.step(0, dt, motion)
    for (const g of rings) g.z = motion ? g.z + dt : 9
    light.pose(time, lit)
    water.material.uniforms.clock.value = time
    const mooring = water.material.uniforms.mooring.value
    if (berth) {
      if (sailing === true) sailing = time
      // Outward bound, gathering way. The next harbor loads as it clears.
      const away = sailing === undefined ? 0 : 26 * (time - sailing) ** 2 * (berth[0] > 0 ? 1 : -1)
      boat.position.set(
        berth[0] + away + 1.04 * Math.sin(time * 0.14),
        -1.74 + 0.046 * Math.cos(time * 1.3),
        berth[1] + 0.22 * Math.sin(time * 0.34),
      )
      boat.rotation.set(
        0.06 * Math.sin(time * 1.5),
        -0.26 + 0.046 * Math.sin(time * 0.29),
        0.03 * Math.cos(time) + heel.value,
      )
      mooring.set(boat.position.x, boat.position.z)
    } else mooring.set(-400, -400)
    renderer.clear()
    renderer.render(scene, camera)
    return positions
  }
  return {
    render,
    marks,
    // Point at an island. The open ground fills, a building bobs.
    look(index, greet = false) {
      looking = index === open && open >= 0
      if (!greet || !lively || !islands[index]) return
      buoys[index].kick(looking ? 0.35 : 0.62)
      const { x, z } = islands[index].position
      ripple(x, z, 9.4)
    },
    // The boat leans when hailed.
    hail() {
      if (!lively || !berth) return
      heel.kick(1.1)
      ripple(boat.position.x, boat.position.z, 1.2)
    },
    // Trail a hand through open water, given a point on the canvas.
    stir(x, y) {
      if (!lively || !w || !h) return
      ray.setFromCamera(new T.Vector2((2 * x) / w - 1, 1 - (2 * y) / h), camera)
      const at = ray.ray.intersectPlane(surface, new T.Vector3())
      if (!at || Math.hypot(at.x - stirred.x, at.z - stirred.y) < 5) return
      if (islands.some(({ position: p }) => Math.hypot((at.x - p.x) * 0.89, (at.z - p.z) * 1.07) < 10.5)) return
      stirred.set(at.x, at.z)
      ripple(at.x, at.z)
    },
    shine: (on) => (lit = on),
    sail: () => (sailing = true),
    dispose() {
      renderer.domElement.removeEventListener('webglcontextrestored', restore)
      for (const group of scene.children.slice()) clear(group)
      sun.shadow.dispose()
    },
  }
}
