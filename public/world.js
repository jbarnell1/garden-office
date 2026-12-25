import * as T from './three.js'
import { landmarks } from './landmarks.js'
import { sunlight, winterTint } from './climate.js'
import { seaLevel } from './inlet.js'
import { floorRise } from './hillside.js'

const { sin, cos, PI, exp } = Math
const shared = `
 uniform float dusk, gold, vapour, cover, shade;
 uniform vec3 sun, mist;
`

// Project the view ray onto a vertical cylinder at the outer ridge. Both
// the main eye and the reflected eye see the same shoreline in world space.
// The source is a postcard. Sample its distant hills and sky, keeping the
// painted foreground buildings out of the modelled coastal villages.
const panorama = `
 uniform sampler2D artwork;
 uniform vec4 horizon;
 uniform float waterLevel, winter;
 uniform vec2 watch;
 float seed(vec2 id){
   vec3 v=fract(id.xyx*vec3(.1031,.1030,.0973));
   v+=dot(v,v.yzx+33.33);
   return fract((v.x+v.y)*v.z);
 }
 uniform vec2 bounds;
 uniform bool cascadia;
 // The low bridge in the Cascadia painting already exists as geometry.
 // Blend the bay across its footprint while retaining the peak above it.
 vec3 coastSample(vec2 uv,vec2 dx,vec2 dy){
   float hillside=cascadia ? 1.-smoothstep(.23,.36,uv.x) : 0.;
   float shore=uv.y+.067*hillside*(1.-smoothstep(.48,.735,uv.y));
   vec3 pigment=textureGrad(artwork,vec2(uv.x,shore),dx,dy).rgb;
   if(hillside>0. && uv.y<.515){
     vec3 bay=textureGrad(artwork,vec2(.43+uv.x*.43,uv.y),dx,dy).rgb;
     pigment=mix(pigment,bay,hillside*(1.-smoothstep(.491,.515,uv.y)));
   }
   return pigment;
 }
 vec3 coastAt(float u,float y,float span,float overlap,vec2 dx,vec2 dy){
   float x=mod(u,span);
   vec2 uv=vec2(x+bounds.x,y);
   return mix(coastSample(uv+vec2(span,0.),dx,dy),coastSample(uv,dx,dy),smoothstep(0.,overlap,x));
 }
 vec3 horizonColour(vec3 d,vec3 sky){
   if(horizon.x==0. || abs(d.y)>.8)return sky;
   vec2 course=normalize(d.xz);
   float along=dot(cameraPosition.xz,course);
   float across=dot(cameraPosition.xz,vec2(-course.y,course.x));
   float distanceToWall=sqrt(max(0.,215.*215.-across*across))-along;
   vec3 hit=cameraPosition+d*(distanceToWall/length(d.xz));
   float height=(hit.y-waterLevel)/215.;
   float bearing=atan(-hit.x,-hit.z);
   // Cross-fade neighbouring sections of the same coast at the sides
   // of the panorama. Neither a clamped texture edge nor a second copy
   // of the miniature lighthouse should come into view during an orbit.
   float overlap=.085;
   float span=bounds.y-bounds.x-overlap;
   float u=(horizon.y-bearing)/horizon.z+.5-bounds.x;
   float y=horizon.x+height/horizon.w;
   // Gradients from the continuous angle keep mip levels stable at the join.
   // Behind the building the angle itself starts over, so measure it from
   // the other side there.
   float behind=atan(hit.x,hit.z);
   vec2 slope=abs(bearing)>1.5708?vec2(dFdx(behind),dFdy(behind)):vec2(dFdx(bearing),dFdy(bearing));
   vec2 dx=vec2(-slope.x/horizon.z,dFdx(y)),dy=vec2(-slope.y/horizon.z,dFdy(y));
   vec3 ink=coastAt(u,y,span,overlap,dx,dy);
   // The coast goes all the way round. Where its two ends meet behind the
   // building, each side fades into the other over the last twenty degrees.
   float meet=.5*smoothstep(2.79,3.14159,abs(bearing));
   if(meet>0.) ink=mix(ink,coastAt(u+sign(bearing)*6.2831853/horizon.z,y,span,overlap,dx,dy),meet);
   ink=pow(ink,vec3(2.2));
   float visibility=1.-smoothstep(.88,1.,y);
   float luma=dot(ink,vec3(.22,.68,.10));
   float cloud=smoothstep(.25,1.,cover);
   ink=mix(ink,vec3(.066,.108,.155)+vec3(.8,.84,.9)*luma,winter*(.61-.32*smoothstep(.52,.72,y)));
   ink=mix(ink,vec3(.69,.80,.98)*luma,cloud*.74);
   ink*=1.-.25*cloud-.12*shade;
   ink=mix(ink,ink*vec3(1.23,.7,.62)+vec3(.12,.03,.025),gold);
   ink=mix(ink,vec3(.036,.055,.14)+luma*vec3(.25,.22,.4),dusk);
   float bank=exp(-max(0.,height)*18.);
   float fog=.055+.40*bank+vapour*(.21+.18*bank);
   return mix(sky,mix(ink,mist,min(1.,fog)),visibility);
 }
`

// A sky dome follows translation only. Its colour is a function of the
// direction of each ray, so the disk remains circular on tall windows.
function dome(uniforms) {
  const sky = new T.Mesh(
    new T.SphereGeometry(750, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `
   varying vec3 ray;
   void main(){
    ray=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
      fragmentShader:
        shared +
        panorama +
        `
   varying vec3 ray;
   void main(){
    vec3 d=normalize(ray);
    float storm=smoothstep(.34,1.,cover);
    float altitude=smoothstep(.0,.61,d.y);
    vec3 blue=mix(vec3(.22,.59,.89),vec3(.74,.39,.48),gold);
    blue=mix(blue,vec3(.30,.42,.57),storm*.8);
    blue=mix(blue,vec3(.044,.071,.19),dusk);
    vec3 col=horizonColour(d,mix(mist,blue,altitude));
    float r=distance(d,sun);
    float flux=(1.-dusk)*(1.-storm*.82)*(1.-shade*.75);
    col+=vec3(1.,.59,.20)*flux*(.34*exp(-r*3.5)+.68*exp(-r*14.));
    col=mix(col,vec3(1.6,1.3,.81),flux*(1.-smoothstep(.035,.037,r)));
    vec2 cell=vec2(atan(d.x,d.z),asin(d.y))*172.;
    float star=step(.998,fract(sin(dot(floor(cell),vec2(19.7,75.61)))*46354.1));
    col+=star*(1.-smoothstep(.04,.22,length(fract(cell)-.5)))*dusk*altitude;
    // Anchor the stargazing preview to the dome rather than the viewport.
    // A full rotation spans an integer number of star cells.
    if(watch.x>0. && d.y>0.){
      float clearSky=watch.x*dusk*smoothstep(.012,.102,d.y)*(1.-storm*.88);
      vec2 p=vec2(atan(-d.x,-d.z),asin(d.y));
      vec2 stars=p*(432./6.2831853);
      vec2 id=floor(stars);
      float shine=seed(id+7.);
      vec2 point=fract(stars)-.2-.6*vec2(seed(id),seed(id+5.));
      float radius=length(point);
      float strength=step(.83,shine)*(.23+.69*pow(shine,11.));
      float glow=.67*exp(-radius*14.)+exp(-radius*radius*460.);
      glow+=step(.987,shine)*.55*exp(-64.*min(abs(point.x),abs(point.y))-7.*radius);
      vec3 indigo=mix(vec3(.129,.096,.244),vec3(.011,.017,.089),smoothstep(.0,.255,d.y));
      float mistBand=exp(-20.*abs(p.y+.32*p.x-.115));
      col=mix(col,indigo+vec3(.049,.042,.084)*mistBand,clearSky);
      col+=vec3(1.,.88,.69)*strength*glow*clearSky*(.9+.1*sin(watch.y+shine*65.));
    }
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`,
    }),
  )
  sky.name = 'Daylight dome'
  sky.renderOrder = -15
  return sky
}

// A series of connected slopes, all the way down to the water. Each
// crest has its own radius, folded flanks and a seasonally changing snowline.
function ranges(region, season, uniforms) {
  const north = region === 'cascadia' || !region,
    pacific = region === 'socal'
  const radius = [85, 137, 215]
  const shore = season === 'Dormant' ? 0x647e88 : season === 'Winter' ? 0x849aa6 : 0x508577
  const tones = pacific ? [0xcb9c75, 0xb98385, 0x847faa] : [shore, 0x577595, 0x726e9c]
  // Pale sandstone at the tide line, tawny grass above, with pockets of
  // coastal sage following folds rather than a flat band of distant brown.
  const bluff = pacific && season !== 'Winter'
  const sand = new T.Color(0xffdbac)
  const scrub = new T.Color(season === 'Spring' ? 0x748651 : 0xa49353)
  const heightScale = region === 'venice' ? 0.19 : region === 'cape' ? 0.31 : north ? 1 : pacific ? 0.7 : 0.55
  const snowLine = 31 - 23 * winterTint(season)
  const positions = [],
    colors = [],
    indices = [],
    groves = []
  const segments = 512,
    rows = 33
  const tint = new T.Color(),
    snow = new T.Color(0xfffbf9)
  for (let k = 0; k < 3; k++) {
    const base = new T.Color(tones[k])
    for (let j = 0; j <= rows; j++) {
      const t = (j / rows - 0.5) * 2
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * PI * 2
        const f = a + k * 1.82
        const fold = f + 0.059 * t * sin(f * 11) + 0.022 * t
        const crest = sin(fold * 7) + 0.49 * sin(fold * 17) + 0.27 * cos(fold * 32) + 0.14 * cos(fold * 58)
        const cone = exp(-Math.pow(Math.sin((a - 0.64) * 0.5) * 12, 2))
        const summit = k === 2 && north ? cone * 23 : 0
        const r = radius[k] + (18 + 8 * k) * t + 3 * cos(f * 8) + 2 * sin(f * 21)
        const h = (6 + 6 * k + (2.9 + k) * crest + summit) * heightScale
        const y = h * (1 - Math.pow(Math.abs(t), 1.23)) - 2
        // Pin tree roots to the same sampled surface as the shoreline.
        if (
          k === 0 &&
          region !== 'venice' &&
          region !== 'cape' &&
          (!pacific || (bluff && sin(fold * 27) + cos(fold * 44 + t * 7) > 0.31)) &&
          j >= 7 &&
          j <= 16 &&
          sin((i * 107 + j * 153) ** 2) > 0.33 &&
          y > 0.15 &&
          crest + 0.7 * sin(i * 57 + j) > -0.24
        ) {
          groves.push([-r * sin(a), y, -r * cos(a), 0.54 + sin(i * 7 + j) ** 2 * 1.38])
        }
        const index = positions.length / 3
        positions.push(-r * sin(a), y, -r * cos(a))
        const line = snowLine + 1.9 * sin(fold * 62) + 2.7 * sin(fold * 33) + 2 * cos(fold * 15)
        tint.copy(base).lerp(snow, T.MathUtils.smoothstep(y, line - 1.8, line + 1.2))
        if (k === 0 && bluff) {
          const shelf = y + 0.28 * sin(fold * 36) + 0.15 * cos(fold * 81)
          const foldLight = 0.94 + 0.15 * sin(fold * 61 + 2 * t) + 0.08 * cos(fold * 137 - t)
          tint
            .lerp(sand, 1 - T.MathUtils.smoothstep(shelf, 0.13, 0.97))
            .lerp(scrub, T.MathUtils.smoothstep(shelf, 0.86, 1.59))
            .multiplyScalar(foldLight)
        }
        colors.push(tint.r, tint.g, tint.b)
        if (i && j)
          indices.push(
            index - segments - 2,
            index - 1,
            index,
            index - segments - 2,
            index,
            index - segments - 1,
          )
      }
    }
  }
  // Draw the tree line and foothills first so the two rear ranges can
  // fill the horizon until the local artwork is ready.
  const distant = indices.splice(segments * rows * 6)
  // The far tree line shares the ridge material and draw call.
  const forest = new T.Color(
    season === 'Winter'
      ? 0xc0d7df
      : season === 'Dormant'
        ? 0x537482
        : season === 'Autumn'
          ? 0xaa8260
          : 0x366964,
  )
  if (bluff) forest.set(0x556849)
  for (const [x, y, z, h] of groves) {
    // A low rounded scrub canopy, leaving the bridge visible beyond it.
    if (bluff) {
      const start = positions.length / 3
      for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i < 6; i++) {
          const angle = (i * PI) / 3
          const r = h * (layer ? 0.52 : 0.89)
          positions.push(x + r * cos(angle), y + (layer ? 0.36 * h : -0.39), z + r * sin(angle))
          const value = layer ? 1.13 : 0.56
          colors.push(forest.r * value, forest.g * value, forest.b * value)
          if (!layer) continue
          const a = start + i,
            b = start + ((i + 1) % 6)
          indices.push(a, a + 6, b, b, a + 6, b + 6, a + 6, start + 12, b + 6)
        }
      }
      positions.push(x, y + 0.49 * h, z)
      colors.push(forest.r * 1.74, forest.g * 1.68, forest.b * 1.4)
      continue
    }
    const start = positions.length / 3
    const r = h * 0.41
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * PI) / 5
      positions.push(x + r * cos(angle), y - 0.43, z + r * sin(angle))
      colors.push(forest.r * 0.57, forest.g * 0.66, forest.b * 0.72)
      indices.push(start + i, start + 5, start + ((i + 1) % 5))
    }
    positions.push(x, y + h, z)
    colors.push(forest.r, forest.g, forest.b)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.userData.foothills = indices.length
  g.setIndex(indices.concat(distant))
  g.computeVertexNormals()
  const ridges = new T.Mesh(
    g,
    new T.ShaderMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      uniforms,
      vertexShader:
        shared +
        `
   varying vec3 hue;
   void main(){
    float sunlight=max(0.,dot(normal,sun))*(1.-shade*.7);
    vec3 lit=vec3(.54,.62,.81)+sunlight*mix(vec3(.64,.60,.5),vec3(.99,.49,.22),gold);
    float range=length(position.xz);
    float low=exp(-max(position.y,0.)*.147);
    float air=.09+.40*smoothstep(53.,245.,range)+.23*low+vapour*(.31+.27*low);
    float bank=sin(position.x*.15+position.z*.08)+sin(position.x*.061-position.z*.19);
    float veil=low*smoothstep(-.7,1.9,bank)*(.12+vapour*.32);
    vec3 slope=color*lit*(1.-.7*dusk);
    slope*=1.-cover*.24*smoothstep(.0,2.,bank);
    hue=mix(slope,mist,clamp(air+veil,.0,.975));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
      fragmentShader: `
   varying vec3 hue;
   void main(){
    gl_FragColor=vec4(hue,1.);
    #include <colorspace_fragment>
   }`,
    }),
  )
  ridges.name = 'Coastal ranges'
  return ridges
}

// Sculpt a continuous soft outline from overlapping cloud lobes. A single
// surface keeps the underside smooth as the sun crosses behind a bank.
function cloudShape(seed) {
  const g = new T.SphereGeometry(1, 64, 28)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const ridge =
      sin(x * 10 + seed + z * 3) + 0.39 * cos(18 * x - 2 * seed + z * 5) + 0.14 * sin(29 * x + z * 11)
    const top = y > 0 ? y * (0.32 + 0.079 * ridge + 0.052 * cos(x * 5 + seed)) : 0.124 * y
    p.setXYZ(i, x, top + 0.016 * sin(7 * x + seed), z * (0.31 + 0.047 * ridge))
  }
  g.computeVertexNormals()
  return g
}

function clouds(root, uniforms) {
  const shapes = [0, 1, 2].map(cloudShape)
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader:
      shared +
      `
   varying vec3 hue;
   void main(){
    vec3 n=normalize(normalMatrix*normal);
    vec3 light=mat3(viewMatrix)*sun;
    float facing=dot(normalize(normal),vec3(0.,1.,0.));
    float t=smoothstep(-.88,.85,facing+.53*dot(n,light)+position.y);
    vec3 pearl=mix(vec3(1.08,1.04,.97),vec3(1.25,.86,.48),gold);
    vec3 lavender=mix(vec3(.64,.74,.87),vec3(.74,.45,.56),gold);
    // Once the sun is down only the sky lights them, so the gold drains away.
    float set=smoothstep(.45,1.,dusk);
    pearl=mix(pearl,vec3(1.2,1.17,1.45),set);
    lavender=mix(lavender,vec3(.72,.72,1.05),set);
    vec3 col=mix(lavender,pearl,t)*(1.-smoothstep(.5,1.,cover)*.34);
    hue=mix(col*(1.-.65*dusk),mist,.22+.3*set);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
    fragmentShader: `
   varying vec3 hue;
   void main(){
    gl_FragColor=vec4(hue,1.);
    #include <colorspace_fragment>
   }`,
  })
  const banks = []
  for (let i = 0; i < 29; i++) {
    const bank = new T.Mesh(shapes[i % 3], material)
    bank.name = 'Cumulus'
    root.add(bank)
    banks.push(bank)
  }
  const passing = banks.pop()
  passing.name = 'Passing cloud'
  return (clock, air, painted) => {
    const cover = air?.clouds ?? 0.4
    banks.forEach((b, i) => {
      const angle = (i % 14) * 0.45 - 0.18 + Math.floor(i / 14) * 0.095 + 0.062 * sin(i * 17) + clock * 0.0011
      const r = i < 14 ? 148 : 263
      const size = r * (0.093 + 0.052 * sin(i * 8) ** 2) * (0.42 + cover * 1.42)
      b.visible = (!painted || i < 14) && (cover > 0.1 || i % 3 === 0)
      b.position.set(
        -sin(angle) * r,
        r * (i < 14 ? 0.254 + (painted ? 0.022 : 0) + 0.077 * cos(5 * i) : 0.128 + 0.043 * cos(8 * i)),
        -cos(angle) * r,
      )
      b.rotation.y = angle
      b.scale.setScalar(size)
    })
    const dir = uniforms.sun.value
    passing.visible = air?.amount > 0
    passing.position.copy(dir).multiplyScalar(185)
    const angle = Math.atan2(-dir.x, -dir.z)
    passing.position.x += cos(angle) * (air?.offset ?? 0) * 218
    passing.position.z -= sin(angle) * (air?.offset ?? 0) * 218
    passing.rotation.y = angle
    passing.scale.setScalar(30 * (air?.amount ?? 0))
  }
}

// Only distant objects take part in the reflection pass. Excluding the
// inlet itself prevents reading from the texture while it is being drawn.
function reflections(scene, root, sky, inlet) {
  const buffer = new T.WebGLRenderTarget(448, 320)
  inlet.material.uniforms.reflection.value = buffer.texture
  inlet.material.addEventListener('dispose', () => buffer.dispose())
  const eye = new T.PerspectiveCamera(),
    look = new T.Vector3()
  root.traverse((o) => o.layers.enable(1))
  sky.layers.enable(1)
  const previous = new T.Matrix4()
  let last = -Infinity,
    lastLight
  return (renderer, camera, clock, light) => {
    if (!renderer) return
    if (
      lastLight === light &&
      previous.equals(camera.matrixWorld) &&
      camera.zoom === eye.zoom &&
      camera.aspect === eye.aspect &&
      Math.abs(clock - last) < 0.2
    )
      return
    last = clock
    lastLight = light
    previous.copy(camera.matrixWorld)
    eye.copy(camera)
    eye.layers.set(1)
    eye.position.y = 2 * root.position.y - camera.position.y
    camera.getWorldDirection(look)
    look.y *= -1
    eye.lookAt(look.add(eye.position))
    sky.position.copy(eye.position)
    const saved = renderer.getRenderTarget()
    renderer.setRenderTarget(buffer)
    renderer.clear()
    renderer.render(scene, eye)
    renderer.setRenderTarget(saved)
    sky.position.copy(camera.position)
  }
}

export function world(scene, region, season) {
  const root = new T.Group()
  root.name = 'Outer coast'
  const uniforms = { sun: { value: new T.Vector3() }, mist: { value: new T.Color() } }
  for (const key of ['gold', 'dusk', 'vapour', 'cover', 'shade']) uniforms[key] = { value: 0 }
  // Waterline, centre bearing, angular spread, vertical spread and the
  // horizontal interval containing the distant portion of each postcard.
  const framing = {
    kyoto: [0.482, 0.48, 1.46, 0.68, 0.035, 0.97],
    venice: [0.46, 0.5, 1.36, 0.628, 0.02, 0.985],
    cape: [0.507, 0.5, 1.52, 0.683, 0.025, 0.978],
    cascadia: [0.501, 0.012, 1.8, 0.66, 0.015, 0.774],
    socal: [0.49, 0.48, 1.88, 1.03, 0.126, 0.858],
    atlantic: [0.518, 0.495, 2.64, 1.14, 0.227, 0.781],
  }[region]
  const horizon = new T.Vector4()
  const bounds = new T.Vector2()
  if (framing) bounds.fromArray(framing, 4)
  const inlet = scene.getObjectByName('Tidal inlet')
  const sky = dome({
    ...uniforms,
    artwork: { value: null },
    watch: { value: new T.Vector2() },
    winter: { value: winterTint(season) },
    bounds: { value: bounds },
    cascadia: { value: region === 'cascadia' },
    horizon: { value: horizon },
    waterLevel: { value: 0 },
  })
  const sun = new T.DirectionalLight(0xfff3ce, 2.12)
  const fill = new T.HemisphereLight(0xfff9fb, 0xe1d4e4, 1.95)
  const terrain = ranges(region, season, uniforms)
  root.add(terrain, sun, sun.target, fill)
  const animate = landmarks(root, region, season)
  const drift = clouds(root, uniforms)
  scene.add(root, sky)
  const reflect = reflections(scene, root, sky, inlet)
  const fog = new T.Fog(0xffffff, 21, 154)
  const storm = new T.Color(0xb7c8d8),
    warm = new T.Color(0xffcca6),
    evening = new T.Color(0x8c829f)
  return (clock, dusk, minutes, view, air) => {
    root.visible = sky.visible = !!view
    if (!view) return
    root.position.y = seaLevel - (view.rise ?? floorRise(view.level ?? 0))
    const texture = framing ? air?.painting : null
    const g = terrain.geometry
    g.setDrawRange(0, texture ? g.userData.foothills : g.index.count)
    inlet.material.uniforms.painted.value = texture ? 1 : 0
    if (texture) horizon.fromArray(framing)
    else horizon.set(0, 0, 0, 0)
    sky.material.uniforms.artwork.value = texture ?? null
    sky.material.uniforms.watch.value.set(air?.skyWatch ?? 0, clock)
    sky.material.uniforms.waterLevel.value = root.position.y
    sky.position.copy(view.camera.position)
    const dir = sunlight(uniforms.sun.value, minutes)
    const gold = Math.max(
      T.MathUtils.smoothstep(minutes, 810, 980),
      0.56 * (1 - T.MathUtils.smoothstep(minutes, 480, 610)),
    )
    const vapour = air?.fog ?? 0
    const shade = air?.shade ?? 0
    uniforms.gold.value = gold
    uniforms.dusk.value = dusk
    uniforms.vapour.value = vapour
    uniforms.cover.value = air?.clouds ?? 0
    uniforms.shade.value = shade
    sun.position.copy(dir)
    sun.intensity = 2.44 * (air?.direct ?? 1) * (1 - 0.8 * shade) * (1 - dusk)
    sun.color.set(0xfff3ce).lerp(warm, gold)
    fill.intensity = 1.94 - 1.25 * dusk
    const mist = uniforms.mist.value
      .set(0xe4f1f7)
      .lerp(warm, gold)
      .lerp(storm, T.MathUtils.smoothstep(air?.clouds ?? 0, 0.52, 1) * 0.8)
      .lerp(evening, dusk)
    fog.color.copy(mist)
    fog.near = 22
    fog.far = 158 - 83 * vapour
    scene.fog = fog
    animate(clock, dusk, air)
    drift(clock, air, !!texture)
    reflect(
      view.renderer,
      view.camera,
      clock,
      [minutes, vapour, air?.clouds, root.position.y, texture?.id].join('/'),
    )
  }
}
