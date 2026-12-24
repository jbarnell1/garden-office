import { terracePlan } from './veranda-plan.js'
import { groundHeight } from './levels.js'

// Geometry and walkers use the same centreline, crown and landing height.
export function bridgePath(t) {
  return [-0.67 - 0.16 * t, 0.213 + 0.176 * (1 - t * t), t * 0.82]
}

const { PI, sin, cos, atan2 } = Math
const atSeat = (x,z,height,yaw,approach=[])=>({seat:[x,z],height,yaw,approach})
const stand = (x,z,yaw,...via)=>({yaw,approach:[...via,[x,z]]})

// Keep the final approach on open floor, so the backs and arms of chairs,
// lamp stands and planters never become shortcuts between the two places.
function places(region, upstairs, side) {
  const s=side
  switch(region){
    case 'cascadia':
      return atSeat(1.028*s,.256,.433,-s*PI/2, [[s*.34,-1.02],[s*.533,-.538],[s*.618,-.267]])
    case 'kyoto':
      if(upstairs) return atSeat(.892*s,.132,.143,-s*PI/2,[[s*.298,-.79],[s*.43,-.486],[s*.624,-.385]])
      if(s>0) return stand(-1.766,.731,1.35,[-1.755,-1.064])
      return stand(-.904,1.113,2.5,[-.51,-.82],[-.83,.82])
    case 'socal':
      return stand(.61*s,-.608,-s*.638,[.476*s,-.983])
    case 'atlantic':
      return s<0 ? atSeat(-.742,.14,.484,PI-.42,[[-.255,-.602],[-.344,-.346]]) :
        stand(.591,-.069,-1.254,[.309,-.617])
    case 'venice':
      if(upstairs) return atSeat(.712*s,.131,.495,-s*PI/2,[[s*.493,-.636],[s*.54,-.35]])
      return stand(s<0?-1.042:.235,-.986,-s*.62)
    case 'cape':
      if(upstairs) return atSeat(.369*s,-.143,.404,PI+s*.099,[[s*.389,-.749]])
      if(s>0) return stand(-1.756,.063,1.291,[-1.738,-.87])
      return stand(-1.064,.968,2.2,[-1.74,-.976],[-1.734,.69],[-1.582,.943])
  }
}

export function terraceSites(plan,region) {
  const profile=terracePlan(plan,region)
  const {x,y,z,sx,sz,rear,step,landing}=profile
  const threshold=z+rear*sz
  const world=([u,v])=>[x+sx*u,z+sz*v]
  function surface([u,v]){
    const localZ=(v-z)/sz
    if(localZ < rear-1e-6) return groundHeight(plan,u,v)
    if(region==='cascadia'){
      if(localZ < -.824) return landing
      if(step < -.24) return localZ < -.59 ? landing-.1 : localZ < -.405 ? landing-.2 : y
      return localZ < -.604 ? y+.094 : y
    }
    if(profile.pond) {
      if(region==='kyoto' && Math.abs(localZ)<.82 && (u-x)/sx> -1.38)
        return y+bridgePath(localZ/.82)[1]
      return y+.213
    }
    return y+(region==='kyoto' && localZ>=-.82 ? .108:.043)
  }
  const spots=[-1,1].map(side=>{
    const place=places(region,!!(plan.storey??plan.floor),side)
    if(!place)return
    const {seat,height,approach}=place
    const yaw=atan2(sin(place.yaw)*sx,cos(place.yaw)*sz)
    const via=approach.map(world)
    if(seat){
      const [cx,cz]=world(seat)
      // The chair scales with the terrace. Legs and the final step stay in metres.
      const reach=region==='venice'?.255:region==='atlantic'?.317:.327
      via.push([cx+sin(yaw)*reach,cz+cos(yaw)*reach])
    }
    return {seat:seat&&world(seat),height,yaw,via}
  })
  if(spots.some(place=>!place))return
  return {profile,spots,threshold,surface}
}
