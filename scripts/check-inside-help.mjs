// Someone upstairs asks for approval while you are on foot. Real HTTP routes
// and journal, synthetic sessions and an in-memory provider.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { pretendPointer } from './pretend-pointer.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
let failing
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-inside-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'orchard')
await mkdir(projectPath)
let host, browser, server
const conversationAdapters = {
  find: async (provider) => ({ file: 'synthetic-' + provider, stamp: 'fixture' }),
  async open(provider, { emit }) {
    host = { emit, decisions: [], messages: [] }
    emit({ type: 'ready', hostId: randomUUID(), model: 'fixture-model' })
    return {
      send: async (text) => void host.messages.push(text),
      interrupt: async () => emit({ type: 'done' }),
      respond: async (key, value) => void host.decisions.push([key, value]),
      close: async () => {},
    }
  },
}
const ask = (key, title = 'Write report?') =>
  host.emit({ type: 'approval', key, title, detail: 'sample.txt', options: ['allow', 'deny'] })
try {
  server = await startServer({ projectPath, conversationAdapters })
  const hookKey = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const hook = (session_id, hook_event_name, extra) => recordHook(hookKey, 'claude', { cwd: projectPath, session_id, hook_event_name, ...extra })
  for (let i = 0; i < 4; i++) {
    await hook('desk-' + i, 'SessionStart')
    await hook('desk-' + i, 'PreToolUse', { tool_name: 'Edit' })
  }
  browser = await chromium.launch({ channel: values.channel })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await pretendPointer(page)
  page.setDefaultTimeout(15000)
  failing = async () => {
    console.log(await page.evaluate(() => [document.body.className, document.activeElement?.outerHTML.slice(0, 160), document.querySelector('.walk-note')?.textContent, document.querySelector('.walk-focus')?.textContent]))
    if (values.shots) await page.screenshot({ path: join(values.shots, 'inside-failed.png') })
  }
  const issues = []
  page.on('pageerror', (e) => issues.push(e.stack))
  const shot = (name) => values.shots && page.screenshot({ path: join(values.shots, 'inside-' + name + '.png') })
  const inside = (ms) => page.waitForFunction(() => document.body.classList.contains('walking'), null, { timeout: ms })
  const text = (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent.includes(v), [selector, value])
  await page.goto(server.url)
  await page.waitForFunction(() => document.querySelectorAll('#people [data-person]').length === 4)
  await page.keyboard.press('Control+Shift+o')
  await page.click('label[data-provider=codex]')
  await page.click('.chat-launch [data-preferences] summary')
  await page.fill('.chat-launch [name=nickname]', 'Finch')
  await page.click('[data-preview]')
  await page.click('[data-trust]')
  await page.click('[data-open]')
  await page.waitForSelector('#conversation .cv-who strong:text-is("Finch")')
  const entry = '#conversation .cv-entry textarea'
  await page.fill(entry, 'Please write the report')
  await page.click('[data-chat=send]')
  await page.waitForFunction(() => document.querySelector('#floor').textContent.includes('Floor 02'))
  await page.fill(entry, 'An unsent thought')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#conversation', { state: 'hidden' })
  if (!(await page.textContent('#floor')).includes('Floor 01')) await page.keyboard.press('[')
  await text('#floor', 'Floor 01')
  await page.click('#scene', { position: { x: 20, y: 640 } })
  await page.keyboard.press('Escape')

  // On foot downstairs. The request appears over the room and points upstairs.
  await page.keyboard.press('i')
  await inside()
  await text('.walk-where', 'Floor 1 of 2')
  assert.equal(await page.isVisible('.walk-need'), false)
  ask(1)
  await text('.walk-need', 'Finch needs you · Floor 2')
  await shot('asked')

  // Keys already down when it opens can't answer it.
  await page.keyboard.down('Enter')
  await page.keyboard.down('n')
  await page.waitForSelector('#conversation .cv-approval')
  await text('.walk-where', 'Floor 2 of 2')
  await page.waitForFunction(() => document.activeElement?.closest('.cv-approval') && document.activeElement.tagName === 'STRONG')
  const options = '#conversation .cv-approval button'
  for (let i = 0; i < 6; i++) await page.keyboard.down('Enter')
  await page.focus(options)
  for (let i = 0; i < 6; i++) await page.keyboard.down('Enter')
  for (let i = 0; i < 3; i++) await page.keyboard.down('n')
  await page.waitForTimeout(300)
  assert.deepEqual(host.decisions, [])
  await page.keyboard.up('Enter')
  await page.keyboard.up('n')
  await page.waitForTimeout(300)
  assert.deepEqual(host.decisions, [])
  assert.equal(await page.inputValue(entry), 'An unsent thought')
  await shot('request')
  // Reading it is all that happened. Now answer on purpose.
  await page.click(options + ':has-text("Allow")')
  await page.waitForFunction(() => !document.querySelector('#conversation .cv-approval button:not([disabled])'))
  await page.waitForTimeout(200)
  assert.deepEqual(host.decisions.map((d) => d[0]), [1])
  host.emit({ type: 'resolved', key: 1 })
  await page.focus(entry)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.body.classList.contains('walk-talking'))
  await inside()
  await text('.walk-where', 'Floor 2 of 2')

  // Face the same person and press E. The keyboard goes to the message.
  await page.waitForFunction(() => document.querySelector('.walk-focus.on')?.textContent.includes('Talk to Finch'))
  await shot('facing')
  await page.keyboard.press('e')
  await page.waitForFunction((s) => document.activeElement === document.querySelector(s), entry)
  assert.equal(await page.inputValue(entry), 'An unsent thought')
  assert.deepEqual(host.messages, ['Please write the report'])
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.body.classList.contains('walk-talking'))

  // Back down by the list, then a request that is settled on the way.
  await page.keyboard.press('g')
  await page.fill('#walk-list input', 'floor 1')
  await shot('list')
  await page.keyboard.press('Enter')
  await text('.walk-where', 'Floor 1 of 2')
  ask(2, 'Read file?')
  await page.waitForSelector('.walk-need:not([hidden])')
  await page.route('**/api/conversations', async (route) => {
    const response = await route.fetch().catch(() => null)
    return response ? route.fulfill({ response }) : route.abort()
  })
  await page.evaluate(() => {
    // Hold the moment of darkness long enough for the answer to arrive.
    const { setTimeout: later } = window
    window.setTimeout = (fn, ms, ...rest) => later(fn, ms === 190 ? 2600 : ms, ...rest)
  })
  await page.keyboard.press('n')
  host.emit({ type: 'resolved', key: 2 })
  await text('.walk-note', 'Finch no longer needs an answer')
  await text('.walk-where', 'Floor 2 of 2')
  assert.deepEqual(host.decisions.map((d) => d[0]), [1])
  await page.focus('#scene')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.body.classList.contains('walk-talking'))

  // Someone who leaves on the way is not replaced by somebody else.
  const name = await page.evaluate(() => {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true }))
    dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', key: 'g', bubbles: true }))
    return document.querySelector('#walk-places button:has(small):not(.ask):nth-child(2) b').textContent
  })
  const departed = await page.evaluate((name) => [...document.querySelectorAll('#walk-places b')].filter((b) => b.textContent === name).length, name)
  assert.equal(departed, 1)
  await page.fill('#walk-list input', name)
  await page.keyboard.press('Enter')
  for (let i = 0; i < 4; i++) await hook('desk-' + i, 'SessionEnd')
  await text('.walk-note', name + ' has left')
  assert.equal(await page.isVisible('#profile'), false)

  // A lost connection says so and leaves you walking.
  await page.route('**/api/**', (route) => route.abort())
  await page.waitForSelector('.walk-link:not([hidden])')
  assert.equal(await page.isVisible('.walk-need'), false)
  await page.keyboard.down('w')
  await page.waitForTimeout(300)
  await page.keyboard.up('w')
  await inside()
  await shot('reconnecting')
  assert.deepEqual(issues, [])
  assert.deepEqual(host.messages, ['Please write the report'])
  console.log('Reached, read and answered a request on another floor. Held keys, a settled request, a departure and a lost connection were handled.')
} catch (error) {
  await failing?.()
  throw error
} finally {
  await browser?.close()
  await server?.close?.()
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
}
