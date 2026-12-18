import * as T from './three.js'
const { sin, cos } = Math
export const waterLevel = 0.156
const smooth = T.MathUtils.smoothstep

// The bank and bed are one continuous opaque mesh. Water only shows
// where its plane intersects the depression, including around the islands.
export function shore(region, x, z) {
  if (region === 'venice') return Math.max(Math.abs(z) * 1.71, Math.abs(x) * 0.68)
  if (region === 'cape') {
    const c = x + 0.115 * sin(z * 5) + 0.15 * z
    return Math.min(
      Math.hypot(c / 0.45, (z - 0.49) / 0.92),
      Math.hypot((x - 0.23) / 0.94, (z - 0.79) / 0.307),
    )
  }
  const u = (x - 0.045) / 1.369
  return (
    Math.hypot(u, (z + 0.041 * cos(5 * x) + 0.052 * sin(x * 3)) / 0.697) +
    0.049 * sin(x * 6 + z * 7) +
    0.036 * cos(7 * z - 4 * x)
  )
}

export function gardenWater(k, root, region) {
  const lagoon = region === 'venice',
    cove = region === 'cape'
  const sand = cove ? 0xf6d8ab : 0x819651
  const deep = new T.Color(cove ? 0x217a89 : lagoon ? 0x225965 : 0x155456)
  const jade = new T.Color(cove ? 0x47c5bd : lagoon ? 0x47a9ac : 0x3a9d93)
  const pale = new T.Color(cove ? 0xc1ebca : lagoon ? 0x75d1bf : 0x81b786)
  const floor = new T.PlaneGeometry(3.176, 1.762, 56, 30).rotateX(-Math.PI / 2)
  const p = floor.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      q = shore(region, x, z)
    const edge = Math.max(smooth(Math.abs(x), 1.455, 1.588), smooth(Math.abs(z), 0.802, 0.881))
    const r = Math.max(q, edge * 1.2)
    const grain = sin(14 * x + 2 * cos(8 * z)) * sin(17 * z - 2 * cos(x * 5))
    const bank = smooth(r, 0.76, 1.115)
    const ground = 0.012 + 0.197 * bank + 0.013 * grain * bank
    p.setY(i, ground)
    const color = deep
      .clone()
      .lerp(jade, smooth(r, 0.04, 0.69))
      .lerp(pale, smooth(r, 0.64, 0.93))
    color.lerp(new T.Color(sand), smooth(r, 0.954, 1.068))
    const shade =
      region === 'kyoto'
        ? 0.52 * Math.exp(-((x + 0.91) ** 2) * 15)
        : lagoon
          ? 0.62 * Math.exp(-z * z * 19)
          : 0
    color.multiplyScalar(
      (0.946 + 0.074 * grain + 0.055 * sin(i * 31)) *
        (1 - shade) *
        (1 - 0.31 * smooth(r, 0.86, 1.01) + 0.27 * smooth(r, 1, 1.16)),
    )
    color.toArray(colors, 3 * i)
  }
  floor.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  floor.computeVertexNormals()
  k.add(floor, 0, 0, 0, 0)
  const uniforms = {
    clock: { value: 0 },
    sun: { value: 1 },
    pool: { value: cove ? 2 : lagoon ? 1 : 0 },
    shoal: { value: Array.from({ length: 3 }, () => new T.Vector3(9, 9, 0)) },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 ground;
   void main(){ground=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 ground;
    uniform float clock,sun,pool;
    uniform vec3 shoal[3];
    float wake(vec2 point,float size){
      float d=length(ground-point);
      return (1.-smoothstep(.0,size,d))*smoothstep(.88,1.,cos(d*53.-clock*2.7));
    }
    void main(){
      vec2 p=ground;
      float t=clock*.56;
      float a=sin(p.x*10.+sin(p.y*21.+t)+t*.54)+cos(p.y*23.+1.4*sin(7.*p.x-t)-t*.34);
      float b=sin(p.y*58.+1.4*sin(p.x*11.+t)+a-t*.87);
      float shimmer=smoothstep(.81,.99,b)*smoothstep(.41,1.72,a);
      float caustic=1.-smoothstep(.018,.118,abs(a+.34*b));
      float light=.16+.064*b+.043*a+.093*caustic;
      float ripple=0.;
      float shade=0.;float clear=0.;
      if(pool<.5){
        ripple=wake(vec2(.79,-.351),.48);
        for(int i=0;i<3;i++){
          vec2 v=p-shoal[i].xy;
          float r=shoal[i].z;
          vec2 s=mat2(cos(r),sin(r),-sin(r),cos(r))*(v-vec2(.042,.054));
          shade+=.28*(1.-smoothstep(.01,.114,length(s*vec2(1.25,.64))));
          clear+=1.-smoothstep(.099,.166,length((mat2(cos(r),sin(r),-sin(r),cos(r))*v)*vec2(1.19,.608)));
          ripple+=.46*wake(shoal[i].xy+vec2(sin(r),cos(r))*.15,.177);
        }
      }else if(pool<1.5){
        ripple=wake(vec2(-1.27,-.21),.32)+wake(vec2(1.27,-.21),.32);
        shade=.21*(1.-smoothstep(.05,.36,abs(p.y)));
      }else{
        ripple=.46*wake(vec2(.24,.65),.61);
      }
      float sparkle=clamp(.85*ripple+shimmer,0.,1.);
      vec3 pigment=mix(vec3(.046,.36,.374),vec3(.52,.924,.878),clamp(light*1.66,0.,1.));
      pigment=mix(pigment,vec3(.018,.132,.146),min(1.,shade*2.3));
      pigment=mix(pigment,vec3(.965,.996,.895),sparkle);
      gl_FragColor=vec4(pigment*sun,clamp(.103+light*.23+sparkle*.51+shade,.07,.73)*(1.-.88*min(clear,1.)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const fish = root.children.filter((o) => o.name === 'Koi')
  const water = new T.Mesh(new T.PlaneGeometry(3.16, 1.74).rotateX(-Math.PI / 2), material)
  water.name = 'Garden water'
  water.position.y = waterLevel
  root.add(water)
  return (time, dusk = 0) => {
    uniforms.clock.value = time
    uniforms.sun.value = 1 - 0.72 * dusk
    for (let i = 0; i < 3; i++) {
      const koi = fish[i]
      if (koi) uniforms.shoal.value[i].set(koi.position.x, koi.position.z, koi.rotation.y)
    }
  }
}
