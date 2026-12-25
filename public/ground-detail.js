// The grounds were composed to be seen from the air. Someone walking them
// stands a couple of metres away, so close to the eye the meadow, the snow and
// the garden steps gain the detail their vertices are too coarse to hold. It
// fades out with distance and nothing changes in the view from above.
export const meadow = 1
export const timberTread = 2
export const stoneTread = 3
export const joinery = 4
export const hewn = 5

export const detailVertex = `
  attribute vec3 texel;
  varying vec3 grain;
  // Whatever stands on the ground is told apart by its colour: how leafy it
  // is, then how much like bark or timber. The rest is stone, snow and paint.
  vec3 plantGrain(vec3 c){
    float leafy=smoothstep(.0,.05,c.g-c.r)*smoothstep(-.07,.0,c.g-c.b);
    float bark=smoothstep(.04,.12,c.r-c.b)*(1.-leafy)*step(max(c.r,c.g),.62);
    return vec3(0.,leafy,bark);
  }
`
export const detailFragment = `
  varying vec3 grain;
  // 0 grass, 1 snow, 2 the dry sandy hills of the southern coast.
  uniform float cover;
  float speck(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float drift(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f*=f*(3.-2.*f);
    return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+vec2(1.)),f.x),f.y);
  }
  vec3 snowfield(vec3 c, vec2 p, vec3 eye, float near){
    // Wind packs snow into low ridges that all lean the same way.
    vec2 q=vec2(p.x*.83+p.y*.55, p.y*.83-p.x*.55);
    float warp=drift(q*.9)*2.4;
    float ridge=drift(vec2(q.x*1.1,q.y*4.6+warp));
    float crust=drift(vec2(q.x*7.,q.y*17.+warp*2.));
    float grit=drift(q*vec2(34.,61.));
    float fine=1.-smoothstep(.3,1.1,length(fwidth(q*61.)));
    float relief=(ridge-.5)*.14+(crust-.5)*.075+(grit-.5)*.06*fine;
    c*=1.+near*relief;
    c=mix(c,c*vec3(.91,.96,1.045),near*smoothstep(.55,.2,ridge));
    // A crystal only catches the light from one direction.
    vec2 cell=p*62.;
    float sharp=1.-smoothstep(.25,.8,length(fwidth(cell)));
    float facet=speck(floor(cell));
    float turn=fract(facet*37.+dot(eye,vec3(2.1,1.3,1.7)));
    float dot_=1.-smoothstep(.08,.32,length(fract(cell)-.5));
    return c+near*sharp*dot_*step(.955,facet)*smoothstep(.72,1.,turn)*vec3(.34,.36,.4);
  }
  vec3 turf(vec3 c, vec2 p, float near){
    float patchy=drift(p*1.7)*.6+drift(p*5.3+7.)*.4;
    c*=mix(vec3(1.),mix(vec3(.9,.95,.86),vec3(1.07,1.03,.95),patchy),near);
    // Short strokes, leaning one way in some patches and the other in the rest.
    vec2 a=vec2(p.x*.94+p.y*.34, p.y*.94-p.x*.34)*vec2(21.,88.);
    vec2 b=vec2(p.x*.45-p.y*.89, p.y*.45+p.x*.89)*vec2(21.,88.);
    float fine=1.-smoothstep(.2,.9,length(fwidth(a)));
    float stroke=mix(drift(a),drift(b),smoothstep(.4,.6,drift(p*1.3+3.)))-.5;
    return c*(1.+near*fine*stroke*.3);
  }
  vec3 sand(vec3 c, vec2 p, float near){
    float patchy=drift(p*1.3)*.6+drift(p*4.1+7.)*.4;
    c*=mix(vec3(1.),mix(vec3(.93,.92,.9),vec3(1.05,1.03,1.),patchy),near);
    // Dry ground packs into a crust. Grit and a few pebbles sit on top of it.
    float grit=drift(p*47.)*.6+drift(p*93.)*.4;
    float fine=1.-smoothstep(.3,1.1,length(fwidth(p*93.)));
    c*=1.+near*fine*(grit-.5)*.22;
    vec2 cell=floor(p*11.);
    float size=speck(cell);
    vec2 off=fract(p*11.)-.3-.4*vec2(speck(cell+3.),speck(cell+9.));
    float r=.05+.11*speck(cell+17.);
    float pebble=step(.84,size)*(1.-smoothstep(r*.8,r,length(off*vec2(1.,1.3))));
    float shaded=step(.84,size)*(1.-smoothstep(r*.8,r*1.5,length((off+vec2(-.03,-.05))*vec2(1.,1.3))));
    c*=1.-near*fine*.24*shaded;
    return mix(c,c*(1.12+.3*size),near*fine*pebble);
  }
  vec3 tread(vec3 c, vec3 g, float near, vec2 p){
    float fine=near*(1.-smoothstep(.006,.03,length(fwidth(g.yz))));
    float along=g.y, across=g.z;
    if(g.x<2.5){
      float warp=.6*sin(along*5.+c.r*20.)+.4*sin(along*11.+across*9.);
      float ring=sin(across*120.+warp*2.4);
      c*=1.+fine*(.055*ring+.035*sin(across*310.+warp*5.)-.09*smoothstep(.8,1.,ring));
      // Two boards make a tread, pinned at each end.
      c*=1.-near*.42*(1.-smoothstep(.002,.006,abs(across-.02)));
      vec2 pin=vec2(abs(abs(along)-.56),abs(abs(across-.02)-.075));
      c*=1.-fine*.5*(1.-smoothstep(.006,.011,length(pin)));
    } else {
      float mottled=drift(vec2(along,across)*9.+floor(p.y*3.))*.6+drift(vec2(along,across)*31.)*.4;
      c*=1.+near*(mottled-.5)*.17;
      float pit=speck(floor(vec2(along,across)*120.));
      c*=1.-fine*.16*step(.965,pit);
      // Cut joints split each step into slabs.
      float slab=fract((along+floor(p.y*3.13)*.21)/.47);
      c*=1.-near*.3*(1.-smoothstep(.004,.014,min(slab,1.-slab)));
    }
    // A worn, lighter nosing at the front, a line of shade under the next riser.
    c*=1.+near*.1*smoothstep(.115,.15,across);
    c*=1.-near*.3*smoothstep(-.09,-.16,across);
    if(cover>.5&&cover<1.5){
      float lies=abs(along)+.16*drift(p*5.)+.3*smoothstep(-.02,-.17,across);
      c=mix(c,vec3(.86,.91,.97)*max(.5,max(c.r,c.b)*1.35),near*smoothstep(.66,.74,lies));
    }
    return c;
  }
  // The cheek of a step: boards for a sawn stair, courses for a cut one.
  vec3 flank(vec3 c, vec3 at, float near){
    float run=at.x*.6+at.z*.8;
    float course=at.y/(grain.x<2.5?.125:.19);
    float line=fract(course);
    float fine=1.-smoothstep(.2,.7,fwidth(course)*6.);
    float tone=speck(vec2(floor(course),3.))-.5;
    float streak=drift(grain.x<2.5?vec2(run*5.,at.y*90.):vec2(run,at.y)*26.)-.5;
    c*=1.+near*(tone*.12+streak*.13*fine);
    return c*(1.-near*fine*.34*(1.-smoothstep(.03,.09,min(line,1.-line))));
  }
  // Planed or painted wood. Its grain follows the piece and stays quiet.
  vec3 planed(vec3 c, vec3 g, float near){
    float warp=.5*sin(g.y*4.3+g.z*7.)+.5*sin(g.y*1.7+3.);
    vec2 line=vec2(g.z*74.+warp,g.y*2.6);
    float fine=near*(1.-smoothstep(.25,.9,fwidth(line.x)));
    float hair=drift(vec2(g.z*230.+warp,g.y*7.))-.5;
    float hairs=near*(1.-smoothstep(.25,.9,fwidth(g.z)*230.));
    return c*(1.+fine*.17*(drift(line)-.5)+hairs*.1*hair);
  }
  // Needles, veins and bark run down whichever way each facet leans, so they
  // stay with the leaf and need nothing stored on it.
  vec3 plant(vec3 c, vec3 at, float near){
    vec3 face=cross(dFdx(at),dFdy(at));
    face=normalize(face+vec3(0.,1e-9,0.));
    vec3 fall=vec3(face.x*face.y,-(face.x*face.x+face.z*face.z),face.z*face.y);
    float slope=length(fall);
    fall=slope>.05?normalize(fall):vec3(.8,0.,.6);
    float across=dot(at,cross(face,fall)), along=dot(at,fall);
    float known=step(grain.x,.5);
    float leafy=known*grain.y, bark=known*grain.z*smoothstep(.1,.35,slope);
    vec2 needle=vec2(across*105.+sin(along*17.)*1.3,along*8.);
    float fine=1.-smoothstep(.25,1.,fwidth(needle.x));
    float stroke=drift(needle)-.5;
    // Light catches the ridge of a needle. Between two of them it is dark.
    float rib=smoothstep(.12,.34,stroke)-.8*smoothstep(-.1,-.34,stroke);
    float clump=drift(vec2(across*9.,along*3.5)+3.)-.5;
    vec3 leaf=c*(1.+near*(.2*clump+.26*rib*fine));
    leaf=mix(leaf,leaf*vec3(1.09,1.03,.8),near*fine*.6*smoothstep(.1,.4,stroke));
    float furrow=drift(vec2(across*46.,along*6.))-.5;
    vec3 trunk=c*(1.+near*(.55*furrow-.3*smoothstep(-.12,-.3,furrow)));
    float grit=(drift(at.xz*17.+at.y*13.)-.5)*.6+(drift(at.xz*52.-at.y*47.)-.5)*.4*(1.-smoothstep(.3,1.1,length(fwidth(at*52.))));
    vec3 rest=c*(1.+near*.16*grit);
    return mix(mix(rest,trunk,bark),leaf,leafy);
  }
  vec3 groundDetail(vec3 c, vec3 at, vec3 eye, float range){
    float near=1.-smoothstep(5.,14.,range);
    if(near<=0.) return c;
    // A dressed stone is pitted all over and has no grain of its own.
    if(grain.x<.5||grain.x>4.5) return plant(c,at,near);
    if(grain.x>3.5) return planed(c,grain,near);
    if(grain.x>1.5){
      // Only the top of a step is walked on and snowed on.
      vec3 face=normalize(cross(dFdx(at),dFdy(at)));
      float flatness=smoothstep(.55,.8,abs(face.y));
      return mix(flank(c,at,near),tread(c,grain,near,at.xz),flatness);
    }
    if(cover>1.5) return sand(c,at.xz,near);
    return cover>.5?snowfield(c,at.xz,eye,near):turf(c,at.xz,near);
  }
`

/** One value per vertex: what it is made of, then where it is on that piece. */
export function detailMap(count, ground, pieces) {
  const texel = new Float32Array(count * 3)
  for (let i = 0; i < ground; i++) texel[3 * i] = meadow
  for (const { start, kind, places } of pieces)
    for (const [i, [along, across]] of places.entries()) texel.set([kind, along, across], 3 * (start + i))
  return texel
}
