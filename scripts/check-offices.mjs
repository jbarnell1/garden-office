// Name an office, then walk its folders in the morning briefing.
// Isolated state, fictional chats and a simulated provider. The native
// permission window is answered by the fixture.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-named-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'private')
const browser = await chromium.launch({ channel: values.channel, headless: true })

async function repo(path, branch) {
  await mkdir(path)
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Sample', '-c', 'user.email=sample@example.test', ...args], { cwd: path })
  git('init', '-q', '-b', branch)
  await writeFile(join(path, 'calendar.css'), '.day { width: 9ch }\n')
  git('add', '.')
  git('commit', '-qm', 'Plant')
}

async function check(phone) {
  const base = join(root, phone ? 'phone' : 'laptop')
  const [main, web, api] = ['Orchard', 'orchard-web', 'orchard-api'].map((n) => join(base, n))
  await mkdir(base)
  await Promise.all([repo(main, 'main'), repo(web, 'fix/calendar-overlap'), mkdir(api)])
  await writeFile(join(web, 'calendar.css'), '.day { width: 7ch }\n')
  const chat = (title, days) => ({
    hostId: randomUUID(),
    title,
    at: Date.now() - days * 86400000,
    stamp: title,
    readOnly: false,
  })
  const claude = {
    [web]: [chat('Calendar overlap on small screens', 0)],
    [api]: [chat('Import planting dates', 1)],
  }
  const launches = []
  const adapters = {
    find: async (provider) => (provider === 'claude' ? { file: 'sample-claude', stamp: 'fixture' } : undefined),
    discover: async (cwd, { hostId } = {}) => (claude[cwd] ?? []).filter((r) => !hostId || r.hostId === hostId),
    async open(provider, { cwd, resumeId, emit }) {
      launches.push(cwd)
      emit({ type: 'ready', hostId: resumeId })
      return {
        async close() {},
        async send() {
          throw Error('No messages expected')
        },
      }
    },
  }
  const open = () => startServer({ projectPath: main, native: true, conversationAdapters: adapters })
  let app = await open()
  // Linked for this visit only. Naming the office is what keeps them.
  for (const path of [web, api]) assert.equal((await app.workspaces.connect(path)).status, 'ok')
  const context = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 850 },
    hasTouch: phone,
    reducedMotion: phone ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()
  const errors = []
  const asked = []
  let door = ''
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && console.error(m.text().slice(0, 400)))
  const wait = (s, o) => page.waitForSelector(s, o)
  const click = (s) => (phone ? page.tap(s) : page.click(s))
  const text = (s) => page.textContent(s)
  const shot = async (name) => {
    if (!values.shots) return
    await page.waitForTimeout(250)
    await page.screenshot({ path: join(values.shots, 'office-' + (phone ? 'phone-' : '') + name + '.png') })
  }
  const settled = (fn, arg) => page.waitForFunction(fn, arg)
  // Bring the first chat of one folder to a free desk.
  async function bring(index, title) {
    await wait(`#labels [data-free="${index}"]`, { state: 'attached' })
    await page.focus(`#labels [data-free="${index}"]`)
    await wait('#peek:not([hidden]) .seat-card')
    await click('.seat-card .seat-more')
    await click(`.seat-folders [data-guest]:has-text("${title}")`)
    await wait('[data-trust]')
  }
  try {
    await page.exposeFunction('sampleOffice', () => ({ name: door, folder: 'Orchard' }))
    await page.exposeFunction('sampleName', async (name) => {
      door = name
      return { status: 'ok', name, folders: (await app.workspaces.keep()).status === 'ok' }
    })
    await page.exposeFunction('sampleAccess', async (id, kind, on) => {
      asked.push([kind, on])
      return app.workspaces.allow(id, kind, on)
    })
    await page.addInitScript(() => {
      window.gardenDesktop = {
        chooseProject() {},
        chooseWorkspace() {},
        office: window.sampleOffice,
        nameOffice: window.sampleName,
        folderAccess: window.sampleAccess,
        projects: async () => {
          const { name, folder } = await window.sampleOffice()
          return [{ key: 'here', name: name || folder, folder, named: !!name, active: true, art: 0 }]
        },
      }
    })
    await page.goto(app.url)
    await wait('.desk-note button')
    // An office with folders says so before anyone is at a desk.
    await click('.desk-note button')
    await wait('.round-folder >> nth=2')
    assert.deepEqual(await page.locator('.round-folder h3').allTextContents(), ['Orchard', 'orchard-web', 'orchard-api'])
    await settled(() => /Nothing uncommitted/.test(document.querySelector('.folder-round').textContent))
    // Only the open project was read. Nobody agreed to the others yet.
    assert.equal(await page.locator('.round-git').count(), 1)
    await shot('first')
    await page.keyboard.press('Escape')

    await click('#projectSwitch')
    await click('[data-name-office]')
    await page.fill('.office-name input', 'Spring launch')
    await shot('name')
    await page.keyboard.press('Enter')
    await wait('.officeRow:has-text("Spring launch")')
    await wait('[data-name-office]:has-text("Change the name")')
    assert.equal(await page.evaluate(() => document.activeElement.hasAttribute('data-name-office')), true)
    assert.equal(await text('#projectTitle'), 'Spring launch')
    await shot('named')
    await page.keyboard.press('Escape')

    // One person comes in from the website. Another only has a desk kept.
    await bring(0, 'Calendar overlap')
    await click('[data-trust]')
    await click('[data-open]')
    await wait('.cv-who strong')
    const ivy = await text('.cv-who strong')
    await page.keyboard.press('Escape')
    await wait('#conversation', { state: 'hidden' })
    await bring(1, 'Import planting')
    await page.keyboard.press('Escape')
    await wait('#labels .label.away')
    const sol = await text('#labels .label.away span')

    // The folder's own settings hold its two permissions, both off.
    await click('#projectSwitch')
    await click('[data-workspaces]')
    const row = page.locator('.workspace-row', { hasText: 'orchard-web' })
    await row.waitFor()
    assert.equal(await page.locator('[data-allow]:checked').count(), 0)
    assert.match(await row.textContent(), /Saved/)
    await row.locator('[data-allow=git]').check()
    await wait('[role=status]:has-text("will include Git here")')
    await shot('access')
    await page.keyboard.press('Escape')
    await page.reload()
    await settled(() => document.querySelector('#projectTitle').textContent === 'Spring launch')
    await wait('#labels .label.away')
    await click('.desk-note button')
    await wait('.folder-round')
    await settled(() => /fix\/calendar-overlap · 1 changed file/.test(document.querySelector('.folder-round').textContent))
    const rows = await page.locator('.round-folder').evaluateAll((els) =>
      els.map((el) => [el.querySelector('h3').textContent, [...el.querySelectorAll('li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim())]),
    )
    assert.equal(rows[1][0], 'orchard-web')
    assert.match(rows[1][1][0], new RegExp(ivy))
    assert.doesNotMatch(rows[1][1][0], /Away/)
    assert.match(rows[2][1][0], new RegExp(sol + '.*Away'))
    assert.ok(await page.evaluate(() => document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth + 1))
    await shot('round')
    // The line about changes opens the changes.
    await click('button[data-round-changes]')
    await wait('text=Local changes')
    await settled(() => !/Checking Git/.test(document.querySelector('#changes, #contents').textContent))
    assert.equal(await page.isVisible('.change-switch'), false)
    await shot('changes')
    await page.keyboard.press('Escape')
    // An away person opens their welcome, and starts nothing on their own.
    await click('.desk-note button')
    await click('[data-round-card]')
    await wait('[data-trust]')
    assert.deepEqual(launches, [web])
    await page.keyboard.press('Escape')
    assert.deepEqual(asked, [['git', true]])
    // The standup visits who is here, then names the folder nobody is in from.
    await click('#gather')
    await wait('.standup-card')
    for (let i = 0; i < 4 && !(await text('.standup-card')).includes('The rest of the office'); i++) {
      const step = await text('.standup-card .eyebrow')
      await click('.standup-card .tour-next')
      await settled((old) => document.querySelector('.standup-card .eyebrow')?.textContent !== old, step)
    }
    assert.match(await text('.standup-card .note'), new RegExp('orchard-api.*' + sol + ' has a desk to come back to'))
    assert.equal(await page.locator('.standup-card [data-visit]').count(), 0)
    await shot('standup')
    await click('.standup-card .tour-next')
    await wait('.standup-card', { state: 'detached' })
    // Tomorrow, the same office has the same folders and the same people.
    await page.goto('about:blank')
    await app.close()
    app = await open()
    await page.goto(app.url)
    await wait('#labels .label.away >> nth=1')
    assert.deepEqual((await page.locator('#labels .label.away span').allTextContents()).sort(), [ivy, sol].sort())
    await click('.desk-note button')
    await settled(() => /fix\/calendar-overlap/.test(document.querySelector('.folder-round')?.textContent))
    assert.equal(await page.locator('.round-person:has-text("Away")').count(), 2)
    await shot('tomorrow')
    assert.deepEqual(launches, [web])
    assert.deepEqual(errors, [])
    console.log(phone ? 'Phone' : 'Laptop', 'verified')
  } catch (error) {
    await shot('error')
    console.error(phone ? 'Phone' : 'Laptop', error.stack.split('\n').slice(0, 12).join('\n'), errors)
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
