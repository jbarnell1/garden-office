import * as T from './three.js'

export const seaLevel = -4.65
const palettes = {
  kyoto: [0x427577, 0xa1cabc],
  venice: [0x438d99, 0x93dad1],
  cape: [0x348fa3, 0x88d6c5],
  cascadia: [0x658d9d, 0x9cccc5],
  socal: [0x479eb3, 0x88d9d2],
  atlantic: [0x4c7fae, 0x88bcc7],
}

// The terrain and sea share the same triangulation. Interpolating bathymetry
// across each triangle puts the feathered foam exactly on the actual shore.
export function inlet(scene, terrain, triangles, uniforms, region) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(terrain, 3))
  g.setIndex(triangles)
  const [deep, shallows] = palettes[region] ?? palettes.cascadia
  const material = new T.ShaderMaterial({
    uniforms: {
      ...uniforms,
      reflection: { value: null },
      painted: { value: 0 },
      deep: { value: new T.Color(deep) },
      shallows: { value: new T.Color(shallows) },
    },
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
    uniform float clock,tide;
    varying vec3 world;
    varying float depth;
    varying vec4 clip;
    void main(){
     depth=tide-position.y;
     float wave=.013*sin(4.*position.z+clock*1.06)+.007*sin(5.1*position.x-1.6*position.z+clock);
     world=(modelMatrix*vec4(position.x,tide+wave*smoothstep(0.,.45,depth),position.z,1.)).xyz;
     clip=projectionMatrix*viewMatrix*vec4(world,1.);
     gl_Position=clip;
    }`,
    fragmentShader: `
    uniform float clock,dusk,gold,vapour,transmission;
    uniform vec3 lightDir,deep,shallows;
    uniform sampler2D reflection;
    uniform float painted;
    varying vec3 world;
    varying float depth;
    varying vec4 clip;
    float ridges(vec2 p) {
      return sin(p.x+p.y+.47*sin(1.9*p.x+.28*p.y))*.51
       +sin(2.16*p.y-.41*p.x+cos(p.x))*.28+cos(4.52*p.x-2.22*p.y)*.21;
    }
    void main(){
     if(depth<-.01)discard;
     float distant=smoothstep(16.,125.,distance(world,cameraPosition));
     vec2 p=world.xz;
     float swell=ridges(p*vec2(1.34,6.)+vec2(clock*.52,-clock*.8));
     float ripple=ridges(p*vec2(3.4,22.)+vec2(-clock*.63,clock*1.68));
     float edge=depth+.043*swell+.027*sin(clock*1.6+p.x*.71);
     vec3 c=mix(shallows,deep,smoothstep(.0,1.95,edge));
     float detail=1.-smoothstep(.18,1.2,length(fwidth(p)));
     c*=.94+.067*swell+.031*ripple*detail;
     // The coast is rendered from the mirror eye below the tide line.
     // Break up its reflection along the wave fronts.
     vec2 uv=.5+.5*clip.xy/clip.w;
     uv.y=1.-uv.y;
     float wave=swell+.28*ripple*detail;
     uv+=vec2(wave*.003,wave*.009);
     vec3 reflected=texture2D(reflection,uv).rgb;
     float grazing=1.-abs(normalize(cameraPosition-world).y);
     float gloss=(.065+.49*grazing*grazing)*smoothstep(.12,1.85,edge);
     float crest=(1.-smoothstep(.028,.095,abs(edge-.09)))*.7;
     crest+=.32*(1.-smoothstep(.01,.065,abs(edge-.345+.06*ripple)))*smoothstep(-.53,.58,swell);
     c=mix(c,vec3(.94,.985,1.),crest);
     vec2 toSea=normalize(world.xz-cameraPosition.xz);
     float sunlit=pow(max(0.,dot(toSea,normalize(lightDir.xz))),46.);
     float spark=smoothstep(.73,.98,ripple+.23*swell)*sunlit*transmission*.71*detail;
     c+=vec3(.7,.88,.97)*spark;
     c=mix(c,c*vec3(.95,.64,.77)+vec3(.44,.21,.07)*sunlit*(.66+.34*swell),gold*.72);
     c=mix(c,c*vec3(.19,.21,.39)+vec3(.032,.032,.096),dusk);
     c=mix(c,reflected,gloss);
     vec3 mist=mix(vec3(.82,.92,.98),vec3(1.,.76,.63),gold);
     mist=mix(mist,vec3(.23,.24,.43),dusk);
     c=mix(c,mist,.055+vapour*.18+distant*(.27+.19*vapour));
     // Ease out the far water below the painted shore. Depth writing
     // still keeps the seabed hidden as the colour becomes transparent.
     float blend=painted*smoothstep(94.,208.,length(world.xz));
     gl_FragColor=vec4(c,1.-blend);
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
