import {BufferAttribute} from './three.js'
import {waterLevel} from './garden-water.js'

// The deck, furniture and bed share an indexed batch. The ranges are
// uniforms, so a longer landing or new seat does not compile a new program.
const refraction = `
  vec3 submerged(vec3 modelVertex, float depth, float clock) {
    vec3 eye = normalize(cameraPosition-modelVertex);
    vec2 phase=modelVertex.xz*vec2(14.,18.)+clock*vec2(.54,-.73);
    vec3 surface=normalize(vec3(.046*sin(phase.x+cos(phase.y)),1.,.056*cos(phase.y+sin(phase.x))));
    // Bend the ray at the water line. Bound the offset for grazing views,
    // where a single displaced surface cannot represent a second image.
    vec3 ray=refract(-eye,surface,.751);
    vec2 offset=ray.xz/max(.3,-ray.y)+eye.xz/max(eye.y,.25);
    float len=length(offset);
    modelVertex.xz-=depth*offset*(.74/(1.+len));
    return modelVertex;
  }
`

function refractGeometry(shader,clock,fragmentDepth) {
  shader.uniforms.poolClock=clock
  shader.vertexShader='uniform float poolClock;\nvarying vec3 wetPoint;\n'+refraction+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    vec3 world=(modelMatrix*vec4(transformed,1.)).xyz;
    float depth=max(0.,${fragmentDepth});
    wetPoint=vec3(world.xz,depth);
    if(depth>0.) {
      mvPosition=viewMatrix*vec4(submerged(world,depth,poolClock),1.);
      gl_Position=projectionMatrix*mvPosition;
    }
  `)
  shader.fragmentShader='uniform float poolClock;\nvarying vec3 wetPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    if(wetPoint.z>.001) {
      vec2 p=wetPoint.xy;
      float t=poolClock*.57;
      float a=sin(p.x*12.+sin(p.y*19.+t)+t*.54)+cos(p.y*23.+1.4*sin(7.*p.x-t)-t*.34);
      float b=sin(p.y*32.+1.4*sin(p.x*11.+t)+a-t*.87);
      // Water bends blue further than red, so a bright line has two edges.
      float focus=a+.34*b;
      vec3 lens=1.-smoothstep(vec3(.016),vec3(.17),abs(focus+vec3(-.045,0.,.045)));
      float wet=smoothstep(.0,.115,wetPoint.z);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.81,.95,1.02),wet);
      diffuseColor.rgb+=vec3(.17,.32,.22)*wet*lens;
    }
  `)
}

// Snow lies on whatever faces the sky: moss, stones, the lantern and the rails
// of the bridge. It thins at the edges and leaves the swept deck alone.
const settle = `
  float settled(vec3 n, vec3 p){
    float drift=sin(p.x*9.+sin(p.z*7.))*.5+sin(p.z*13.+sin(p.x*11.))*.3+sin((p.x+p.z)*31.)*.12;
    return smoothstep(.42,.82,n.y+.16*drift);
  }
`
function snowOn(shader,frost,bare) {
  shader.uniforms.frost=frost
  shader.vertexShader='varying vec3 skyward,resting;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n      skyward=normal; resting=position;')
  shader.fragmentShader='uniform float frost;\nvarying vec3 skyward,resting;\n'+settle+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      if(frost>0.) {
        float snow=frost*settled(normalize(skyward)*(gl_FrontFacing?1.:-1.),resting)*(${bare});
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),snow);
        roughnessFactor=mix(roughnessFactor,.95,snow);
      }`)
}

// Hydrangeas keep their heads after summer. They dry to paper on the stem.
const dried = { Autumn: .42, Dormant: .85, Winter: 1 }
function fadeOn(shader,faded,[from,to]) {
  shader.uniforms.faded=faded
  shader.vertexShader=`varying vec2 petal;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      petal=vec2(float(gl_VertexID>=${from}&&gl_VertexID<${to}),normal.y);`)
  shader.fragmentShader='uniform float faded;\nvarying vec2 petal;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      if(petal.x*faded>0.) {
        float pale=dot(diffuseColor.rgb,vec3(.3,.55,.15));
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.2,.13,.075),vec3(.78,.55,.37),smoothstep(.08,.62,pale)),faded);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),step(1.,faded)*smoothstep(.5,.85,petal.y));
      }`)
}

/** Where each cut board lies along its grain. Anything turned, cast or grown stays at zero. */
function grainMap(count,boards) {
  const grain=new Float32Array(count*3)
  for(const {start,places} of boards)
    for(const [i,[along,across]] of places.entries()) grain.set([along,across,1],3*(start+i))
  return grain
}

export function finishTerrace(garden,root,region,{deckEnd,bedStart,flowers,boards}) {
  const water=root.getObjectByName('Garden water')?.material.uniforms
  const frost={value:0},faded={value:0}
  const snows=region==='kyoto'
  const crown=snows&&root.getObjectByName('Bonsai leaves')
  if(crown) {
    crown.material.customProgramCacheKey=()=>'winter-crown'
    crown.material.onBeforeCompile=shader=>snowOn(shader,frost,'.8')
  }
  const timber=!['venice','cape','socal'].includes(region)
  // Only the timber courts are joinery. The others are plaster and tile.
  garden.geometry.setAttribute('sawn',new BufferAttribute(grainMap(garden.geometry.attributes.position.count,timber?boards:[]),3))
  garden.material.customProgramCacheKey=()=>(water?'terrace-pool':'terrace')+(snows?'-winter':'')+(flowers?'-flowers':'')
  garden.material.onBeforeCompile=shader=>{
    shader.uniforms.deckEnd={value:deckEnd}
    shader.uniforms.timber={value:timber}
    shader.uniforms.crossGrain={value:region==='kyoto'}
    shader.vertexShader='uniform int deckEnd;\nattribute vec3 sawn;\nvarying vec3 plank,board;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      plank=vec3(position.xz,float(gl_VertexID<deckEnd && normal.y>.7));
      board=vec3(sawn.xy,sawn.z*(1.-plank.z));
    `)
    shader.fragmentShader='varying vec3 plank,board;\nuniform bool timber,crossGrain;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float strength = plank.z * (1.-smoothstep(.012,.038,length(fwidth(plank.xy))));
      if(strength>0.) {
        vec2 p=crossGrain?plank.yx:plank.xy;
        float warp=.71*sin(9.*p.y+sin(p.x*11.))+sin(4.*p.y+13.*p.x);
        float line=sin(p.x*86.+warp+.36*sin(p.x*201.+warp));
        float fine=sin(245.*p.x+2.5*warp);
        float grain=timber?line*.059+fine*.037:.055*line*sin(p.y*71.+3.*warp);
        diffuseColor.rgb*=1.+strength*(grain-.072*smoothstep(.76,1.,line));
        roughnessFactor=mix(roughnessFactor, (timber?.61:.78)+grain, strength);
      }
      float cut=board.z*(1.-smoothstep(.003,.012,fwidth(board.y)));
      // Straps and hoops are cut the same way, but iron has no grain.
      cut*=smoothstep(.06,.12,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
      if(cut>0.) {
        float bend=.8*sin(board.x*4.3+board.y*7.)+.6*sin(board.x*1.7+3.);
        float ring=sin(board.y*96.+bend+.5*sin(board.y*41.+bend));
        float hair=sin(board.y*310.+bend*3.+sin(board.x*9.));
        diffuseColor.rgb*=1.+cut*(.045*ring+.028*hair-.05*smoothstep(.8,1.,ring));
      }
    `)
    if(flowers) fadeOn(shader,faded,flowers)
    if(water) {
      shader.uniforms.bedStart={value:bedStart}
      shader.vertexShader='uniform int bedStart;\n'+shader.vertexShader
      if(snows) snowOn(shader,frost,'(1.-plank.z)*(1.-step(.001,wetPoint.z))')
      refractGeometry(shader,water.clock,'gl_VertexID>=bedStart ? '+waterLevel+' - transformed.y : 0.')
    }
  }
  for (const fish of root.children.filter(item=>item.name==='Koi')) {
    const height={value:0}
    fish.onBeforeRender=()=>{height.value=waterLevel-fish.position.y}
    fish.material.customProgramCacheKey=()=> 'submerged-koi'
    fish.material.onBeforeCompile=shader=>{
      shader.uniforms.koiDepth=height
      shader.vertexShader='uniform float koiDepth;\n'+shader.vertexShader
      refractGeometry(shader,water.clock,'koiDepth-(world.y-modelMatrix[3].y)')
    }
  }
  /** Winter is the only season that lies on the ground here. */
  return season=>{
    frost.value=season==='Winter'?1:0
    faded.value=dried[season]??0
  }
}
