import * as T from './three.js'

// Integrate sunlight in thin horizontal layers. The depth buffer stops each
// layer at real furniture, so glow behind a person cannot cover their face.
export function windowLight(room, plan) {
  const count = 14
  const uniforms = {
    extent: { value: new T.Vector2(plan.width / 2, plan.depth / 2) },
    wallEnd: { value: plan.glass ? Math.min(1.18, plan.width / 2 - 4.08) : 1.18 },
    direction: { value: new T.Vector3() },
    density: { value: 0 },
    band: { value: new T.Vector2() },
    tint: { value: new T.Color() },
  }
  const volume = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(plan.width, plan.depth))
  volume.instanceCount = count
  const material = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
     varying vec3 point;
     void main(){
       point=vec3(position.x,.08+float(gl_InstanceID)*.205,position.y);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
     }`,
    fragmentShader: `
    varying vec3 point;
    uniform vec2 extent,band;
    uniform vec3 direction,tint;
    uniform float density,wallEnd;
    float pane(float q,float lo,float hi){
      float u=q-lo,w=hi-lo;
      float bay=w/max(1.,floor(w*.5+.5));
      float edge=abs(fract(u/bay)-.5)*bay;
      return smoothstep(.03,.23,min(u,w-u))*smoothstep(.018,.22,bay*.5-edge)*(.48+.52*smoothstep(.012,.12,edge));
    }
    void main(){
      // Back-project this volume sample onto the two glazed facades.
      float back=(point.z+extent.y-.075)/max(.001,-direction.z);
      float side=direction.x<0.?(point.x+extent.x-.075)/(-direction.x):1000.;
      float t=min(back,side);
      vec3 hit=point+t*direction;
      if(t<0.||hit.y>2.94)discard;
      float opening=side<back?pane(hit.z,-extent.y+2.22,extent.y-.1):
        pane(hit.x,-extent.x+.1,-1.18)+pane(hit.x,wallEnd,extent.x-.1);
      float window=smoothstep(.17,.45,hit.y)*(1.-smoothstep(2.68,2.94,hit.y));
      window*=.58+.42*smoothstep(.02,.12,abs(hit.y-2.4));
      float shadow=band.y*(1.-smoothstep(.056,.14,abs(point.x*.009+point.z*.003-band.x)));
      gl_FragColor=vec4(tint,opening*window*density*exp(-.27*t)*(1.-shadow));
    }`,
  })
  const shafts = new T.Mesh(volume, material)
  shafts.frustumCulled = false
  shafts.name = 'Window light'
  room.add(shafts)
  return (sun, air, dusk) => {
    uniforms.direction.value.copy(sun.position).normalize()
    uniforms.band.value.set(air?.offset ?? 0, air?.amount ?? 0)
    uniforms.tint.value.copy(sun.color)
    uniforms.density.value =
      (1 - dusk) * (0.016 + 0.028 * (air?.fog ?? 0)) * (air?.direct ?? 1) * (1 - 0.64 * (air?.shade ?? 0))
    shafts.visible = uniforms.density.value > 0.001
  }
}
