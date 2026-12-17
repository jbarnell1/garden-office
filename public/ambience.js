import { windowLight } from './daylight.js'
import { galleryEdge } from './architecture.js'
import * as T from './three.js'
import { mergeGeometries, RoundedBoxGeometry } from './merge.js'

const { sin, cos, PI } = Math

export function createAmbience(room, plan, inside) {
  const group = new T.Group()
  room.add(group)
  group.name = 'Weather & keepsakes'
  const clock = { value: 0 }
  const shafts = windowLight(group, plan)
  const desks = plan.desks.map(([x, z], i) => {
    const id = ((plan.floor || 0) * 2 + i) % 4
    return { x, z, id, task: id === 1 || id === 2 }
  })
  const cups = desks.map(({ x, z, id }) =>
    id === 1 ? [x - 0.501, 0.832, z - 0.248, 0.22] : [x - 0.538, 0.832, z - 0.168, 0.22],
  )
  if (plan.cafe) {
    const [x, z] = plan.cafe
    cups.push([x + 0.17, 1.044, z - 0.005, 0.38], [x + 0.135, 1.07, z + 0.352, 0.2])
  }
  const beads = { value: 0 }
  const drops = rainOnGlass(group, plan, beads)
  const vapour = steam(group, cups, clock)
  const glow = deskGlow(group, desks)
  const sway = breeze(inside)
  const fly = flock(group, plan)
  const blooms = inside?.getObjectByName('Planter blooms')
  const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'].map((name) => seasonal(group, plan, name))
  if (desks.length) keepsakes(group, desks)
  function update({
    time = 0,
    dusk = 0,
    season = 'Spring',
    weather = true,
    rain = false,
    quiet = false,
    seasonalPlanter = true,
    actors,
  } = {}) {
    clock.value = quiet ? 0 : time
    beads.value = weather ? clock.value : 0
    drops.visible = !!rain
    vapour.visible = !quiet
    if (glow) {
      const { strength, glints } = glow.material.uniforms
      let visible = dusk > 0.002
      strength.value = dusk
      for (let i = 0; i < desks.length; i++) {
        const glint = quiet ? 0 : (actors?.[i]?.glint ?? 0)
        glints.value[i] = glint
        if (glint) visible = true
      }
      glow.visible = visible
    }
    const keepsake = season === 'Dormant' ? 'Winter' : season
    if (blooms) blooms.visible = seasonalPlanter && (season === 'Spring' || season === 'Summer')
    for (const mesh of seasons) mesh.visible = seasonalPlanter && mesh.name === keepsake
    sway(time, quiet)
    fly(time, weather && !rain && !quiet && dusk < 0.8)
  }
  update()
  return { update, shafts }
}

// Batch the small, static pieces into one draw per visible collection.
function collection(group, name) {
  const parts = []
  function add(g, color, x, y, z) {
    const shape = g.index ? g.toNonIndexed() : g
    shape.deleteAttribute('uv')
    shape.translate(x, y, z)
    const n = shape.attributes.position.count
    const c = new T.Color(color),
      rgb = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3)
    shape.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(shape)
  }
  return {
    add,
    finish: () =>
      place(group, name, mergeGeometries(parts), new T.MeshStandardMaterial({ vertexColors: true })),
  }
}

function keepsakes(group, desks) {
  const { add, finish } = collection(group, 'Postcards & film cameras')
  const box = (w, h, d) => new RoundedBoxGeometry(w, h, d, 1, 0.004)
  for (const { x, z, id } of desks) {
    const color = [0x8eb5cb, 0x94604b, 0xe29878, 0x324246][id]
    if (id % 2) {
      const a = x - 0.19,
        b = z + 0.295
      add(box(0.145, 0.086, 0.05), color, a, 0.783, b)
      add(box(0.148, 0.019, 0.052), 0xcabca1, a, 0.819, b)
      add(box(0.053, 0.025, 0.048), 0x43414a, a, 0.833, b)
      add(box(0.024, 0.014, 0.018), 0x433531, a + 0.045, 0.833, b)
      for (const [r, off, c] of [
        [0.036, 0.029, 0xb9a990],
        [0.032, 0.041, 0x2c2930],
        [0.023, 0.052, 0x506474],
        [0.016, 0.054, 0x252737],
      ]) {
        add(new T.CylinderGeometry(r, r, 0.015, 20).rotateX(PI / 2), c, a, 0.781, b + off)
      }
    } else {
      const a = x + 0.14,
        b = z + 0.304
      add(box(0.209, 0.154, 0.018), 0x885937, a, 0.817, b)
      add(box(0.195, 0.142, 0.007), 0xffedce, a, 0.818, b + 0.009)
      add(box(0.174, 0.115, 0.006), color, a, 0.819, b + 0.013)
      add(new T.CircleGeometry(0.022, 14), 0xffde9e, a + 0.033, 0.845, b + 0.017)
      for (const [dx, r, c] of [
        [-0.027, 0.061, 0x486576],
        [0.033, 0.052, 0x6e926e],
      ]) {
        add(new T.CircleGeometry(r, 12, 0, PI).scale(1, 0.85, 1), c, a + dx, 0.77, b + 0.018 + dx * 0.01)
      }
      add(box(0.176, 0.017, 0.01), 0x94c6c4, a, 0.769, b + 0.019)
    }
  }
  finish()
}

function seasonal(group, plan, name) {
  const { add, finish } = collection(group, name)
  for (let i = 0; i < 7; i++) {
    const x = 0.24 + (i - 3) * 0.251,
      z = plan.depth / 2 - 0.122 + 0.011 * sin(i * 7),
      r = 0.083 + 0.018 * cos(i * 2.4)
    if (name === 'Winter') {
      // Little turned-wood firs sit among the live plants. Round the hem
      // of each tier, with a gold bead at the tip and red berries below.
      const h = r * 5.3
      const front = z - 0.073
      add(new T.CylinderGeometry(0.017, 0.024, h * 0.46, 8), 0x965e39, x, 0.27 + h * 0.23, front)
      for (let j = 0; j < 3; j++) {
        const rad = r * (1.24 - j * 0.2)
        const y = 0.27 + h * (0.22 + j * 0.21)
        const profile = [
          [0, 0],
          [0.84, 0],
          [1, 0.05],
          [0.95, 0.12],
          [0.51, 0.48],
          [0.11, 0.94],
          [0, 1],
        ]
        const points = profile.map(([u, v]) => new T.Vector2(rad * u, h * 0.36 * v))
        add(new T.LatheGeometry(points, 12), [0x315956, 0x447e71, 0x6f9483][j], x, y, front)
        for (const side of [-1, 1])
          add(
            new T.SphereGeometry(0.019, 7, 5),
            j % 2 ? 0xffc976 : 0xd85a39,
            x + side * rad * 0.48,
            y + 0.026,
            front + rad * 0.76,
          )
      }
      add(new T.SphereGeometry(0.026, 9, 6), 0xffc063, x, 0.27 + h, front)
    } else if (name === 'Autumn') {
      for (let j = 0; j < 8; j++) {
        const angle = (j * PI) / 4
        add(
          new T.SphereGeometry(1, 8, 6).scale(r * 0.55, r * 0.88, r * 0.55),
          [0xe98238, 0xffcd7a, 0xd86c37][i % 3],
          x + 0.5 * r * cos(angle),
          0.274 + 0.88 * r,
          z + 0.5 * r * sin(angle),
        )
      }
      add(new T.CylinderGeometry(0.009, 0.015, 0.06, 6).rotateZ(0.29), 0x756137, x, 0.274 + r * 1.9, z)
    } else {
      const spring = name === 'Spring',
        petals = spring ? 6 : 12,
        y = 0.27 + r * 3.7
      add(new T.CylinderGeometry(0.006, 0.008, y - 0.27, 6), 0x537448, x, (y + 0.27) / 2, z)
      for (let j = 0; j < petals; j++) {
        const angle = (j * 2 * PI) / petals + sin(i)
        add(
          new T.SphereGeometry(1, 8, 5).scale(r * (spring ? 0.3 : 0.17), r * 0.43, 0.014).rotateZ(-angle),
          spring ? (i % 2 ? 0xf7aeae : 0xffe5da) : 0xfcc049,
          x + 0.58 * r * sin(angle),
          y + 0.58 * r * cos(angle),
          z,
        )
      }
      add(
        new T.SphereGeometry(r * (spring ? 0.25 : 0.41), 12, 7),
        spring ? 0xf2be57 : 0x8e5027,
        x,
        y,
        z + 0.013,
      )
    }
  }
  return finish()
}

function place(group, name, geometry, material) {
  const mesh = new T.Mesh(geometry, material)
  mesh.name = name
  group.add(mesh)
  return mesh
}

// The three apertures match the gallery wall and the recessed bookshelf in
// atelier.js. Each rivulet leaves a fine trail where the bead just passed.
function rainOnGlass(group, plan, clock) {
  const w = plan.width / 2,
    d = plan.depth / 2
  const end = galleryEdge(plan.width, plan.glass)
  const panes = [
    new T.PlaneGeometry(w - 1.28, 2.71).translate((-w - 1.08) / 2, 1.54, -d + 0.054),
    new T.PlaneGeometry(w - end - 0.1, 2.71).translate((w + end - 0.1) / 2, 1.54, -d + 0.054),
    new T.PlaneGeometry(plan.depth - 2.32, 2.71).rotateY(PI / 2).translate(-w + 0.054, 1.54, 1.06),
  ]
  if (plan.telescope) panes.splice(1,1)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock },
    vertexShader: `
      varying vec2 pane;
      void main() {
        pane=vec2(position.x+position.z,position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float clock;
      varying vec2 pane;
      float salt(float seed) { return fract(sin(seed*134.521)*127.51); }
      vec3 rain(vec2 p,float t) {
        float id=floor(p.x);
        float seed=salt(id);
        float shift=t*(.23+.41*salt(id+3.7))+seed*15.;
        float y=p.y+shift+.058*sin(shift*6.+seed*29.);
        float h=fract(y)-.18;
        float u=fract(p.x)-(.26+.48*salt(id+floor(y)*.712))
           +.036*sin(p.y*10.+seed*26.)+.012*sin(p.y*46.);
        float a=max(.004,fwidth(u)*.36);
        float tail=(1.-smoothstep(.014,.017+a,abs(u)))*
          smoothstep(-.01,.02,h)*(1.-smoothstep(.03,.54,h));
        vec2 q=vec2(u,h*5.);
        float bead=1.-smoothstep(.048,.064+a,length(q));
        float gleam=1.-smoothstep(.014,.038+a,length(q-vec2(.018,-.023)));
        return vec3(tail,bead,gleam)*(.48+.52*seed);
      }
      void main(){
        vec3 r=rain(pane*vec2(5.7,1.10),clock)
          +.65*rain(pane*vec2(9.5,1.9)+vec2(19.7,2.4),clock*.76);
        float lit=clamp(.50*r.x+1.9*r.z,0.,1.);
        vec3 rgb=mix(vec3(.29,.44,.55),vec3(.94,.994,1.),lit);
        gl_FragColor=vec4(rgb,min(.85,.044+r.x*.42+r.y*.55+r.z*.42));
      }`,
  })
  return place(group, 'Rain on glass', mergeGeometries(panes), material)
}

// One batch of soft curling ribbons. Project each vertical ribbon from its
// own cup and expand horizontally in eye space so it stays fine in profile.
function steam(group, cups, clock) {
  const positions = [],
    coords = [],
    indices = []
  cups.forEach(([x, y, z, size], i) => {
    const j = i * 4
    for (const [u, t] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      positions.push(x, y + t * size, z)
      coords.push(u, t, size, i * 1.79)
    }
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('ribbon', new T.Float32BufferAttribute(coords, 4))
  g.setIndex(indices)
  return place(
    group,
    'Morning steam',
    g,
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec4 ribbon;
      varying vec3 steam;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        eye.x+=ribbon.x*ribbon.z*.32;
        steam=ribbon.xyw;
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      uniform float clock;
      varying vec3 steam;
      float wisp(float phase,float offset){
        float p=steam.y;
        float center=offset+.06*sin(phase*1.7)+p*(.25*sin(p*8.-phase*1.64)+.27*sin(phase*.79));
        float dx=(steam.x-center)/(.068+.15*p);
        float vapour=exp(-dx*dx);
        return vapour*(.6+.4*sin(phase*2.6-10.*p));
      }
      void main(){
        float t=clock+steam.z;
        float shape=smoothstep(.0,.14,steam.y)*(1.-smoothstep(.15,.97,steam.y));
        float alpha=shape*(.41*wisp(t,-.08)+.33*wisp(t*1.08+2.,.09));
        gl_FragColor=vec4(1.,.976,.902,alpha);
      }`,
    }),
  )
}

// Warm spill on the work surface. Clip the falloff at the desk bevel.
// The soft shade bloom is part of the same draw, not another light pass.
function deskGlow(group, desks) {
  const planes = []
  for (const [seat, { x, z, task }] of desks.entries()) {
    const ground = new T.PlaneGeometry(1.68, 0.75).rotateX(-PI / 2).translate(x, 0.741, z)
    const centerX = task ? 0.378 : 0.642,
      centerZ = task ? 0.045 : 0.185
    const shade = new T.PlaneGeometry(0.6, 0.6).translate(
      x + (task ? 0.502 : 0.666),
      1.027,
      z + (task ? 0.156 : 0.202),
    )
    // A reflection travels along the monitor's upper rim. Packed with the
    // existing desk lights, invisible except during a verified exchange.
    const rim = new T.PlaneGeometry(0.6, 0.6).translate(x, 1.285, z + 0.184)
    for (const plane of [ground, shade, rim]) {
      const p = plane.attributes.position,
        uv = plane.attributes.uv
      for (let i = 0; i < 4; i++) {
        if (plane === ground) uv.setXY(i, (p.getX(i) - x - centerX) / 0.55, (p.getZ(i) - z - centerZ) / 0.46)
        else uv.setXY(i, uv.getX(i) * 2 - 1, uv.getY(i) * 2 - 1)
      }
      const channel = plane === ground ? 0 : plane === shade ? 1 : seat + 2
      plane.setAttribute('shade', new T.Float32BufferAttribute(Array(4).fill(channel), 1))
      planes.push(plane)
    }
  }
  if (!planes.length) return
  return place(
    group,
    'Amber lamp pools',
    mergeGeometries(planes),
    new T.ShaderMaterial({
      uniforms: { strength: { value: 0 }, glints: { value: new Float32Array(desks.length) } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      attribute float shade;
      uniform float glints[${desks.length}];
      varying vec4 field;
      void main(){
        float billboard=min(1.,shade);
        vec3 anchor=position-billboard*vec3(uv*.30,0.);
        float progress=0.;
        if(shade>1.5){
          float phase=glints[int(shade)-2];
          progress=abs(phase);
          anchor.x+=sign(phase)*(smoothstep(0.,1.,progress)-.5)*.53;
        }
        vec4 eye=modelViewMatrix*vec4(anchor,1.);
        eye.xy+=billboard*uv*.30;
        field=vec4(uv,shade,progress);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      uniform float strength;
      varying vec4 field;
      void main(){
        float d=dot(field.xy,field.xy);
        if(field.z>1.5){
          float fade=smoothstep(.0,.22,field.w)*(1.-smoothstep(.64,1.,field.w));
          vec2 a=abs(field.xy);
          float star=exp(-5.*(a.x+1.45*a.y+11.*a.x*a.y));
          float shine=1.6*star+.38*exp(-d*5.);
          gl_FragColor=vec4(1.,.724,.33,fade*shine*(1.-smoothstep(.6,1.,d)));
          return;
        }
        float alpha=exp(-d*3.9)*(1.-smoothstep(.55,1.,d));
        gl_FragColor=vec4(1.,.603,.225,strength*alpha*mix(.47,.32,field.z));
      }`,
    }),
  )
}

// A leaf's first vertex is its attachment. The two orthogonal morph targets
// keep that point fixed and use the same movement in the shadow pass.
function breeze(inside) {
  const foliage = []
  inside?.traverse((obj) => {
    if (!obj.isMesh || obj.material.side !== T.DoubleSide) return
    const g = obj.geometry,
      p = g.attributes.position,
      blade = 84
    if (p.count % blade || g.morphAttributes.position) return
    const a = new Float32Array(p.count * 3),
      b = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i += blade) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const phase = x * 1.7 + z * 0.93 + y * 0.43 + sin(i * 0.019)
      const sx = 0.094 * sin(phase),
        cx = 0.094 * cos(phase)
      for (let j = i; j < i + blade; j++) {
        const length = Math.hypot(p.getX(j) - x, p.getY(j) - y, p.getZ(j) - z)
        const f = length * Math.min(length * 5, 1)
        a[j * 3] = sx * f
        a[j * 3 + 1] = cx * f * 0.34
        a[j * 3 + 2] = cx * f * 0.6
        b[j * 3] = cx * f
        b[j * 3 + 1] = -sx * f * 0.34
        b[j * 3 + 2] = -sx * f * 0.6
      }
    }
    g.morphTargetsRelative = true
    g.morphAttributes.position = [new T.BufferAttribute(a, 3), new T.BufferAttribute(b, 3)]
    obj.updateMorphTargets()
    foliage.push(obj)
  })
  return (t, quiet) => {
    const scale = quiet ? 0 : 0.6 + 0.22 * sin(t * 0.75) + 0.15 * cos(t * 0.43)
    for (const mesh of foliage) {
      mesh.morphTargetInfluences[0] = scale * sin(1.38 * t)
      mesh.morphTargetInfluences[1] = scale * cos(1.38 * t)
    }
  }
}

// Three house martins alternate brief wingbeats with longer glides. Use the
// landscape stencil so no bird can cross the cutaway edge of the room.
function flock(group, plan) {
  const g = new T.BufferGeometry()
  const triangles = []
  for (let j = 0; j < 3; j++) {
    const i = j * 12
    for (const n of [0, 1, 2, 0, 2, 3, 2, 1, 4, 2, 3, 5, 1, 6, 7, 1, 7, 8, 3, 9, 10, 3, 10, 11])
      triangles.push(i + n)
  }
  const positions = new T.BufferAttribute(new Float32Array(36 * 3), 3)
  positions.setUsage(T.DynamicDrawUsage)
  g.setIndex(triangles)
  g.setAttribute('position', positions)
  const birds = place(
    group,
    'Martins over the lake',
    g,
    new T.MeshBasicMaterial({
      color: 0x475965,
      side: T.DoubleSide,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: T.EqualStencilFunc,
      stencilWriteMask: 0,
    }),
  )
  birds.frustumCulled = false
  return (t, visible) => {
    const pass = (t + 1) % 37
    birds.visible = visible && pass < 12
    if (!birds.visible) return
    for (let i = 0; i < 3; i++) {
      const u = t + i * 1.2
      const x = (pass / 12 - 0.5) * (plan.width + 8) - i * 0.43
      const y = 1.14 + 0.21 * sin(u * 0.88) + 0.07 * i
      const z = -plan.depth / 2 - 1.25 + 0.21 * cos(u) + 0.23 * i
      const flap = 0.16 + 0.65 * sin(u * 21) * Math.max(0, sin(u * 2.2))
      const bank = 0.23 * sin(u * 2.1)
      const put = (k, a, b, c) => positions.setXYZ(i * 12 + k, x + a, y + b, z + c)
      put(0, 0.1, 0.015, 0)
      put(1, 0, 0, 0.027)
      put(2, -0.084, 0, 0)
      put(3, 0, 0, -0.027)
      for (const side of [-1, 1]) {
        put(side === 1 ? 4 : 5, -0.137, 0.016, side * 0.046)
        const k = side === 1 ? 6 : 9
        const tilt = flap + side * bank
        put(k, 0.036, 0.046 + 0.07 * sin(tilt), side * 0.105)
        put(k + 1, -0.067, 0.046 + 0.2 * sin(tilt), side * (0.105 + 0.119 * cos(tilt)))
        put(k + 2, -0.055, 0.008 + 0.08 * sin(tilt), side * 0.067)
      }
    }
    positions.needsUpdate = true
  }
}
