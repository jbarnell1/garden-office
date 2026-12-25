// Cloth close enough to touch shows its threads. The weave is worked out from
// where a point sits on the piece, so it needs no texture and no coordinates,
// and it fades before the threads are finer than a pixel. From above, a rug is
// the same plain colour it always was.
const vertex = `
  varying vec3 clothPoint;
  varying vec3 clothFace;
  #ifdef CLOTH_PARTS
    attribute float cloth;
    varying float clothy;
  #endif
`
const fragment = `
  varying vec3 clothPoint;
  varying vec3 clothFace;
  #ifdef CLOTH_PARTS
    varying float clothy;
  #endif
  float yarn(float n){ return fract(sin(n*12.9898)*43758.5453); }
  float slub(vec2 p){
    vec2 i=floor(p),f=smoothstep(0.,1.,fract(p));
    return mix(mix(yarn(i.x+i.y*57.),yarn(i.x+1.+i.y*57.),f.x),mix(yarn(i.x+i.y*57.+57.),yarn(i.x+i.y*57.+58.),f.x),f.y);
  }
`
const threads = `
  #include <roughnessmap_fragment>
  {
    vec3 side=abs(clothFace);
    vec2 p=side.y>.5?clothPoint.xz:side.x>side.z?clothPoint.zy:clothPoint.xy;
    vec2 t=p*CLOTH_COUNT;
    float strength=1.-smoothstep(.22,.62,max(length(dFdx(t)),length(dFdy(t))));
    #ifdef CLOTH_PARTS
      strength*=step(.5,clothy);
    #endif
    if(strength>0.) {
      vec2 cell=floor(t),f=fract(t)-.5;
      // Warp passes over weft on every other crossing.
      bool over=mod(cell.x+cell.y,2.)<.5;
      float round_=over?1.-4.*f.x*f.x:1.-4.*f.y*f.y;
      float gap=over?1.-pow(abs(2.*f.y),6.)*.5:1.-pow(abs(2.*f.x),6.)*.5;
      float tone=yarn(over?cell.x:cell.y+57.)-.5;
      diffuseColor.rgb*=1.+strength*((round_*gap-.62)*.3+tone*.1);
      roughnessFactor=mix(roughnessFactor,.96,strength);
    }
    // Slubs in the yarn stay visible for a few steps after the threads have gone.
    vec2 h=t*vec2(.09,.5),w=t.yx*vec2(.09,.5);
    float still=1.-smoothstep(.3,.9,max(length(fwidth(h)),length(fwidth(w))));
    #ifdef CLOTH_PARTS
      still*=step(.5,clothy);
    #endif
    if(still>0.) diffuseColor.rgb*=1.+still*.085*(slub(h)+slub(w+31.)-1.);
  }
`

/**
 * @param {import('./three.js').MeshStandardMaterial} material
 * @param {{ count?: number, parts?: boolean }} options threads in a metre, and whether only marked vertices are cloth
 */
export function weave(material, { count = 84, parts = false } = {}) {
  const defines = `#define CLOTH_COUNT ${count.toFixed(1)}\n${parts ? '#define CLOTH_PARTS\n' : ''}`
  material.customProgramCacheKey = () => `weave-${count}-${parts}`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = defines + vertex + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      clothPoint=position;
      clothFace=normal;
      ${parts ? 'clothy=cloth;' : ''}`,
    )
    shader.fragmentShader = defines + fragment + shader.fragmentShader.replace('#include <roughnessmap_fragment>', threads)
  }
  return material
}
