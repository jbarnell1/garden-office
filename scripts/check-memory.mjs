// Spend a long fictional day in one tab and see what is never given back.
// Counts live graphics objects at the WebGL boundary, so a leak cannot hide
// behind the renderer's own bookkeeping.
// Usage: node scripts/check-memory.mjs [--channel msedge] [--laps 16] [--only campus] [--report]
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { fixturePage } from './fixture-site.mjs'

const { values } = parseArgs({
  options: { channel: { type: 'string' }, laps: { type: 'string', default: '16' }, report: { type: 'boolean' }, only: { type: 'string' } },
})
const browser = await chromium.launch({ channel: values.channel })
const files = await assembleSite()
files.set('memory.html', '<!DOCTYPE html><canvas style="width:900px;height:600px"></canvas>')

const kinds = ['Texture', 'Buffer', 'Program', 'Framebuffer', 'VertexArray']
// Revisits should cost nothing after the first lap. The later groups never
// repeat a room, an hour or a passenger, the way a real day doesn't.
const regions = ['cascadia', 'kyoto', 'socal', 'atlantic', 'venice', 'cape']
const seasons = ['Spring', 'Summer', 'Autumn', 'Winter']
const days = {
  regions: () => regions.map((region) => ({ region })),
  seasons: () => seasons.map((season) => ({ season, region: 'kyoto' })),
  floors: () => [0, 1, 0, 1].map((floor) => ({ floor })),
  buildings: () => ['cascadia', 'kyoto', 'venice'].map((region) => ({ region, building: true })),
  'new rooms': (lap) => [0, 1, 2, 3].map((i) => ({ width: 10.4 + lap * 0.8 + i * 0.2, region: regions[i] })),
  'new people': (lap) => [0, 1, 2].map((i) => ({ looks: lap * 3 + i, building: i === 2 })),
  'new hours': (lap) => [0, 1, 2, 3].map((i) => ({ minutes: 500 + lap * 90 + i * 20, season: seasons[i] })),
  'new decor': (lap) => [0, 1, 2, 3].map((i) => ({ decor: lap + i, picture: true })),
  'lifts not taken': (lap) => [0, 1, 2].map((i) => ({ lift: true, width: 10.5 + lap * 0.8 + i * 0.2 })),
  campus: () => [{ campus: true }, { campus: true }],
}

async function spend(names) {
  const { page, base, issues } = await fixturePage(browser, files, { width: 920, height: 620 })
  await page.addInitScript(() => {
    const live = (globalThis.live = { Texture: new Map(), Buffer: new Map(), Program: new Map(), Framebuffer: new Map(), VertexArray: new Map() })
    const gl = WebGL2RenderingContext.prototype
    for (const kind of Object.keys(live)) {
      const create = gl['create' + kind],
        remove = gl['delete' + kind]
      gl['create' + kind] = function () {
        const object = create.call(this)
        live[kind].set(object, 0)
        return object
      }
      gl['delete' + kind] = function (object) {
        live[kind].delete(object)
        return remove.call(this, object)
      }
    }
    const bound = new Map()
    const bind = gl.bindBuffer
    gl.bindBuffer = function (target, buffer) {
      bound.set(target, buffer)
      return bind.call(this, target, buffer)
    }
    const data = gl.bufferData
    gl.bufferData = function (target, source, ...rest) {
      live.Buffer.set(bound.get(target), source?.byteLength ?? source)
      return data.call(this, target, source, ...rest)
    }
  })
  await page.goto(base + 'memory.html')
  const session = await page.context().newCDPSession(page)
  await page.evaluate(async () => {
    const { createStudio } = await import('./scene.js')
    const { buildOffice } = await import('./work.js')
    const canvas = document.querySelector('canvas')
    const engine = createStudio(canvas)
    const roles = ['intake', 'review', 'studio', 'github', 'planning', 'teams']
    const { decorChoices } = await import('./decor.js')
    globalThis.visit = async (place) => {
      const { region = 'cascadia', season = 'Spring', floor = 0, width = 12.8, minutes = 800 } = place
      const office = buildOffice('canopy', { width, depth: 10.4, roles })
      const { plan, people } = office.floors[floor]
      if (place.looks !== undefined)
        for (const f of office.floors) f.plan.looks = f.plan.looks.map((_, i) => (place.looks * 17 + i * 5) % 112)
      const n = place.decor ?? 0
      engine.setDecor(Object.fromEntries(Object.entries(decorChoices).map(([k, v]) => [k, v[n % v.length]])))
      if (place.picture) {
        const image = document.createElement('canvas')
        image.width = image.height = 256
        image.getContext('2d').fillRect(0, 0, 128, 128)
        engine.setPicture(image)
      } else engine.setPicture()
      const ground = office.floors[0].plan
      engine.preparePortraits(office.floors)
      engine.rebuild(plan, season, region, { ...ground, groundFloor: ground })
      const common = { minutes, quiet: true }
      if (place.campus) {
        const model = engine.createCampus(['cascadia', 'kyoto', 'cape'].map((region) => ({ name: region, region, floors: 2 })))
        model.render(1)
        model.dispose()
      } else if (place.building) engine.renderBuilding({ office, time: 1, season, region, ...common })
      else
        for (let i = 0; i < 2; i++)
          engine.render({ dt: 1 / 60, now: 1, t: 1, setting: 'hillside', instant: true, occupied: people, level: floor, ...common })
      if (place.lift) engine.prepareLift({ plan: office.floors[1].plan, people: office.floors[1].people, level: 1 })
      await new Promise(requestAnimationFrame)
    }
    globalThis.count = () =>
      Object.fromEntries([
        ...Object.entries(live).map(([kind, map]) => [kind, map.size]),
        ['bufferMB', Array.from(live.Buffer.values()).reduce((a, b) => a + b, 0) / 2 ** 20],
      ])
  })
  const measure = async () => {
    await session.send('HeapProfiler.collectGarbage')
    const { usedSize } = await session.send('Runtime.getHeapUsage')
    return { ...(await page.evaluate(() => count())), heapMB: usedSize / 2 ** 20 }
  }
  let failed = false
  for (const name of names) {
    const peak = {}
    let start,
      row,
      calm = 0,
      lap = 0
    // A cache fills and then stops. A leak sets a new record every lap.
    for (; lap < +values.laps && calm < 3; lap++) {
      await page.evaluate(async (list) => {
        for (const place of list) await visit(place)
        await visit({})
      }, days[name](lap))
      row = await measure()
      start ??= row
      const grew = kinds.filter((kind) => row[kind] > (peak[kind] ?? 0))
      for (const kind of grew) peak[kind] = row[kind]
      calm = grew.length ? 0 : calm + 1
    }
    const settled = calm >= 3
    if (!settled) failed = true
    const counts = Object.entries(row).map(([k, v]) => `${k} ${+v.toFixed(1)}`)
    console.log(
      `${settled ? 'settled' : 'GROWING'} ${name}, ${lap} laps: ${counts.join(', ')} (heap ${(row.heapMB - start.heapMB).toFixed(1)} MB since lap 1)`,
    )
  }
  assert.deepEqual(issues, [])
  await page.close()
  return failed
}

try {
  // Two pages at a time leaves the graphics card room to work normally.
  const names = values.only?.split(',') ?? Object.keys(days)
  const half = Math.ceil(names.length / 2)
  const failed = await Promise.all([spend(names.slice(0, half)), spend(names.slice(half))])
  if (!values.report) assert.ok(!failed.some(Boolean), 'Some graphics objects are never given back.')
} finally {
  await browser.close()
}
