// Bring half-finished work into a real office. Isolated state, fictional
// chats, simulated providers and a simulated native picker.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { linkFolders, workspaceFile } from '../desktop/gather.mjs'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-bring-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'private')
const browser = await chromium.launch({ channel: values.channel, headless: true })

async function check(phone) {
  const base = join(root, phone ? 'phone' : 'laptop')
  const [main, web, api, docs] = ['Orchard', 'orchard-web', 'orchard-api', 'orchard-docs'].map((n) => join(base, n))
  await mkdir(base)
  for (const dir of [main, web, api, docs]) await mkdir(dir)
  const file = join(base, 'orchard.code-workspace')
  await writeFile(file, '{ // Fictional\n "folders": [{"path":"orchard-web"},{"path":"orchard-api"},{"uri":"vscode-remote://box/x"},], }')
  const day = 86400000
  const chat = (title, days, extra) => ({
    hostId: randomUUID(),
    title,
    at: Date.now() - days * day,
    stamp: title + days,
    readOnly: false,
    ...extra,
  })
  const claude = {
    [web]: [
      chat('Calendar overlap on small screens', 0, { branch: 'fix/calendar-overlap' }),
      chat('', 2, { branch: 'feature/seed-import' }),
      ...['Harvest notes', 'Empty states', 'Print styles', 'Older spike', 'First sketch'].map((t, i) => chat(t, 4 + i)),
    ],
    [api]: [chat('Import planting dates', 1, { branch: 'import-dates', readOnly: true })],
  }
  const codexId = randomUUID()
  const lookups = [],
    listed = [],
    launches = []
  let broken = false
  const app = await startServer({
    projectPath: main,
    native: true,
    conversationAdapters: {
      find: async (provider) => (provider === 'copilot' ? undefined : { file: 'sample-' + provider, stamp: 'fixture' }),
      discover: async (cwd, { hostId } = {}) => {
        lookups.push(cwd)
        return (claude[cwd] ?? []).filter((r) => !hostId || r.hostId === hostId)
      },
      async open(provider, { cwd, resumeId, emit, listOnly }) {
        if (listOnly) {
          listed.push(cwd)
          if (broken && cwd === web) throw Error('Example failure')
          return cwd !== api
            ? []
            : [{ cwd, id: codexId, ephemeral: false, source: 'cli', updatedAt: Math.floor(Date.now() / 1000), status: { type: 'notLoaded' }, name: 'Rate limits' }]
        }
        launches.push({ provider, cwd, resumeId })
        emit({ type: 'ready', hostId: resumeId })
        return { async close() {}, async send() { throw Error('No messages expected') } }
      },
    },
  })
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 850 },
    reducedMotion: 'reduce',
  })
  const errors = []
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  const wait = (s) => page.waitForSelector(s)
  const click = (s) => page.click(s)
  const shot = async (name) => {
    if (values.shots) await page.screenshot({ path: join(values.shots, 'bring-' + (phone ? 'phone-' : '') + name + '.png') })
  }
  const row = (text) => `#bring-work [data-found] label:has-text("${text}")`
  const noted = (text) =>
    page.waitForFunction((t) => document.querySelector('#bring-work [data-note]')?.textContent.includes(t), text)
  try {
    let cancel = true
    await page.exposeFunction('gatherSample', async (kind) => {
      if (cancel) {
        cancel = false
        return { status: 'cancelled' }
      }
      const { paths, skipped } = kind === 'file' ? await workspaceFile(file) : { paths: [docs], skipped: 0 }
      const linked = await linkFolders({ paths, main, connect: app.workspaces.connect, current: () => true })
      return { ...linked, skipped }
    })
    await page.addInitScript(() => {
      window.gardenDesktop = { gatherFolders: window.gatherSample, projects: async () => [] }
    })
    await page.goto(app.url)
    await click('[data-intro]')
    await wait('[data-arrival=bring].primary')
    await shot('guide')
    await click('[data-arrival=bring]')
    await wait('#bring-work [data-look]:enabled')
    assert.equal(await page.locator('#bring-work [data-places] label').count(), 1)
    // Cancelling the picker changes nothing. A workspace file adds two folders.
    await click('[data-kind=file]')
    await wait('[data-kind=file]:enabled')
    assert.equal(await page.locator('#bring-work [data-places] label').count(), 1)
    await click('[data-kind=file]')
    await noted('2 folders are part of this office. 1 remote or unsupported entry was skipped.')
    await click('[data-kind=folders]')
    await noted('1 folder is part of this office.')
    assert.equal(await page.locator('#bring-work [data-places] label').count(), 4)
    assert.deepEqual([lookups, listed, launches], [[], [], []])
    // An unticked folder is never read.
    await page.uncheck('#bring-work [data-places] label:has-text("orchard-docs") input')
    await page.check('#bring-work [data-from] input[value=codex]')
    assert.equal(await page.locator('#bring-work [data-from] input[value=copilot]').count(), 0)
    await shot('folders')
    await click('[data-look]')
    await wait('.bring-review button')
    await noted('8 conversations')
    assert.deepEqual(lookups, [main, web, api])
    assert.deepEqual(listed, [])
    const review = await page.textContent('.bring-review')
    for (const text of ['sample-codex', main, web, api]) assert.ok(review.includes(text), text)
    assert.ok(!review.includes(docs))
    await shot('found')
    broken = true
    await click('.bring-review button')
    await wait(row('Rate limits'))
    await noted('Couldn’t check Codex in orchard-web.')
    assert.deepEqual(listed, [main, web, api])
    assert.equal(launches.length, 0)
    // Long folders start short. Finding a chat never loses a tick.
    assert.equal(await page.locator(row('First sketch')).count(), 0)
    await page.check(row('Calendar overlap') + ' input')
    await page.check(row('feature/seed-import') + ' input')
    await page.fill('#bring-work [data-filter]', 'rate')
    await wait(row('Rate limits'))
    assert.equal(await page.locator('#bring-work [data-found] label').count(), 1)
    await page.focus(row('Rate limits') + ' input')
    await page.keyboard.press('Space')
    assert.equal(await page.evaluate(() => !!document.activeElement?.dataset.key), true)
    await page.fill('#bring-work [data-filter]', '')
    await click('#bring-work button:has-text("Show 2 more")')
    await wait(row('First sketch'))
    await page.check(row('Import planting dates') + ' input')
    assert.equal(await page.textContent('[data-seat]'), 'Bring in 4 conversations')
    // One chat changes before it is saved. The others still arrive.
    claude[web][1].stamp = 'changed'
    await shot('chosen')
    await click('[data-seat]')
    await wait('#bring-work h3:has-text("3 people are ready")')
    assert.ok((await page.textContent('#bring-work')).includes('1 conversation changed'))
    assert.equal(launches.length, 0)
    await shot('arrived')
    await click('[data-more]')
    await click('#bring-work [data-look]:enabled')
    await noted('6 conversations')
    assert.equal(await page.locator(row('Calendar overlap')).count(), 0)
    // The office keeps its folders and people after the page is reopened.
    await page.reload()
    await page.keyboard.press('Escape')
    await click('#add-chat')
    await wait('.chat-launch select[name=tree] option:nth-child(4)', { state: 'attached' }).catch(() => {})
    assert.equal(await page.locator('.chat-launch select[name=tree] option').count(), 4)
    await page.keyboard.press('Escape')
    await click('[data-act=conversations]')
    await wait('#chat-list [data-bring]')
    assert.equal(await page.locator('#chat-list [data-forget]').count(), 3)
    await shot('conversations')
    // Opening one still needs its own folder review and release.
    await click('#chat-list [data-row]:has-text("Calendar overlap")')
    await wait('[data-trust]')
    assert.equal(launches.length, 0)
    await click('[data-trust]')
    await click('[data-open]')
    await wait('.cv-who strong')
    assert.deepEqual(launches, [{ provider: 'claude', cwd: web, resumeId: claude[web][0].hostId }])
    // A folder that moved is shown as unavailable, never replaced.
    await rename(api, api + '-moved')
    await page.reload()
    await click('[data-act=conversations]')
    await click('#chat-list [data-bring]')
    await wait('#bring-work [data-places] input:disabled')
    assert.ok((await page.textContent('#bring-work [data-places]')).includes('Unavailable'))
    assert.deepEqual(errors, [])
    console.log(phone ? 'Phone' : 'Laptop', 'verified')
  } catch (error) {
    await shot('error')
    console.error(errors, (await page.locator('body').innerText()).slice(-900))
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}
try {
  await check(false)
  await check(true)
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
