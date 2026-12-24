// Coffee, the cat, a seat and everything else in the room, used on foot with
// real keys. Synthetic sessions only. Nothing may change what they report.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { pretendPointer } from './pretend-pointer.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-inside-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'state')
const projectPath = join(root, 'orchard')
await mkdir(projectPath)
let browser, busy, quiet
async function visit(region, { reduced, vacant } = {}) {
  const server = vacant ? quiet : busy
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  await pretendPointer(page)
  page.setDefaultTimeout(9000)
  const issues = [],
    writes = []
  page.on('pageerror', (e) => issues.push(e.stack))
  page.on('request', (r) => {
    if (r.method() !== 'GET' && !/"action":"(status|list|catalog)"/.test(r.postData() ?? '')) writes.push(r.url().replace(server.url, '') + ' ' + (r.postData() ?? '').slice(0, 90))
  })
  // A window onto the visit, read only, so the walk itself is all keys.
  await page.route('**/studio.js', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace(/\r\n/g, '\n')
    const at = '  views = viewPicker({'
    assert.ok(body.includes(at))
    await route.fulfill({ response, body: body.replace(at, '  globalThis.visit = { at: () => walk.at, pick: () => engine.pickAhead(2.3), fire: () => terrace.frame(terraceTime, options.region), again: () => { engine.changeSeason(landscape.air.ground, landscape.air.region); invalidate() }, region: (name) => { options.region = name; landscape.update() } }\n' + at) })
  })
  await page.goto(server.url)
  await page.waitForFunction((n) => globalThis.visit && document.querySelectorAll('#people [data-person]').length >= n, vacant ? 0 : 2, { timeout: 30000 })
  await page.waitForTimeout(500)
  await page.evaluate((name) => globalThis.visit.region(name), region)
  await page.waitForTimeout(900)
  const reported = () => page.evaluate(async () => {
    const rows = [...document.querySelectorAll('#people [data-person]')].map((b) => b.textContent.replace(/\d+\s*(s|m|min|sec)\b.*/g, ''))
    return JSON.stringify(rows)
  })
  const before = await reported()
  const at = () => page.evaluate(() => globalThis.visit.at())
  const shot = (name) => values.shots && page.screenshot({ path: join(values.shots, `life-${region}${reduced ? '-still' : vacant ? '-vacant' : ''}-${name}.png`) })
  const until = async (fn, arg) => {
    const from = Error('waited')
    await page.waitForFunction(fn, arg).catch(async (e) => {
      await shot('failed')
      throw Error(region + ' ' + String(fn).slice(0, 110) + ' ' + JSON.stringify(await at()) + ' ' + (await page.textContent('.walk-note')), { cause: from })
    })
  }
  const press = (key, options) => page.keyboard.press(key, options)
  const go = async (place) => {
    await press('g')
    await page.fill('#walk-list input', place)
    await press('Enter')
    await until(() => !document.querySelector('.walk-veil.on') && globalThis.visit.at()?.mode === 'walking')
    await page.waitForTimeout(260)
  }
  const costs = []
  const offer = async (title) => {
    try {
      await until((t) => document.querySelector('.walk-focus.on span')?.textContent.includes(t), title)
    } catch (e) {
      await shot('failed')
      throw Error(`${region}: no “${title}”. ` + JSON.stringify(await at()), { cause: e })
    }
    costs.push(await page.evaluate(() => {
      const t = Array.from({ length: 9 }, () => { const a = performance.now(); globalThis.visit.pick(); return performance.now() - a })
      return t.sort((a, b) => a - b)[4]
    }))
  }
  // Use a panel and come back to exactly where you stood.
  const panel = async (place, title, key = 'Escape') => {
    await go(place)
    await offer(title)
    const was = await at()
    await press('e')
    await until(() => document.querySelector('#sheet').open)
    await page.waitForTimeout(500)
    await shot(place.split(' ')[0].toLowerCase())
    // The room is read again while the panel is open, as when someone joins.
    await page.evaluate(() => globalThis.visit.again())
    await press(key)
    await until(() => !document.querySelector('#sheet').open && globalThis.visit.at()?.mode === 'walking')
    const now = await at()
    assert.ok(Math.hypot(now.x - was.x, now.z - was.z) < 0.02, `${region}: ${place} moved the visitor from ${JSON.stringify(was)} to ${JSON.stringify(now)}`)
  }
  // The office saves its own first layout as it opens. Let that finish.
  do writes.length = 0
  while ((await page.waitForTimeout(1200)) ?? writes.length)
  await press('i')
  await until(() => globalThis.visit.at()?.mode === 'walking')

  const finish = async () => {
    assert.equal(await reported(), before, 'a visitor changed what somebody reports')
    assert.deepEqual(issues, [])
    // That someone has been inside is kept with the display settings, once,
    // so the entrance can stop offering it. Nothing else is written.
    const been = 'api/display ' + JSON.stringify({ walk: { been: true } })
    const others = writes.filter((w) => w !== been)
    assert.deepEqual(others, [], 'walking wrote something: ' + others)
    assert.ok(writes.length - others.length <= 1, 'the first visit is kept once')
    // Esc pauses, Esc again leaves.
    await press('Escape')
    await until(() => globalThis.visit.at().mode === 'paused')
    await shot('paused')
    await press('Escape')
    await until(() => !document.body.classList.contains('walking'))
    assert.deepEqual(issues, [])
    await page.close()
    return Math.max(...costs)
  }
  if (vacant) {
    // An empty desk opens its usual offer. Leaving it alone invites nobody.
    await go('empty')
    await offer('Bring someone to this desk')
    await press('e')
    await until(() => globalThis.visit.at().mode === 'busy')
    await page.waitForTimeout(400)
    await shot('empty')
    await press('Escape')
    await until(() => globalThis.visit.at().mode === 'walking')
    return finish()
  }
  await go('coffee')
  await offer('Pour a coffee')
  await press('e')
  await until(() => globalThis.visit.at().cup === 5)
  await page.waitForTimeout(500)
  await offer('Put the cup down')
  await shot('coffee')
  // Look away from the counter and drink some.
  await page.keyboard.down('ArrowLeft')
  await until(() => !document.querySelector('.walk-focus.on'))
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(250)
  if (!(await page.isVisible('.walk-focus.on'))) {
    await press('e')
    await page.waitForTimeout(700)
    await shot('sip')
    await until(() => globalThis.visit.at().cup === 4)
  }
  // Sit with it. Any step gets you up again.
  await go('sofa')
  const cat = await page.textContent('.walk-focus span')
  if (!reduced) {
    await offer('Say hello to')
    await press('e')
    await page.waitForTimeout(1300)
    await shot('cat')
    await page.waitForTimeout(700)
    await shot('cat2')
    await page.waitForTimeout(2300)
  } else assert.ok(!cat.includes('hello'))
  // Turn in small taps, the way someone lines up with a seat.
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.querySelector('.walk-focus.on span')?.textContent))?.includes('Sit'); i++) {
    await page.keyboard.press('ArrowLeft', { delay: 40 })
    await page.waitForTimeout(110)
  }
  await offer('Sit on the sofa')
  await press('e')
  await until(() => globalThis.visit.at().seat === 'sofa')
  await page.waitForTimeout(800)
  const seated = await at()
  assert.ok(seated.y < 1.3, 'seated eyes are lower')
  await shot('sofa')
  await page.keyboard.down('w')
  await until(() => !globalThis.visit.at().seat && globalThis.visit.at().y > 1.5)
  await page.keyboard.up('w')

  await panel('record', 'Look through the records')
  await panel('planning', 'Planning board')
  if (region === 'cascadia') {
    await go('fireplace')
    await offer('Put out the library fire')
    // Reading the room again doesn't lose what someone standing still is facing.
    await page.evaluate(() => globalThis.visit.again())
    await page.waitForTimeout(500)
    await offer('Put out the library fire')
    await press('e')
    await until(() => globalThis.visit.fire().libraryLit === false)
    await offer('Light the library fire')
    await shot('fire')
    await press('e')
  }
  await go('terrace')
  await shot('terrace')
  if (region === 'kyoto' && !reduced) {
    // The water answers from the bank.
    for (let i = 0; i < 40 && !(await page.evaluate(() => document.querySelector('.walk-focus.on span')?.textContent))?.includes('koi'); i++) {
      await press('ArrowLeft', { delay: 40 })
      await page.waitForTimeout(110)
    }
    await offer('Call the koi')
    await press('e')
    await until(() => document.querySelector('.walk-note').textContent.includes('koi are gathering'))
    await shot('koi')
  }
  return finish()
}
try {
  const conversationAdapters = {
    find: async (provider) => ({ file: 'synthetic-' + provider, stamp: 'fixture' }),
    async open() {
      throw Error('Nobody was invited')
    },
  }
  busy = await startServer({ projectPath, conversationAdapters })
  const dayOne = join(root, 'meadow')
  await mkdir(dayOne)
  quiet = await startServer({ projectPath: dayOne, conversationAdapters })
  const hookKey = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  for (const session_id of ['a', 'b']) {
    await recordHook(hookKey, 'claude', { cwd: projectPath, session_id, hook_event_name: 'SessionStart' })
    await recordHook(hookKey, 'claude', { cwd: projectPath, session_id, hook_event_name: 'PreToolUse', tool_name: 'Edit' })
  }
  browser = await chromium.launch({ channel: values.channel })
  const runs = await Promise.allSettled([visit('cascadia'), visit('kyoto'), visit('cascadia', { reduced: true }), visit('cascadia', { vacant: true })])
  for (const run of runs) if (run.status === 'rejected') console.error(run.reason.message, (run.reason.cause ?? run.reason).stack)
  if (runs.some((r) => r.status === 'rejected')) process.exitCode = 1
  else console.log(`Every object used on foot. Nobody's report changed, and only the first visit was remembered. Slowest look ${Math.max(...runs.map((r) => r.value)).toFixed(1)} ms.`)
} finally {
  await browser?.close()
  await busy?.close?.()
  await quiet?.close?.()
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
}
