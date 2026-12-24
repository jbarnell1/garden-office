// Sail a campus of more than six offices, start one on open ground, dress an
// office like another and put it back, then use the things by the front steps.
// Isolated state, fictional offices and a simulated provider. The native side
// of the desktop app is answered by the fixture.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { officeLook } from '../public/look.js'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-campus-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'private')
const browser = await chromium.launch({ channel: values.channel, headless: true })

const names = ['Orchard', 'Tidepool', 'Lantern', 'Bramble', 'Juniper', 'Saltbox', 'Meadow', 'Quay']
const regions = ['cascadia', 'socal', 'atlantic', 'kyoto', 'venice', 'cape', 'kyoto', 'socal']
const offices = names.map((name, i) => ({
  key: 'office-' + i, name, number: 1, art: i, active: !i, duplicate: false, folder: name, region: regions[i], floors: 2,
}))
const looks = [
  { key: 'office-3', name: 'Bramble', look: officeLook({ display: { region: 'kyoto', season: 'Autumn', sky: 'clear' }, studio: { width: 15, glass: false } }) },
  { key: 'office-4', name: 'Juniper', look: officeLook({ display: { region: 'venice' } }) },
]

async function check(phone) {
  const place = phone ? 'phone' : 'laptop'
  const projectPath = join(root, place)
  await mkdir(projectPath)
  let host
  const app = await startServer({
    projectPath,
    native: true,
    conversationAdapters: {
      find: async (name) => (name === 'codex' ? { file: 'sample-codex', stamp: 'fixture' } : undefined),
      async open(_, { emit }) {
        emit({ type: 'ready', hostId: randomUUID() })
        return {
          async send() {
            host = emit
          },
          async respond() {
            emit({ type: 'done' })
          },
          async close() {},
        }
      },
    },
  })
  const context = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 850 },
    hasTouch: phone,
    reducedMotion: phone ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()
  const errors = [],
    calls = []
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  const wait = (s, o) => page.waitForSelector(s, o)
  const click = (s) => (phone ? page.tap(s) : page.click(s))
  const settled = (fn, arg) => page.waitForFunction(fn, arg)
  const shot = async (name) => {
    if (!values.shots) return
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(values.shots, `campus-${place}-${name}.png`) })
  }
  const sites = () => page.locator('#campus [data-site] b').allTextContents()
  // The scene answers a settled pointer. Look around where the object stands
  // in this window, since the room and the camera both ease into place.
  async function find(action, x, y) {
    const box = await page.locator('#scene').boundingBox()
    const near = [[0, 0], [0, -22], [0, 22], [-26, 0], [26, 0], [-40, -30], [40, 30], [-40, 30], [40, -30]]
    for (const [dx, dy] of near) {
      const at = { x: box.x + x + dx, y: box.y + y + dy }
      await page.mouse.move(at.x - 12, at.y)
      await page.mouse.move(at.x, at.y)
      const found = await page
        .waitForFunction((a) => document.querySelector('#scene').dataset.hover === a, action, { timeout: 500 })
        .catch(() => undefined)
      if (found) return { ...at, label: await page.textContent('#roomHint') }
    }
    throw Error('Nothing in the garden answered as ' + action)
  }
  const saved = async () => {
    const folder = join(process.env.GARDEN_OFFICE_HOME, 'studios')
    const files = await readdir(folder).catch(() => [])
    return Promise.all(files.filter((f) => f.endsWith('.json')).map(async (f) => readFile(join(folder, f), 'utf8')))
  }
  try {
    await page.exposeFunction('sampleCall', (...args) => void calls.push(args))
    await page.addInitScript(
      ([offices, looks]) => {
        const call = window.sampleCall
        window.gardenDesktop = {
          chooseProject: async () => call('choose'),
          visitProject: async (key) => call('visit', key),
          nameOffice: async () => ({ status: 'ok' }),
          office: async () => ({ name: '', folder: 'Orchard' }),
          projects: async () => offices,
          campus: async () => [...offices, { plot: true, region: 'cascadia' }],
          looks: async () => looks,
          checkOffices: async () =>
            offices.slice(1).map(({ key }) => ({
              key,
              counts: { at: Date.now(), waiting: +(key === 'office-7'), working: 0, approvals: +(key === 'office-7') },
            })),
        }
      },
      [offices, looks],
    )
    await page.goto(app.url)
    await wait('.desk-note, [data-act=invite]')

    // Six to a harbor. The boat goes on, and comes back.
    await click('#projectSwitch')
    await click('[data-campus]')
    await wait('#campus [data-plot]')
    assert.deepEqual(await sites(), [...names.slice(0, 6), 'Headquarters'])
    await shot('first')
    await click('[data-next-offices]')
    await wait('#campus b:has-text("Quay")')
    assert.deepEqual(await sites(), ['Meadow', 'Quay', 'Headquarters'])
    assert.match(await page.textContent('[data-next-offices]'), /First harbor/)
    await shot('second')
    await click('[data-next-offices]')
    await wait('#campus b:has-text("Orchard")')
    // Somebody waiting out of sight brings the boat to them.
    await click('[data-survey]')
    await wait('#campus .waiting:has-text("Quay")')
    assert.equal(await page.evaluate(() => document.activeElement.querySelector('b')?.textContent), 'Quay')
    assert.match(await page.textContent('.campus-status'), /1 other office needs you/)
    await shot('waiting')
    // Open ground says what it is before anything opens.
    await page.focus('[data-plot]')
    assert.match(await page.textContent('.campus-sign'), /Open ground.*Cascadia.*Choose a folder/)
    assert.deepEqual(calls, [])
    await click('.campus-sign')
    await settled(() => !document.querySelector('#campus')?.hasAttribute('aria-busy'))
    for (let i = 0; i < 40 && !calls.length; i++) await page.waitForTimeout(50)
    assert.deepEqual(calls, [['choose']])
    // The picker was closed without a choice. The campus is as it was.
    assert.equal(await page.isVisible('#campus [data-plot]'), true)
    await click('.campus-close')
    await wait('#stage #scene')

    // Dress this office like another, then another, and put it back.
    await page.keyboard.press('l')
    await wait('[data-look="1"]')
    await click('[data-look="0"]')
    await settled(() => document.querySelector('[data-region=kyoto]').getAttribute('aria-pressed') === 'true')
    await shot('look')
    await click('[data-look="1"]')
    await click('.look-back')
    await settled(() => document.querySelector('[data-region=cascadia]').getAttribute('aria-pressed') === 'true')
    await click('[data-look="0"]')
    await page.keyboard.press('Escape')
    let kept
    for (let i = 0; i < 60; i++) {
      kept = (await saved()).filter((text) => /"kyoto"/.test(text) && /"width": ?15/.test(text))
      if (kept.length) break
      await page.waitForTimeout(50)
    }
    assert.ok(kept.length, 'The new look was not saved')
    assert.doesNotMatch(kept[0], /Bramble/)

    // Someone asks for permission. The letterbox flag says so.
    await click('[data-act=invite]')
    await click('label[data-provider=codex]')
    if (await page.isVisible('.chat-launch [data-preferences]:not([open]) summary'))
      await click('.chat-launch [data-preferences] summary')
    await page.fill('.chat-launch [name=nickname]', 'Rue')
    await click('[data-preview]')
    await click('[data-trust]')
    await click('[data-open]')
    await page.fill('.cv-entry textarea', 'Please check the sample.')
    await click('[data-chat=send]')
    await wait('[data-chat=interrupt]')
    host({ type: 'approval', title: 'Sample action?', detail: 'Sample file', key: 2, options: ['allow', 'deny'] })
    await wait('.cv-action:has-text("Sample action?")')
    await click('[data-chat=back]')
    await wait('#stage #scene')
    if (!phone) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(900)
      await shot('garden')
      const box = await find('letterbox', 278, 541)
      assert.equal(box.label, 'Someone needs you')
      await shot('letterbox')
      await page.mouse.click(box.x, box.y)
      // The way to an answer is the person who asked.
      await page
        .locator('#profile h3:has-text("Rue"), #conversation:has-text("Rue")')
        .filter({ visible: true })
        .first()
        .waitFor()
      await page.waitForTimeout(900)
      await shot('answered')
      while (await page.locator('#profile [data-act=dismiss], #conversation [data-chat=back]').first().isVisible())
        await page.keyboard.press('Escape').then(() => page.waitForTimeout(400))
      await page.waitForTimeout(900)
      await page.keyboard.press('Escape')
      const sign = await find('sign', 345, 617)
      assert.equal(sign.label, 'Name this office')
      await page.mouse.click(sign.x, sign.y)
      await wait('.office-name input')
      await page.keyboard.press('Escape')
      if (await page.isVisible('dialog[open]')) await page.keyboard.press('Escape')
      const path = await find('campus', 170, 634)
      await page.mouse.click(path.x, path.y)
      await wait('#campus [data-plot]')
      await click('.campus-close')
      await wait('#stage #scene')
      // The camera's buttons fade, and come back for a pointer or the keys.
      const shown = () => page.evaluate(() => +getComputedStyle(document.querySelector('[data-act=in]')).opacity)
      await page.mouse.move(400, 300)
      await page.evaluate(() => document.activeElement.blur())
      await page.waitForTimeout(300)
      assert.equal(await shown(), 0)
      await page.focus('[data-act=in]')
      await page.waitForTimeout(300)
      assert.equal(await shown(), 1)
    } else {
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-act=in]')).opacity), '1')
    }
    assert.deepEqual(errors, [])
    console.log(phone ? 'Phone' : 'Laptop', 'verified')
  } catch (error) {
    await shot('error')
    console.error(place, error.stack.split('\n').slice(0, 12).join('\n'), errors, calls)
    throw error
  } finally {
    await context.close()
    await app.close()
  }
}
try {
  const results = await Promise.allSettled([check(false), check(true)])
  for (const { reason } of results) if (reason) throw reason
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
