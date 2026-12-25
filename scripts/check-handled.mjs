// Turn off the light for a request that was settled elsewhere, by pointer, by
// keyboard and on foot. Real local journal, synthetic hooks, no provider.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'
import { pretendPointer } from './pretend-pointer.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-handled-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'office')
await mkdir(projectPath)
let browser, server
try {
  server = await startServer({ projectPath })
  const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const hook = (name, hook_event_name, ago = 0, extra) =>
    recordHook(
      key,
      'claude',
      { cwd: projectPath, session_id: name, hook_event_name, ...extra },
      Date.now() - ago * 60000,
    )
  for (const name of ['old', 'older', 'helped', 'fresh']) await hook(name, 'SessionStart', 40)
  await hook('older', 'PermissionRequest', 30)
  await hook('old', 'PermissionRequest', 20)
  await hook('helped', 'SubagentStart', 12, { agent_id: 'one' })
  await hook('helped', 'PermissionRequest', 11, { agent_id: 'one' })
  await hook('fresh', 'PermissionRequest', 0.2)

  browser = await chromium.launch({ channel: values.channel, headless: true })
  const issues = []
  const open = async (options) => {
    const page = await browser.newPage(options)
    page.setDefaultTimeout(45000)
    page.on('pageerror', (e) => issues.push(e.message))
    await pretendPointer(page)
    await page.goto(server.url)
    await page.waitForFunction(() => document.querySelectorAll('#labels [data-person].ask').length === 4)
    return page
  }
  const [wide, phone] = await Promise.all([
    open({ viewport: { width: 1280, height: 850 } }),
    open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }),
  ])
  const asking = (page, n) =>
    page.waitForFunction((n) => document.querySelectorAll('#labels [data-person].ask').length === n, n)
  const { events } = await (await fetch(server.url + 'api/activity')).json()
  const waiting = events.filter((e) => e.type === 'waiting').sort((a, b) => a.at - b.at)
  const visit = async (page, session) => {
    await page.evaluate((id) => {
      const tag = [...document.querySelectorAll('#labels [data-person]')].find((e) => e.dataset.worker === id)
      document.querySelector(`.person[data-person="${tag.dataset.person}"]`).click()
    }, session)
    await page.waitForSelector('#profile .p-state.alert')
  }
  const [older, old, helped, fresh] = waiting.map((e) => e.session)

  // A new request is only answered where it was asked.
  await visit(wide, fresh)
  assert.equal(await wide.locator('[data-settle]').count(), 0)
  await wide.keyboard.press('Escape')

  await visit(wide, older)
  assert.match(await wide.innerText('#profile'), /This doesn’t answer the request/)
  if (values.shots) await wide.screenshot({ path: join(values.shots, 'handled-wide.png') })
  await wide.click('[data-settle]')
  await Promise.all([asking(wide, 3), asking(phone, 3)])
  assert.match(await wide.textContent('#returnStatus'), /Marked as handled/)
  assert.equal(await wide.isVisible('#profile'), false)
  console.log('Pointer passed')

  await visit(phone, old)
  await phone.locator('[data-settle]').scrollIntoViewIfNeeded()
  if (values.shots) await phone.screenshot({ path: join(values.shots, 'handled-phone.png') })
  await phone.tap('[data-settle]')
  await Promise.all([asking(wide, 2), asking(phone, 2)])
  console.log('Touch passed')

  // The lead asks for its helper, and the mark lands on the helper's request.
  await visit(wide, helped)
  await wide.focus('[data-settle]')
  await wide.keyboard.press('Enter')
  await Promise.all([asking(wide, 1), asking(phone, 1)])
  console.log('Keyboard and helper passed')

  // It said nothing to anybody, so whoever asks again is heard again.
  await hook('old', 'PermissionRequest')
  await Promise.all([asking(wide, 2), asking(phone, 2)])

  // On foot, N finds them and the same button puts the light out.
  await hook('late', 'SessionStart', 10)
  await hook('late', 'PermissionRequest', 9)
  await Promise.all([asking(wide, 3), asking(phone, 3)])
  const late = async () =>
    (await (await fetch(server.url + 'api/activity')).json()).events.find((e) => e.type === 'waiting' && Date.now() - e.at > 500000 && !e.handled).session
  const session = await late()
  await wide.focus('#scene')
  await wide.keyboard.press('i')
  await wide.waitForSelector('body.walking')
  await wide.waitForSelector('.walk-need:not([hidden])')
  // N goes round everyone who asked, though each panel is closed in between.
  const met = new Set()
  for (let i = 0; i < 3; i++) {
    await wide.focus('#scene')
    await wide.keyboard.press('n')
    await wide.waitForSelector('#profile .p-state.alert')
    const here = await wide.getAttribute('#profile', 'data-session')
    met.add(here)
    if (here === session) break
    await wide.keyboard.press('Escape')
    await wide.waitForSelector('#profile', { state: 'hidden' })
    await wide.waitForTimeout(700)
  }
  assert.ok(met.has(session), 'N kept returning to ' + met.size + ' of 3 people')
  if (values.shots) await wide.screenshot({ path: join(values.shots, 'handled-foot.png') })
  await wide.click('[data-settle]')
  await Promise.all([asking(wide, 2), asking(phone, 2)])
  assert.ok(await wide.evaluate(() => document.body.classList.contains('walking')), 'Still on foot afterwards')
  console.log('On foot passed')

  await wide.reload()
  await asking(wide, 2)
  assert.deepEqual(issues, [])
  console.log('A new request and a reload passed')
} finally {
  await browser?.close()
  await server?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
