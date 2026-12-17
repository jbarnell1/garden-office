// Optional Playwright integration test. Intercept the route in a new
// browser context and give the real controller a simulated host. No CLI,
// user project, provider, clipboard, stored token or user data required.
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readdir, readFile, rm, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { createDrive } from '../lib/drive.mjs'
import { digest } from '../observer/events.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'office-invite-'))
const previous = process.env.GARDEN_OFFICE_HOME
let browser
const first = 'Find the missing lighthouse.'
const second = 'Does the tide affect the result?'
const answer = 'A synthetic result <b>stays text</b>.'
async function exercise(touch) {
  const path = join(root, touch ? 'Coast' : 'Highlands')
  await mkdir(path)
  let row
  const calls = []
  const cli = {
    file: 'test-only-claude',
    stamp: digest('test fixture'),
    async run(args, cwd) {
      calls.push(args)
      switch (args[0]) {
        case '--version':
          return { stdout: '2.1.346 (Claude Code)' }
        case 'agents':
          return { stdout: JSON.stringify(row ? [row] : []) }
        case '--bg': {
          assert.equal(cwd, path)
          row = {
            id: '7c5dcf5d',
            sessionId: '96bd2093-be9b-40ef-b4fe-9b0b941bd55d',
            startedAt: Date.now(),
            cwd,
            kind: 'background',
            state: 'done',
            status: 'idle',
          }
          return { stdout: row.id }
        }
        case 'logs':
          return { stdout: answer }
        case 'stop':
          row = undefined
          return { stdout: '' }
        default:
          assert.fail('Unknown operation')
      }
    },
  }
  const drive = createDrive({ sources: () => [{ path }] }, { discover: () => cli, pollMs: 60 })
  const app = await startServer({ projectPath: path })
  const p = await browser.newPage({
    viewport: touch ? { width: 360, height: 700 } : { width: 1280, height: 720 },
    hasTouch: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  const issues = []
  let offline = false
  const inView = async (selector) => {
    const box = await p.locator(selector).boundingBox()
    assert.ok(box && box.y > 0 && box.y + box.height <= p.viewportSize().height, selector)
  }
  const check = (selector) => p.waitForSelector(selector)
  const press = (selector) => (touch ? p.tap(selector) : p.click(selector))
  const turns = () => calls.filter((args) => args[0] === '--bg')
  p.on('pageerror', (e) => issues.push(e.message))
  p.setDefaultTimeout(17000)
  try {
    await p.route('**/*', async (route) => {
      const req = route.request()
      if (!req.url().startsWith(app.url)) return route.abort()
      if (offline && req.url() === app.url + 'api/activity') return route.fulfill({ status: 503 })
      if (req.url() !== app.url + 'api/drive') return route.continue()
      assert.equal(req.method(), 'POST')
      assert.equal(req.headers()['x-garden'], 'drive')
      const body = req.postDataJSON()
      const json = await drive.request(body)
      await route.fulfill({ json })
    })
    await p.goto(app.url)
    await press('#add-chat')
    await press('label[data-provider=claude]')
    await press('[data-background]')
    await check('#drive-invite [data-drive-toggle]')
    assert.equal(await p.isVisible('#drive-invite form'), false)
    await press('#drive-invite [data-drive-toggle]')
    await p.fill('#drive-invite [name=nickname]', 'Finch')
    await p.fill('#drive-invite [name=line]', first)
    await inView('#drive-invite form button')
    await press('#drive-invite form button')
    await check('#drive-review [data-confirm]:enabled')
    assert.deepEqual(JSON.parse(await p.innerText('#drive-review pre')), [
      'test-only-claude',
      '--bg',
      '--name',
      'Finch',
      '--',
      first,
    ])
    assert.equal(turns().length, 0)
    await press('[data-confirm]')
    await check('.drive-compose')
    assert.equal(turns().length, 1)
    assert.equal(await p.innerText('#profile h3'), 'Finch')
    assert.match(await p.innerText('#profile'), /Reception/)
    await inView('.drive-compose input')
    await check('#desk-caption')
    assert.ok((await p.innerText('#desk-caption')).includes(first))
    await p.fill('.drive-compose input', second)
    await p.keyboard.press('Enter')
    await check('#drive-review [data-confirm]:enabled')
    await press('#drive-review [data-cancel]')
    assert.equal(turns().length, 1)
    assert.equal(await p.inputValue('.drive-compose input'), second)
    await press('.drive-compose .primary')
    await press('#drive-review [data-direct]')
    await press('#drive-review [data-confirm]:enabled')
    await check('#desk-caption:has-text("Does the tide")')
    assert.equal(turns().length, 2)
    assert.equal(turns()[1][1], '--resume')
    assert.equal(turns()[1].at(-1), second)
    // Closing just the caption keeps the explicit one-visit send preference.
    await press('#desk-caption button')
    await p.fill('.drive-compose input', 'One more message')
    await p.keyboard.press('Enter')
    await check('#desk-caption:has-text("One more message")')
    assert.equal(turns().length, 3)
    await press('[data-output]')
    await check('#desk-caption:has-text("synthetic result")')
    assert.ok((await p.innerText('#desk-caption')).includes(answer))
    assert.equal(await p.locator('#desk-caption b').count(), 0)
    await p.keyboard.press('p')
    await press('#planning-board form button')
    await check('#drive-review [data-confirm]:enabled')
    assert.match(await p.innerText('#drive-review pre'), /planning board/)
    assert.equal(turns().length, 3)
    await press('#drive-review [data-confirm]')
    await check('#desk-caption:has-text("planning board")')
    assert.equal(turns().length, 4)
    // Losing the local server must discard an open preview and reset
    // quick send, even if the same session comes back immediately.
    await p.keyboard.press('p')
    await press('#planning-board form button')
    await check('#drive-review [data-confirm]:enabled')
    offline = true
    await p.waitForSelector('#sheet[open]', { state: 'detached' })
    assert.equal(turns().length, 4)
    offline = false
    await check('.drive-compose input:enabled')
    assert.equal(await p.innerText('#profile h3'), 'Finch')
    assert.equal(await p.inputValue('.drive-compose input'), '')
    await p.fill('.drive-compose input', 'Needs fresh review')
    await p.keyboard.press('Enter')
    await check('#drive-review [data-confirm]:enabled')
    await press('#drive-review [data-cancel]')
    assert.equal(turns().length, 4)
    await press('[data-stop]')
    await press('#drive-review [data-confirm]:enabled')
    await p.waitForSelector('.drive-compose', { state: 'detached' })
    await check('#add-chat')
    assert.equal(calls.filter((args) => args[0] === 'stop').length, 1)
    assert.equal(await p.locator('.drive-compose').count(), 0)
    await press('#more')
    await press('[data-act=clearActivity]')
    await press('[data-clear-history]')
    await p.waitForSelector('#sheet[open]', { state: 'detached' })
    const prefs = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
    for (const s of [first, second, answer]) assert.ok(!prefs.includes(s))
    assert.deepEqual(issues, [])
    console.log(touch ? 'Phone' : 'Laptop', 'passed. Invite, cancel, quick send, output, board, reconnect, stop and clear.')
  } finally {
    if (issues.length) console.error(issues)
    drive.close()
    await p.close()
    await app.close()
  }
}
try {
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  browser = await chromium.launch({ channel: values.channel, headless: true })
  await exercise(false)
  await exercise(true)
  for (const name of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!name.isFile()) continue
    const data = await readFile(join(name.parentPath ?? name.path, name.name), 'utf8')
    for (const s of [first, second, answer]) assert.ok(!data.includes(s))
  }
} finally {
  await browser?.close()
  if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = previous
  await rm(root, { recursive: true, force: true })
}
