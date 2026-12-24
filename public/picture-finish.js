import * as T from './three.js'

// The last step of a frame. It copies the finished picture and its depth,
// then adds what a surface material cannot see: the dark of a corner, sun
// caught in the air of the room, and a small spill of light around a lamp.
// Without the copy the original picture stays exactly as it was drawn.
const vertexShader = `varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`

const shared = `
varying vec2 st;
uniform sampler2D depth;
uniform mat4 unproject;
float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 seen(vec2 at){
  vec4 p=unproject*vec4(vec3(at,texture2D(depth,at).x)*2.-1.,1.);
  return p.xyz/p.w;
}
// Metres from the lens in sixteen bits, for an edge-aware blur.
vec2 pack(float z){z=clamp(z/80.,0.,.9999)*255.;return vec2(floor(z)/255.,fract(z));}
float unpack(vec2 v){return (v.x*255.+v.y)/255.*80.;}
`

const gather = shared + `
#include <packing>
uniform vec2 size;
uniform float scale, density;
uniform mat4 world, toSun;
uniform sampler2D sunMap;
uniform vec3 eye, low, high, sunward;
void main(){
  vec3 p=seen(st);
  float z=-p.z;
  if(z>70.){gl_FragColor=vec4(1.,0.,pack(79.9));return;}
  vec2 px=1./size;
  // Take each slope from the nearer neighbour, so an edge keeps its normal.
  vec3 r=seen(st+vec2(px.x,0.))-p,l=p-seen(st-vec2(px.x,0.));
  vec3 u=seen(st+vec2(0.,px.y))-p,d=p-seen(st-vec2(0.,px.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
  float jitter=hash(gl_FragCoord.xy);
  float reach=.42, spin=jitter*6.2831853;
  float radius=min(.11,reach*scale/z);
  float closed=0.;
  for(int i=0;i<11;i++){
    float t=(float(i)+.5)/11.;
    float a=spin+float(i)*2.399963;
    vec3 v=seen(st+radius*t*vec2(cos(a)*size.y/size.x,sin(a)))-p;
    float far=length(v);
    // Measure the angle above the surface, so thin slats do not turn black.
    closed+=max(0.,(dot(v,n)-.006-.0011*z)/(far+.02)-.1)*max(0.,1.-far/reach);
  }
  float open=clamp(1.-closed*.26,0.,1.);
  open=mix(open,1.,smoothstep(26.,62.,z));

  float glow=0.;
  if(density>0.){
    vec3 far=(world*vec4(p,1.)).xyz, ray=far-eye;
    vec3 a=(low-eye)/ray, b=(high-eye)/ray;
    vec3 lo=min(a,b), hi=max(a,b);
    float from=max(0.,max(lo.x,max(lo.y,lo.z))), to=min(1.,min(hi.x,min(hi.y,hi.z)));
    if(to>from){
      float path=(to-from)*length(ray);
      for(int i=0;i<16;i++){
        vec3 q=eye+ray*mix(from,to,(float(i)+jitter)/16.);
        vec4 c=toSun*vec4(q,1.);
        float open=step(c.z-.0004,unpackRGBAToDepth(texture2D(sunMap,c.xy)));
        glow+=open*exp(-.42*max(0.,q.y));
      }
      // Dust scatters most light onward, so look toward the sun to see it.
      float facing=dot(normalize(ray),sunward);
      float phase=.38+.62*pow(max(0.,.5+.5*facing),3.);
      glow=1.-exp(-glow/16.*path*density*phase);
    }
  }
  gl_FragColor=vec4(open,glow,pack(z));
}`

const blur = shared + `
uniform sampler2D source;
uniform vec2 direction;
void main(){
  vec4 c=texture2D(source,st);
  float z=unpack(c.ba), sum=1.;
  vec2 v=c.rg;
  for(int i=1;i<4;i++)for(int s=-1;s<2;s+=2){
    vec4 q=texture2D(source,st+direction*float(i*s));
    float w=exp(-float(i*i)*.09)*max(0.,1.-abs(unpack(q.ba)-z)/(.05+.018*z));
    v+=q.rg*w;sum+=w;
  }
  gl_FragColor=vec4(v/sum,c.ba);
}`

const bright = `varying vec2 st;
uniform sampler2D source;
uniform vec2 direction;
uniform bool first;
void main(){
  vec3 v=vec3(0.);
  float sum=0.;
  for(int i=-3;i<4;i++){
    float w=exp(-float(i*i)*.16);
    vec3 c=texture2D(source,st+direction*float(i)*1.5).rgb;
    // Lamps, fire and lit petals. A pale wall or sky is not a light source.
    if(first){float top=max(c.r,max(c.g,c.b));c*=smoothstep(.8,1.,top)*smoothstep(.06,.4,top-min(c.r,min(c.g,c.b)));}
    v+=c*w;sum+=w;
  }
  gl_FragColor=vec4(v/sum,1.);
}`

const develop = shared + `
uniform sampler2D picture,air,spill;
uniform vec2 size,coarse;
uniform vec3 beam;
uniform float dusk,ratio;
uniform vec4 parts;
void main(){
  vec4 source=texture2D(picture,st);
  vec3 c=source.rgb;
  // Join the half-size light to full-size edges.
  float z=-seen(st).z, sum=.0001;
  vec2 v=vec2(0.),cell=st*coarse-.5,f=fract(cell);
  cell=(floor(cell)+.5)/coarse;
  for(int i=0;i<4;i++){
    vec2 o=vec2(float(i&1),float(i>>1));
    vec4 q=texture2D(air,cell+o/coarse);
    vec2 b=mix(1.-f,f,o);
    float w=(b.x*b.y+.001)/(.02+abs(unpack(q.ba)-min(z,79.9)));
    v+=q.rg*w;sum+=w;
  }
  v/=sum;
  // Shade takes the warm color of the timber around it, never plain gray.
  float shade=(1.-min(1.,v.x))*parts.x*(1.-.35*dusk);
  c*=mix(vec3(1.),vec3(.30,.19,.22),shade);
  c+=beam*v.y*parts.y*(1.-.55*c);
  c+=texture2D(spill,st).rgb*parts.z*(.5+.45*dusk)*(1.-c);
  // A gentle print: rounder contrast, plum shadows and honeyed highlights.
  float luma=dot(c,vec3(.2126,.7152,.0722));
  // Evening rooms are already deep, so they keep more of their own light.
  vec3 print=mix(c,c*c*(3.-2.*c),.17*(1.-.8*dusk));
  print=mix(vec3(luma),print,1.075);
  print+=(1.-smoothstep(0.,.46,luma))*vec3(.006,-.004,.013);
  print*=mix(vec3(1.),vec3(1.018,1.004,.972),smoothstep(.45,.95,luma)*(1.-dusk));
  vec2 edge=(st-.5)*vec2(min(1.3,ratio),1.);
  print*=1.-(.17-.08*dusk)*smoothstep(.36,.95,length(edge));
  c=mix(c,print,parts.w);
  c+=(hash(gl_FragCoord.xy)-.5)/255.;
  gl_FragColor=vec4(mix(source.rgb,clamp(c,0.,1.),source.a),source.a);
}`

// A slower computer keeps its smooth movement and gives up the finish. The
// studio chooses 15 to 60 pictures a second, so judge each gap against the
// rate it asked for. A long gap is a resting office, not a slow one.
export function framePace({ slow = 45, rest = 250, patience = 40 } = {}) {
  let last,
    allowed = slow,
    late = 0
  return {
    ask(hz) {
      if (hz) allowed = Math.max(slow, 1600 / hz)
      else last = undefined
    },
    keepsUp(now) {
      const gap = now - (last ?? now)
      last = now
      if (gap < rest) late = gap > allowed ? late + 1 : Math.max(0, late - 2)
      return late < patience
    },
  }
}

export function pictureFinish(renderer) {
  const gl = renderer.getContext()
  const size = new T.Vector2(),
    half = new T.Vector2()
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const screen = new T.Scene().add(quad)
  const common = { depth: { value: null }, unproject: { value: new T.Matrix4() } }
  const pass = (fragmentShader, uniforms) =>
    new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: T.NoBlending })
  const see = pass(gather, {
    ...common,
    size: { value: half },
    scale: { value: 1 },
    density: { value: 0 },
    world: { value: new T.Matrix4() },
    toSun: { value: new T.Matrix4() },
    sunMap: { value: null },
    eye: { value: new T.Vector3() },
    low: { value: new T.Vector3() },
    high: { value: new T.Vector3() },
    sunward: { value: new T.Vector3() },
  })
  const soften = pass(blur, { ...common, source: { value: null }, direction: { value: new T.Vector2() } })
  const glint = pass(bright, { source: { value: null }, direction: { value: new T.Vector2() }, first: { value: true } })
  const print = pass(develop, {
    ...common,
    size: { value: size },
    coarse: { value: half },
    picture: { value: null },
    air: { value: null },
    spill: { value: null },
    beam: { value: new T.Color() },
    dusk: { value: 0 },
    ratio: { value: 1 },
    // Shade, shafts, spill and color, each from 0 to 1.
    parts: { value: new T.Vector4(1, 1, 1, 1) },
  })
  let copy,
    light,
    lamps,
    asked = false,
    failed = false
  const sheet = (w, h) => new T.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false })
  function release() {
    for (const target of [copy, ...(light ?? []), ...(lamps ?? [])]) {
      target?.depthTexture?.dispose()
      target?.dispose()
    }
    copy = light = lamps = undefined
  }
  function fit() {
    renderer.getDrawingBufferSize(size)
    if (copy?.width === size.x && copy.height === size.y) return
    release()
    asked = false
    copy = new T.WebGLRenderTarget(size.x, size.y, { stencilBuffer: true })
    copy.depthTexture = new T.DepthTexture(size.x, size.y, T.UnsignedInt248Type)
    copy.depthTexture.format = T.DepthStencilFormat
    half.set(Math.ceil(size.x / 2), Math.ceil(size.y / 2))
    light = [sheet(half.x, half.y), sheet(half.x, half.y)]
    lamps = [0, 1].map(() => sheet(Math.ceil(size.x / 4), Math.ceil(size.y / 4)))
    renderer.initRenderTarget(copy)
  }
  function take() {
    const { state, properties } = renderer
    const { __webglFramebuffer: frame } = properties.get(copy)
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame)
    const { x, y } = size
    gl.blitFramebuffer(0, 0, x, y, 0, 0, x, y, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST)
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
  }
  function draw(material, target = null) {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(screen, eye)
  }
  // `air` describes the room the sun shines into. Leave it out for a view
  // with no single room, such as the whole building.
  const pace = framePace()
  finish.ask = pace.ask
  return finish
  function finish({ camera, dusk = 0, sun, air, parts }) {
    if (failed) return
    if (!pace.keepsUp(performance.now())) {
      failed = true
      release()
      return
    }
    fit()
    if (!size.x || !size.y) return
    // Not every browser lets a page read the depth of its own canvas. Ask
    // once per size, then trust the answer.
    if (!asked) while (gl.getError()) if (gl.isContextLost()) return
    take()
    if (!asked) {
      asked = true
      if (gl.getError()) {
        failed = true
        release()
        return
      }
    }
    common.depth.value = copy.depthTexture
    common.unproject.value.copy(camera.projectionMatrixInverse)
    const set = see.uniforms
    set.scale.value = 0.5 * camera.projectionMatrix.elements[5]
    set.world.value.copy(camera.matrixWorld)
    set.eye.value.setFromMatrixPosition(camera.matrixWorld)
    const map = sun?.shadow.map?.texture
    set.density.value = map && air ? air.density : 0
    if (map && air) {
      set.sunMap.value = map
      set.toSun.value.copy(sun.shadow.matrix)
      set.sunward.value.copy(sun.position).sub(sun.target.position).normalize()
      set.low.value.set(...air.low)
      set.high.value.set(...air.high)
      print.uniforms.beam.value.copy(sun.color)
    }
    const clearing = renderer.autoClear
    renderer.autoClear = false
    draw(see, light[0])
    soften.uniforms.source.value = light[0].texture
    soften.uniforms.direction.value.set(1 / half.x, 0)
    draw(soften, light[1])
    soften.uniforms.source.value = light[1].texture
    soften.uniforms.direction.value.set(0, 1 / half.y)
    draw(soften, light[0])
    glint.uniforms.first.value = true
    glint.uniforms.source.value = copy.texture
    glint.uniforms.direction.value.set(4 / size.x, 0)
    draw(glint, lamps[0])
    glint.uniforms.first.value = false
    for (let i = 0; i < 3; i++) {
      const [a, b] = i % 2 ? [1, 0] : [0, 1]
      glint.uniforms.source.value = lamps[a].texture
      const step = (4 * (1 + i)) / 1.4
      glint.uniforms.direction.value.set(i === 1 ? step / size.x : 0, i === 1 ? 0 : step / size.y)
      draw(glint, lamps[b])
    }
    print.uniforms.dusk.value = dusk
    print.uniforms.ratio.value = size.x / size.y
    print.uniforms.picture.value = copy.texture
    print.uniforms.air.value = light[0].texture
    print.uniforms.spill.value = lamps[1].texture
    if (parts) print.uniforms.parts.value.set(...parts)
    draw(print)
    renderer.autoClear = clearing
  }
}
