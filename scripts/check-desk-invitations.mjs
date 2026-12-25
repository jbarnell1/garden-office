// Bring people in through an empty desk, and open the app on real work.
// Isolated state, fictional chats, simulated providers and native picker.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-desks-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'private')
const browser = await chromium.launch({ channel: values.channel, headless: true })

async function check(phone) {
  const base = join(root, phone ? 'phone' : 'laptop')
  const [main, web, empty] = ['Orchard', 'orchard-web', 'Welcome'].map((n) => join(base, n))
  await mkdir(base)
  for (const dir of [main, web, empty]) await mkdir(dir)
  const chat = (title, days, extra) => ({
    hostId: randomUUID(),
    title,
    at: Date.now() - days * 86400000,
    stamp: title + days,
    readOnly: false,
    ...extra,
  })
  const claude = {
    [main]: [chat('Seasonal menu copy', 3, { branch: 'menu-copy' })],
    [web]: [
      chat('Calendar overlap on small screens', 0, { branch: 'fix/calendar-overlap' }),
      chat('Import planting dates', 1, { branch: 'import-dates', readOnly: true }),
      ...['Harvest notes', 'Empty states', 'Print styles', 'First sketch'].map((t, i) => chat(t, 4 + i)),
    ],
  }
  const lookups = [],
    launches = []
  const adapters = {
    find: async (provider) =>
      provider === 'claude' ? { file: 'sample-claude', stamp: 'fixture' } : undefined,
    discover: async (cwd, { hostId } = {}) => {
      if (!hostId) lookups.push(cwd)
      return (claude[cwd] ?? []).filter((r) => !hostId || r.hostId === hostId)
    },
    async open(provider, { cwd, resumeId, emit }) {
      launches.push({ provider, cwd, resumeId })
      emit({ type: 'ready', hostId: resumeId })
      return {
        async close() {},
        async send() {
          throw Error('No messages expected')
        },
      }
    },
  }
  const app = await startServer({ projectPath: main, native: true, conversationAdapters: adapters })
  assert.equal((await app.workspaces.connect(web, true)).status, 'ok')
  const front = await startServer({ exampleRoot: empty, native: true })
  const context = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 850 },
    hasTouch: phone,
    reducedMotion: phone ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()
  const errors = []
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && console.error(m.text().slice(0, 400)))
  const wait = (s, o) => page.waitForSelector(s, o)
  const click = (s) => (phone ? page.tap(s) : page.click(s))
  const text = (s) => page.textContent(s)
  const shot = async (name) => {
    if (!values.shots) return
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(values.shots, 'desk-' + (phone ? 'phone-' : '') + name + '.png') })
  }
  const card = '#peek:not([hidden]) .seat-card'
  // The chair sits just below its tag. Aim at the model, not at a button.
  async function approach(index) {
    await wait(`#labels [data-free="${index}"]`, { state: 'attached' })
    await page.waitForTimeout(700)
    const box = await page.locator(`#labels [data-free="${index}"]`).boundingBox()
    const at = [box.x + box.width / 2, box.y + box.height + 18]
    if (phone) await page.touchscreen.tap(...at)
    else {
      await page.mouse.move(at[0] + 30, at[1] + 40)
      await page.mouse.move(...at, { steps: 4 })
    }
    await wait(card).catch(async (error) => {
      console.error(
        'Aimed at',
        at,
        box,
        await page.evaluate(() => document.querySelector('#scene').dataset.hover),
      )
      throw error
    })
  }
  try {
    let chosen = 0
    await page.exposeFunction('chooseSample', () => {
      chosen++
    })
    await page.addInitScript(() => {
      window.gardenDesktop = { chooseProject: window.chooseSample, projects: async () => [] }
    })
    // With no project, the app asks where the work is. The example waits.
    await page.goto(front.url)
    await wait('.front-door [data-arrival=folder]')
    assert.equal(await page.isVisible('.choices'), false)
    assert.equal(await page.isVisible('#stories'), false)
    assert.equal(await page.locator('#labels [data-person]:visible').count(), 0)
    await shot('door')
    await approach(0)
    assert.match(await text('#seat-note'), /Open the folder you work in/)
    assert.equal(await page.isVisible('.seat-more'), false)
    await click(card + ' .peek-visit')
    await page.waitForFunction(() => document.querySelector('#peek').hidden || true)
    for (let i = 0; i < 40 && !chosen; i++) await page.waitForTimeout(50)
    assert.equal(chosen, 1)
    await page.keyboard.press('Escape')
    await click('[data-arrival=example]')
    await wait('#local:has-text("Back to your office")')
    assert.equal(await page.isVisible('#example'), false)
    await click('#local')
    await wait('.front-door [data-arrival=folder]')

    await page.goto(app.url)
    await wait('.desk-note')
    assert.equal(await page.isVisible('.choices'), false)
    // Resting on a desk reads nothing outside this office.
    await approach(1)
    assert.equal(await text('#seat-name'), 'This desk is free')
    assert.deepEqual(lookups, [])
    assert.equal(await page.locator('.seat-guest').count(), 0)
    await shot('free')
    await click(card + ' .seat-more')
    await wait('.seat-folders section:nth-child(2)')
    assert.deepEqual(lookups, [main, web])
    assert.deepEqual(launches, [])
    assert.deepEqual(await page.locator('.seat-folders h4').allTextContents(), ['Orchard', 'orchard-web'])
    assert.ok(
      await page
        .locator('#peek')
        .evaluate(
          (el) =>
            el.getBoundingClientRect().bottom <= innerHeight &&
            el.getBoundingClientRect().top >= 0 &&
            el.scrollWidth <= el.clientWidth + 1,
        ),
    )
    await shot('chats')
    await page.fill('#seat-list input', 'calendar')
    assert.equal(await page.locator('.seat-folders [data-guest]').count(), 1)
    await click('.seat-folders [data-guest]')
    await wait('[data-trust]')
    // Choosing a chat keeps its desk. Cancelling the review starts nothing.
    assert.match(await text('.chat-review b'), /Desk 2/)
    assert.deepEqual(launches, [])
    await shot('review')
    await page.keyboard.press('Escape')
    await wait('#labels .label.away')
    assert.match(await text('.desk-note'), /is away\. Visit their desk/)
    const away = await text('#labels .label.away span')
    await page.waitForTimeout(500)
    await shot('away')
    if (values.shots && !phone) {
      await page.focus('#scene')
      for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowLeft')
      const chair = await page.locator('#labels .label.away').boundingBox()
      await page.mouse.move(chair.x + chair.width / 2, chair.y + chair.height + 20)
      for (let i = 0; i < 9; i++) await page.mouse.wheel(0, -240)
      await page.waitForTimeout(900)
      await shot('shawl')
      await page.focus('#scene')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(900)
    }
    // A chat still open elsewhere takes its desk, and waits there.
    await approach(0)
    await wait(card + ' .seat-guest')
    assert.equal(await page.locator('.seat-guest').count(), 3)
    await click(card + ' .seat-guest:has-text("Import planting dates")')
    await page.waitForFunction(() =>
      /Close the chat in Claude Code/.test(document.querySelector('.seat-status').textContent),
    )
    assert.deepEqual(launches, [])
    await page.keyboard.press('Escape')
    assert.equal(await page.isVisible('#peek'), false)
    // The office keeps its people after a reload, before anyone connects.
    await page.reload()
    await wait('#labels .label.away >> nth=1')
    await wait(`#labels .label.away[data-free="1"]:has-text("${away}")`)
    if (!phone) {
      // Tab reaches a desk, its card and back without a pointer.
      await page.focus('#labels [data-free="1"]')
      await page.keyboard.press('Shift+Tab')
      await wait(card)
      await page.keyboard.press('Enter')
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Welcome back')
      await page.keyboard.press('Escape')
      assert.equal(await page.evaluate(() => document.activeElement.dataset.free), '0')
    }
    await approach(1)
    assert.equal(await text('#seat-name'), away + ' is away')
    assert.match(await text('#seat-note'), /Calendar overlap .* · orchard-web/)
    await shot('welcome')
    await click(card + ' .peek-visit')
    await wait('[data-trust]')
    assert.deepEqual(launches, [])
    await click('[data-trust]')
    await click('[data-open]')
    await wait('.cv-who strong')
    assert.equal(await text('.cv-who strong'), away)
    assert.deepEqual(launches, [{ provider: 'claude', cwd: web, resumeId: claude[web][0].hostId }])
    await wait('#labels [data-free="1"]', { state: 'detached' })
    assert.deepEqual(errors, [])
    console.log(phone ? 'Phone' : 'Laptop', 'verified')
  } catch (error) {
    await shot('error')
    console.error(phone ? 'Phone' : 'Laptop', error.stack.split('\n').slice(0, 12).join('\n'), errors)
    throw error
  } finally {
    await context.close()
    await app.close()
    await front.close()
  }
}
try {
  const results = await Promise.allSettled([check(false), check(true)])
  for (const { reason } of results) if (reason) throw reason
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
