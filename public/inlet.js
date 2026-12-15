import * as T from './three.js'

export const seaLevel = -4.65
const palettes = {
  cascadia: [0x658d9d, 0x9cccc5],
  sandiego: [0x479eb3, 0x88d9d2],
  atlantic: [0x4c7fae, 0x88bcc7],
  alpine: [0x709bb1, 0x9fced2],
}

// The terrain and sea share the same triangulation. Interpolating bathymetry
// across each triangle puts the feathered foam exactly on the actual shore.
export function inlet(scene, terrain, triangles, uniforms, region) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(terrain, 3))
  g.setIndex(triangles)
  const [deep, shallows] = palettes[region] ?? palettes.alpine
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, deep: { value: new T.Color(deep) }, shallows: { value: new T.Color(shallows) } },
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
    uniform float clock,tide;
    varying vec3 world;
    varying float depth,screenY;
    void main(){
     depth=tide-position.y;
     float wave=.013*sin(4.*position.z+clock*1.06)+.007*sin(5.1*position.x-1.6*position.z+clock);
     world=(modelMatrix*vec4(position.x,tide+wave*smoothstep(0.,.45,depth),position.z,1.)).xyz;
     gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
     screenY=.5+.5*gl_Position.y;
    }`,
    fragmentShader: `
    uniform float clock,dusk,gold,vapour,transmission,horizon,aerial;
    uniform vec3 lightDir,deep,shallows;
    varying vec3 world;
    varying float depth,screenY;
    float ridges(vec2 p) {
      return sin(p.x+p.y+.47*sin(1.9*p.x+.28*p.y))*.51
       +sin(2.16*p.y-.41*p.x+cos(p.x))*.28+cos(4.52*p.x-2.22*p.y)*.21;
    }
    void main(){
     if(depth<-.01)discard;
     float distant=smoothstep(horizon-.26,horizon-.02,screenY)*(1.-aerial);
     if(distant>.998)discard;
     vec2 p=world.xz;
     float swell=ridges(p*vec2(1.34,6.)+vec2(clock*.52,-clock*.8));
     float ripple=ridges(p*vec2(3.4,22.)+vec2(-clock*.63,clock*1.68));
     float edge=depth+.043*swell+.027*sin(clock*1.6+p.x*.71);
     vec3 c=mix(shallows,deep,smoothstep(.0,1.95,edge));
     c*=.94+.067*swell+.031*ripple;
     float crest=(1.-smoothstep(.028,.095,abs(edge-.09)))*.7;
     crest+=.32*(1.-smoothstep(.01,.065,abs(edge-.345+.06*ripple)))*smoothstep(-.53,.58,swell);
     c=mix(c,vec3(.94,.985,1.),crest);
     float sunlit=exp(-.077*abs(p.x-lightDir.x*14.));
     float spark=smoothstep(.73,.98,ripple+.23*swell)*sunlit*transmission*.71;
     c+=vec3(.7,.88,.97)*spark;
     c=mix(c,c*vec3(.95,.64,.77)+vec3(.44,.21,.07)*sunlit*(.66+.34*swell),gold*.72);
     c=mix(c,c*vec3(.19,.21,.39)+vec3(.032,.032,.096),dusk);
     vec3 mist=mix(vec3(.82,.92,.98),vec3(1.,.76,.63),gold);
     mist=mix(mist,vec3(.23,.24,.43),dusk);
     c=mix(c,mist,.12+vapour*.31+distant*.14);
     gl_FragColor=vec4(c,1.-distant);
     #include <colorspace_fragment>
    }`,
  })
  const sea = new T.Mesh(g, material)
  sea.name = 'Tidal inlet'
  sea.renderOrder = -3
  sea.visible = false
  scene.add(sea)
  return sea
}
