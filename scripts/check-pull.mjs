// Optional Playwright smoke test for Changes → GitHub. Serve static assets
// from a viewer without Git access and intercept every API with demo data.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { createDemo } from './pages-api.mjs'

const base = await realpath(tmpdir())
const dir = await mkdtemp(join(base, 'garden-pull-'))
process.env.GARDEN_OFFICE_HOME = join(dir, 'observer')
let browser, app

async function verify(touch, demo) {
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    hasTouch: touch,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const example = await createDemo(undefined, true, true)
  const errors = []
  const checks = []
  let mismatch = false
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(14000)
  await page.clock.install()
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (!req.url().startsWith(app.url)) {
      errors.push('Unexpected external request')
      return route.abort()
    }
    const path = req.url().slice(app.url.length)
    if (!path.startsWith('api/')) return route.continue()
    const response = await example(path, { method: req.method(), body: req.postData() })
    const json = await response.json()
    if (path === 'api/project' && !demo) Object.assign(json, { simulation: false, hosted: false, git: true })
    if (path === 'api/pull') {
      assert.equal(req.method(), 'POST')
      assert.equal(req.headers()['x-garden'], 'pull')
      const body = req.postDataJSON()
      if (body.number) {
        checks.push(body)
        json.at = await page.evaluate(() => Date.now())
        if (mismatch) return route.fulfill({ json: { status: 'different' } })
        if (checks.length > 1) json.checks = { passed: 7 }
      }
    }
    return route.fulfill({ status: response.status, json })
  })
  const click = (query) => (touch ? page.tap(query + ':visible') : page.click(query + ':visible'))
  const wait = (query) => page.waitForSelector(query)
  const picture = (label) =>
    process.env.GARDEN_TEST_PICTURES &&
    page.screenshot({
      path: join(
        process.env.GARDEN_TEST_PICTURES,
        'pull-' + label + (touch ? '-phone' : '-desktop') + '.png',
      ),
    })
  const hidden = (value) =>
    page.evaluate((v) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: v })
      document.dispatchEvent(new Event('visibilitychange'))
    }, value)
  // A WebGL frame can be busy when Playwright broadcasts a clock advance.
  // Confirm elapsed page time before testing visibility or the next read.
  const advance = async (ms) => {
    const now = () => page.evaluate(() => Date.now())
    const deadline = (await now()) + ms
    for (let attempt = 0; attempt < 5; attempt++) {
      const remaining = deadline - (await now())
      if (remaining <= 0) return
      await page.clock.fastForward(remaining)
    }
    assert.ok((await now()) >= deadline, 'The simulated page clock did not advance')
  }
  // The lantern by the front steps names the review and opens it. The mouse is
  // Playwright's own and never the one on this computer.
  const visitLantern = async () => {
    const { x, y } = await page.locator('#scene').boundingBox()
    let found
    for (const [dx, dy] of [[0, 0], [0, -22], [0, 22], [-26, 0], [26, 0], [-30, -30], [30, 30]]) {
      const spot = [x + 397 + dx, y + 546 + dy]
      await page.mouse.move(spot[0] - 12, spot[1])
      await page.mouse.move(...spot)
      // The room answers a pointer that has come to rest.
      const answer = page.waitForFunction(() => document.querySelector('#scene').dataset.hover === 'review', null, { timeout: 700 })
      if (await answer.catch(() => false)) {
        found = spot
        break
      }
    }
    assert.ok(found, 'The review lantern did not answer the pointer')
    assert.equal(await page.innerText('#roomHint'), 'PR #42 · Checks passed · Review required')
    await picture('lantern')
    await page.mouse.click(...found)
    await wait('#changes [data-followed]:has-text("Checks passed")')
    assert.equal(await page.isVisible('#local-changes'), false)
    await click('.modalHead button')
  }
  try {
    await page.goto(app.url + '#morning')
    await click('#catchup[data-visit]')
    await wait('#profile .change-link')
    assert.equal(await page.isVisible('#profile [data-pull-watch]'), false)
    await click('#profile .change-link')
    await click('[aria-controls=pull-review]')
    await wait('#pull-number')
    assert.equal(checks.length, 0)
    if (!demo) await page.fill('#pull-number', '42')
    await click('#pull-review button.primary')
    await wait('[data-follow]')
    assert.ok(await page.locator('#sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    const review = page.getByRole('link', { name: 'Review files on GitHub' })
    assert.equal(await review.count(), demo ? 0 : 1)
    if (!demo) {
      assert.equal(await review.getAttribute('href'), 'https://github.com/canopy/calendar/pull/42/files')
      assert.equal(await review.getAttribute('target'), '_blank')
      assert.equal(await review.getAttribute('rel'), 'noopener noreferrer')
    }
    await picture('offer')
    assert.equal(checks.length, 1)
    await click('[data-follow]')
    await wait('[data-followed] .pull-stamp')
    await picture('pending')
    assert.match(await page.innerText('#pull-review'), /Checks in progress/)
    assert.match(await page.innerText('#pull-review'), /Review required/)
    assert.equal(await page.isVisible('[data-next-pull]'), demo)
    if (demo) {
      await click('[data-next-pull]')
      await advance(65000)
      assert.equal(checks.length, 1)
    } else {
      await hidden(true)
      await advance(65000)
      assert.equal(await page.isVisible('.pull-stamp'), false)
      assert.equal(checks.length, 1)
      await hidden(false)
      await wait('[data-followed]:has-text("Checks passed")')
      assert.equal(checks.length, 2)
      assert.deepEqual(checks[0], checks[1])
    }
    assert.match(await page.innerText('[data-followed]'), /Checks passed/)
    assert.match(await page.innerText('[data-followed]'), /Review required/)
    assert.doesNotMatch(await page.innerText('[data-followed]'), /Approved/)
    await picture('passing')
    await click('.modalHead button')
    await wait('#profile [data-stop-pull]')
    assert.match(await page.innerText('#profile [data-pull-watch]'), /Checks passed/)
    if (touch)
      await page.locator('#profile [data-stop-pull]').evaluate((el) => el.scrollIntoView({ block: 'end' }))
    await page.locator('#profile [data-stop-pull]').click({ trial: true })
    await picture('profile')
    if (!demo) {
      mismatch = true
      await advance(65000)
      await wait('#profile [data-pull-watch]:has-text("Following stopped")')
      assert.doesNotMatch(await page.innerText('#profile [data-pull-watch]'), /Checks passed/)
      await click('#profile .change-link')
      await click('[aria-controls=pull-review]')
      await wait('[data-followed]:has-text("no longer matches")')
      await picture('stopped')
      await click('#changes [data-stop-pull]')
      await wait('#pull-number')
    } else await click('#profile [data-stop-pull]')
    assert.equal(await page.isVisible('#profile [data-pull-watch]'), false)
    assert.equal(checks.length, demo ? 1 : 3)
    if (!demo) {
      mismatch = false
      await page.fill('#pull-number', '42')
      await click('#pull-review button.primary')
      await click('[data-follow]')
      await wait('[data-followed] .pull-stamp')
      await click('.modalHead button')
      // The example is a place to visit once nobody's desk is open.
      await click('#profile [data-act=dismiss]')
      if (!touch) await visitLantern()
      const tools = page.locator('[data-office-tools]:not([open]) summary')
      if (await tools.count()) await click('[data-office-tools] summary')
      await click('[data-act=example]')
    }
    await advance(120000)
    assert.equal(checks.length, demo ? 1 : 4)
    assert.deepEqual(errors, [])
    console.log(demo ? 'Manual example passed' : 'Foreground following passed', touch ? 'phone' : 'desktop')
  } catch (error) {
    console.error(
      await page.evaluate(() => ({
        focused: document.hasFocus(),
        hidden: document.hidden,
        review: document.querySelector('#pull-review strong')?.textContent,
      })),
    )
    throw error
  } finally {
    if (errors.length) console.error(errors)
    await page.close()
  }
}

try {
  app = await startServer({ exampleRoot: dir })
  browser = await chromium.launch({ channel: process.argv[2], headless: true })
  await verify(false, false)
  await verify(true, true)
} finally {
  await browser?.close()
  await app?.close()
  assert.equal(dirname(dir), base)
  await rm(dir, { recursive: true, force: true })
}
