// Run against the assembled demo in memory. Both clipboard paths stay in
// the disposable page, including the denied-permission fallback on touch.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const base = 'https://garden-office.invalid/garden-office/'
const site = await assembleSite()
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  woff2: 'font/woff2',
}
const browser = await chromium.launch({ channel: values.channel, headless: true })
try {
  await check(false)
  await check(true)
} finally {
  await browser.close()
}

async function check(touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 }
  const page = await browser.newPage({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    offline: true,
    serviceWorkers: 'block',
  })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.setDefaultTimeout(16000)
  await page.route('**/*', (route) => {
    const req = route.request()
    const path = req.url().startsWith(base) ? req.url().slice(base.length) || 'index.html' : ''
    const contentType = types[path.split('.').at(-1)]
    if (req.method() === 'GET' && site.has(path) && contentType)
      return route.fulfill({ body: site.get(path), contentType })
    issues.push('Unexpected request outside the demo')
    return route.abort()
  })
  await page.addInitScript((denied) => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(value) {
          if (denied) throw Error('Clipboard disabled')
          window.copiedRoom = value
        },
      },
    })
  }, touch)
  const click = (s) => (touch ? page.tap(s) : page.click(s))
  const field = '#room-templates input'
  const open = async () => {
    await click('#edit')
    await click('#room-templates summary')
    await page.waitForSelector('[data-room="0"]')
  }
  try {
    await page.goto(base)
    await page.waitForSelector('#labels .label')
    await open()
    const original = await page.inputValue('#width')
    const people = await page.inputValue('#count')
    await page.fill('#count', '7')
    await page.fill('#floorName', 'Private')
    await page.selectOption('[data-zone="1"]', 'teams')
    await click('[data-room="0"]')
    assert.equal(await page.innerText('#estimate'), '2 desks per floor · 4 floors')
    await click('[data-room="2"]')
    assert.equal(await page.innerText('#estimate'), '6 desks per floor · 2 floors')
    for (const selector of [
      '#sheet',
      '#layoutEditor',
      '#room-templates',
      '.room-row',
      '.room-row button',
      '#room-templates .postcard-tools',
    ]) {
      const el = page.locator(selector).first()
      const box = await el.boundingBox()
      assert.ok(box && box.x >= -1 && box.x + box.width <= viewport.width + 1, selector)
      assert.ok(await el.evaluate((n) => n.scrollWidth <= n.clientWidth + 1), selector + ' overflow')
    }
    if (values.shots) {
      await page.locator('#room-templates').evaluate((n) => n.scrollIntoView({ block: 'center' }))
      await page.screenshot({ path: join(values.shots, touch ? 'phone.png' : 'laptop.png') })
    }
    await click('[data-copy-room]')
    await page.waitForSelector('.room-status:has-text("copied"), .room-status:has-text("selected")')
    const code = touch ? await page.inputValue(field) : await page.evaluate(() => window.copiedRoom)
    assert.equal(code, 'room-1.86.62.2.3.3321')
    await click('[data-undo-room]')
    assert.equal(await page.inputValue('#width'), original)
    assert.equal(await page.inputValue('#count'), '7')
    assert.equal(await page.inputValue('#floorName'), 'Private')
    assert.equal(await page.inputValue('[data-zone="1"]'), 'teams')
    await click('[data-open-room]')
    await page.fill(field, code + '.extra')
    await click('[data-read-room]')
    assert.match(await page.innerText('.room-status'), /complete room code/)
    assert.equal(await page.inputValue('#width'), original)
    await page.fill(field, code)
    await page.press(field, 'Enter')
    assert.equal(await page.inputValue('#width'), '17.2')
    await click('.modalHead button')
    await open()
    assert.equal(await page.inputValue('#count'), people)
    assert.equal(await page.inputValue('#width'), original)
    await page.fill('#floorName', 'Garden')
    await click('[data-room="1"]')
    await click('[data-act=apply]')
    await page.waitForSelector('#studioName:text-is("Garden")')
    await open()
    assert.equal(await page.inputValue('#width'), '13.8')
    assert.equal(await page.inputValue('#count'), people)
    await click('[data-furnish]')
    await page.waitForSelector('[data-piece=vinyl][aria-pressed=true]')
    await click('[data-back]')
    await checkDraft(page, click, touch)
    assert.deepEqual(issues, [])
    console.log(viewport.width + 'px room templates passed. Preview, undo, private code, cancel and apply.')
  } catch (error) {
    console.error(viewport.width, issues, (await page.innerText('body')).slice(-750))
    throw error
  } finally {
    await page.close()
  }
}

// Use the editor directly for projects the hosted demo cannot represent.
// All callbacks, including Apply, stay in this synthetic document.
async function checkDraft(page, click, reserved) {
  const settings = {
    floorNames: ['Drawing room', 'Quiet place'],
    cast: { private: { name: 'Private' } },
    pins: { 3: 'private' },
    assigned: { private: 3 },
    roles: reserved ? ['studio', 'review'] : [],
    ...(reserved && { reviewSeat: 2 }),
  }
  await page.evaluate(async (config) => {
    const { openLayout } = await import('./layout-editor.js')
    const { buildOffice } = await import('./work.js')
    const sessions = [{ id: 'private', type: 'working' }]
    openLayout({
      sheet: (_, html) => {
        document.querySelector('#layoutEditor').outerHTML = html
      },
      office: buildOffice('test', config, sessions),
      config: () => config,
      level: 0,
      local: true,
      project: { id: 'test' },
      sessions,
      light: {},
      apply: (settings, scene) => {
        window.applied = { settings, scene }
      },
    })
  }, settings)
  await click('#room-templates summary')
  await click('[data-room="0"]')
  assert.equal(await page.innerText('#estimate'), '2 desks per floor · 2 floors')
  await click('[data-act=apply]')
  const applied = await page.evaluate(() => window.applied)
  assert.equal(applied.scene, undefined)
  for (const [key, value] of Object.entries(settings)) assert.deepEqual(applied.settings[key], value)
}
