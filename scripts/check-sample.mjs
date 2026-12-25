// The Pages smoke uses the assembled site in memory. The desktop payload
// check runs its own loopback office with disposable files and fake hosts.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { assembleSite } from './site.mjs'
import { stageDesktop } from './desktop-payload.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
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
    await page.fill('.cv-entry textarea', 'Keep my place')
    await click('.cv-feed .ws-link')
    await page.waitForSelector('#workspace[open]')
    assert.equal(await page.innerText('#ws-origin'), 'github.com')
    await fit('#workspace')
    await page.keyboard.press('Escape')
    await page.locator('#workspace').waitFor({ state: 'detached' })
    assert.equal(await page.inputValue('.cv-entry textarea'), 'Keep my place')
    await page.fill('.cv-entry textarea', 'release')
    await click('[data-chat=send]')
    await page.waitForSelector('.ws-link[data-platform=grafana]')
    await page.fill('.cv-entry textarea', 'Remember this release')
    for (const service of ['jira', 'github', 'argo', 'grafana']) {
      await click('.cv-feed .ws-link[data-platform=' + service + '][data-web-link*=".invalid"]')
      await page.waitForSelector('#workspace[open]')
      assert.equal(await page.innerText('#workspace [data-ws=open]'), 'Explore example')
      await click('[data-ws=open]')
      await page.waitForSelector('.ws-example')
      await fit('#workspace')
      if (service === 'grafana')
        assert.equal(await page.innerText('#workspace .ws-environment'), 'Production')
      if (service === 'jira') await click('.ws-example summary')
      await click('[data-ws=park]')
    }
    await click('.ws-return')
    await click('.ws-stack button[data-platform=jira]')
    await page.waitForSelector('.ws-example details[open]')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#workspace', { state: 'detached' })
    assert.equal(await page.inputValue('.cv-entry textarea'), 'Remember this release')
    await page.fill('.cv-entry textarea', '')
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
    // Fictional files open without a server, and the page never runs code.
    await page.fill('.cv-entry textarea', 'report')
    await click('[data-chat=send]')
    await page.waitForSelector('.cv-feed [data-document$=".html"]')
    await click('.cv-feed [data-document$=".md"]')
    await page.waitForSelector('#paper h2')
    await fit('#paper')
    await click('#document [data-doc=close]')
    await page.locator('#document').waitFor({ state: 'detached' })
    await click('.cv-feed [data-document$=".html"]')
    await page.frameLocator('#paper iframe').locator('h1').waitFor()
    assert.ok(!(await page.locator('#paper iframe').getAttribute('sandbox')).includes('scripts'))
    await click('#document [data-doc=close]')
    await page.locator('#document').waitFor({ state: 'detached' })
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

async function localCheck(browser, startServer, path, touch) {
  const hosts = []
  const conversationAdapters = {
    find: async (provider) => ({ file: 'example-' + provider, stamp: 'fixture' }),
    async open(provider, { emit }) {
      const host = { messages: [], closed: false }
      hosts.push(host)
      emit({ type: 'ready', hostId: randomUUID() })
      return {
        async send(text) {
          host.messages.push(text)
          emit({ type: 'done' })
        },
        async close() {
          host.closed = true
        },
      }
    },
  }
  await mkdir(path)
  const app = await startServer({ projectPath: path, conversationAdapters })
  const viewport = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 }
  const page = await browser.newPage({
    viewport,
    hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  const issues = []
  const click = (s) => (touch ? page.tap(s) : page.click(s))
  const wait = (s) => page.waitForSelector(s)
  const entry = '#conversation .cv-entry textarea'
  const practice = '[data-act=practiceChat]'
  const shot = async (name) => {
    if (values.shots)
      await page.screenshot({ path: join(values.shots, viewport.width + '-' + name + '.png') })
  }
  let practicing = false
  page.setDefaultTimeout(18000)
  page.on('pageerror', (error) => issues.push(error.message))
  try {
    await page.route('**/*', (route) => {
      const req = route.request()
      if (!req.url().startsWith(app.url)) return route.abort()
      if (practicing && req.method() === 'POST') {
        const endpoint = req.url().slice(app.url.length)
        if (
          ['api/conversations', 'api/team', 'api/attachment'].includes(endpoint) &&
          !(endpoint === 'api/conversations' && req.postDataJSON().action === 'status')
        )
          issues.push(endpoint)
      }
      return route.continue()
    })
    // The hosted deep link has no authority over a local project.
    await page.goto(app.url + '#conversation')
    await wait('#observations ' + practice)
    assert.equal(await page.isVisible('#conversation'), false)
    // The office first reads its own saved desks. Practice then asks nothing.
    await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {})
    practicing = true
    await shot('welcome')
    if (touch) await click('#observations ' + practice)
    else await page.locator('#observations ' + practice).press('Enter')
    await wait('.cv-action:has-text("reservations.js")')
    if (!touch) await wait('[data-chat=back]:focus')
    await shot('sample')
    assert.match(await page.innerText('#conversation'), /Fictional project/)
    assert.equal(await page.locator('#conversation input[type=file]').count(), 0)
    await click('.cv-action button:text-is("Allow once")')
    await wait('.cv-feed:has-text("start over")')
    await click('[data-chat=review]')
    await wait('#cr-patch:has-text("reservations.js")')
    await page.keyboard.press('Escape')
    await click('[data-chat=back]')
    await wait('#observations ' + practice)
    if (!touch) await wait('#observations ' + practice + ':focus')
    assert.deepEqual(hosts, [])
    assert.deepEqual(issues, [])

    practicing = false
    await click('[data-act=invite]')
    await wait('.chat-launch [data-preferences] summary')
    if (await page.isVisible('.chat-launch [data-preferences]:not([open]) summary'))
      await page.click('.chat-launch [data-preferences] summary')
    await page.fill('.chat-launch [name=nickname]', 'Fern')
    await click('[data-preview]')
    await click('[data-trust]')
    await click('[data-open]')
    await wait('#conversation[data-phase=idle]')
    await page.fill(entry, 'Unsent at the real desk')
    await page.setInputFiles('#conversation input[type=file]', {
      name: 'draft.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Draft attachment'),
    })
    await wait('.cv-files button:not([disabled])')
    await click('[data-chat=back]')
    practicing = true
    await click('[data-office-tools] summary')
    await click('[data-act=example]')
    await shot('example')
    await click('#clips ' + practice)
    await wait('.cv-action:has-text("reservations.js")')
    assert.doesNotMatch(await page.innerText('#conversation'), /draft\.txt|Unsent at the real desk/)
    await click('.cv-action button:text-is("Decline")')
    await wait('.cv-feed:has-text("left the calendar alone")')
    await page.fill(entry, 'Show the diff')
    await click('[data-chat=send]')
    await wait('.cv-feed:has-text("proposed change")')
    await click('[data-chat=back]')
    await wait('#clips ' + practice)
    assert.deepEqual(hosts, [{ messages: [], closed: false }])
    assert.deepEqual(issues, [])
    practicing = false
    await click('#local')
    await click('[data-act=conversations]')
    await click('#chat-list [data-row]:has-text("Fern")')
    await wait('.cv-files button:has-text("draft.txt")')
    assert.equal(await page.inputValue(entry), 'Unsent at the real desk')
    await click('[data-chat=send]')
    await wait('.cv-feed:has-text("Unsent at the real desk")')
    assert.equal(hosts[0].messages.length, 1)
    assert.match(hosts[0].messages[0], /Draft attachment/)
    assert.doesNotMatch(hosts[0].messages[0], /diff|reservations/)
    assert.deepEqual(issues, [])
    console.log(
      viewport.width +
        'px local sample passed. No host calls from practice, original draft and attachment restored.',
    )
  } catch (error) {
    console.error(viewport.width, issues, (await page.locator('body').innerText()).slice(-490))
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}

const browser = await chromium.launch({ channel: values.channel, headless: true })
const home = process.env.GARDEN_OFFICE_HOME
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-example-'))
try {
  await Promise.all([check(browser, false), check(browser, true)])
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const payload = join(root, 'app')
  await stageDesktop(payload)
  const { startServer } = await import(pathToFileURL(join(payload, 'server.mjs')))
  await localCheck(browser, startServer, join(root, 'Laptop'), false)
  await localCheck(browser, startServer, join(root, 'Phone'), true)
} finally {
  await browser.close()
  if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = home
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
