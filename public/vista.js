import { atmosphere } from './atmosphere.js'
import * as T from './three.js'

// A continuous panorama wraps the corner. Each colour channel holds the profile
// of a separate ridge. Keep the fine relief stable when the user scrubs time.
export function ridgeMap() {
  const n = 4096,
    data = new Uint16Array(n * 4)
  const triangle = (x) => 1 - 2 * Math.abs(x - Math.floor(x) - 0.5)
  function ridge(x, peaks, roughness) {
    const relief = peaks.reduce((h, [u, y, m]) => Math.max(h, y - Math.abs(x - u) * m), 0.34)
    return (
      relief +
      roughness *
        (0.046 * triangle(x * 1.72) +
          0.024 * triangle(x * 3.73) +
          0.014 * triangle(x * 7.3) +
          0.006 * triangle(x * 15.31) +
          0.003 * triangle(x * 31))
    )
  }
  for (let i = 0; i < n; i++) {
    const x = (i / n) * 24 - 16
    const high = ridge(
      x,
      [
        [-13, 0.76, 0.21],
        [-10, 0.67, 0.21],
        [-8, 0.8, 0.28],
        [-6, 0.59, 0.22],
        [-4, 0.68, 0.25],
        [-2.42, 0.79, 0.295],
        [-1.91, 0.69, 0.31],
        [-0.76, 0.62, 0.21],
        [1.56, 0.58, 0.18],
        [3.36, 0.735, 0.206],
        [4.21, 0.646, 0.34],
        [6.54, 0.81, 0.32],
      ],
      0.72,
    )
    const low = ridge(
      x,
      [
        [-12, 0.59, 0.098],
        [-9, 0.6, 0.16],
        [-5.5, 0.61, 0.144],
        [-3.62, 0.51, 0.19],
        [-0.56, 0.563, 0.135],
        [1.34, 0.46, 0.096],
        [4.9, 0.604, 0.122],
        [7, 0.61, 0.155],
      ],
      0.38,
    )
    const hill = 0.392 + 0.026 * Math.sin(x * 2.3) + 0.033 * Math.cos(0.83 * x) + 0.013 * triangle(x * 3.2)
    const shore =
      0.324 +
      0.018 * Math.sin(x * 4) +
      0.028 * Math.cos(x * 1.1) +
      0.051 * triangle(x * 8.3) ** 1.4 * (0.6 + 0.38 * Math.sin(x * 41)) +
      0.019 * triangle(17 * x)
    for (const [j, h] of [high, low, hill, shore].entries()) data[i * 4 + j] = T.DataUtils.toHalfFloat(h)
  }
  const map = new T.DataTexture(data, n, 1, T.RGBAFormat, T.HalfFloatType)
  map.wrapS = T.MirroredRepeatWrapping
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
const vertexShader = `
 varying vec2 vista;
 uniform vec4 frame;
 varying vec2 canvasUV;
 void main(){
   canvasUV=uv;
   #ifdef HILLSIDE
   vista=(uv-.5)*frame.xy+frame.zw;
   gl_Position=vec4(position.xy,.999,1.);
   #else
   vista=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   #endif
 }
`
const noiseShader = `
 float hash(vec2 a){
   vec3 v=fract(a.xyx*vec3(.1031,.1030,.0973));
   v+=dot(v,v.yzx+33.33);
   return fract((v.x+v.y)*v.z);
 }
 float noise2(vec2 p){
   vec2 u=fract(p); u=u*u*(3.-2.*u);
   vec2 a=floor(p);
   return mix(mix(hash(a),hash(a+vec2(1.,0.)),u.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),u.x),u.y);
 }
`
const fragmentShader = `
 varying vec2 vista;
 uniform sampler2D ridge;
 uniform float drift, tilt, tick, dusk, gold, phase, winter, autumn;
 ${noiseShader}
 ${atmosphere}
 float soft(float limit,float y,float aa){
   return 1.-smoothstep(limit-aa,limit+aa,y);
 }
 vec4 heights(float x){return texture2D(ridge,vec2((16.+x)/24.,.5));}
 float segment(vec2 p,vec2 a, vec2 b,float width,float aa){
   vec2 q=p-a,v=b-a;
   return soft(width,length(q-v*clamp(dot(q,v)/dot(v,v),0.,1.)),aa);
 }
 void main(){
   if(region>.5){gl_FragColor=vec4(paintedSky(),1.);return;}
   float x=vista.x, y=vista.y+tilt;
   float aa=max(.0012,fwidth(y)*.65);
   float sx=x+drift;
   #ifdef HILLSIDE
   sx+=1.05;
   #endif
   vec2 sun=vec2(mix(-3.36,2.52,phase),.64+.26*sin(phase*3.14159));
   #ifdef HILLSIDE
   float light=length(vec2((sx-sun.x)*(.118/.56),y-sun.y));
   #else
   float light=length(vec2((sx-sun.x)*.33,y-sun.y));
   #endif
   vec3 horizon=mix(vec3(1.,.955,.861),vec3(1.,.766,.585),gold);
   vec3 azure=mix(vec3(.555,.807,.903),vec3(.909,.613,.60),gold);
   horizon=mix(horizon,vec3(.874,.684,.729),dusk);
   azure=mix(azure,vec3(.239,.301,.526),dusk);
   vec3 sky=mix(horizon,azure,smoothstep(.41,1.12,y));
   vec2 air=vec2((sx+tick*.009)*1.44,y*22.);
   float cloud=.63*noise2(air)+.26*noise2(air*2.3)+.11*noise2(air*5.5);
   sky=mix(sky,mix(vec3(1.,.982,.935),vec3(.993,.799,.718),gold),smoothstep(.49,.83,cloud)*.82*(1.-.74*dusk));
   sky+=vec3(.27,.214,.126)*exp(-light*5.)*(1.-.85*dusk);
   sky=mix(sky,vec3(1.,.993,.846),soft(.061,light,aa)*(1.-dusk));
   float stars=step(.976,hash(floor(vec2(sx*12.,y*35.))))*soft(.115,length(fract(vec2(sx*12.,y*35.))-.5),.09);
   sky+=stars*dusk*smoothstep(.66,.93,y);
   const float line=.301;
   float depth=max(0.,line-y);
   vec2 wp=vec2(x*3.,y*159.);
   float wind=noise2(wp+vec2(tick*.23,tick*.58))+.44*noise2(wp*2.85-vec2(0.,tick*.4));
   float chop=(wind-.72)*smoothstep(0.,.08,depth);
   float h=line+abs(y-line)+.049*chop;
   // Sample each ridge at a different distance, even in the lake reflection.
   float mx=sx+chop*.155;
   vec4 a=heights(mx);
   float foothills=heights(x+drift*1.22+chop*.12).g;
   float pines=heights(x+drift*1.61+chop*.076).b;
   float bank=heights(x+drift*2.04+chop*.09).a;
   float fold=noise2(vec2(mx*7.-h*17.,h*6.))*.045+.023*noise2(vec2(mx*24.,h*60.));
   float edge=mx+.26*(h-a.r);
   float face=smoothstep(-.05,.045,heights(edge+.075).r-heights(edge-.075).r+.02-fold*.65);
   #ifdef HILLSIDE
   float scree=noise2(vec2(mx*5.+h*19.,h*11.))*.56+.44*noise2(vec2(mx*16.+h*29.,h*51.));
   face=clamp(.41*face+.36*scree+.26*smoothstep(-.02,.045,heights(mx+.09).r-heights(mx-.09).r),0.,1.);
   #endif
   vec3 rock=mix(vec3(.466,.601,.724),vec3(.725,.788,.818),face);
   rock=mix(rock,vec3(.677,.498,.588)+.213*face,gold);
   float apron=.039*noise2(vec2(mx*19.+h*38.,h*7.))+.047*noise2(vec2(mx*6.-h*12.,h*20.));
   float snow=smoothstep(.698-.068*winter,.711-.068*winter,h+fold+apron-.038+face*.022);
   vec3 crest=mix(vec3(.719,.818,.912),vec3(1.,.988,.934),face);
   rock=mix(rock,crest*mix(vec3(1.),vec3(1.,.836,.725),gold),snow);
   rock=mix(horizon,rock,smoothstep(.28,.62,h)*.96);
   vec3 farHill=mix(vec3(.443,.612,.678),vec3(.718,.547,.556),gold);
   vec3 land=mix(rock,mix(horizon,farHill,.52+.44*smoothstep(.33,.56,h)),soft(foothills,h,aa));
   vec3 forest=mix(vec3(.314,.535,.529),vec3(.626,.441,.327),autumn);
   forest=mix(forest,vec3(.43,.578,.662),winter);
   forest=mix(forest,vec3(.495,.404,.493),gold*.72);
   land=mix(land,mix(forest,horizon,.29),soft(pines,h,aa));
   land=mix(land,forest*(.91+.12*noise2(vec2(mx*18.,h*3.))),soft(bank,h,aa));
   land=mix(land,vec3(.246,.286,.468),dusk*.66);
   vec3 col=mix(sky,land,soft(max(max(a.r,foothills),max(pines,bank)),h,aa));

   vec3 lake=mix(vec3(.238,.663,.708),vec3(.50,.723,.814),winter);
   lake=mix(lake,vec3(.639,.516,.656),gold);
   lake=mix(lake,vec3(.242,.285,.469),dusk);
   vec3 water=mix(col,lake,.56+.33*smoothstep(0.,.16,depth));
   float sunPath=exp(-abs((sx-sun.x)+chop*.53)*2.8);
   float flash=smoothstep(.96,1.29,wind);
   water+=(.04*wind+.16*flash)*(1.-.62*dusk);
   water=mix(water,vec3(1.,.907,.697),sunPath*(.32+flash*.66)*(.59+.41*gold)*(1.-dusk));
   col=mix(col,water,soft(line,y,aa));
   // Distant sail and a narrow wake.
   #ifdef HILLSIDE
   vec2 q=vec2((x+drift*1.9-4.52-.21*sin(tick*.085))*.211,y-.208);
   #else
   vec2 q=vec2((x+drift*1.9+1.82-.21*sin(tick*.085))*.332,y-.207);
   #endif
   float sail=soft(.085,q.y,aa)*smoothstep(0.,aa,q.y)*soft(.008,abs(q.x)+q.y*.41-.031,aa);
   sail*=smoothstep(.001,.003,abs(q.x-.005));
   col=mix(col,vec3(1.,.963,.809),sail*(1.-dusk));
   col=mix(col,vec3(.32,.326,.395),segment(q,vec2(-.038,-.006),vec2(.041,-.006),.005,aa)*(1.-dusk));
   col+=.28*segment(q,vec2(-.119,-.016),vec2(.021,-.014),.002,aa);
   #ifdef HILLSIDE
   // Mist lies in the valley. Keep the distant forest legible behind the glass.
   float haze=noise2(vec2(sx*.95+tick*.012,y*32.))*.7+noise2(vec2(sx*2.4,y*44.-tick*.01))*.3;
   float bankMist=exp(-abs(y-.38)*12.)*smoothstep(.22,.72,haze);
   vec3 vapour=mix(horizon,vec3(.95,.97,1.),.52-.44*gold);
   vapour=mix(vapour,vec3(.52,.51,.69),dusk);
   col=mix(col,vapour,.18+.53*bankMist+.42*(1.-smoothstep(-.52,.19,y)));
   col=mix(col,vapour,smoothstep(.66,1.12,y)*.24);
   #endif
   col+=.013*(hash(gl_FragCoord.xy)-.5);
   gl_FragColor=vec4(col,1.);
 }
`
// Orthographic rooms have parallel rays. Give the distant landscape a
// separate perspective horizon in screen coordinates (measured from bottom).
// The virtual lens is shifted down so the crest is visible at the usual pitch.
export function horizonAt(elevation, level = 0) {
  return 0.262 + 0.74 * Math.tan(Math.min(1.14, elevation)) + 0.029 * (1 - Math.exp(-level * 0.68))
}
export function panorama(scene, plan, season) {
  const { width, depth } = plan
  const ridge = ridgeMap()
  const uniforms = {
    ridge: { value: ridge },
    frame: { value: new T.Vector4() },
    offset: { value: 0 },
    amount: { value: 0 },
    shade: { value: 0 },
    painting: { value: null },
    region: { value: 0 },
    cover: { value: 0 },
    fogAmount: { value: 0 },
    rain: { value: 0 },
    snow: { value: 0 },
    crop: { value: new T.Vector4() },
  }
  for (const name of ['drift', 'tilt', 'tick', 'dusk', 'gold', 'phase', 'winter', 'autumn'])
    uniforms[name] = { value: 0 }
  uniforms.winter.value = Number(season === 'Winter')
  uniforms.autumn.value = Number(season === 'Autumn')
  const mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    depthWrite: false,
    depthTest: false,
    stencilWrite: true,
    stencilFunc: T.EqualStencilFunc,
    stencilRef: 1,
    stencilWriteMask: 0,
  })
  // Both modes share the ridge lookup, clock and light.
  const wide = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    depthWrite: false,
    depthTest: false,
    uniforms,
    defines: { HILLSIDE: 1 },
  })
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), wide)
  sky.frustumCulled = false
  sky.renderOrder = -11
  sky.visible = false
  sky.name = 'Alpine horizon'
  scene.add(sky)

  // Draw low clouds after the terrain, before the interior pass. They can
  // conceal the edge of the meadow but never a character or a desk.
  const mist = new T.Mesh(
    sky.geometry,
    new T.ShaderMaterial({
      vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
      varying vec2 st;
      uniform float tick,dusk,gold,layer,fogAmount,overlook,lowView;
      uniform vec4 frame;
      ${noiseShader}
      void main(){
        vec2 v=(st-.5)*frame.xy+frame.zw;
        float edge=abs(st.x-.5)*2.;
        float high=st.y-.15*edge*edge-layer*.126;
        high-=lowView*(.17-.085*edge);
        if(high>.42)discard;
        vec2 p=vec2(v.x*.71+tick*.015,v.y*8.);
        float cloud=.50*noise2(p)+.28*noise2(p*2.1-tick*.022)+.15*noise2(p*4.1)+.07*noise2(p*8.3);
        float drift=.12*(cloud-.43);
        float veil=1.-smoothstep(-.115,.175,high-drift);
        float roll=1.-smoothstep(-.11,.083,high-.14+.18*sin(4.6*st.x-tick*.023)-drift*2.);
        vec3 milk=mix(vec3(.985,.991,1.),vec3(1.,.91,.827),gold);
        vec3 tint=mix(vec3(.838,.913,.98),vec3(.922,.777,.825),gold);
        vec3 c=mix(tint,milk,smoothstep(.13,.76,cloud));
        c=mix(c,vec3(.554,.567,.731)+.14*cloud,dusk);
        float wisps=fogAmount*.38*smoothstep(.31,.71,cloud)*(1.-smoothstep(.18,.42,high));
        gl_FragColor=vec4(c,(1.-overlook)*min(.96,veil*.73+roll*.48+wisps)*(1.-smoothstep(.31,.42,high)));
      }`,
      uniforms: {
        tick: uniforms.tick,
        dusk: uniforms.dusk,
        gold: uniforms.gold,
        frame: uniforms.frame,
        lowView: { value: 0 },
        overlook: { value: 0 },
        fogAmount: uniforms.fogAmount,
        layer: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  )
  mist.frustumCulled = false
  mist.renderOrder = 10
  mist.visible = false
  mist.name = 'Valley mist'
  scene.add(mist)
  const panels = []

  mat.addEventListener('dispose', () => ridge.dispose())
  for (const side of [false, true]) {
    const span = side ? depth : width
    const geo = new T.PlaneGeometry(span, 3.02)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++)
      uv.setX(i, side ? (uv.getX(i) - 1) * span - width / 2 : (uv.getX(i) - 0.5) * width)
    const panel = new T.Mesh(geo, mat)
    panel.name = 'Lake panorama'
    panel.position.set(side ? -width / 2 : 0, 1.56, side ? 0 : -depth / 2)
    panel.rotation.y = side ? Math.PI / 2 : 0
    panel.renderOrder = -9
    panels.push(panel)
    scene.add(panel)
  }
  return function update(time, dusk, minutes = 720, az = 0.495, el = 0.51, view, climate) {
    uniforms.painting.value = climate?.painting ?? null
    uniforms.region.value = climate?.painting
      ? ({ cascadia: 1, sandiego: 2, atlantic: 3 }[climate.region] ?? 0)
      : 0
    uniforms.offset.value = climate?.offset ?? 0
    uniforms.amount.value = climate?.amount ?? 0
    uniforms.shade.value = climate?.shade ?? 0
    uniforms.cover.value = climate?.clouds ?? 0
    uniforms.fogAmount.value = climate?.fog ?? 0
    uniforms.rain.value = Number(!!climate?.rain)
    uniforms.snow.value = Number(!!climate?.snow)
    uniforms.crop.value.set(width + depth, 1, width / 2 + depth, 0)
    uniforms.tick.value = time
    uniforms.dusk.value = dusk
    uniforms.drift.value = (az - 0.495) * 1.9
    uniforms.tilt.value = (0.51 - el) * 0.24 - (plan.floor ? 0.046 : 0)
    sky.visible = mist.visible = !!view
    for (const panel of panels) panel.visible = !view
    if (view) {
      const { camera, target, level = 0 } = view
      mist.material.uniforms.layer.value = 1 - Math.exp(-level * 0.8)
      const scale = Math.max(0.8, Math.max(width / 12.6, depth / 10.4))
      const x = target.x * Math.cos(az) - target.z * Math.sin(az)
      const y =
        (target.y - 1.44) * Math.cos(el) - (target.x * Math.sin(az) + target.z * Math.cos(az)) * Math.sin(el)
      // Preserve the painted landmarks at the edges as the room moves.
      // Dolly in slowly behind the much faster desk camera.
      const horizon = horizonAt(el, level)
      mist.material.uniforms.lowView.value = 1 - T.MathUtils.smoothstep(el, 0.055, 0.31)
      mist.material.uniforms.overlook.value = T.MathUtils.smoothstep(el, 0.5, 0.93)
      mist.visible = el < 0.93
      sky.visible = el < 0.97
      const aspect = camera.right / camera.top
      const far = T.MathUtils.clamp(camera.right / (8 * scale), 0.42, 1)
      const spanX = Math.min(0.966, 0.6 + 0.37 * aspect) * (0.79 + 0.21 * far)
      const spanY = Math.min(0.99, (spanX * 1.5) / aspect)
      const u = 0.5 + (az - 0.495) * 0.108 + x * 0.018
      const waterline = climate?.region === 'sandiego' ? 0.485 : climate?.region === 'atlantic' ? 0.515 : 0.51
      const v = waterline - (horizon - 0.5) * spanY + T.MathUtils.clamp(y * 0.012, -0.058, 0.058)
      uniforms.crop.value.set(spanX, spanY, T.MathUtils.clamp(u, spanX / 2, 1 - spanX / 2), v)
      // One orthographic projection for both windows. Distant slopes move
      // more slowly than the building while the camera follows a worker.
      uniforms.frame.value.set(
        (camera.right * 1.12) / scale,
        (camera.top * 0.236) / scale,
        (x * 0.29) / scale,
        0.105 + (y * 0.091) / scale,
      )
      uniforms.tilt.value = 0.27 - (horizon - 0.5) * uniforms.frame.value.y
      uniforms.drift.value = (az - 0.495) * 3.2
    }
    uniforms.phase.value = T.MathUtils.clamp((minutes - 480) / 500, 0, 1)
    uniforms.gold.value = Math.max(
      T.MathUtils.smoothstep(minutes, 810, 980),
      0.56 * (1 - T.MathUtils.smoothstep(minutes, 480, 610)),
    )
  }
}
