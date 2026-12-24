import { bearing, chairTransfer, clear, departures, dist, distanceAlong, mix, ramp, roundedPath, route, seatBlock, smooth, turn, walking } from './blocking.js'
import { terraceSites } from './terrace-sites.js'
import { workingSession } from './working-session.js'

const {abs, min,max, PI}=Math
const stand=1.76
const seatTime=1.46
const turnTime=.56

// Enter through the same clear aisle that serves the rest of this floor.
// Use both possible chair locations for the other visitor: the chair can
// roll while its owner is at the desk, but must stay clear on their return.
function journey(plan, ids, index, spot, sites) {
  const {via}=spot
  const {threshold,surface}=sites
  // A visitor from another floor starts at the lift, already on their feet.
  const standing=index===plan.seats.length
  const origin=standing?plan.lift:plan.seats[index]
  const obstacles=[...plan.stools.map(seatBlock)]
  plan.seats.forEach(([x,z],i)=>{
    if(i!==index)obstacles.push(seatBlock([x,z],i))
    if(ids.includes(i))obstacles.push(seatBlock([x,z-.68],i))
  })
  const gate=plan.frontage?.gate ?? [-2.42,threshold-.15]
  const approach=[via[0][0],gate[1]]
  // A left-hand desk may reach the promenade before the central gate.
  // It can enter there, avoiding a step back along the same route.
  const entry=[max(-plan.width/2+.29,approach[0]),gate[1]]
  let path
  for(const target of [entry,gate]){
    try {
      path=route(plan,origin,target,obstacles,(points,boxes)=>{
        const joined=[...points,approach,...via].filter((p,i,all)=>!i||dist(p,all[i-1])>.001)
        if(joined.some((p,i)=>i&&!clear(joined[i-1],p,boxes)))return
        return roundedPath(joined,boxes)
      })
      if(path)break
    } catch(error) {
      if(error.message!=='No safe aisle to this station') throw error
    }
  }
  if(!path)return
  const speed=1.23
  const elevation=s=>(surface(path.at(s-.148))+2*surface(path.at(s))+surface(path.at(s+.148)))/4
  return {...path,origin,standing,index,spot,elevation,speed,duration:path.length/speed+.36,
    contact:(pos,s)=>surface(path.at(pos))-elevation(s)}
}

function rest(pose,region,clock,settled,age){
  if(region==='cascadia'){
    const take=smooth(clock,.08,.43)
    pose.coffee=take
    if(take>.025) pose.brew={carry:true,grip:smooth(clock,.43,1),sip:settled*smooth(age,.83,1.7)*(1-smooth(age,2.68,3.42))}
  } else if(region==='atlantic'||region==='cape'&&pose.sit){
    pose.reading=settled
    pose.pagePause=settled*smooth(age,2,3)*(1-smooth(age,4,5))
  } else if(region==='socal'){
    pose.stretch=settled*smooth(age,.12,1.59)*(1-smooth(age,3.57,5.14))
  }else {
    pose.incline=(region==='kyoto'||region==='cape'?.43:.26)*settled
    pose.look=settled*.21*Math.sin(.87*age)
  }
}
function exchange(pose,slot,weight,age){
  const speaking=.5+.5*Math.sin(age*1.37+slot*PI+.23)
  pose.talk=weight*speaking*.84
  pose.listen=weight*(1-speaking)
  pose.nod=pose.listen*smooth(Math.sin(5.7*age),.25,1)*.48
}

// Two people on their feet turn most of the way to each other as they stop.
// A chair keeps the direction it was built for.
function facing(spots){
  const at=spots.map(s=>s.seat??s.via.at(-1))
  return spots.map((s,i)=>s.seat?s:{...s,yaw:turn(s.yaw,bearing(at[i],at[1-i]),.72)})
}

// A raised hand, a chair and each shoe all use the same reversible clock.
// The return retraces the path facing forwards. No pose starts provider work.
function poseAt(r,clock,back,pivot){
  const {spot,origin}=r
  const u=clock-stand
  const elapsed=max(0,min(u,r.duration))
  const distance=distanceAlong(r,elapsed)
  const [x,z]=r.at(distance)
  const home=chairTransfer(r.standing?1:ramp(clock,.12,1.26))
  const settling=u-r.duration
  const seated=spot.seat && settling>.36
  const transfer=seated?chairTransfer(1-ramp(settling,.36,seatTime)):home
  const facing=bearing(r.at(distance-.29),r.at(distance+.29))+(back?PI:0)
  const yaw=turn(turn(0,facing,smooth(clock,1.26,stand+.12)),spot.yaw,smooth(settling,-.14,.43))
  const sit=transfer.sit
  const progress=seated?smooth(settling,.38,seatTime-.12):0
  const position=seated?[mix(x,spot.seat[0],progress),mix(z,spot.seat[1],progress)]:[x,z-home.setback]
  const gait=walking(r,back,elapsed,distance,x,z,yaw)
  if(pivot>0){
    gait.walk*=1-pivot
    for(const [i,foot] of gait.feet.entries()){
      foot.z*=1-pivot
      foot.x=mix(foot.x,i?.098:-.098,pivot)
      foot.yaw*=1-pivot
      foot.lift*=1-pivot
      foot.pitch*=1-pivot
    }
  }
  return {
    position,yaw,elevation:r.elevation(distance),sit,transfer,
    chair:[origin[0],origin[1]-home.slide*(.68-.39*home.sit)],
    cushionHeight:seated?spot.height:undefined,
    look:-.25*smooth(clock,0,.34)*(1-smooth(clock,.51,1.21)),
    swivel:0,meetingSlide:0,type:0,coffee:0,talk:0,listen:0,...gait
  }
}

export function terraceWalk(plan,region,ids,kind='break',dwell=10){
  if(plan.headquarters||!Array.isArray(ids)||ids.length!==(kind==='break'?1:2)||
    !['break','chat','review'].includes(kind)||new Set(ids).size!==ids.length||
    ids.some(i=>!Number.isInteger(i)||!plan.seats[i]&&!(plan.guest!==undefined&&i===plan.seats.length))||!Number.isFinite(dwell)||dwell<0)return
  const sites=terraceSites(plan,region)
  if(!sites)return
  const spots=kind==='break'?sites.spots:facing(sites.spots)
  const routes=ids.map((i,slot)=>journey(plan,ids,i,spots[slot],sites))
  if(routes.some(r=>!r))return
  const pickup=kind==='break'&&region==='cascadia'?.88:0
  const delays=departures(routes).map(n=>n+pickup)
  const arrival=max(...routes.map((r,i)=>stand+r.duration+delays[i]+(r.spot.seat?seatTime:turnTime)))
  let turnAt
  const visit={
    arrival, leave:arrival+dwell,duration:arrival*2+dwell,routes,
    shorten(at){
      if(at>=visit.leave||turnAt!==undefined)return visit.duration
      if(at>=arrival-.52){
        visit.leave=min(at+.59,visit.leave)
        visit.duration=visit.leave+arrival
      }else{
        // Brake in place, turn, and reuse the already-reserved corridor.
        turnAt=max(0,at)
        visit.leave=turnAt+.36+turnTime
        visit.duration=visit.leave+turnAt+.36
      }
      return visit.duration
    },
    sample(t){
      const cancelled=turnAt!==undefined&&t>=turnAt
      const pivot=cancelled?smooth(t,turnAt,turnAt+.36)*(1-smooth(t,visit.leave,visit.leave+.36)):0
      const reversing=cancelled&&t<visit.leave
      const back=t>=visit.leave
      const brake=u=>u<.36?u-u*u/.72:.18
      const clock=reversing?turnAt+brake(t-turnAt):visit.duration-t-(cancelled?.18-brake(t-visit.leave):0)
      const play=back||cancelled?clock:t
      const age=t-arrival
      const together=cancelled?0:smooth(age,0,.55)*(1-smooth(t,visit.leave-.56,visit.leave))
      const poses=routes.map((r,i)=>{
        const local=play-delays[i]
        const pose=poseAt(r,local,back,pivot)
        pose.terrace=together>.5
        if(reversing){
          const reverse=poseAt(r,local,true,0)
          pose.yaw=turn(pose.yaw,reverse.yaw,smooth(t,turnAt+.36,visit.leave))
        }
        if(kind==='break')rest(pose,region,local+pickup,together,age)
        else if(kind==='chat')exchange(pose,i,together,age)
        return pose
      })
      if(kind==='review')workingSession(poses[0],poses[1],together,age)
      return poses
    }
  }
  return visit
}
