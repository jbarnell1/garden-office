// What people are made of, up close. Each piece remembers which way it was
// knitted, cut or combed, so a jumper shows its stitches, trousers their
// twill and hair its strands. All of it is worked out in the shader people
// already use, and fades before a stitch is finer than a pixel.
const vertex = `
  attribute vec3 thread;
  varying vec3 vThread;
`
const fragment = `
  varying vec3 vThread;
  float threadHeight,threadFeel;
  float speck(float n){ return fract(sin(n*12.9898)*43758.5453); }
  float strands(vec2 p){
    vec2 i=floor(p),f=smoothstep(0.,1.,fract(p));
    return mix(mix(speck(i.x+i.y*57.),speck(i.x+1.+i.y*57.),f.x),mix(speck(i.x+i.y*57.+57.),speck(i.x+i.y*57.+58.),f.x),f.y);
  }
`
const surface = `
  #include <roughnessmap_fragment>
  threadHeight=threadFeel=0.;
  {
    int kind=int(vThread.z+.5);
    vec2 t=vThread.xy;
    vec2 fine=fwidth(t);
    float near=1.-smoothstep(.2,.5,max(fine.x,fine.y));
    // Relief needs a few pixels to a stitch, or it only sparkles.
    threadFeel=1.-smoothstep(.06,.22,max(fine.x,fine.y));
    if(kind==1||kind==2) {
      // Stocking stitch. Every column is a stack of little Vs.
      if(near>0.) {
        float side=abs(fract(t.x)-.5);
        float turn=fract(t.y+side*1.25);
        float leg=1.-pow(abs(side-.25)/.25,2.);
        float loop=1.-pow(abs(2.*turn-1.),2.4);
        threadHeight=sqrt(max(0.,leg*loop));
        float own=speck(floor(t.x)+17.*floor(t.y+side*1.25))-.5;
        diffuseColor.rgb*=1.+near*((threadHeight-.6)*.25+own*.045);
      }
      // Wool is never quite one colour.
      diffuseColor.rgb*=.97+.06*strands(t*vec2(.16,.09));
      roughnessFactor=.93;
    } else if(kind==3) {
      float far=1.-smoothstep(.25,.8,max(fine.x,fine.y)*.25);
      if(near>0.) {
        float rib=fract(t.x*.5+t.y);
        threadHeight=.4*sin(3.14159*rib);
        diffuseColor.rgb*=1.+near*(.11*(sin(3.14159*rib)-.64)+.07*(strands(t*vec2(1.,.25))-.5));
      }
      diffuseColor.rgb*=1.+far*.075*(strands(t*vec2(.11,.035))+strands(t*vec2(.035,.11)+9.)-1.);
      roughnessFactor=.88;
    } else if(kind==4) {
      float broad=1.-smoothstep(.3,.9,fine.x*.3);
      float comb=strands(t*vec2(1.,.02))-.5;
      float lock_=strands(t*vec2(.3,.012)+31.)-.5;
      diffuseColor.rgb*=1.+near*.3*comb+broad*.26*lock_;
      threadHeight=.3*comb;
      roughnessFactor=.56+.14*comb;
    } else if(kind==5) {
      roughnessFactor=.66;
    } else if(kind==6) {
      roughnessFactor=.5;
    } else if(kind==7) {
      roughnessFactor=.16;
    } else if(kind==8) {
      // A brushed coat. Short hairs wander a little and lie over each other,
      // and the tips catch the light round the outline.
      t.x+=1.6*strands(t*vec2(.16,.05));
      float broad=1.-smoothstep(.3,.9,max(fine.x,fine.y)*.3);
      float comb=strands(t*vec2(1.,.13))-.5;
      float tuft=strands(t*vec2(.24,.045)+31.)-.5;
      diffuseColor.rgb*=1.+near*.3*comb+broad*.2*tuft;
      threadHeight=.5*comb+.4*tuft;
      float edge=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.95,.88),.3*edge*edge*edge*(1.+comb));
      roughnessFactor=.95;
    }
  }
`
// Lean the normal with the stitch, using how its height changes across the screen.
const relief = `
  #include <normal_fragment_maps>
  if(threadFeel>0.) {
    vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
    vec3 rx=cross(py,normal),ry=cross(normal,px);
    float area=dot(px,rx);
    vec3 slope=sign(area)*(dFdx(threadHeight)*rx+dFdy(threadHeight)*ry)*.0011*threadFeel;
    normal=normalize(abs(area)*normal-slope);
  }
`
/** @param {import('./three.js').MeshStandardMaterial} material */
export function fabric(material) {
  material.customProgramCacheKey = () => 'fabric'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = vertex + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vThread=thread;')
    shader.fragmentShader = fragment + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', surface)
      .replace('#include <normal_fragment_maps>', relief)
  }
  return material
}

// How big one stitch, thread or strand is, in metres across and along.
const gauges = { 1: [0.0106, 0.0082], 2: [0.0092, 0.0078], 3: [0.0024, 0.0024], 4: [0.0021, 0.0021] }
/** Which kind of cloth each of a person's own colours is. */
export function wardrobeKinds(p) {
  const kinds = new Map()
  const set = (kind, ...colors) => colors.forEach((c) => c !== undefined && !kinds.has(c) && kinds.set(c, kind))
  set(1, p.knit, p.seam, p.sock, p.hat, p.headband)
  set(2, p.rib)
  set(3, p.pants, p.hem)
  set(4, p.hair, p.curl, p.highlight, p.beard)
  set(5, p.skin, p.blush, p.lip)
  set(6, p.shoes)
  return kinds
}
/** How many threads fit round and along a panel, given a point on it at (u, v). */
export function threads(kind, around, along) {
  const [wide, tall] = gauges[kind] ?? [1, 1]
  // A whole number round, so the pattern meets itself at the seam.
  return [Math.max(1, Math.round(around / wide)), along / tall]
}
