// A desk's lamp and vase, through the real local journal and status board
// with synthetic hooks, then a reply through the conversation service with a
// simulated provider. No real provider runs.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'
import { publishUpdate } from '../observer/status.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-marks-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'office')
await mkdir(projectPath)
let browser, server, chatting
try {
  server = await startServer({ projectPath })
  const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const hook = (seat, hook_event_name, extra) => {
    process.env.GARDEN_SEAT = String(seat)
    return recordHook(key, 'claude', { cwd: projectPath, session_id: 'desk-' + seat, hook_event_name, ...extra })
  }
  const report = (seat, result) =>
    publishUpdate(projectPath, { seat, kind: 'checks', result, text: 'Calendar checks.' }, { enabled: true })
  for (const seat of [1, 2, 3, 4]) {
    await hook(seat, 'SessionStart')
    await hook(seat, 'PreToolUse', { tool_name: 'Edit' })
  }
  // Everything that happened before the window opened is only the baseline.
  await report(4, 'pass')

  browser = await chromium.launch({ channel: values.channel, headless: true })
  const issues = []
  const open = async (options) => {
    const page = await browser.newPage(options)
    page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => issues.push(e.message))
    await page.goto(server.url)
    await page.waitForFunction(() => document.querySelectorAll('#people .person').length === 4)
    return page
  }
  const pages = await Promise.all([
    open({ viewport: { width: 1280, height: 850 } }),
    open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }),
  ])
  const [wide, phone] = pages
  const line = (page, i) => page.locator(`[data-person="${i}"].person small`).textContent()
  const says = (page, i, text) =>
    page.waitForFunction(
      ([i, text]) => document.querySelector(`.person[data-person="${i}"] small`)?.textContent.includes(text),
      [i, text],
    )
  const shot = (page, name) => values.shots && page.screenshot({ path: join(values.shots, `marks-${name}.png`) })
  await wide.waitForTimeout(1500)
  for (const page of pages)
    for (let i = 0; i < 4; i++) assert.doesNotMatch(await line(page, i), /Turn ended|checks/)
  await shot(wide, 'before')

  await hook(1, 'Stop')
  await hook(2, 'Stop')
  await hook(3, 'PermissionRequest', { tool_name: 'Bash' })
  await report(1, 'pass')
  await report(2, 'fail')
  for (const page of pages) {
    await says(page, 0, 'Turn ended · Reported checks passed')
    await says(page, 1, 'Turn ended · Reported checks failed')
    assert.doesNotMatch(await line(page, 2), /Turn ended/)
    assert.doesNotMatch(await line(page, 3), /checks/)
  }
  // The same words reach a screen reader from the name in the room.
  assert.match(await wide.getAttribute('#labels [data-person="0"]', 'aria-label'), /Turn ended · Reported checks passed/)
  await shot(wide, 'petals')
  await wide.waitForTimeout(1800)
  await Promise.all([shot(wide, 'after'), shot(phone, 'phone')])

  // Visiting is looking. The other window has not been to that desk.
  await wide.click('.person[data-person="0"]')
  await wide.waitForSelector('#profile:not([hidden])')
  await wide.waitForTimeout(700)
  await wide.click('#profile [data-act=dismiss]')
  await wide.waitForTimeout(400)
  assert.doesNotMatch(await line(wide, 0), /Turn ended|checks/)
  assert.match(await line(wide, 1), /Turn ended/)
  assert.match(await line(phone, 0), /Turn ended/)

  // Work resumes, so the lamp goes out. The report still stands.
  await hook(2, 'PreToolUse', { tool_name: 'Edit' })
  await wide.waitForFunction(
    () => !document.querySelector('.person[data-person="1"] small').textContent.includes('Turn ended'),
  )
  assert.match(await line(wide, 1), /Reported checks failed/)
  // Every style of desk, with its flower open.
  if (values.shots) {
    for (const seat of [1, 2, 3, 4]) await report(seat, 'pass')
    await hook(3, 'PostToolUse', { tool_name: 'Bash' })
    for (const seat of [1, 2, 3, 4]) await hook(seat, 'Stop')
    await says(wide, 3, 'Turn ended · Reported checks passed')
    await wide.waitForTimeout(3000)
    await shot(wide, 'all')
  }
  // Coming back to the page is not news either.
  await wide.reload()
  await wide.waitForFunction(() => document.querySelectorAll('#people .person').length === 4)
  await wide.waitForTimeout(1800)
  for (let i = 0; i < 4; i++) assert.doesNotMatch(await line(wide, i), /Turn ended|checks/)

  // A reply in a conversation held here. It is news only from another desk.
  let host
  const studio = join(root, 'studio')
  await mkdir(studio)
  chatting = await startServer({
    projectPath: studio,
    conversationAdapters: {
      find: async (provider) => ({ file: 'synthetic-' + provider, stamp: 'fixture' }),
      async open(provider, { emit }) {
        host = { emit, turns: 0 }
        emit({ type: 'ready', hostId: randomUUID(), model: 'gpt-5' })
        return { send: async () => void host.turns++, async interrupt() {}, async respond() {}, async close() {} }
      },
    },
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto(chatting.url)
  await page.click('#add-chat')
  await page.click('label[data-provider=codex]')
  await page.click('.chat-launch [data-preferences] summary')
  await page.fill('.chat-launch [name=nickname]', 'Finch')
  await page.click('[data-preview]')
  await page.click('[data-trust]')
  await page.click('[data-open]')
  await page.waitForSelector('#conversation .cv-who strong:text-is("Finch")')
  const entry = '#conversation .cv-entry textarea'
  const ask = async (text) => {
    await page.fill(entry, text)
    await page.click('[data-chat=send]')
    await page.waitForSelector('[data-chat=interrupt]')
  }
  const reply = () => {
    host.emit({ type: 'text', text: 'A sample reply.' })
    host.emit({ type: 'done' })
  }
  const finch = '#labels .label:has-text("Finch")'
  const label = (text) =>
    page.waitForFunction(
      (text) => [...document.querySelectorAll('#labels .label')].some((e) => e.ariaLabel?.includes(text)),
      text,
    )
  await ask('While I watch')
  reply()
  await page.waitForSelector('.cv-feed:has-text("A sample reply.")')
  await page.click('[data-chat=back]')
  await page.waitForTimeout(1500)
  assert.doesNotMatch(await page.getAttribute(finch, 'aria-label'), /New reply/)
  await page.click('.person:has-text("Finch")')
  await ask('While I am away')
  await page.click('[data-chat=back]')
  await page.waitForSelector(finch)
  reply()
  await label('New reply')
  await page.waitForTimeout(900)
  if (values.shots) await page.screenshot({ path: join(values.shots, 'marks-reply.png') })
  await page.click('.person:has-text("Finch")')
  await page.waitForSelector(entry)
  await page.click('[data-chat=back]')
  await page.waitForTimeout(1500)
  assert.doesNotMatch(await page.getAttribute(finch, 'aria-label'), /New reply/)
  assert.deepEqual(issues, [])
  console.log('Desk lamps and vases passed on both sizes, with and without motion.')
} finally {
  await browser?.close()
  await server?.close()
  await chatting?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
