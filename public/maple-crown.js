import { Color, Vector3 } from './three.js'

const { cos, sin, sqrt } = Math
const v = (x, y, z) => new Vector3(x, y, z)

// A small space-colonization tree in units of mature height. Sunlit tips
// compete for the nearest new growth. Shape depends on site, never season.
// The broad, low outer shelf leaves a little sky between neighbouring trees.
export function mapleCrown(seed) {
  const nodes = []
  const step = .078
  function shoot(point,parent) {
    const n = {point,parent,load:1,tip:true}
    if (parent) parent.tip=false
    nodes.push(n)
    return n
  }
  const base=shoot(v(0,0,0))
  const knee=shoot(v(.032*cos(seed),.162,.039*sin(seed)),base)
  const fork=shoot(v(-.021*sin(seed),.325,.013*cos(seed)),knee)
  for(let i=0;i<3;i++) {
    const a=seed+i*2.094
    shoot(v(.091*cos(a),.39+.046*i,.091*sin(a)),fork)
  }
  let sky=Array.from({length:43},(_,i)=>{
    const a=i*2.39996+seed
    const r=sqrt((i+.5)/43)
    return v(.38*r*cos(a), .9-.34*r*r+.082*sin(13*a+seed),.344*r*sin(a))
  })
  const dir=new Vector3()
  for(let pass=0;pass<10 && sky.length;pass++){
    const crowd=new Map()
    sky=sky.filter(p=>{
      let closest, best=Infinity
      for(const n of nodes) {
        const d=p.distanceToSquared(n.point)
        if(d<best) {best=d; closest=n}
      }
      if(best < .095**2) return false
      if(!crowd.has(closest))crowd.set(closest,new Vector3())
      crowd.get(closest).add(dir.subVectors(p,closest.point).normalize())
      return true
    })
    for(const [n,aim] of crowd){
      if(aim.lengthSq()<.01) continue
      shoot(n.point.clone().addScaledVector(aim.normalize(),step),n)
    }
  }
  for(let i=nodes.length-1;i>0;i--) nodes[i].parent.load+=nodes[i].load
  return nodes
}

// Directly append the branch rings to the terrain batch. Thickness follows
// the mass above a junction. Overlap the ends to close the inside of a fork.
export function paintMaple({x,y,z,h},seed,season,palette,vertex,index,{leaf,bloom}){
  const nodes=mapleCrown(seed)
  const wood=new Color(0x664036), n=new Vector3(), bark=new Color()
  const scale=.036*h/sqrt(nodes.length)
  const root=v(x,y,z)
  for(const node of nodes){
    if(!node.parent)continue
    const a=node.parent.point,b=node.point
    const along=b.clone().sub(a).normalize()
    const side=v(0,0,1).cross(along).normalize()
    const up=along.clone().cross(side)
    const top=scale*sqrt(node.load), low=Math.min(top*1.72,scale*sqrt(node.parent.load))
    let start
    for(let j=0;j<5;j++){
      const angle=j*1.256637
      n.copy(side).multiplyScalar(cos(angle)).addScaledVector(up,sin(angle))
      bark.copy(wood).multiplyScalar(.87+.28*cos(angle))
      const p=root.clone().addScaledVector(a,h).addScaledVector(n,low).addScaledVector(along,-low*.53)
      const q=root.clone().addScaledVector(b,h).addScaledVector(n,top).addScaledVector(along,top*.24)
      const k=vertex(p.x,p.y,p.z,bark,n)
      vertex(q.x,q.y,q.z,bark,n)
      if(!j)start=k
      const next=j===4?start:k+2
      index(k,next,k+1,k+1,next,next+1)
    }
  }
  const tips=nodes.filter(n=>n.tip)
  // A small tree carries fewer leaves, each larger for its size, as young ones do.
  const young=h<2.2
  const count=Math.ceil((young?46:74)/tips.length)
  for(const [i,node] of tips.entries()){
    const base=root.clone().addScaledVector(node.point,h)
    const sway=i*2.4+seed
    const tint=Math.max(0,Math.min(palette.length-2,Math.floor((node.point.y-.45)*6)))
    for(let j=0;j<count;j++){
      const a=sway+j*2.4
      const l=h*(.102+.024*sin(5*a))*(young?1.34:1.08)
      const rise=(.017+.047*cos(7*a))*h
      const reach=j===0?.025*h:.105*h
      const q=base.clone().add(v(reach*cos(a),rise,reach*sin(a)))
      leaf(base.x,base.y,base.z,a,reach,rise,h*.004,.004*h,wood)
      for(let m=0;m<6;m++){
        const turn=a+m*2.4
        const len=l*(.71+.24*cos(m+a))
        leaf(q.x,q.y,q.z,turn,len,h*(.034*sin(3*turn)+.009),len*.32,len*.19,palette[tint+(m%3?1:0)],.89+.21*cos(turn))
      }
      if(season==='Spring' && j%2===0)bloom(q.x,q.y+.023*h,q.z,.043*h,palette[tint+1],a)
    }
  }
}
