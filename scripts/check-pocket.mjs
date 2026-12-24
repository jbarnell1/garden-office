// Two isolated browser contexts. Pair using the browsers' built-in WebRTC
// stack, never a relay, public signaling endpoint, live provider or clipboard.
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { assembleSite } from './site.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const base = 'https://pocket.invalid/'
const sources = await assembleSite()
const root = await mkdtemp(join(await realpath(tmpdir()), 'pocket-view-'))
let host, browser, app
let phase = 'starting'
const errors = []
try {
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const path = join(root, 'Private project')
  await mkdir(path)
  app = await startServer({
    projectPath: path,
    conversationAdapters: {
      find: async (name) => ({ file: 'sample-' + name, stamp: 'fixture' }),
      async open(provider, { emit }) {
        host = emit
        emit({ type: 'ready', hostId: randomUUID() })
        return { async send() {}, async close() {} }
      },
    },
  })
  browser = await chromium.launch({ channel: values.channel, headless: true })
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  for (const page of [desk, phone]) {
    page.setDefaultTimeout(16000)
    page.on('pageerror', () => errors.push('script'))
  }
  await desk.route('**/*', (route) =>
    route.request().url().startsWith(app.url) ? route.continue() : route.abort(),
  )
  await phone.route('**/*', (route) => {
    const req = route.request()
    const name = req.url().startsWith(base) ? req.url().slice(base.length) : ''
    const type = {
      html: 'text/html',
      js: 'text/javascript',
      css: 'text/css',
      svg: 'image/svg+xml',
      webp: 'image/webp',
      woff2: 'font/woff2',
    }[name.split('.').pop()]
    if (
      req.method() === 'GET' &&
      type &&
      sources.has(name) &&
      /^(?:pocket(?:-link)?\.|assets\/|mark\.svg)/.test(name)
    )
      return route.fulfill({ body: sources.get(name), contentType: type })
    errors.push('unexpected phone request')
    return route.abort()
  })
  await Promise.all([desk.goto(app.url), phone.goto(base + 'pocket.html')])
  const wait = (page, s) => page.locator(s).waitFor()
  phase = 'local office ready'
  await wait(desk, '[data-act=invite]')
  const pair = async () => {
    phase = 'invite'
    await desk.click('#more')
    phase = 'open'
    await desk.click('#sheet [data-act=pocket]')
    phase = 'start'
    await desk.click('[data-pocket-start]')
    phase = 'get invitation'
    await desk.locator('#pocket-desk:is([data-phase=exchange],[data-phase=ended])').waitFor()
    await wait(desk, '[data-pocket-invite]')
    const invite = await desk.inputValue('[data-pocket-invite]')
    phase = 'answer'
    await phone.fill('#invite', invite)
    await phone.tap('#join')
    await wait(phone, '#answer')
    const answer = await phone.inputValue('#answer')
    assert.ok(answer.length)
    phase = 'compare'
    await desk.fill('[data-pocket-answer]', answer)
    await desk.click('[data-pocket-accept]')
    phase = 'matching phrases'
    await Promise.all([wait(desk, '[data-pocket-phrase]'), wait(phone, '#phrase')])
    const phrase = await phone.innerText('#phrase')
    assert.ok(phrase.length && phrase === (await desk.innerText('[data-pocket-phrase]')))
    assert.ok(!(await phone.isVisible('#counts')))
    assert.ok(!(await desk.isVisible('#sharing-pocket')))
    phase = 'approve'
    await desk.click('[data-pocket-approve]')
    await wait(phone, '#counts')
    await desk.keyboard.press('Escape')
    await wait(desk, '#sharing-pocket')
  }
  await pair()
  const count = (state, value) => wait(phone, '[data-count=' + state + ']:text-is("' + value + '")')
  await count('idle', 0)
  phase = 'new desk'
  await desk.click('[data-act=invite]')
  await desk.click('label[data-provider=codex]')
  if (await desk.isVisible('.chat-launch [data-preferences]:not([open]) summary'))
    await desk.click('.chat-launch [data-preferences] summary')
  await desk.fill('.chat-launch [name=nickname]', 'Secret')
  await desk.click('[data-preview]')
  await desk.click('[data-trust]')
  await desk.click('[data-open]')
  await count('idle', 1)
  phase = 'working'
  await desk.fill('.cv-entry textarea', 'Private question')
  await desk.click('[data-chat=send]')
  await count('working', 1)
  phase = 'approval'
  host({
    type: 'approval',
    title: 'Private request',
    detail: 'Private content',
    key: 3,
    options: ['allow', 'deny'],
  })
  await count('waiting', 1)
  await count('working', 0)
  assert.doesNotMatch(await phone.innerText('body'), /Private (?:project|question|request|content)|Secret/)
  assert.ok(
    await phone.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth && !localStorage.length && !sessionStorage.length,
    ),
  )
  if (values.shots) await phone.screenshot({ path: join(values.shots, 'phone-counts.png') })
  phase = 'revoke'
  await desk.click('#sharing-pocket')
  await desk.click('[data-pocket-stop]')
  await wait(phone, '#invite')
  assert.equal(await phone.textContent('[data-count=waiting]'), '')
  await desk.keyboard.press('Escape')
  await desk.click('[data-chat=back]')
  await pair()
  await count('waiting', 1)
  phase = 'leave project'
  await desk.click('[data-office-tools] summary')
  await desk.click('[data-act=example]')
  await wait(phone, '#invite')
  assert.ok(!(await desk.isVisible('#sharing-pocket')))
  assert.deepEqual(errors, [])
  console.log('Pocket passed. Two explicit pairings, idle, working, waiting, stop and Example disconnect.')
} catch {
  console.error('Pocket check failed during', phase, 'with', errors.length, 'page errors. Codes withheld.')
  process.exitCode = 1
} finally {
  await browser?.close()
  await app?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
