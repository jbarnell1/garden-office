// Walk into the lift and work it by its own buttons: with keys, with Tab
// alone, by touch and with less motion. Fictional people.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { askingOffice } from './asking-office.mjs'
import { pretendPointer } from './pretend-pointer.mjs'
import { aimAt } from './lift-steps.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-inside-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const office = await askingOffice(root, 'lift')
const browser = await chromium.launch({ channel: values.channel })

async function visit(name, options, steps) {
  const page = await browser.newPage(options)
  page.setDefaultTimeout(20000)
  if (!options.hasTouch) await pretendPointer(page)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.stack))
  const reveal = (file, from, to) =>
    page.route('**/' + file, async (route) => {
      const response = await route.fetch()
      const body = (await response.text()).replace(/\r\n/g, '\n')
      assert.equal(body.split(from).length, 2, file)
      await route.fulfill({ response, body: body.replace(from, to) })
    })
  await reveal('studio.js', '  views = viewPicker({', '  globalThis.visit = { walk, engine }\n  views = viewPicker({')
  await reveal('walk.js', '  return {\n    moving: false,', '  return {\n    put(o) { Object.assign(visitor, o); looking = true; office.invalidate() },\n    get ground() { return field },\n    moving: false,')
  const at = () =>
    page.evaluate(() => {
      const { walk, engine } = globalThis.visit, a = walk.at, [x, z] = engine.room.lift
      return a && { ...a, dx: a.x - x, dz: a.z - z }
    })
  const kit = {
    page, at,
    mode: (name) => page.waitForFunction((name) => (globalThis.visit.walk.at?.mode ?? 'outside') === name, name),
    text: (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent.includes(v), [selector, value]),
    shot: (n) => values.shots && page.screenshot({ path: join(values.shots, 'lift-' + name + '-' + n + '.png') }),
    look: (yaw, pitch = 0) => page.evaluate(([yaw, pitch]) => globalThis.visit.walk.put({ yaw, pitch }), [yaw, pitch]),
    /** Turn to one button, the way someone would with the mouse. */
    aim: (button) => aimAt(page, button),
    inside: async () => {
      const { dx, dz } = await at()
      assert.ok(dx > -0.5 && dx < 0.5 && Math.abs(dz) < 0.55, 'in the car, at ' + dx.toFixed(2) + ',' + dz.toFixed(2))
    },
  }
  try {
    await page.goto(office.server.url)
    await page.waitForFunction(() => globalThis.visit && document.querySelector('#labels [data-person]'), null, { timeout: 40000 })
    await page.evaluate(() => document.querySelector('#floor').textContent.includes('Floor 01') || document.dispatchEvent(new KeyboardEvent('keydown', { key: '[', bubbles: true })))
    await page.waitForFunction(() => document.querySelector('#floor').textContent.includes('Floor 01'))
    await steps(kit)
    assert.deepEqual(issues, [])
  } catch (error) {
    if (values.shots) await page.screenshot({ path: join(values.shots, 'lift-' + name + '-failed.png') })
    throw Error(name + ': ' + error.stack + '\n' + JSON.stringify(await at().catch(() => null)) + issues.join('\n'))
  }
  await page.close()
}

const keys = () =>
  visit('keys', { viewport: { width: 1100, height: 700 } }, async ({ page, at, mode, text, shot, look, aim, inside }) => {
    // The entrance offers the first visit, then goes quiet.
    await page.waitForSelector('#door-note > span', { state: 'visible' })
    await page.focus('#door-note')
    await page.waitForFunction(() => document.querySelector('#door-note b').offsetWidth > 0)
    await shot('entrance')
    await page.keyboard.press('Enter')
    await mode('walking')
    // Walk in on foot, with W alone.
    await look(Math.PI / 2)
    await text('.walk-focus.on', 'Step into the lift')
    await page.keyboard.down('w')
    await page.waitForFunction(() => globalThis.visit.walk.at.x > globalThis.visit.engine.room.lift[0] - 0.1)
    await page.keyboard.up('w')
    await page.waitForTimeout(300)
    await inside()
    // Nowhere to go but up. The bottom button says so and nothing happens.
    await aim('down')
    await text('.walk-focus.on', 'Ground floor')
    await page.keyboard.press('e')
    await text('.walk-note', 'ground floor')
    await aim('up')
    await text('.walk-focus.on', 'Up to floor 2')
    await shot('panel')
    // Up, then a change of mind before it leaves.
    await page.keyboard.press('e')
    await aim('down')
    await text('.walk-focus.on', 'Down to floor 1')
    await page.keyboard.press('e')
    await page.waitForTimeout(1300)
    assert.equal((await at()).mode, 'walking')
    await aim('up')
    await page.waitForTimeout(150)
    await page.keyboard.press('e')
    await page.keyboard.press('e')
    await mode('riding')
    // One press too many, as the doors shut, is not a wish to skip it.
    await page.keyboard.press('e')
    await page.waitForTimeout(200)
    assert.equal((await at()).mode, 'riding')
    await mode('walking')
    await text('.walk-where', 'Floor 2 of 2')
    await inside()
    await page.waitForTimeout(400)
    const facing = (await at()).yaw
    assert.ok(Math.abs(facing + Math.PI / 2) < 0.7, 'turned to the doors: ' + facing)
    await shot('arrived')
    await look(-Math.PI / 2)
    await page.keyboard.down('w')
    await page.waitForFunction(() => globalThis.visit.walk.at.x < globalThis.visit.engine.room.lift[0] - 1.4)
    await page.keyboard.up('w')
    // Someone downstairs needs an answer, and the lamp says which way.
    await look(Math.PI / 2)
    await text('.walk-focus.on', 'Step into the lift')
    await page.keyboard.press('e')
    await page.waitForFunction(() => globalThis.visit.walk.at.facing?.button)
    await inside()
    await page.keyboard.press('Escape')
    await mode('paused')
    await page.keyboard.press('Escape')
    await mode('outside')
    await page.waitForTimeout(400)
    while (!(await page.textContent('#floor')).includes('Floor 01')) { await page.keyboard.press('['); await page.waitForTimeout(900) }
    assert.equal(await page.isVisible('#door-note > span'), false)
    await page.reload()
    await page.waitForFunction(() => globalThis.visit && document.querySelector('#labels [data-person]'), null, { timeout: 40000 })
    await page.waitForTimeout(800)
    assert.equal(await page.isVisible('#door-note > span'), false)
  })

const tab = () =>
  visit('tab', { viewport: { width: 1000, height: 640 }, reducedMotion: 'reduce' }, async ({ page, at, mode, text, inside, look, shot }) => {
    await page.keyboard.press('i')
    await mode('walking')
    await look(Math.PI / 2)
    await text('.walk-focus.on', 'Step into the lift')
    await page.keyboard.press('e')
    await page.waitForFunction(() => globalThis.visit.walk.at.x > globalThis.visit.engine.room.lift[0] - 0.5)
    await inside()
    await page.waitForTimeout(400)
    await page.keyboard.press('Tab')
    await text('.walk-focus.on', 'Up to floor 2')
    await page.keyboard.press('Enter')
    await text('.walk-where', 'Floor 2 of 2')
    // With less motion it's a fade, and still in the car.
    await page.waitForTimeout(500)
    await inside()
    await shot('up')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await text('.walk-focus.on', 'Choose a floor')
    await page.keyboard.press('Enter')
    await page.waitForSelector('#walk-list input')
    await page.fill('#walk-list input', 'floor 1')
    await page.keyboard.press('Enter')
    await text('.walk-where', 'Floor 1 of 2')
    await page.waitForTimeout(500)
    await inside()
    for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
    await text('.walk-focus.on', 'Go to the way out')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => globalThis.visit.walk.at.x < globalThis.visit.engine.room.lift[0] - 1)
    assert.equal((await at()).mode, 'walking')
  })

const touch = () =>
  visit('touch', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }, async ({ page, mode, text, inside, look, aim, shot }) => {
    await page.evaluate(() => globalThis.visit.walk.enter())
    await mode('walking')
    await look(Math.PI / 2)
    await text('.walk-focus.on', 'Step into the lift')
    await page.tap('.walk-focus')
    await page.waitForFunction(() => globalThis.visit.walk.at.x > globalThis.visit.engine.room.lift[0] - 0.2)
    await page.waitForTimeout(900)
    await inside()
    await aim('up')
    await text('.walk-focus.on', 'Up to floor 2')
    await shot('panel')
    assert.equal(await page.evaluate(() => document.querySelector('#scene').getBoundingClientRect().x), 0, 'the picture stays put')
    // A tap on the button itself.
    await page.touchscreen.tap(195, 390)
    await mode('riding')
    await mode('walking')
    await text('.walk-where', 'Floor 2 of 2')
    await inside()
  })

try {
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await office.hire(desk)
  await desk.close()
  // The first of these is the first visit, so the others wait for it.
  const runs = await Promise.allSettled([keys()])
  runs.push(...(await Promise.allSettled([tab(), touch()])))
  for (const { reason } of runs.filter((r) => r.status === 'rejected')) console.log(reason.message)
  assert.ok(runs.every((r) => r.status === 'fulfilled'))
  console.log('Walked into the lift, pressed its buttons and walked out upstairs: with keys, with Tab and less motion, and by touch.')
} finally {
  await browser.close()
  await office.server.close?.()
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
}
