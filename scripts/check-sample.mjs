// Optional Pages smoke. Every asset comes from the assembled site in memory.
// No development server, DNS, real providers, project files or user profile.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' } } })
const files = await assembleSite()
const base = 'https://garden-office.invalid/garden-office/'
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

async function check(browser, touch) {
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 }
  const page = await browser.newPage({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
    offline: true,
  })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.setDefaultTimeout(16000)
  const click = (s) => (touch ? page.tap(s) : page.click(s))
  const fit = async (selector) => {
    const el = page.locator(selector)
    await el.waitFor()
    const box = await el.boundingBox()
    assert.ok(box && box.x >= -1 && box.x + box.width <= viewport.width + 1, selector + ' outside viewport')
    assert.ok(
      await el.evaluate((node) => node.scrollWidth <= node.clientWidth + 2),
      selector + ' horizontal overflow',
    )
  }
  try {
    await page.context().route('**/*', (route) => {
      const req = route.request()
      const path = req.url().startsWith(base) ? req.url().slice(base.length) || 'index.html' : ''
      const body = files.get(path)
      const contentType = types[path.split('.').at(-1)]
      if (req.method() === 'GET' && body && contentType) return route.fulfill({ body, contentType })
      issues.push('Unexpected request outside the assembled static site')
      return route.abort()
    })
    await page.goto(base + '#conversation')
    await page.waitForSelector('.cv-action:has-text("reservations.js")')
    assert.match(await page.innerText('#conversation'), /Scripted demo/)
    await fit('#conversation')
    await click('.cv-action button:text-is("Allow once")')
    await page.waitForSelector('.cv-feed:has-text("start over")')
    await click('[data-chat=review]')
    await page.waitForSelector('#cr-patch:has-text("reservations.js")')
    await fit('#review-desk')
    await click('.cr-follow summary')
    await click('[data-preset=tests]')
    assert.match(await page.inputValue('#review-desk textarea'), /Please test/)
    await fit('dialog[open]')
    await click('#review-desk button[type=submit]')
    await page.locator('#review-desk').waitFor({ state: 'hidden' })
    await page.waitForSelector('.cv-feed:has-text("Three checks passed.")')
    await page.fill('.cv-entry textarea', 'review')
    await click('[data-chat=send]')
    await page.waitForSelector('.cv-question:has-text("June")')
    await fit('.cv-question')
    await click('.cv-question button:text-is("Try every pair")')
    await click('.cv-question button:text-is("Reply")')
    await page.waitForSelector('.cv-feed:has-text("441 of 441")')
    await fit('.cv-feed')
    await fit('body')
    assert.deepEqual(issues, [])
    console.log(viewport.width + 'px offline sample passed. Booking edit, patch and fictional test reply.')
  } catch (error) {
    console.error(viewport.width, issues, (await page.locator('body').innerText()).slice(-480))
    throw error
  } finally {
    await page.close()
  }
}

const browser = await chromium.launch({ channel: values.channel, headless: true })
try {
  await check(browser, false)
  await check(browser, true)
} finally {
  await browser.close()
}
