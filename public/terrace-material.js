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

export function finishTerrace(garden,root,region,deckEnd,bedStart) {
  const water=root.getObjectByName('Garden water')?.material.uniforms
  const timber=!['venice','cape','socal'].includes(region)
  garden.material.customProgramCacheKey=()=>water?'terrace-pool':'terrace'
  garden.material.onBeforeCompile=shader=>{
    shader.uniforms.deckEnd={value:deckEnd}
    shader.uniforms.timber={value:timber}
    shader.uniforms.crossGrain={value:region==='kyoto'}
    shader.vertexShader='uniform int deckEnd;\nvarying vec3 plank;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      plank=vec3(position.xz,float(gl_VertexID<deckEnd && normal.y>.7));
    `)
    shader.fragmentShader='varying vec3 plank;\nuniform bool timber,crossGrain;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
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
    `)
    if(water) {
      shader.uniforms.bedStart={value:bedStart}
      shader.vertexShader='uniform int bedStart;\n'+shader.vertexShader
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
}
