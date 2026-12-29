// Slash commands, updates and new models at the desks, in a real browser with
// made-up agents. Nothing is sent to a provider.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-commands-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'office')
await mkdir(projectPath)
const hosts = []
const world = { stamp: 'one', opus: 'claude-opus-5-5' }
const claudeCommands = [
  { name: 'compact', description: 'Free up context by summarizing the conversation so far', argumentHint: '<what to keep>' },
  { name: 'context', description: 'Show what is using the context window' },
  { name: 'clear', description: 'Provider text' },
  { name: 'rename', description: 'Rename the current conversation', argumentHint: '[name]' },
  { name: 'usage', description: 'Show plan usage' },
]
const conversationAdapters = {
  freshMs: 300,
  find: async (provider) => (provider === 'copilot' ? undefined : { file: 'Example ' + provider, stamp: world.stamp }),
  async open(provider, { emit, resumeId, model }) {
    const host = {
      provider, emit, model, resumeId,
      id: resumeId ?? randomUUID(),
      sent: [],
      runs: [],
      send: async (text) => host.sent.push(text),
      run: async (name) => host.runs.push(name),
      occupied: async () => false,
      close: async () => {},
    }
    hosts.push(host)
    const claude = {
      model: !model || model === 'opus' ? world.opus : model,
      models: ['opus', 'fable[1m]', 'claude-opus-5-5'],
      is: { default: world.opus, opus: world.opus },
      commands: claudeCommands,
    }
    emit({ type: 'ready', hostId: host.id, ...(provider === 'claude' ? claude : { model: 'gpt-5.4', models: ['gpt-5.4'] }) })
    return host
  },
}
let browser, server
try {
  server = await startServer({ projectPath, conversationAdapters })
  browser = await chromium.launch({ channel: values.channel, headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  page.setDefaultTimeout(20000)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  const shot = (name) => values.shots && page.screenshot({ path: join(values.shots, name + '.png') })
  await page.goto(server.url)
  await page.waitForSelector('#add-chat', { state: 'visible' })
  const field = page.locator('#conversation .cv-entry textarea')
  const options = page.locator('#conversation .cv-commands li')
  const names = () => page.$$eval('#conversation .cv-commands li b', (rows) => rows.map((r) => r.firstChild.textContent.trim()))
  const marked = () => page.$$eval('#conversation .cv-marks mark', (rows) => rows.map((r) => r.textContent))
  const chosen = () => page.$eval('#conversation .cv-commands [aria-selected=true] b', (r) => r.firstChild.textContent.trim())
  const phase = (name) => page.waitForSelector(`#conversation[data-phase=${name}]`)
  async function open(provider) {
    await page.keyboard.press('Control+Shift+O')
    await page.waitForSelector('dialog[open] [data-preview]:enabled')
    await page.check('dialog[open] [name=provider][value=' + provider + ']', { force: true })
    const menu = await page.$$eval('dialog[open] [name=preset] option', (rows) => rows.map((r) => r.textContent))
    await page.click('dialog[open] [data-preview]:enabled')
    await page.check('[data-trust]')
    await page.click('[data-open]')
    await phase('idle')
    return menu
  }

  await open('claude')
  await field.click()
  await page.keyboard.type('/')
  await options.first().waitFor()
  assert.deepEqual(await names(), ['/compact', '/context', '/clear', '/rename', '/usage', '/model'])
  assert.equal(await field.getAttribute('aria-expanded'), 'true')
  assert.equal(await field.getAttribute('aria-activedescendant'), 'cv-command-0')
  await shot('suggestions')
  await page.keyboard.type('co')
  assert.deepEqual(await names(), ['/compact', '/context'])
  await page.keyboard.press('ArrowDown')
  assert.equal(await chosen(), '/context')
  await page.keyboard.press('ArrowUp')
  assert.deepEqual(await marked(), [])
  await page.keyboard.press('Tab')
  assert.equal(await field.inputValue(), '/compact ')
  assert.equal(await options.count(), 0)
  assert.equal(await field.evaluate((el) => el === document.activeElement), true)
  assert.deepEqual(await marked(), ['/compact'])
  await page.keyboard.type('keep the map')
  assert.deepEqual(await marked(), ['/compact'])
  const [text, mark] = await page.evaluate(() => {
    const box = document.querySelector('#conversation .cv-write textarea').getBoundingClientRect()
    const mark = document.querySelector('#conversation .cv-marks mark').getBoundingClientRect()
    return [box, mark].map(({ left, top, bottom }) => ({ left, top, bottom }))
  })
  assert.ok(mark.left - text.left < 8 && mark.top >= text.top && mark.bottom <= text.bottom)
  await shot('recognized')
  await page.keyboard.press('Enter')
  await phase('working')
  assert.deepEqual(hosts[0].sent, ['/compact keep the map'])
  hosts[0].emit({ type: 'note', text: 'Conversation compacted. 45k → 3k tokens.' })
  hosts[0].emit({ type: 'done' })
  await phase('idle')
  console.log('Suggestions narrow, Tab completes, the command is marked and goes out as typed')

  // Enter completes a part of a name and never sends it.
  await page.keyboard.type('/us')
  await options.first().waitFor()
  await page.keyboard.press('Enter')
  assert.equal(await field.inputValue(), '/usage ')
  assert.equal(hosts[0].sent.length, 1)
  await field.fill('')
  await page.keyboard.type('/re')
  await options.first().waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await options.count(), 0)
  assert.equal(await page.isVisible('#conversation'), true)
  await page.keyboard.type('gret')
  assert.equal(await page.innerText('.cv-help'), 'Not one of ' + (await page.innerText('.cv-who strong')) + '’s commands. It goes as a message.')
  await field.fill('/usr/bin is missing')
  assert.deepEqual(await marked(), [])
  await field.fill('/model')
  await page.keyboard.press('Enter')
  await page.waitForSelector('dialog[open] [data-chat-options]')
  assert.equal(await field.inputValue(), '')
  await page.keyboard.press('Escape')
  await page.waitForSelector('dialog[open]', { state: 'detached' })
  console.log('Enter completes, Escape closes only the list, a path stays a path, and /model opens the choices')

  await field.fill('/clear Lanterns')
  await field.press('Enter')
  await page.waitForFunction(() => /Started over/.test(document.querySelector('#conversation .cv-feed')?.innerText))
  assert.equal(await page.locator('#conversation .cv-feed').innerText().then((t) => /compacted/.test(t)), false)
  assert.match(await page.innerText('.cv-context'), /Lanterns/)
  assert.equal(await field.inputValue(), '')
  assert.notEqual(hosts[1].id, hosts[0].id)
  await field.fill('Hello')
  await field.press('Enter')
  await phase('working')
  hosts[1].emit({ type: 'text', text: 'Example reply' })
  hosts[1].emit({ type: 'done' })
  await phase('idle')
  console.log('Clear starts over at the same desk')

  const menu = await open('codex')
  assert.ok(menu.includes('Default'))
  await field.click()
  await page.keyboard.type('/')
  await options.first().waitFor()
  assert.deepEqual(await names(), ['/model', '/clear', '/rename', '/compact', '/review'])
  await field.fill('/compact')
  await page.keyboard.press('Enter')
  await phase('working')
  assert.deepEqual([hosts[2].runs, hosts[2].sent], [['compact'], []])
  hosts[2].emit({ type: 'done' })
  await phase('idle')
  await field.fill('Half a thought')
  console.log('Codex has its own list, and its commands run as requests')

  // An update arrives while both are resting.
  world.stamp = 'two'
  world.opus = 'claude-opus-5-6'
  while (hosts.filter((h) => h.provider === 'claude' && h.model === 'claude-opus-5-5').length === 0) await page.waitForTimeout(50)
  await page.waitForTimeout(500)
  assert.equal(await field.inputValue(), 'Half a thought')
  assert.equal(await page.getAttribute('#conversation', 'data-phase'), 'idle')
  await page.click('#conversation [data-chat=back]')
  await page.waitForSelector('#model-note:not([hidden])')
  assert.match(await page.innerText('#model-note'), /Opus 5\.6 is here/)
  await shot('model-note')
  await page.click('#model-note [data-model=one]')
  await page.waitForSelector('#model-note', { state: 'hidden' })
  assert.equal(hosts.at(-1).resumeId, hosts[1].id)
  assert.deepEqual(hosts.at(-1).sent, [])
  const now = await open('claude').catch((e) => assert.fail(e))
  assert.ok(now.includes('Fable · 1M context') && now.includes('Opus 5.5'))
  assert.deepEqual(issues, [])
  console.log('Updates go unnoticed, and a newer model waits for a person to say yes')
  console.log('Commands and updates check passed')
} finally {
  await browser?.close()
  await server?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 5 })
}
