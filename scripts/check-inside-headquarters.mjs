// Visit headquarters on foot: over by boat, up the steps, meet everyone, and
// home again, by hand or because someone in the office asks. Fictional people.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { askingOffice } from './asking-office.mjs'
import { pretendPointer } from './pretend-pointer.mjs'
import { chooseFloor } from './lift-steps.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-inside-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const offices = []
const browser = await chromium.launch({ channel: values.channel })

async function visit(name, reduced, steps) {
  const office = await askingOffice(root, name)
  offices.push(office)
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await office.hire(desk)
  await desk.close()
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 }, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  page.setDefaultTimeout(14000)
  await pretendPointer(page)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.stack))
  const reveal = (file, from, to) =>
    page.route('**/' + file, async (route) => {
      const response = await route.fetch()
      const body = (await response.text()).replace(/\r\n/g, '\n')
      assert.equal(body.split(from).length, 2, file)
      await route.fulfill({ response, body: body.replace(from, to) })
    })
  await reveal('studio.js', '  views = viewPicker({', '  globalThis.visit = { walk, engine, foot: hqFoot, region: (n) => { options.region = n; landscape.update() } }\n  views = viewPicker({')
  await reveal('walk.js', '  return {\n    moving: false,', '  return {\n    put(o) { Object.assign(visitor, o); looking = true; office.invalidate() },\n    get ground() { return field },\n    get crossing() { return crossing },\n    moving: false,')
  const at = () => page.evaluate(() => globalThis.visit.walk.at)
  const text = (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent.includes(v), [selector, value])
  const kit = {
    page, office, at, text,
    mode: (name) => page.waitForFunction((name) => (globalThis.visit.walk.at?.mode ?? 'outside') === name, name),
    shot: (n) => values.shots && page.screenshot({ path: join(values.shots, 'hq-' + name + '-' + n + '.png') }),
    async list(query) {
      await page.keyboard.press('g')
      await page.fill('#walk-list input', query)
      await page.keyboard.press('Enter')
    },
    /** Walk somewhere with the keys, turning to follow the real ground. */
    walkTo: (goal) =>
      page.evaluate(async (goal) => {
        const { walk } = globalThis.visit
        const rules = await import('./walk-rules.js')
        const way = walk.ground.route([walk.at.x, walk.at.z], goal)
        if (!way) return Infinity
        const key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w', bubbles: true }))
        key('keydown')
        const until = performance.now() + 9000
        while (way.length && performance.now() < until) {
          const here = [walk.at.x, walk.at.z]
          if (Math.hypot(way[0][0] - here[0], way[0][1] - here[1]) < 0.22) { way.shift(); continue }
          walk.put({ yaw: rules.toward(here, way[0]), pitch: 0 })
          await new Promise(requestAnimationFrame)
        }
        key('keyup')
        return Math.hypot(goal[0] - walk.at.x, goal[1] - walk.at.z)
      }, goal),
    /** Stand by a host and look at them. */
    async meet(level) {
      const { x, z } = await page.evaluate(async () => {
        const rules = await import('./walk-rules.js')
        const { walk, engine } = globalThis.visit
        const seat = engine.room.seats[0]
        const spot = rules.besidePerson(walk.ground, seat)
        return { x: spot.x, z: spot.z }
      })
      assert.ok((await kit.walkTo([x, z])) < 0.5, 'walked to the host on floor ' + (level + 1))
      await page.evaluate(async () => {
        const rules = await import('./walk-rules.js')
        const { walk, engine } = globalThis.visit
        walk.put({ yaw: rules.toward([walk.at.x, walk.at.z], engine.room.seats[0]), pitch: -0.12 })
      })
    },
  }
  try {
    await page.goto(office.server.url)
    await page.waitForFunction(() => globalThis.visit && document.querySelector('#labels [data-person]'))
    if (!(await page.textContent('#floor')).includes('Floor 01')) await page.keyboard.press('[')
    await page.waitForFunction(() => document.querySelector('#floor').textContent.includes('Floor 01'))
    await steps(kit)
    assert.deepEqual(issues, [])
    assert.deepEqual(office.host.messages, ['Please write the report'])
  } catch (error) {
    if (values.shots) await page.screenshot({ path: join(values.shots, 'hq-' + name + '-failed.png') })
    throw Error(name + ': ' + error.stack + '\n' + JSON.stringify(await at().catch(() => null)) + issues.join('\n'))
  }
  await page.close()
}

const plan = (page) => page.evaluate(() => { const { width, depth, seats, headquarters } = globalThis.visit.engine.room; return JSON.stringify([width, depth, seats, !!headquarters]) })
const there = () =>
  visit('there', false, async ({ page, office, at, text, mode, shot, list, walkTo, meet }) => {
    const home = await plan(page)
    await page.keyboard.press('i')
    await mode('walking')
    // The boat waits by the landing stage.
    await list('down by the water')
    await page.waitForFunction(() => globalThis.visit.walk.at.y < -1)
    await page.evaluate(async () => {
      const rules = await import('./walk-rules.js')
      const { walk } = globalThis.visit
      walk.put({ yaw: rules.toward([walk.at.x, walk.at.z], [walk.crossing.x, walk.crossing.z]), pitch: -0.5 })
    })
    await text('.walk-focus.on', 'Take the boat to headquarters')
    await page.waitForTimeout(500)
    await shot('boat')
    await page.keyboard.press('e')
    await text('.walk-where', 'Reception')
    await text('.walk-told', 'headquarters')
    assert.equal(await page.evaluate(() => document.querySelector('#labels').hidden), true)
    assert.ok((await at()).y < 0, 'arrives outside, below the front door')
    await page.waitForTimeout(500)
    await shot('arrive')
    // In by the front steps to Maya.
    await meet(0)
    assert.ok(Math.abs((await at()).y - 1.56) < 0.05, 'indoors')
    await text('.walk-focus.on', 'Talk to Maya')
    await page.waitForTimeout(400)
    await shot('maya')
    await page.keyboard.press('e')
    await page.waitForSelector('#sheet[open] #headquarters')
    await page.waitForTimeout(500)
    await shot('desk')
    await page.keyboard.press('Escape')
    await mode('walking')
    assert.equal(await page.isVisible('header'), false)
    // Up in the lift, meeting each host.
    for (const [floor, name, title] of [[2, 'Ellis', 'Planning loft'], [3, 'Nell', 'People & practice'], [4, 'Iris', 'Observatory']]) {
      const door = await page.evaluate(() => globalThis.visit.engine.room.lift)
      assert.ok((await walkTo([door[0] - 1.3, door[1]])) < 0.5)
      await page.evaluate(() => globalThis.visit.walk.put({ yaw: Math.PI / 2, pitch: 0 }))
      await text('.walk-focus.on', 'Step into the lift')
      await chooseFloor(page, floor)
      await mode('riding')
      if (floor === 3) {
        await page.waitForTimeout(1900)
        await shot('riding')
      }
      await mode('walking')
      await text('.walk-where', title)
      await meet(floor - 1)
      await text('.walk-focus.on', 'Talk to ' + name)
    }
    // The telescope brings the night, and only here.
    await page.evaluate(() => globalThis.visit.foot.use({ action: 'telescope' }))
    await page.waitForTimeout(1500)
    await shot('night')
    // Someone at the office needs an answer. One key goes home to them.
    office.ask(1)
    await text('.walk-need', 'Finch needs you · At your office')
    await page.keyboard.press('n')
    await page.waitForSelector('#conversation .cv-approval button')
    await text('.walk-where', 'Floor 2 of 2')
    assert.deepEqual(office.host.decisions, [])
    assert.equal(await page.evaluate(() => document.querySelector('#labels').hidden), false)
    await page.click('#conversation .cv-approval button:has-text("Allow")')
    office.host.emit({ type: 'resolved', key: 1 })
    await page.focus('#scene')
    await page.keyboard.press('Escape')
    await mode('walking')
    await page.keyboard.press('Escape')
    await mode('paused')
    await page.keyboard.press('Escape')
    await mode('outside')
    await page.waitForTimeout(500)
    while (!(await page.textContent('#floor')).includes('Floor 01')) { await page.keyboard.press('['); await page.waitForTimeout(300) }
    assert.equal(await plan(page), home)
  })

const back = () =>
  visit('back', true, async ({ page, office, at, text, mode, shot, list, meet }) => {
    const home = await plan(page)
    // From above, step into the floor you were looking at.
    await page.click('#view-picker')
    await page.click('[data-destination=hq]')
    await page.waitForSelector('#hq-visit [data-stop]')
    await page.waitForTimeout(300)
    await page.click('#hq-visit [data-stop="1"]')
    await text('.hq-dept h2', 'Planning loft')
    await page.click('[data-hq-inside]')
    await mode('walking')
    await text('.walk-where', 'Planning loft')
    await page.waitForTimeout(400)
    await page.evaluate(() => globalThis.visit.walk.put({ pitch: 0.4 }))
    await page.waitForTimeout(300)
    await shot('ceiling')
    // The office rearranges itself meanwhile, and the visit carries on.
    for (let i = 0; i < 6; i++) await office.hook('late-' + i, 'SessionStart')
    await page.waitForTimeout(1500)
    assert.ok(await page.evaluate(() => globalThis.visit.engine.room.headquarters))
    await text('.walk-where', 'Planning loft')
    await list('maya')
    await text('.walk-focus.on', 'Talk to Maya')
    await shot('hop')
    // A new landscape arrives a moment later. The steps stay where they were.
    await page.evaluate(() => globalThis.visit.foot.changeFloor(0))
    const steps = () => page.evaluate(() => globalThis.visit.engine.gate().z)
    const before = await steps()
    await page.evaluate(() => globalThis.visit.region('kyoto'))
    await page.waitForTimeout(1200)
    assert.equal(await steps(), before, 'the same front steps in another landscape')
    // Every floor can be walked, and everything on it reached.
    const faults = []
    for (const region of ['cascadia', 'kyoto', 'socal', 'atlantic', 'venice', 'cape']) {
      await page.evaluate((r) => globalThis.visit.region(r), region)
      for (let level = 0; level < 4; level++)
        faults.push(...(await page.evaluate(async ([region, level]) => {
          const { foot, engine } = globalThis.visit
          foot.changeFloor(level)
          const rules = await import('./walk-rules.js')
          const field = engine.ground(), { lift, seats } = engine.room
          const door = [lift[0] - 1.3, lift[1]]
          field.reach(...door)
          const goals = [...engine.places().filter((p) => p.look).map((p) => [p.title, p]), ['the host', rules.besidePerson(field, seats[0])], ...(level ? [] : [['the front steps', engine.gate()]])]
          return goals.flatMap(([name, p]) => {
            const near = field.nearest(p.x, p.z)
            const way = near && Math.hypot(near[0] - p.x, near[1] - p.z) < 1.2 && field.route(door, near)
            return way ? [] : [region + ' floor ' + (level + 1) + ': ' + name]
          })
        }, [region, level])))
    }
    assert.deepEqual(faults, [])
    await list('headquarters floor')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(100)
    if ((await at()).mode === 'busy') await page.keyboard.press('Escape')
    await mode('walking')
    // Home by the way you came, then out.
    await list('your office')
    await text('.walk-where', 'Garden studio')
    assert.ok((await at()).y < 0, 'back at the landing stage')
    await shot('home')
    // The way back crosses the water too.
    await page.keyboard.press('b')
    await text('.walk-where', 'Headquarters · Floor 4 of 4')
    await list('your office')
    await text('.walk-where', 'Garden studio')
    await list('headquarters')
    await text('.walk-where', 'Reception')
    await page.keyboard.press('Escape')
    await mode('paused')
    await page.keyboard.press('Escape')
    await mode('outside')
    await page.waitForTimeout(300)
    assert.equal(JSON.parse(await plan(page))[3], false)
    assert.equal(await page.isVisible('header'), true)
    assert.ok(home)
  })

try {
  const runs = await Promise.allSettled([there(), back()])
  for (const { reason } of runs.filter((r) => r.status === 'rejected')) console.log(reason.message)
  assert.ok(runs.every((r) => r.status === 'fulfilled'))
  console.log('Crossed to headquarters, met all four hosts, rode every floor and came home, by hand and for a request. Every department is walkable in six regions.')
} finally {
  await browser.close()
  for (const { server } of offices) await server.close?.()
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
}
