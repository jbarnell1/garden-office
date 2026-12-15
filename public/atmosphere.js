export const atmosphere = `
// Panorama samples stay in display space like the original painted sky.
// ShaderMaterial writes directly to the canvas, bypassing ACES.
uniform sampler2D painting;
uniform float region, cover, fogAmount, rain, snow, offset, amount, shade;
uniform vec4 crop;
varying vec2 canvasUV;

float cloudField(vec2 p){
  p*=vec2(6.2,10.);
  p.x+=tick*.023;
  return noise2(p)*.56+noise2(p*2.41+vec2(9.,tick*.013))*.29+noise2(p*5.77)*.15;
}
float extinction(vec2 p){
  return smoothstep(.48-.23*cover,.78-.19*cover,cloudField(p))*cover;
}
float drops(vec2 p,float size,float rate){
  vec2 cell=p*size;
  float lane=floor(cell.x);
  cell.y+=tick*rate+hash(vec2(lane,5.));
  vec2 f=fract(cell);
  vec2 id=floor(cell);
  return step(.79,hash(id))*smoothstep(.8,.99,f.y)*(1.-smoothstep(.015,.115,abs(f.x-.48)));
}
// A soft union of lobes, lit from above with a luminous rim.
float joinCloud(float a,float b){
 float t=max(.022-abs(a-b),0.)/.022;
 return min(a,b)-t*t*.0055;
}
float puff(vec2 q){
 float d=length(q-vec2(-.092,.0))-.052;
 d=joinCloud(d,length(q-vec2(-.029,.031))-.078);
 d=joinCloud(d,length(q-vec2(.049,.013))-.067);
 d=joinCloud(d,length(q-vec2(.111,-.003))-.043);
 return joinCloud(d,length(q*vec2(.66,1.)+vec2(0.,.019))-.041);
}
vec3 paintedSky(){
  #ifdef HILLSIDE
  vec2 p=(canvasUV-.5)*crop.xy+crop.zw;
  #else
  vec2 p=vec2((vista.x+crop.z)/crop.x,.28+vista.y*.46+tilt*.4);
  p.x=.5+(p.x-.5)*.89+drift*.022;
  #endif
  bool north=region<1.5, coast=region>2.5;
  float horizon=north?.51:coast?.515:.485;
  vec3 ink=texture2D(painting,p).rgb;
  // Continue into clear zenith sky as a low camera tips up. Avoid
  // stretching the last row of painted clouds or coastal details.
  ink=mix(ink,north?vec3(.62,.75,.79):vec3(.48,.68,.94),smoothstep(.93,1.08,p.y));
  ink=mix(ink,north?vec3(.57,.73,.74):coast?vec3(.39,.58,.79):vec3(.44,.76,.8),1.-smoothstep(-.04,.14,p.y));
  float value=dot(ink,vec3(.24,.65,.11));
  float sky=smoothstep(horizon,horizon+.15,p.y);
  float landMask=smoothstep(.21,.56,value);
  float overhead=sky*landMask;
  float n=cloudField(p);
  float cloud=smoothstep(.24,.77,n)*cover;
  float bank=cloudField(vec2(p.x*.94,p.y*4.7+tick*.001));
  float distanceHaze=exp(-abs(p.y-horizon+.04*(bank-.5))*7.6);
  float veil=clamp(fogAmount*(.12+distanceHaze*(.32+bank*.93)),0.,.87);
  float low=sin(3.14159*phase);
  vec2 sunPos=vec2(mix(.23,.755,phase),.692+.116*low);
  vec2 delta=(p-sunPos)*vec2(1.5,1.);
  #ifdef HILLSIDE
  // The solar disk stays round when the viewport narrows.
  float aspect=(abs(dFdy(p.y))/max(.000001,abs(dFdx(p.x))));
  delta.x=(p.x-sunPos.x)*aspect;
  #else
  float aspect=1.5;
  #endif
  float radius=length(delta);
  float clear=(1.-extinction(sunPos)*.62)*(1.-shade)*(1.-.84*smoothstep(.58,.96,cover));
  vec2 q=vec2(delta.x-aspect*offset,delta.y*1.17);
  float silhouette=puff(q);
  vec3 lightColor=mix(vec3(1.,.955,.79),vec3(1.,.65,.37),gold);
  // Midpoint integration of single scattering toward the visible solar
  // position. A drifting two-scale cloud slab limits the light at each tap.
  float scatter=0.;
  if(p.y>.14 && radius<.98 && dusk<1.){
    float transmittance=1.;
    float jitter=hash(gl_FragCoord.xy);
    for(int i=0;i<9;i++){
      float t=(float(i)+jitter)/9.;
      vec2 tap=mix(p,sunPos,t*.95);
      float density=smoothstep(.32,.71,noise2(tap*vec2(18.,11.)+vec2(tick*.036,0.))*.61+
        noise2(tap*vec2(42.,18.)+vec2(tick*.065,0.))*.39);
      density=mix(density,1.,amount*(1.-smoothstep(-.024,.014,puff(q-delta*t*.95))));
      transmittance*=exp(-(.035+density*(.18+.44*cover)));
      scatter+=transmittance*(1.-density);
    }
    scatter*=.15*smoothstep(.14,.56,p.y)*exp(-radius*1.88);
  }
  // Preserve pigment texture under a cool sky and warm the lit edges.
  vec3 col=mix(ink,vec3(.15,.22,.34)+value*vec3(.61,.63,.66),cover*.54);
  col=mix(col,vec3(.63,.69,.79)+vec3(.29,.28,.25)*n,cloud*overhead*.61);
  float weatherShade=1.-cover*.095-cloud*.11;
  col*=weatherShade;
  vec3 sunset=mix(vec3(.54,.39,.63),vec3(1.,.67,.51),clamp(1.6-1.36*p.y,0.,1.));
  col=mix(col,col*vec3(1.12,.84,.79)+.10*sunset,gold);
  col=mix(col,sunset*(.45+.8*value),gold*overhead*.6);
  vec3 fogColor=mix(vec3(.9,.935,.98),vec3(1.,.849,.78),gold);
  col=mix(col,fogColor,veil);
  float rays=scatter*(.39+.83*fogAmount+.38*gold);
  vec3 pool=lightColor*(rays+.27*exp(-radius*6.8))*clear;
  col+=pool*(1.-.84*col);
  float sunMask=smoothstep(.3,.61,value)*smoothstep(.12,.46,clear);
  col=mix(col,vec3(1.,.983,.84),sunMask*(1.-smoothstep(.022,.026,radius))*(1.-fogAmount*.56));
  col+=lightColor*.55*exp(-radius*24.)*clear*(1.-col);
  // The cloud shadow crosses the shore and the water as well.
  float shadow=amount*(1.-smoothstep(.10,.28,abs(q.x+.09*delta.y)));
  col*=1.-.15*shadow*(1.-sky);
  float puffAlpha=(1.-smoothstep(-.004,.005,silhouette))*amount;
  vec3 puffTint=mix(vec3(.72,.74,.83),vec3(1.,.99,.95),smoothstep(-.055,.081,q.y));
  puffTint=mix(puffTint,puffTint*vec3(1.,.86,.79),gold*.74);
  puffTint+=.088*lightColor*exp(-abs(silhouette)*75.);
  puffTint+=.062*lightColor*smoothstep(-.025,.046,q.y)*sin(58.*q.x+2.3*q.y);
  col=mix(col,puffTint,puffAlpha);
  // Broken glints on the water beneath the solar path.
  vec2 wave=vec2(p.x*87.+tick*.39,p.y*545.-tick*.65);
  float sparkle=smoothstep(.68,.93,noise2(wave)*.68+noise2(wave*1.8+tick*.26)*.32);
  float water=(1.-smoothstep(horizon-.03,horizon,p.y))*smoothstep(.18,.36,p.y)
    *smoothstep(.02,.17,ink.b-ink.r)*smoothstep(.13,.36,p.x)*(1.-smoothstep(.67,.89,p.x));
  col+=lightColor*water*sparkle*(.34+.81*exp(-abs(delta.x)*12.))*(1.-cover*.5);

  // Blue hour. Keep glints of window light and the beacon over the bay.
  vec3 night=mix(vec3(.049,.082,.19),vec3(.52,.49,.69),value*value);
  night+=.21*vec3(.95,.51,.44)*distanceHaze;
  night+=vec3(.99,.56,.26)*smoothstep(.15,.32,ink.r-ink.b)*smoothstep(.56,.95,value)*(1.-sky)*.78;
  col=mix(col,night,dusk);
  if(dusk>.0){
    vec2 stars=p*vec2(145.,96.);
    float lit=step(.982,hash(floor(stars)))*smoothstep(.70,.92,p.y)*dusk*(1.-cover);
    col+=lit*(1.-smoothstep(.012,.108,length(fract(stars)-.5)))*(.74+.21*sin(3.*tick+p.x*57.));
  }
  if(coast){
    vec2 beam=(p-vec2(.874,.641))*vec2(1.5,1.);
    float blink=pow(max(0.,cos(tick*1.13)),8.);
    float beamWidth=.002+abs(beam.x)*.091;
    float beamGlow=(1.-smoothstep(.0001,beamWidth,abs(beam.y+.09*beam.x)))*smoothstep(0.,.06,-beam.x)*exp(-3.*abs(beam.x));
    col+=vec3(1.,.85,.58)*(dusk+.38*fogAmount)*(.4+.6*blink)*(exp(-length(beam)*65.)+.32*beamGlow);
  }
  if(rain>.5){
    vec2 drip=vec2(p.x-.09*p.y,p.y*.067);
    col+=vec3(.12,.14,.15)*(drops(drip,148.,2.26)+drops(drip,237.,2.8));
  }
  if(snow>.5){
    vec2 flakes=p*vec2(70.,47.)+vec2(sin(tick*.44)*.38,tick*.98);
    vec2 key=floor(flakes);
    col+=.46*step(.94,hash(key))*(1.-smoothstep(.015,.095,length(fract(flakes)-.5)));
  }
  return col+.008*(hash(gl_FragCoord.xy)-.5);
}
`
