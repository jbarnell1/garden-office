import * as T from './three.js'
import {atelierKit} from './atelier-kit.js'
import {finish} from './architecture.js'
import {frontageBow, terracePlan} from './veranda-plan.js'

const {cos,sin,PI,max,ceil} = Math
// Build strips of decking with mitred joints following the same curve as
// the visible fascia and handrail. Coordinates are always room metres.
// The directory facade stays on its own plane, so it takes only the balcony
// in front of the windows and the return that leads round to the café.
export function buildPromenade(plan,region,kit,facade=false) {
 const {frontage,width,depth}=plan
 const {recess,court=0}=frontage
 const {block,place,ash,stone,metal,clay,paper}=kit
 const f=finish(region)
 const {bounds}=terracePlan(plan,region)
 const w=width/2,d=depth/2,lip=d-recess,back=lip-.62,side=d-court-2.65
 const left=Math.min(-w-1.07,bounds.x-bounds.width/2)
 const right=bounds.x+bounds.width/2
 function rectangle(l,r,b,t,tone,n) {
   if(r<=l||t<=b)return
   const x=(l+r)/2,z=(t+b)/2
   block(stone,f.shade,x,-.149,z,r-l,.158,t-b)
   block(ash,f.trim,x,-.072,z,r-l,.019,t-b)
   for(let i=0;i<n;i++)block(ash,tone[i%tone.length],x,-.0313,b+(i+.5)*(t-b)/n,r-l-.003,.062,(t-b)/n-.005)
 }
 const timber=f.walk
 if(!facade)rectangle(-w,w,back,lip,timber,4)
 if(!facade||court)rectangle(right,w,lip,d,timber,ceil(recess/.165))
 rectangle(left,-w,side,lip,timber,12)
 // Narrow brass sill carried through into the studio.
 if(!facade)block(metal,0xc49352,0,.002,back+.013,width,.005,.022)
 function member(a,b,y,h,r,tint,mat=ash) {
   const dx=b[0]-a[0],dz=b[1]-a[1]
   block(mat,tint,(a[0]+b[0])/2,y,(a[1]+b[1])/2,Math.hypot(dx,dz)+.008,h,r,-Math.atan2(dz,dx))
 }
 function guard(points,high,spacing=.72) {
   let last=null
   for(let i=0;i<points.length;i++){
     const p=points[i]
     if(i){
       const a=points[i-1]
       member(a,p,-.152,.163,.067,f.trim)
       member(a,p,-.048,.046,.079,f.highlight)
       if(high){
         member(a,p,.508,.058,.069,f.post)
         member(a,p,.244,.024,.036,f.rail,metal)
       }
     }
     if(!high||last&&i<points.length-1&&Math.hypot(p[0]-last[0],p[1]-last[1])<spacing)continue
     last=p
     block(ash,f.trim,p[0],.233,p[1],.062,.576,.062)
     block(metal,0xd39b52,p[0],.497,p[1],.074,.049,.074)
     if(i===0||i===points.length-1){
       block(paper,0xffd58e,p[0],.602,p[1],.086,.147,.086)
       block(metal,f.rail,p[0],.69,p[1],.128,.034,.128)
     }
   }
 }
 const section=(a,b,n)=>Array.from({length:n+1},(_,i)=>[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n])
 guard([...section([-w,side+.03],[left+.026,side+.03],3),...section([left+.026,side+.03],[left+.026,lip],3).slice(1)],true)
 if(left<bounds.x-bounds.width/2-.04)guard([[left,lip],[bounds.x-bounds.width/2,lip]],false)
 // Rounded extensions on either side of the stair opening. The approach
 // crosses the central sill without meeting a post or an extra riser.
 function bow({mid,half,reach},rail){
   if(half<.04)return
   const n=ceil(half*10)+6
   const curve=Array.from({length:n+1},(_,i)=>[mid-half*cos(PI*i/n),d+reach*sin(PI*i/n)])
   for(let i=0;i<n;i++){
     const [x,a]=curve[i],[u,b]=curve[i+1]
     const panel=new T.BoxGeometry(u-x,.212,1)
     const p=panel.attributes.position
     for(let j=0;j<p.count;j++)p.setZ(j,p.getZ(j)<0?d:(p.getX(j)<0?a:b))
     panel.computeVertexNormals()
     place(panel,ash,timber[i%4],(x+u)/2,-.106,0)
   }
   guard(curve,rail,max(.46,half*.41))
 }
 bow({mid:(right-2.36)/2,half:(-2.36-right)/2,reach:.49},true)
 bow(frontageBow(frontage),true)
 if(plan.storey)guard(section([-2.36,d],[-.82,d],2),true)
 // Southwest garden return. Keep foliage outside the through route.
 const widthBed=-w-left-.17
 block(ash,f.trim,(left-w)/2,.126,side+.198,widthBed,.26,.265)
 block(ash,f.post,(left-w)/2,.249,side+.198,widthBed+.039,.053,.298)
 for(let i=0;i<ceil(widthBed*14);i++){
   const x=left+.142+i*.069
   const leaf=new T.SphereGeometry(1,6,4).scale(.059,.165+.072*sin(i*3.5),.038).rotateZ(.5*sin(2*i)).rotateX(.52*cos(i))
   place(leaf,clay,[i%2?0x719751:0x458069,0xb68b46,0x73916c,0xe3ece4],x,.337,side+.188)
 }
}

// One draw for each storey of the whole-building view.
export function promenadeModel(plan,region){
 const k=atelierKit()
 buildPromenade(plan,region,{
   place:(g,m,c,x,y,z)=>k.add(g,Array.isArray(c)?c[0]:c,x,y,z),
   block:(m,c,x,y,z,w,h,d,a=0)=>k.add(new T.BoxGeometry(w,h,d),c,x,y,z,0,a)
 },true)
 const model=k.bake()
 model.name='Garden walk'
 return model
}
