// Cloud sessions in a browser, with a stand-in for Claude Code. With --live the
// installed Claude Code looks up a made-up session, which it can't find.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({
  options: { channel: { type: 'string' }, shots: { type: 'string' }, live: { type: 'boolean' } },
})
const base = await realpath(await mkdtemp(join(tmpdir(), 'garden-cloud-')))
const root = join(base, 'Orchard')
process.env.GARDEN_OFFICE_HOME = join(base, 'office')
await mkdir(root)
if (values.shots) await mkdir(values.shots, { recursive: true })
const id = 'session_01AAAAAAAAAAAAAAAAAAAAAA'
const sent = []
let reply = { code: 0, stdout: JSON.stringify({ ok: true, session_id: id, url: 'https://claude.ai/code/' + id }) }
const cloudAdapters = values.live
  ? {}
  : { find: async () => 'claude', check: async () => true, run: async (...args) => (sent.push(args.slice(1, 3)), reply) }
let app, browser
try {
  app = await startServer({ projectPath: root, cloudAdapters, conversationAdapters: { find: async () => undefined } })
  browser = await chromium.launch({ channel: values.channel })
  const visit = async (touch) => {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 820 },
      hasTouch: touch,
      reducedMotion: 'reduce',
    })
    const issues = []
    page.on('pageerror', (error) => issues.push(error.message))
    page.setDefaultTimeout(15000)
    await page.goto(app.url)
    await page.waitForFunction(() => document.querySelector('#scene')?.dataset.ready !== 'false' && globalThis.studio !== 0)
    await page.waitForTimeout(1500)
    const say = (text) => page.waitForFunction((t) => document.querySelector('#cloud-sessions [data-say]')?.textContent.startsWith(t), text)
    const shot = async (name) => values.shots && page.screenshot({ path: join(values.shots, 'cloud-' + name + '.png') })
    return { page, issues, say, shot }
  }
  const desk = await visit(false)
  const { page, say, shot } = desk
  await page.keyboard.press('u')
  await page.waitForSelector('#cloud-sessions')
  await page.fill('[name=link]', 'https://example.org/code/' + id)
  await page.click('text=Add session')
  await say('Paste a link')
  await page.fill('[name=link]', `https://claude.ai/code/${id}?from=cli`)
  await page.fill('[name=name]', 'Orchard rows')
  await page.click('text=Add session')
  await say('Added.')
  assert.equal(await page.getAttribute('.cloud-row .ws-link', 'data-web-link'), 'https://claude.ai/code/' + id)
  await page.click('[data-write]')
  assert.equal(await page.isDisabled('.cloud-row [type=submit]'), true)
  await page.fill('.cloud-row textarea', 'Label the north rows')
  await page.click('.cloud-row [type=submit]')
  if (values.live) {
    await page.waitForFunction(() => /find that session/.test(document.querySelector('[data-say]').textContent), null, { timeout: 45000 })
    // What was written stays, because nothing took it.
    assert.equal(await page.inputValue('.cloud-row textarea'), 'Label the north rows')
  } else {
    await say('Sent.')
    assert.deepEqual(sent, [[id, 'Label the north rows']])
    reply = { code: null, stdout: '' }
    await page.fill('.cloud-row textarea', 'And the south')
    await page.click('.cloud-row [type=submit]')
    await say('Couldn’t confirm')
    assert.equal(await page.inputValue('.cloud-row textarea'), 'And the south')
  }
  await page.click('[data-here]')
  assert.match(await page.innerText('[data-steps]'), new RegExp('claude --teleport ' + id))
  await shot('panel')
  await page.click('.cloud-row .ws-link')
  await page.waitForSelector('#workspace[open]')
  assert.match(await page.innerText('#workspace'), new RegExp('claude\\.ai/code/' + id))
  await page.keyboard.press('Escape')
  await page.locator('#workspace').waitFor({ state: 'detached' })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('dialog[open]'))
  await page.waitForTimeout(400)
  await shot('garden')
  // Point at the kite. It names the session, and choosing it opens the list.
  const found = async () => {
    for (let y = 200; y < 460; y += 45)
      for (const x of [55, 85, 115]) {
        await page.mouse.move(x, y)
        await page.waitForTimeout(260)
        if (/Orchard rows/.test(await page.textContent('#roomHint'))) return page.mouse.click(x, y)
      }
    throw Error('No kite to point at')
  }
  await found()
  await page.waitForSelector('#cloud-sessions .cloud-row')
  assert.deepEqual(desk.issues, [])

  // It is still there next time, on a phone too.
  const phone = await visit(true)
  await phone.page.keyboard.press('u')
  await phone.page.waitForSelector('.cloud-row')
  await phone.page.click('[data-here]')
  assert.ok(await phone.page.locator('#sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await phone.shot('phone')
  await phone.page.click('[data-remove]')
  await phone.say('Removed')
  assert.equal(await phone.page.locator('.cloud-row').count(), 0)
  assert.deepEqual(phone.issues, [])
  console.log('Cloud sessions passed' + (values.live ? ' with the installed Claude Code.' : '.'))
} finally {
  await browser?.close()
  await app?.close()
  await rm(base, { recursive: true, force: true, maxRetries: 5 })
}
