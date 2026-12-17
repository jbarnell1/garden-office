// One local visit crossing midnight. Only the browser's date changes. A
// disposable project and a synthetic provider keep real conversations out.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, errors } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-morning-'))
const today = new Date()
const decisions = []
const issues = []
let app, browser, host
let phase = 'starting'
try {
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const projectPath = join(root, 'sample')
  await mkdir(projectPath)
  app = await startServer({
    projectPath,
    conversationAdapters: {
      find: async (name) => ({ file: 'sample-' + name, stamp: 'fixture' }),
      async open(provider, { emit }) {
        assert.equal(provider, 'codex')
        emit({ type: 'ready', hostId: randomUUID() })
        return {
          async send() {
            host = emit
          },
          async respond(key, decision) {
            decisions.push([key, decision])
            emit({ type: 'text', text: 'The sample is safe.' })
            emit({ type: 'done' })
          },
          async close() {},
        }
      },
    },
  })
  browser = await chromium.launch({ channel: values.channel, headless: true })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(16000)
  page.on('pageerror', () => issues.push('script'))
  await page.route('**/*', (route) =>
    route.request().url().startsWith(app.url) ? route.continue() : route.abort(),
  )
  const at = (days, hour, minute) => {
    const date = new Date(today)
    date.setDate(today.getDate() + days)
    date.setHours(hour, minute, 0, 0)
    return page.clock.setFixedTime(date)
  }
  const standup = page.locator('.standup-card')
  // Watch for the whole five-second scheduling interval, including a
  // momentary interruption that would disappear before a single assertion.
  const expectQuiet = () =>
    assert.rejects(standup.waitFor({ state: 'visible', timeout: 5600 }), errors.TimeoutError)
  const entry = page.locator('.cv-entry textarea')
  const prompt = page.locator('.cv-action:has-text("Sample action?")')
  const draft = 'Draft after meeting'

  phase = 'afternoon schedule'
  await at(0, 16, 45)
  await page.goto(app.url)
  await page.locator('[data-act=invite]').waitFor()
  await page.click('#more')
  await page.fill('#daily', '09:00')
  await page.locator('#deferStandup').setChecked(true)
  await page.keyboard.press('Escape')

  phase = 'desk with a draft and permission request'
  await page.click('[data-act=invite]')
  await page.click('label[data-provider=codex]')
  if (await page.isVisible('.chat-launch [data-preferences]:not([open]) summary'))
    await page.click('.chat-launch [data-preferences] summary')
  await page.fill('.chat-launch [name=nickname]', 'Rue')
  await page.click('[data-preview]')
  await page.click('[data-trust]')
  await page.click('[data-open]')
  await entry.fill('Please check the sample.')
  await page.click('[data-chat=send]')
  await page.locator('[data-chat=interrupt]').waitFor()
  await entry.fill(draft)
  host({
    type: 'approval',
    title: 'Sample action?',
    detail: 'Sample file',
    key: 2,
    options: ['allow', 'deny'],
  })
  await prompt.waitFor()

  phase = 'defer at the open desk'
  await at(1, 9, 0)
  await expectQuiet()
  assert.equal(await entry.inputValue(), draft)

  phase = 'defer for an unanswered approval'
  await page.click('[data-chat=back]')
  await at(1, 9, 4)
  await expectQuiet()
  assert.deepEqual(decisions, [])

  phase = 'return to the original request'
  await page.keyboard.press('Control+Shift+Y')
  await page.click('#chat-list [data-row]:has-text("Rue")')
  await prompt.waitFor()
  assert.equal(await entry.inputValue(), draft)
  await page.click('.cv-action button:text-is("Decline")')
  const reply = page.locator('.cv-feed:has-text("The sample is safe.")')
  await reply.waitFor()
  await page.click('[data-chat=back]')

  phase = 'one private standup and a reply visit'
  await at(1, 9, 8)
  await standup.filter({ hasText: 'Rue' }).waitFor()
  assert.doesNotMatch(await standup.innerText(), /Draft after meeting|Sample action|The sample is safe/)
  await page.click('[data-act=openReply]')
  await reply.waitFor()
  assert.equal(await entry.inputValue(), draft)

  phase = 'no repeat'
  await page.click('[data-chat=back]')
  await at(1, 9, 15)
  await expectQuiet()
  assert.deepEqual(decisions, [[2, { decision: 'deny' }]])
  assert.deepEqual(issues, [])
  console.log('Morning passed. Deferred standup ran once, draft and private reply preserved.')
} catch (error) {
  console.error('Morning check failed during', phase, 'with', issues.length, 'page errors.', error.name)
  process.exitCode = 1
} finally {
  await browser?.close()
  await app?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
