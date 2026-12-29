// People keep their desks: through a missed check, a dropped connection and a
// reload. Only a person sends them home. Made-up hooks and a made-up agent.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-seats-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'office')
await mkdir(projectPath)
const hosts = []
let broken = false
const conversationAdapters = {
  find: async (provider) => (provider === 'claude' ? { file: 'Example Claude', stamp: 'fixture' } : undefined),
  async open(_, { emit, resumeId }) {
    if (broken) throw Error('Not now')
    const host = { emit, id: resumeId ?? randomUUID(), sent: [], send: async (text) => host.sent.push(text), close: async () => {} }
    hosts.push(host)
    emit({ type: 'ready', hostId: host.id })
    return host
  },
}
let browser, server
try {
  server = await startServer({ projectPath, conversationAdapters })
  const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const hook = (hook_event_name, ago) =>
    recordHook(key, 'claude', { cwd: projectPath, session_id: 'watched', hook_event_name }, Date.now() - ago * 60000)
  await hook('SessionStart', 420)
  await hook('Stop', 400)
  browser = await chromium.launch({ channel: values.channel, headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  page.setDefaultTimeout(30000)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  let failing = false,
    refused = 0
  await page.route(/\/api\/(activity|conversations)/, (route) => {
    if (!failing) return route.continue()
    if (route.request().url().includes('activity')) refused++
    return route.fulfill({ status: 500, body: '' })
  })
  await page.goto(server.url)
  const seated = (n) => page.waitForFunction((n) => document.querySelectorAll('#labels [data-person]').length === n, n)
  await seated(1)
  console.log('A terminal session quiet for almost seven hours still has its desk')

  await page.keyboard.press('Control+Shift+O')
  await page.click('dialog[open] [data-preview]:enabled')
  await page.check('[data-trust]')
  await page.click('[data-open]')
  const phase = (name) => page.waitForSelector(`#conversation[data-phase=${name}]`)
  const field = page.locator('#conversation .cv-entry textarea')
  await phase('idle')
  await field.fill('Example message')
  await field.press('Enter')
  await phase('working')
  hosts[0].emit({ type: 'text', text: 'Example reply' })
  hosts[0].emit({ type: 'done' })
  await phase('idle')
  await field.fill('Unsent words')
  await page.waitForTimeout(700)

  // Two missed checks in a row change nothing on screen.
  failing = true
  while (refused < 2) await page.waitForTimeout(50)
  await page.waitForTimeout(200)
  assert.equal(await page.isVisible('#conversation'), true)
  assert.doesNotMatch(await page.innerText('body'), /Feed unavailable|Offline/)
  failing = false
  await page.waitForTimeout(3000)
  assert.equal(await field.inputValue(), 'Unsent words')
  console.log('A hiccup goes unnoticed')

  // A server that is really gone still says so, and recovers.
  failing = true
  refused = 0
  await page.waitForFunction(() => /Feed unavailable/.test(document.body.innerText))
  assert.ok(refused >= 3)
  failing = false
  await page.waitForFunction(() => !/Feed unavailable/.test(document.body.innerText))
  await seated(2)
  console.log('A lost office says so and recovers')

  // The provider stops and won't come back until later.
  // The tags are redrawn as people settle, so find and select in one go.
  const visit = (session, not = false) =>
    page.waitForFunction(
      ([id, not]) => {
        const tags = [...document.querySelectorAll('#labels [data-person]')]
        const tag = tags.find((e) => e.dataset.worker && (e.dataset.worker === id) !== not)
        const button = tag && document.querySelector(`.person[data-person="${tag.dataset.person}"]`)
        button?.click()
        return !!button
      },
      [session, not],
    )
  const { events } = await (await fetch(server.url + 'api/activity')).json()
  const watched = events[0].session
  const visitMine = () => visit(watched, true)
  if (!(await page.isVisible('#conversation'))) await visitMine()
  await phase('idle')
  broken = true
  hosts[0].emit({ type: 'exit', text: 'It stopped.' })
  await phase('error')
  assert.match(await page.innerText('#conversation'), /This desk is kept/)
  assert.match(await page.innerText('#conversation .cv-state'), /Reconnecting/)
  await seated(2)
  if (values.shots) await page.screenshot({ path: join(values.shots, 'seats-kept.png') })
  broken = false
  assert.equal(await field.inputValue(), 'Unsent words')
  await field.press('Enter')
  await phase('working')
  assert.deepEqual(hosts.at(-1).sent, ['Unsent words'])
  assert.equal(hosts.at(-1).id, hosts[0].id)
  hosts.at(-1).emit({ type: 'text', text: 'Back again' })
  hosts.at(-1).emit({ type: 'done' })
  await phase('idle')
  console.log('A dropped connection keeps the desk, and writing brings it back')

  // Unsent text survives a reload.
  await field.fill('Later today')
  await page.waitForTimeout(700)
  await page.reload()
  await seated(2)
  await visitMine()
  await phase('idle')
  assert.equal(await field.inputValue(), 'Later today')
  console.log('Unsent text survives a reload')

  await visit(watched)
  await page.click('[data-send-home]')
  await seated(1)
  assert.match(await page.textContent('#returnStatus'), /went home/)
  await hook('UserPromptSubmit', 0)
  await seated(2)
  assert.deepEqual(issues, [])
  console.log('Send home frees the desk until that session does something new')
} finally {
  await browser?.close()
  await server?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 5 })
}
