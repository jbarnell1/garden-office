// Optional browser test. Both the project and the session are fictional.
// Fail closed at the server boundary even if interception ever stops working.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { startServer } from '../server.mjs'
import { randomUUID } from 'node:crypto'
import { projectKey } from '../observer/project.mjs'
import { digest, sessionKey } from '../observer/events.mjs'

const base = await realpath(tmpdir())
const dir = await mkdtemp(join(base, 'garden-cli-test-'))
const project = join(dir, 'Canopy')
process.env.GARDEN_OFFICE_HOME = join(dir, 'observer')
process.env.CLAUDE_CONFIG_DIR = join(dir, 'config')
process.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1'
process.env.DISABLE_AUTOUPDATER = '1'
await mkdir(project)
let app, browser
try {
  browser = await chromium.launch({ channel: process.argv[2], headless: true })
  for (const touch of [false, true]) {
    const hostId = randomUUID()
    const session = sessionKey(await projectKey(project), 'claude', hostId)
    const messages = []
    let readOnly = true
    app = await startServer({
      projectPath: project,
      conversationAdapters: {
        find: async () => ({ file: 'fake-claude', stamp: 'fixture' }),
        discover: async () => [{ hostId, at: Date.now(), stamp: digest('example'), readOnly }],
        async open(provider, { resumeId, emit }) {
          assert.equal(provider, 'claude')
          assert.equal(resumeId, hostId)
          emit({ type: 'ready', hostId })
          return {
            close() {},
            send(text) {
              messages.push(text)
              emit({ type: 'text', text: 'Welcome back.' })
              emit({ type: 'done' })
            },
          }
        },
      },
    })
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      hasTouch: touch,
      reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (err) => {
      errors.push(err.message)
      console.error(err.message)
    })
    page.setDefaultTimeout(10000)
    let connected = false,
      handoff = false
    let reads = 0,
      hooks = 0
    await page.route('**/*', async (route) => {
      const req = route.request()
      if (!req.url().startsWith(app.url)) {
        errors.push('Unexpected remote request')
        return route.abort()
      }
      if (req.url().startsWith(app.url + 'api/hooks')) hooks++
      if (req.url() === app.url + 'api/drive') {
        const body = req.postDataJSON()
        if (body.action === 'connect') {
          assert.deepEqual(body, { action: 'connect', session, tree: null })
          if (handoff) return route.fulfill({ json: { status: 'resume' } })
          connected = true
        } else if (body.action === 'release') {
          assert.deepEqual(body, { action: 'release', session })
          connected = false
        } else assert.equal(body.action, 'status')
        return route.fulfill({
          json: {
            status: 'ok',
            enabled: false,
            sessions: connected
              ? [{ session, tree: null, external: true, type: 'waiting', attach: 'claude attach 01234567' }]
              : [],
          },
        })
      }
      if (req.url() === app.url + 'api/conversations' && req.postDataJSON().action === 'observed') {
        const data = req.postDataJSON()
        assert.equal(data.session, session)
        assert.equal(data.provider, 'claude')
        return route.continue()
      }
      if (req.url() !== app.url + 'api/claude') return route.continue()
      reads++
      assert.equal(req.method(), 'POST')
      assert.equal(req.headers()['x-garden'], 'claude')
      assert.deepEqual(req.postDataJSON(), { tree: null })
      await route.fulfill({
        json: {
          status: 'ok',
          rows: [
            { session, kind: handoff ? 'interactive' : 'background', type: 'waiting', request: 'permission' },
          ],
        },
      })
    })
    const click = (s) => (touch ? page.tap(s + ':visible') : page.click(s + ':visible'))
    await page.goto(app.url)
    await click('[data-office-tools] summary')
    await click('[data-act=connect]')
    await page.waitForSelector('[data-watch]')
    assert.equal(reads, 0)
    assert.equal(hooks, 0)
    await click('[data-watch]')
    await page.waitForSelector('[data-watch-label]:has-text("1 session")')
    await page.waitForSelector('[data-host=claude]:has-text("Watching sessions")')
    if (process.env.GARDEN_TEST_PICTURES)
      await page.screenshot({
        path: join(process.env.GARDEN_TEST_PICTURES, 'watch-' + (touch ? 'phone' : 'desktop') + '.png'),
      })
    await click('.modalHead button')
    await click('#catchup[data-visit]')
    assert.match(await page.innerText('#profile'), /Background session/)
    await click('[data-continue-here]')
    await page.waitForSelector('.drive-compose input:disabled')
    assert.match(await page.innerText('#profile'), /Respond in Claude Code/)
    assert.ok(await page.locator('.drive-compose').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await click('[data-release]')
    await page.waitForSelector('[data-continue-here]')
    assert.equal(connected, false)
    handoff = true
    await click('[data-continue-here]')
    await page.waitForSelector('[data-open]:disabled')
    await click('[data-trust]')
    await page.waitForSelector('[data-open]:enabled')
    await click('[data-back]')
    await click('[data-act=dismiss]')
    await click('[data-act=connect]')
    await click('[data-watch]')
    await click('.modalHead button')
    await page.waitForSelector('[data-act=connect]:visible:has-text("Connect a host")')
    await page.waitForSelector('#catchup[data-visit]', { state: 'hidden' })
    assert.equal(reads, 1)
    assert.equal(hooks, 0)
    await click('[data-act=connect]')
    await click('[data-host=copilot]')
    assert.equal(await page.innerText('[data-host=copilot] b'), 'Copilot')
    await click('[data-copilot-editor] summary')
    assert.match(await page.innerText('[data-copilot-editor]'), /trusted local workspace/)
    assert.match(await page.innerText('[data-copilot-editor]'), /duplicate entries/)
    await page.waitForSelector('[data-copy-hooks]:enabled')
    const config = JSON.parse(await page.inputValue('#connectionText'))
    assert.equal(config.version, 1)
    assert.ok(config.hooks.sessionStart[0].exec)
    assert.equal(config.hooks.permissionRequest, undefined)
    assert.equal(hooks, 1)
    assert.ok(await page.locator('#connections').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await click('[data-host=claude]')
    await click('[data-watch]')
    await page.waitForSelector('[data-watch-label]:has-text("1 session")')
    await click('.modalHead button')
    await click('#catchup[data-visit]')
    await click('[data-continue-here]')
    await click('[data-trust]')
    await click('[data-open]')
    await page.waitForSelector('[data-open]:has-text("Check again")')
    readOnly = false
    await click('[data-open]')
    await page.waitForSelector('[data-open]:disabled')
    await click('[data-trust]')
    await click('[data-open]')
    const input = '#conversation .cv-entry textarea'
    await page.waitForSelector(input + ':enabled')
    assert.deepEqual(messages, [])
    await page.fill(input, 'Continue the sample')
    await click('[data-chat=send]')
    await page.waitForSelector('#conversation :text("Welcome back.")')
    assert.deepEqual(messages, ['Continue the sample'])
    assert.deepEqual(errors, [])
    await page.close()
    await app.close()
    app = undefined
    console.log(touch ? 'Claude touch passed' : 'Claude laptop passed')
  }
} finally {
  await browser?.close()
  await app?.close()
  assert.equal(dirname(dir), base)
  await rm(dir, { recursive: true, force: true })
}
