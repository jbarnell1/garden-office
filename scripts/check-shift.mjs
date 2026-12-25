// Optional real-clock check for one long-lived, reduced-motion viewer.
// Only synthetic signals enter this temporary folder. No live host is run.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { startServer } from '../server.mjs'
import { projectKey } from '../observer/project.mjs'
import { recordHook } from '../observer/index.mjs'

const { values } = parseArgs({
  options: {
    channel: { type: 'string' },
    cycles: { type: 'string', default: '1' },
    quick: { type: 'boolean' },
  },
})
const cycles = Number(values.cycles)
assert.ok(Number.isInteger(cycles) && cycles >= 1 && cycles <= 84, 'Choose 1 to 84 cycles.')
if (values.quick) assert.ok(cycles <= 3, 'Quick checks support one cycle per host.')
const base = await realpath(tmpdir())
const root = await mkdtemp(join(base, 'garden-day-'))
const project = join(root, 'Studio')
process.env.GARDEN_OFFICE_HOME = join(root, 'office')
delete process.env.GARDEN_RETURN
delete process.env.GARDEN_SEAT
let browser, app
try {
  await mkdir(project)
  const scope = await projectKey(project)
  const hosts = ['codex', 'claude', 'copilot']
  const signal = (host, event, at) =>
    recordHook(
      scope,
      host,
      {
        cwd: project,
        session_id: 'demo-' + host,
        hook_event_name: event,
        tool_name: 'Read',
        prompt: 'not retained',
      },
      at,
    )
  const failures = []
  let offline = false,
    polls = 0
  app = await startServer({ projectPath: project })
  browser = await chromium.launch({ channel: values.channel, headless: true })
  const page = await browser.newPage({ viewport: { width: 840, height: 620 }, reducedMotion: 'reduce' })
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('crash', () => failures.push('Viewer crashed'))
  page.setDefaultTimeout(18000)
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (!url.startsWith(app.url)) {
      failures.push('Unexpected network destination')
      return route.abort()
    }
    if (url === app.url + 'api/activity') {
      polls++
      if (offline) return route.fulfill({ status: 503, body: '' })
    }
    return route.continue()
  })
  await page.goto(app.url)
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.keyboard.press('z')
  const cue = page.locator('#quiet-need')
  const route = page.locator('#quiet-need[data-visit]')
  for (let cycle = 0; cycle < cycles; cycle++) {
    const host = hosts[cycle % 3]
    const started = Date.now()
    const at = started - (values.quick ? 279000 : 0)
    await signal(host, 'PermissionRequest', at)
    await route.waitFor()
    const desk = await route.getAttribute('data-visit')
    assert.match(await cue.innerText(), /needs approval/)
    offline = true
    await page.locator('#quiet-need:not([data-visit])').filter({ hasText: 'Feed unavailable' }).waitFor()
    offline = false
    await route.waitFor()
    assert.equal(await route.getAttribute('data-visit'), desk)
    // Past five minutes a quiet worker leaves. One who asked is still asking.
    const waited = polls
    await delay(Math.max(0, at + 308000 - Date.now()))
    assert.ok(polls > waited, 'Activity polling stopped')
    assert.equal(await route.getAttribute('data-visit'), desk)
    await signal(host, 'PostToolUse')
    await cue.waitFor({ state: 'hidden' })
    await signal(host, 'PermissionRequest')
    await route.waitFor()
    assert.equal(await route.getAttribute('data-visit'), desk)
    await page.keyboard.press('n')
    await page.waitForSelector('#profile h3')
    assert.equal(await page.locator('canvas#scene').count(), 1)
    assert.doesNotMatch(await page.innerText('body'), /not retained/)
    await page.keyboard.press('Escape')
    await signal(host, 'Stop')
    await page.keyboard.press('z')
    await cue.waitFor({ state: 'hidden' })
    assert.deepEqual(failures, [])
    console.log(
      new Date().toISOString(),
      host,
      cycle + 1,
      'of',
      cycles,
      'passed',
      polls,
      'polls',
      Math.round((Date.now() - started) / 1000),
      'seconds',
    )
  }
} finally {
  await browser?.close()
  await app?.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
