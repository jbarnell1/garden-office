import * as T from './three.js'
import { mergeGeometries } from './merge.js'

// Split lengths of cedar, with exposed heartwood just inside the bark.
// Both hearths use the same grain, dry stack and charred inner faces.
export function billet(add, a, b, radius, unburnt = false) {
  const end = new T.Vector3(...b),
    start = new T.Vector3(...a)
  const centre = start.clone().lerp(end, 0.5),
    length = start.distanceTo(end)
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize())
  const stock = (r, h, c) => add(new T.CylinderGeometry(r * 0.92, r, h, 8).applyQuaternion(q), c, ...centre)
  stock(radius, length, unburnt ? 0x80523f : 0x422c35)
  stock(radius * 0.81, length + 0.003, unburnt ? 0xe3a66e : 0x985238)
  stock(radius * 0.52, length + 0.005, unburnt ? 0xf3c287 : 0xbb6c47)
}

// One translucent draw per fireplace. A ground wash, coal bed and upright
// flame share a clock. This keeps the number of scene lights constant when
// a floor arrives or leaves, including during camera travel.
export function fire({ x, y, z, width, height, indoor = false }) {
  const face = new T.PlaneGeometry(width, height).translate(0, height * 0.5, 0)
  const coal = new T.PlaneGeometry(width * 0.94, width * (indoor ? 0.315 : 0.91)).rotateX(-Math.PI / 2)
  const wash = new T.PlaneGeometry(width * 2.4, indoor ? 0.78 : 2.31)
    .rotateX(-Math.PI / 2)
    .translate(0, indoor ? -0.123 : -y + 0.003, indoor ? 0.05 : 0)
  const layers = [face, coal, wash]
  layers.forEach((g, i) =>
    g.setAttribute('layer', new T.Float32BufferAttribute(new Array(g.attributes.position.count).fill(i), 1)),
  )
  const geometry = mergeGeometries(layers)
  const uniforms = { clock: { value: 0 }, glow: { value: 1 }, openAir: { value: indoor ? 0 : 1 } }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms,
    vertexShader: `
      varying vec2 st;
      attribute float layer;
      varying float sheet;
      uniform float openAir;
      void main(){
        st=uv; sheet=layer;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        // The garden can be seen from either bench. Keep flame roots
        // fixed to the logs as the camera orbits the fire.
        if (openAir>.5 && layer<.5) {
          mv=modelViewMatrix*vec4(0.,position.y,0.,1.);
          mv.x+=position.x;
        }
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying vec2 st;
      varying float sheet;
      uniform float glow,clock;
      float tongue(vec2 p, float base, float h,float w,float phase){
        float t=clock*2.8+phase;
        float v=p.y/(h+.055*sin(t)+.042*sin(1.71*t));
        float bend=v*(.051*sin(t-v*5.)+.055*sin(.55*t+2.7*v));
        float shape=abs(p.x-base+bend)/(w+.004)-.065*sin(t-v*8.);
        return 1.-shape-v*v;
      }
      void main(){
        float r=2.*distance(st,vec2(.5));
        vec3 color;
        float alpha;
        if(sheet>1.5){
          alpha=.40*glow*pow(max(0.,1.-r),2.);
          color=vec3(2.,.46,.05);
        }else if(sheet>.5){
          alpha=(1.-smoothstep(.45,.99,r))*.94;
          color=glow*vec3(2.4,.27,.026);
        }else{
          vec2 p=st;
          float d=max(max(tongue(p,.244,.38,.107,.4),tongue(p,.36,.56,.093,3.)),
              max(tongue(p,.51,.70,.14,1.6),max(tongue(p,.64,.39,.093,5.),tongue(p,.76,.50,.068,6.3))));
          float halo=glow*.49*max(0.,1.-2.*length(vec2(p.x-.5,.65*p.y)));
          float flame=smoothstep(-.13,.07,d)*(1.-smoothstep(.02,.78,p.y)*.37);
          float core=smoothstep(.08,.83,d-.61*p.y);
          float spark=0.;
          for(int i=0; i<5; i++){
             float j=float(i);
             float v=fract(.57*clock+.241*j);
             vec2 offset=p-vec2(.27+.106*j+.067*sin(j+v*4.),.21+v*.78);
             spark+=sin(3.14159*v)*(1.-smoothstep(.004,.012,length(offset*vec2(1.,.61))));
          }
          color=mix(vec3(1.88,.138,.013),vec3(3.7,1.71,.27),core+spark);
          alpha=clamp(halo+flame+spark,0.,1.);
        }
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  if (indoor) mesh.rotation.y = Math.PI / 2
  mesh.name = indoor ? 'Library firelight' : 'Terrace firelight'
  mesh.userData.unfelt = true
  function pose(t = 0, dusk = 0, lit = true, wet = false) {
    mesh.visible = lit && !wet
    uniforms.clock.value = t
    uniforms.glow.value = (0.95 + 0.18 * dusk) * (0.93 + 0.06 * Math.sin(4 * t) + 0.035 * Math.sin(9 * t))
  }
  pose.attach = (parent) => parent.add(mesh)
  return pose
}
