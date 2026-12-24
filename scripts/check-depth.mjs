// Synthetic offices only. Freeze the clocks and orbit the same camera through
// the depth-sensitive entrance, both sides of the garden and a lift transfer.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'
import { postcards } from '../public/postcards.js'
const { values } = parseArgs({options:{channel:{type:'string'},shots:{type:'string'},region:{type:'string'}}})
const browser = await chromium.launch({channel:values.channel})
try {
  if(values.shots) await mkdir(values.shots,{recursive:true})
  const site=await assembleSite()
  site.set('depth.html','<!DOCTYPE html><canvas style="width:640px;height:400px"></canvas>')
  for(const {light,plan} of postcards){
    if(values.region&&light.region!==values.region) continue
    const {page,base,issues}=await fixturePage(browser,site,{width:680,height:460})
    page.on('console',msg=>{if(msg.type()==='error') issues.push(msg.text().slice(0,250))})
    try {
      await page.goto(base+'depth.html')
      const image=await page.evaluate(async ({plan,region})=>{
        const {createStudio}=await import('./scene.js')
        const {buildOffice}=await import('./work.js')
        const canvas=document.querySelector('canvas')
        const engine=createStudio(canvas)
        const office=buildOffice('canopy',{...plan,width:12.8,depth:10.4,roles:['intake','review','studio','github','planning','teams']})
        const [home,upper]=office.floors
        upper.plan={...upper.plan,width:upper.plan.width+.81}
        const footprint={...home.plan,width:upper.plan.width,groundFloor:home.plan}
        engine.preparePortraits(office.floors)
        engine.rebuild(home.plan,'Spring',region,footprint)
        const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
        const w=520,h=325
        sheet.width=2*w;sheet.height=5*h
        function snap(i){
          const left=i%2*w,top=Math.floor(i/2)*h
          ctx.drawImage(canvas,left,top,w,h)
          const pixels=ctx.getImageData(left,top,w,h).data
          if(!pixels.some((byte,j)=>j%4===3&&byte>0)) throw Error('empty frame '+i)
        }
        const room={dt:1/60,now:1,t:1,minutes:800,setting:'hillside',instant:true,quiet:true,occupied:home.people}
        const tower={office,time:1,minutes:800,quiet:true}
        for(const [i,angle] of [.072,.68,1.43].entries()){
          engine.orbit(-1e4,-1e4)
          engine.orbit((angle-.07)/.008,0)
          engine.render(room)
          snap(i*2)
          engine.building.orbit(-1e4,-1e4)
          engine.building.orbit((angle-.025)/.006,0)
          engine.renderBuilding(tower)
          snap(i*2+1)
        }
        engine.orbit(-1e4,-1e4)
        for(const el of [.4,.18,.055,0,.055,.18,.4]){
          engine.orbit(0,-1e4)
          engine.orbit(0,el/.006)
          engine.render(room)
          if(el===.055)snap(6)
          if(el===.4)snap(7)
        }
        engine.orbit(30,-1e4)
        engine.setStory('lift')
        const ride=engine.sequence
        let id=8
        const destination={...upper,level:1}
        for(const phase of [.24,.68]){
           let t=0
           while(t<ride.duration && !(ride.sample(t).ride>=phase)) t+=.04
           if(t>=ride.duration) throw Error('missing lift sample')
           engine.render({...room,t,trip:1,destination})
           snap(id++)
        }
        return sheet.toDataURL('image/jpeg',.92).split(',')[1]
      },{plan,region:light.region})
      if(values.shots) await writeFile(join(values.shots,light.region+'.jpg'),Buffer.from(image,'base64'))
      assert.deepEqual(issues,[])
      console.log(light.region,'low camera, reverse, unequal storeys and lift passed')
    }finally{await page.close()}
  }
} finally {await browser.close()}
