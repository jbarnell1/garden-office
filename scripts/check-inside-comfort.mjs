// The same visit four ways: by touch, by keyboard alone, with less motion and
// with a controller. Walk, use something, reach whoever asks upstairs, read
// the request, answer it on purpose and step out. Nothing real is contacted.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { askingOffice } from './asking-office.mjs'
import { pretendPointer } from './pretend-pointer.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-inside-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const offices = []
const browser = await chromium.launch({ channel: values.channel })
const swing = (a, b) => Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

async function visit(name, context, steps) {
  const office = await askingOffice(root, name)
  offices.push(office)
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await office.hire(desk)
  await desk.close()
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 }, ...context })
  page.setDefaultTimeout(12000)
  await pretendPointer(page)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.stack))
  await page.route('**/studio.js', async (route) => {
    const response = await route.fetch()
    const from = '  views = viewPicker({'
    const body = await response.text()
    assert.equal(body.split(from).length, 2)
    await route.fulfill({ response, body: body.replace(from, '  globalThis.visit = { walk, engine }\n' + from) })
  })
  if (name === 'pad')
    await page.addInitScript(() => {
      const state = { connected: true, mapping: 'standard', id: 'Pretend pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }
      globalThis.pad = state
      Navigator.prototype.getGamepads = () => (state.connected ? [state] : [])
    })
  const at = () => page.evaluate(() => globalThis.visit.walk.at)
  const text = (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent.includes(v), [selector, value])
  const kit = {
    page, office, at, text,
    mode: (name) => page.waitForFunction((name) => (globalThis.visit.walk.at?.mode ?? 'outside') === name, name),
    shot: (n) => values.shots && page.screenshot({ path: join(values.shots, 'comfort-' + name + '-' + n + '.png') }),
    /** The request is on screen, and only what was pressed next answers it. */
    async answered(press) {
      await page.waitForSelector('#conversation .cv-approval button')
      await page.waitForTimeout(400)
      assert.deepEqual(office.host.decisions, [])
      assert.equal(await page.inputValue('#conversation .cv-entry textarea'), '')
      await kit.shot('request')
      await press()
      await page.waitForFunction(() => !document.querySelector('#conversation .cv-approval button:not([disabled])'))
      await page.waitForTimeout(150)
      assert.deepEqual(office.host.decisions.map((d) => d[0]), [1])
      office.host.emit({ type: 'resolved', key: 1 })
    },
  }
  try {
    await page.goto(office.server.url)
    await page.waitForFunction(() => globalThis.visit && document.querySelector('#labels [data-person]'))
    // Stepping in before everyone has arrived finds a building one floor tall.
    await page.waitForFunction(() => document.querySelector('#floor').textContent.includes('of 02'))
    await steps(kit)
    await kit.mode('outside')
    assert.deepEqual(issues, [])
    assert.deepEqual(office.host.messages, ['Please write the report'])
  } catch (error) {
    if (values.shots) await page.screenshot({ path: join(values.shots, 'comfort-' + name + '-failed.png') })
    throw Error(name + ': ' + error.stack + '\n' + JSON.stringify(await at().catch(() => null)) + '\nLast said: ' + (await page.textContent('.walk-told').catch(() => '')) + '\n' + issues.join('\n'))
  }
  await page.close()
}
const toFirst = async (page) => {
  if (!(await page.textContent('#floor')).includes('Floor 01')) await page.keyboard.press('[')
  await page.waitForFunction(() => document.querySelector('#floor').textContent.includes('Floor 01'))
}

const touch = () =>
  visit('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, async ({ page, office, at, text, mode, shot, answered }) => {
    await toFirst(page)
    await page.tap('#view-picker')
    await page.tap('[data-destination=inside]')
    await mode('walking')
    await shot('start')
    const fingers = await page.context().newCDPSession(page)
    const swipe = async (from, to, end = true) => {
      const send = (type, p) => fingers.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] })
      await send('touchStart', from)
      for (let i = 1; i <= 6; i++) await send('touchMove', [from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6])
      if (end) await send('touchEnd')
      else return () => send('touchEnd')
    }
    let before = await at()
    await swipe([300, 420], [180, 420])
    await page.waitForTimeout(200)
    assert.ok(swing(before, await at()) < -0.3, 'a drag looks around')
    before = await at()
    await page.touchscreen.tap(195, 690)
    await page.waitForTimeout(1100)
    assert.ok(far(before, await at()) > 0.3, 'a tap walks there')
    // The list and the pause button stand in for keys.
    await page.tap('.walk-round[data-walk=list]')
    await page.fill('#walk-list input', 'coffee')
    await page.tap('#walk-places button')
    await text('.walk-focus.on', 'Pour a coffee')
    await shot('coffee')
    await page.tap('.walk-focus')
    await page.waitForFunction(() => globalThis.visit.walk.at.cup > 0)
    // The thumbstick is there for anyone who wants it, and is remembered.
    await page.tap('.walk-round[data-walk=pause]')
    await mode('paused')
    await page.tap('[data-walk=comfort]')
    await page.tap('[data-comfort=stick]')
    await page.locator('[data-comfort=view]').fill('70')
    await shot('comfort')
    await page.tap('[data-walk=resume]')
    await mode('walking')
    const box = await page.locator('.walk-thumb').boundingBox()
    const centre = [box.x + box.width / 2, box.y + box.height / 2]
    before = await at()
    const lift = await swipe(centre, [centre[0], centre[1] + 40], false)
    await page.waitForTimeout(700)
    await shot('stick')
    await lift()
    const stopped = await at()
    assert.ok(far(before, stopped) > 0.3, 'the thumbstick walks')
    await page.waitForTimeout(600)
    const rest = await at()
    await page.waitForTimeout(300)
    assert.ok(far(rest, await at()) < 0.01, 'letting go stops')
    office.ask(1)
    await text('.walk-need', 'Finch needs you')
    await page.tap('.walk-need')
    await answered(() => page.tap('#conversation .cv-approval button:has-text("Allow")'))
    await page.tap('#conversation [data-chat=back]')
    await mode('walking')
    await page.tap('.walk-round[data-walk=pause]')
    await page.tap('[data-walk=leave]')
    await mode('outside')
    await page.reload()
    await page.waitForFunction(() => globalThis.visit && document.querySelector('#labels [data-person]'))
    await toFirst(page)
    await page.tap('#view-picker')
    await page.tap('[data-destination=inside]')
    await mode('walking')
    await page.waitForSelector('.walk-thumb', { state: 'visible' })
    await page.tap('.walk-round[data-walk=pause]')
    assert.equal(await page.inputValue('[data-comfort=view]'), '70')
    await page.tap('[data-walk=leave]')
  })

// No pointer event of any kind after the page has loaded.
const keys = (name, context) =>
  visit(name, context, async ({ page, office, at, text, mode, shot, answered }) => {
    await page.evaluate(() => {
      globalThis.pointed = 0
      for (const type of ['pointerdown', 'pointermove', 'touchstart']) addEventListener(type, () => globalThis.pointed++, true)
    })
    const { keyboard } = page
    const less = !!context.reducedMotion
    await toFirst(page)
    await keyboard.press('i')
    await mode('walking')
    await text('.walk-told', 'floor 1 of 2')
    let before = await at()
    if (less) {
      // A press is one hop. Nothing glides on the way. A held key hops again
      // after 0.6 seconds, however few frames that takes, so let go before then.
      const seen = await page.evaluate(async () => {
        const spots = new Set()
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }))
        const { walk } = globalThis.visit
        for (const began = performance.now(); performance.now() - began < 400; ) {
          await new Promise(requestAnimationFrame)
          spots.add(walk.at.x.toFixed(2) + ' ' + walk.at.z.toFixed(2))
        }
        dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }))
        return spots.size
      })
      assert.ok(seen <= 2, 'hopped in one go, not through ' + seen + ' places')
      await page.waitForTimeout(300)
    } else {
      await keyboard.down('w')
      await page.waitForTimeout(600)
      await keyboard.up('w')
    }
    assert.ok(far(before, await at()) > 0.4)
    before = await at()
    await keyboard.press('ArrowLeft', { delay: less ? 60 : 200 })
    const turned = swing(before, await at())
    if (less) assert.ok(Math.abs(turned - Math.PI / 6) < 0.01, 'one step round')
    else assert.ok(turned > 0.15)
    // Tab goes round everything, Shift+Tab goes back, Enter walks there.
    await page.waitForTimeout(500)
    const pill = () => page.textContent('.walk-focus span')
    let found
    for (let i = 0; i < 20 && !found; i++) {
      await keyboard.press('Tab')
      await page.waitForTimeout(80)
      found = /coffee counter/i.test(await pill())
    }
    assert.ok(found, 'Tab reached the coffee counter')
    await page.waitForTimeout(500)
    await shot('tab')
    await keyboard.press('Tab')
    await keyboard.press('Shift+Tab')
    await text('.walk-focus.on', 'coffee counter')
    await keyboard.press('Enter')
    await text('.walk-focus.on', 'Pour a coffee')
    await page.waitForFunction(() => document.querySelector('.walk-said').textContent.includes('Pour a coffee'))
    await keyboard.press('Enter')
    await page.waitForFunction(() => globalThis.visit.walk.at.cup > 0)
    // Press once to walk, again to stop.
    await keyboard.press('Escape')
    await mode('paused')
    await keyboard.press('Tab')
    await keyboard.press('Tab')
    await keyboard.press('Enter')
    for (let i = 0; i < 6 && !(await page.evaluate(() => document.activeElement.dataset.comfort === 'keep')); i++) await keyboard.press('Tab')
    await keyboard.press('Space')
    await shot('comfort')
    await keyboard.press('Escape')
    await mode('outside')
    await page.waitForTimeout(400)
    await keyboard.press('i')
    await mode('walking')
    before = await at()
    await keyboard.press('w')
    await page.waitForTimeout(700)
    await keyboard.press('w')
    assert.ok(far(before, await at()) > 0.5, 'still walking after letting go')
    await page.waitForTimeout(800)
    before = await at()
    await page.waitForTimeout(700)
    assert.ok(far(before, await at()) < 0.01, 'the second press stopped')

    office.ask(1)
    await text('.walk-told', 'Finch needs you')
    await keyboard.press('n')
    await answered(async () => {
      for (let i = 0; i < 12 && !(await page.evaluate(() => /allow/i.test(document.activeElement.textContent) && document.activeElement.tagName === 'BUTTON')); i++) await keyboard.press('Tab')
      await keyboard.press('Enter')
    })
    await page.waitForTimeout(200)
    await keyboard.press('Escape')
    await mode('walking')
    await text('.walk-told', 'floor 2 of 2')
    // Down again by the lift.
    await keyboard.press('g')
    await keyboard.type('floor 1')
    await keyboard.press('Enter')
    await text('.walk-where', 'Floor 1 of 2')
    await keyboard.press('Escape')
    await mode('paused')
    await keyboard.press('Escape')
    await mode('outside')
    assert.equal(await page.evaluate(() => globalThis.pointed), 0)
  })

const pad = () =>
  visit('pad', {}, async ({ page, office, at, text, mode, shot, answered }) => {
    const push = (axes) => page.evaluate((axes) => { globalThis.pad.axes = axes }, axes)
    const press = async (i) => {
      // Down and up for a few frames each, however busy this computer is.
      await page.evaluate(async (i) => {
        for (const pressed of [true, false]) {
          globalThis.pad.buttons[i].pressed = pressed
          for (let n = 0; n < 4; n++) await new Promise(requestAnimationFrame)
        }
      }, i)
    }
    await toFirst(page)
    await page.keyboard.press('i')
    await mode('walking')
    let before = await at()
    await push([0, -1, 0, 0])
    await page.waitForTimeout(600)
    await push([0.05, -0.04, 0, 0])
    assert.ok(far(before, await at()) > 0.4, 'the left stick walks')
    await page.waitForTimeout(500)
    before = await at()
    await push([0, 0, 0.8, 0])
    await page.waitForFunction((yaw) => Math.abs(globalThis.visit.walk.at.yaw - yaw) > 0.3, before.yaw)
    await push([0, 0, 0, 0])
    assert.ok(swing(before, await at()) < -0.15, 'the right stick turns right')
    await press(2)
    await page.waitForSelector('#walk-list:not([hidden])')
    await press(13)
    await press(1)
    await mode('walking')
    let found
    for (let i = 0; i < 20 && !found; i++) {
      await press(15)
      found = /coffee counter/i.test(await page.textContent('.walk-focus span'))
    }
    assert.ok(found)
    await press(0)
    await text('.walk-focus.on', 'Pour a coffee')
    assert.equal(await page.textContent('.walk-focus kbd'), 'A')
    await shot('coffee')
    await press(0)
    await page.waitForFunction(() => globalThis.visit.walk.at.cup > 0)
    office.ask(1)
    await text('.walk-need', 'Finch needs you')
    await press(3)
    await page.waitForSelector('#conversation .cv-approval button')
    // No button on a controller can answer a request.
    for (const i of [0, 2, 3, 13, 0, 15, 0]) await press(i)
    await answered(() => page.click('#conversation .cv-approval button:has-text("Allow")'))
    await press(1)
    await mode('walking')
    await push([0, 0, 0.5, 0])
    await page.waitForTimeout(150)
    await push([0, 0, 0, 0])
    await page.evaluate(() => { globalThis.pad.connected = false })
    await text('.walk-card p', 'controller')
    await page.evaluate(() => { globalThis.pad.connected = true; dispatchEvent(new Event('gamepadconnected')) })
    // A button already down when it's plugged in doesn't count.
    await page.waitForTimeout(120)
    await press(0)
    await mode('walking')
    await press(9)
    await mode('paused')
    await press(1)
  })

try {
  const runs = await Promise.allSettled([touch(), keys('keys', {}), keys('still', { reducedMotion: 'reduce' }), pad()])
  const failed = runs.filter((r) => r.status === 'rejected')
  for (const { reason } of failed) console.log(reason.message)
  assert.equal(failed.length, 0)
  console.log('Walked, poured a coffee, reached, read and answered a request upstairs, and stepped out: by touch, by keyboard alone, with less motion and with a controller.')
} finally {
  await browser.close()
  for (const { server } of offices) await server.close?.()
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
}
