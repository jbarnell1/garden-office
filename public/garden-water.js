import { rockerPose } from './bamboo-rocker.js'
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
  const sand = new T.Color(cove ? 0xf6d8ab : lagoon ? 0xafaf96 : 0x88a453)
  const deep = new T.Color(cove ? 0x217a89 : lagoon ? 0x225965 : 0x154955)
  const jade = new T.Color(cove ? 0x47c5bd : lagoon ? 0x47a9ac : 0x40a69e)
  const pale = new T.Color(cove ? 0xc1ebca : lagoon ? 0x75d1bf : 0x9dbf90)
  // Turn the last row of the same grid down into the timber foundation
  // instead of hiding an open seam behind a rim.
  const cols = 56,
    rows = 30
  const floor = new T.PlaneGeometry(3.176, 1.762, cols, rows).rotateX(-Math.PI / 2)
  const p = floor.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const col = i % (cols + 1),
      row = Math.floor(i / (cols + 1))
    const skirt = col === 0 || col === cols || row === 0 || row === rows
    const x = 1.588 * T.MathUtils.clamp((col - cols / 2) / (cols / 2 - 1), -1, 1),
      z = 0.881 * T.MathUtils.clamp((row - rows / 2) / (rows / 2 - 1), -1, 1),
      q = shore(region, x, z)
    const edge = Math.max(smooth(Math.abs(x), 1.455, 1.588), smooth(Math.abs(z), 0.802, 0.881))
    const r = Math.max(q, edge * 1.2)
    const grain = sin(14 * x + 2 * cos(8 * z)) * sin(17 * z - 2 * cos(x * 5))
    const bank = smooth(r, 0.76, 1.115)
    const rise = region === 'kyoto' ? 0.033 * grain * grain + 0.031 * smooth(Math.abs(x), 1.1, 1.5) : 0
    const ground = 0.012 + (0.184 + 0.012 * grain + rise * (1 - smooth(edge, 0, 0.1))) * bank
    const boards = x < -1.48 || Math.abs(z) > 0.739 || lagoon
    p.setXYZ(i, x, skirt ? 0.073 : boards ? Math.min(0.201, ground) : ground, z)
    const color = deep
      .clone()
      .lerp(jade, smooth(r, 0.04, 0.69))
      .lerp(pale, smooth(r, 0.64, 0.93))
    color.lerp(sand, smooth(r, 0.954, 1.068))
    if (skirt) color.multiplyScalar(0.41)
    const shade =
      region === 'kyoto'
        ? 0.52 * Math.exp(-((x + 0.67 + 0.195 * z) ** 2) * 14)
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
    visit: { value: -1 },
    weather: { value: new T.Vector3() },
    splash: { value: new T.Vector3() },
    hull: { value: new T.Vector3() },
    sun: { value: 1 },
    pool: { value: cove ? 2 : lagoon ? 1 : 0 },
    shoal: { value: Array.from({ length: 3 }, () => new T.Vector3(9, 9, 0)) },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 ground, reflected;
    void main(){
      ground=position.xz;
      vec3 eye=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
      // Project nearby silhouettes in local garden units, including the
      // non-uniform scale of a wider floor. No extra scene render.
      vec3 x=modelMatrix[0].xyz, z=modelMatrix[2].xyz;
      reflected=vec2(dot(eye,x)/dot(x,x),dot(eye,z)/dot(z,z))/max(.29,eye.y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 ground, reflected;
    uniform float clock,sun,pool,visit;
    uniform vec3 weather,splash,hull;
    uniform vec3 shoal[3];
    // A scattered field with one independently timed drop per cell.
    vec3 scatter(vec2 p,float rate){
      vec2 cell=floor(p);
      vec2 seed=fract(sin(vec2(dot(cell,vec2(12.43,27.13)),dot(cell,vec2(5.27,19.71))))*5739.81);
      return vec3(fract(p)-.5-(seed-.5)*.43,fract(seed.x*17.3+clock*rate));
    }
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
      vec2 reflectedPoint=p-.24*reflected+.016*vec2(a,b);
      float glint=0.;
      float petal=0.;
      float lamp=0.;
      if(visit>=0. && visit<5.){
        vec2 tap=pool<.5?vec2(.33,.392):pool<1.5?vec2(.21,.33):vec2(.14,.43);
        float travel=length(p-tap)-.28*visit;
        float ring=1.-smoothstep(.0,.021,abs(travel));
        float echo=1.-smoothstep(.0,.015,abs(travel+.11));
        ripple+=(ring+.48*echo)*(1.-smoothstep(.4,4.4,visit));
      }
      if(weather.x>.0){
        vec3 drop=scatter(p*4.3,.93);
        ripple+=weather.x*(1.-drop.z)*(1.-smoothstep(.012,.055,abs(length(drop.xy)-.26*drop.z)));
      }
      float shade=0.;float clear=0.;
      if(pool<.5){
        ripple+=splash.z*wake(splash.xy,.51);
        vec2 lantern=reflectedPoint-vec2(1.21,-.405);
        lamp=(1.-sun)*(1.-smoothstep(.017,.49,length(lantern)))*(.66+.21*b);
        vec3 fleck=scatter(p*vec2(2.3,2.6),.057);
        fleck.xy+=.127*vec2(sin(6.283*fleck.z),cos(6.283*fleck.z));
        float w=fleck.z*7.+p.y;
        vec2 axis=mat2(cos(w),sin(w),-sin(w),cos(w))*fleck.xy;
        petal=(1.-smoothstep(.034,.059,length(axis*vec2(1.,2.))))*weather.y*smoothstep(.07,.14,fleck.z)*(1.-smoothstep(.75,.99,fleck.z));
        ripple+=.42*weather.y*(1.-smoothstep(.08,.27,fleck.z))*(1.-smoothstep(.018,.063,abs(length(fleck.xy)-fleck.z)));
        float rail=abs(reflectedPoint.x+.67+.195*reflectedPoint.y);
        glint=(1.-smoothstep(.005,.055,abs(rail-.29)))*.67*(1.-smoothstep(.63,.84,abs(reflectedPoint.y)));
        shade+=.125*(1.-smoothstep(.22,.36,rail));
        for(int i=0;i<3;i++){
          vec2 v=p-shoal[i].xy;
          float r=shoal[i].z;
          vec2 s=mat2(cos(r),sin(r),-sin(r),cos(r))*(v-vec2(.042,.054));
          shade+=.28*(1.-smoothstep(.01,.114,length(s*vec2(1.25,.64))));
          clear+=1.-smoothstep(.099,.166,length((mat2(cos(r),sin(r),-sin(r),cos(r))*v)*vec2(1.19,.608)));
          ripple+=.46*wake(shoal[i].xy+vec2(sin(r),cos(r))*.15,.177);
        }
      }else if(pool<1.5){
        ripple+=wake(vec2(-1.27,-.21),.32)+wake(vec2(1.27,-.21),.32);
        vec2 local=p-hull.xy;
        float beam=.18*(1.-smoothstep(.33,1.07,abs(local.x)));
        float side=abs(local.y+local.x*hull.z);
        shade=.32*(1.-smoothstep(beam,beam+.141,side))*(1.-smoothstep(.93,1.13,abs(local.x)));
        ripple+=.31*(1.-smoothstep(.014,.085,abs(side-beam-.049-.017*b)))*(1.-smoothstep(.81,1.08,abs(local.x)));
        glint=.54*(1.-smoothstep(.019,.088,abs(abs(reflectedPoint.x)-1.27)));
      }else{
        float surge=sin(6.8*p.y+1.07*t+.53*sin(5.3*p.x-t));
        float lip=abs(p.x+.115*sin(5.*p.y)+.15*p.y);
        float bank=length(vec2(lip/.45,(p.y-.49)/.92));
        float foam=1.-smoothstep(.027,.102,abs(bank-.876-.037*a-.054*surge));
        ripple+=.38*foam*smoothstep(-.7,.87,surge)+.19*shimmer;
        shade=.11*smoothstep(.25,.82,bank);
      }
      float sparkle=clamp(.85*ripple+shimmer,0.,1.);
      vec3 pigment=mix(vec3(.046,.36,.374),vec3(.52,.924,.878),clamp(light*1.66,0.,1.));
      pigment=mix(pigment,vec3(.018,.132,.146),min(1.,shade*2.3));
      pigment=mix(pigment,vec3(.965,.996,.895),sparkle);
      pigment=mix(pigment,pool<.5?vec3(.76,.197,.067):vec3(.98,.67,.31),glint);
      pigment=mix(pigment,mix(vec3(1.,.68,.72),vec3(.98,.37,.056),weather.z),petal);
      gl_FragColor=vec4(pigment*sun+lamp*vec3(1.,.61,.16),max(petal,clamp(.094+light*.23+sparkle*.51+shade+glint*.32+lamp,.07,.74)*(1.-.88*min(clear,1.))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const fish = root.children.filter((o) => o.name === 'Koi')
  const water = new T.Mesh(new T.PlaneGeometry(3.16, 1.74).rotateX(-Math.PI / 2), material)
  water.name = 'Garden water'
  water.position.y = waterLevel
  root.add(water)
  const boat = root.getObjectByName('Gondola')
  return (time, dusk = 0, weather = {}, visitAge = -1) => {
    uniforms.visit.value = visitAge
    const autumn = weather.season === 'Autumn' || weather.season === 'Fall'
    const petals = autumn || weather.season === 'Spring' || !weather.season
    uniforms.weather.value.set(
      weather.rain || weather.sky === 'rain' ? 0.71 : 0,
      petals ? 1 : 0,
      autumn ? 1 : 0,
    )
    if (boat) uniforms.hull.value.set(boat.position.x, boat.position.z, boat.rotation.y)
    if (region === 'kyoto') {
      const drop = rockerPose(time)
      uniforms.splash.value.set(drop.x, drop.z, drop.impact)
    }
    uniforms.clock.value = time
    uniforms.sun.value = 1 - 0.72 * dusk
    for (let i = 0; i < 3; i++) {
      const koi = fish[i]
      if (koi) uniforms.shoal.value[i].set(koi.position.x, koi.position.z, koi.rotation.y)
    }
  }
}
