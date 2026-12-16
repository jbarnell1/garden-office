// Optional end-to-end check: node scripts/check-review.mjs --channel msedge
// Add --realtime for one 30-minute watch on the wall clock. In both modes
// api/pull is the only stub. Headless visibility changes stand in for a hidden
// tab. Synthetic worker events go through the real observer and local server.
// No account, remote, browser profile, clipboard access or live agent needed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { recordHook } from '../observer/index.mjs'
import { digest } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { followMinutes } from '../public/pull-watch.js'

const {
  values: { channel, realtime },
} = parseArgs({
  options: {
    channel: { type: 'string' },
    realtime: { type: 'boolean', default: false },
  },
})
const minute = 60_000
const number = 829564371
const repo = 'fixture-only/garden-review-check'
const scope = digest('fictional scope')
const target = { tree: null, scope, number }
const privateFields = [
  repo,
  String(number),
  scope,
  'GitHub reported an approval',
  'REVIEW_REQUIRED',
  'APPROVED',
]
function noReview(data) {
  const text = JSON.stringify(data)
  for (const field of privateFields) assert.ok(!text.includes(field), 'Unexpected persisted PR data')
}
const base = await realpath(tmpdir())
const dir = await mkdtemp(join(base, 'garden-review-'))
const home = join(dir, 'state')
let browser

async function check(scenario) {
  const mixed = scenario === 'retain' || scenario === 'seen'
  const stopAtDesk = scenario === 'cancelled' || mixed
  const project = join(dir, scenario)
  await mkdir(project)
  // No origin, credentials or user hooks, even if interception ever fails.
  execFileSync('git', ['init', '-q', '--template=', '-b', 'main'], {
    cwd: project,
    windowsHide: true,
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name))),
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: join(dir, 'empty'),
    },
  })
  const key = await projectKey(project)
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const app = await startServer({ projectPath: project })
  const errors = []
  let checks = 0
  let previews = 0
  let moved = false
  let answer = 'pending'
  page.setDefaultTimeout(18000)
  page.on('pageerror', (err) => errors.push(err.message))
  const time = () => page.evaluate(() => Date.now())
  const click = (query) => page.locator(query + ':visible').click()
  const wait = (query) => page.locator(query).waitFor({ state: 'visible' })
  const text = (query) => page.locator(query).innerText()
  const send = async (hook_event_name, extra = {}) =>
    recordHook(
      key,
      'claude',
      {
        session_id: 'fixture-worker',
        cwd: project,
        hook_event_name,
        tool_name: 'Read',
        ...extra,
      },
      await time(),
    )
  const hidden = (value) =>
    page.evaluate((v) => {
      Object.defineProperty(document, 'hidden', { value: v, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, value)
  async function elapse(ms) {
    const until = (await time()) + ms
    if (realtime) await delay(ms)
    else
      for (let tries = 0; tries < 5; tries++) {
        const remaining = until - (await time())
        if (remaining <= 0) break
        await page.clock.fastForward(remaining)
      }
    assert.ok((await time()) >= until - 5, 'Page clock failed to advance')
  }
  async function privateState() {
    const storage = await page.context().storageState({ indexedDB: true })
    noReview(storage)
    noReview(await page.evaluate(() => ({ ...sessionStorage })))
    const response = await page.request.get(app.url + 'api/activity', { maxRedirects: 0 })
    assert.equal(response.status(), 200)
    noReview(await response.json())
    async function scan(folder) {
      for (const item of await readdir(folder, { withFileTypes: true })) {
        const path = join(folder, item.name)
        if (item.isDirectory()) await scan(path)
        else if (item.isFile()) noReview(await readFile(path, 'utf8'))
      }
    }
    await scan(home)
  }
  async function noInvitation() {
    await wait('#gather')
    assert.equal((await text('#gather')).trim(), 'Standup')
    assert.equal(await page.isVisible('[data-act=reviewDesk]'), false)
  }
  async function cleared() {
    await noInvitation()
    if (!realtime) {
      await elapse(2 * minute)
      await noInvitation()
    }
    assert.equal(checks, 2)
    await privateState()
  }
  try {
    // Start sufficiently in the past for synthetic hook times to remain
    // valid against the server's genuine wall clock even after fast-forward.
    if (!realtime) await page.clock.install({ time: new Date(Date.now() - 2 * 60 * minute) })
    // The page handler below owns all expected traffic. Deny any popup
    // request before its first navigation can leave the test browser.
    await page.context().route('**/*', (route) => {
      errors.push('Unexpected request outside the test page')
      return route.abort()
    })
    await page.route('**/*', async (route) => {
      const req = route.request()
      if (!req.url().startsWith(app.url)) {
        errors.push('Unexpected external request')
        return route.abort()
      }
      if (req.url() !== app.url + 'api/pull') return route.continue()
      assert.equal(req.method(), 'POST')
      assert.equal(req.headers()['x-garden'], 'pull')
      const body = req.postDataJSON()
      if (!Object.hasOwn(body, 'number')) {
        assert.deepEqual(body, { tree: null })
        previews++
        return route.fulfill({ json: { status: 'ready', repo, scope: moved ? digest('moved') : scope } })
      }
      assert.deepEqual(body, target)
      const at = await time()
      checks++
      if (answer === 'different') return route.fulfill({ json: { status: 'different' } })
      const pending = answer === 'pending'
      await route.fulfill({
        json: {
          status: 'matched',
          number,
          state: 'OPEN',
          partial: false,
          at: answer === 'stale' ? at - 2 * minute : at,
          review: pending ? 'REVIEW_REQUIRED' : 'APPROVED',
          checks: pending ? { passed: 2, pending: 1 } : { passed: 3 },
        },
      })
    })
    await send('PermissionRequest')
    await page.goto(app.url)
    await click('#catchup[data-visit]')
    await click('#profile .change-link')
    await click('[aria-controls=pull-review]')
    await wait('#pull-number')
    assert.equal(previews, 1)
    assert.equal(checks, 0)
    await page.fill('#pull-number', String(number))
    await click('#pull-review button.primary')
    await click('[data-follow]')
    const started = await time()
    await wait('[data-followed] .pull-stamp')
    assert.match(await text('[data-followed]'), /Checks in progress/)
    assert.match(await text('[data-followed]'), /Review required/)
    assert.equal(checks, 1)
    await send('PostToolUse')
    await hidden(true)
    await wait('[data-followed]:has-text("Checks paused")')
    assert.equal(await page.isVisible('.pull-stamp'), false)
    answer = scenario
    const pause = scenario === 'quick' ? minute + 5000 : 5 * minute + 10000
    console.log(
      scenario +
        ' · checks paused for ' +
        pause / 1000 +
        ' seconds' +
        (realtime ? ' in real time' : ' on browser clock'),
    )
    await elapse(pause)
    assert.equal(checks, 1)
    assert.equal(previews, 1)
    await send('UserPromptSubmit')
    if (mixed) await send('SubagentStop', { agent_id: 'fixture-helper' })
    await hidden(false)
    if (['stale', 'different'].includes(scenario)) {
      await wait('[data-followed]:has-text("Following stopped")')
      assert.doesNotMatch(await text('[data-followed]'), /Approved|Checks passed|Last change/)
    } else {
      await wait('[data-followed]:has-text("Approved")')
      assert.match(await text('[data-followed]'), /Checks passed/)
    }
    assert.equal(checks, 2)
    await click('.modalHead button')
    // The previous selection may already have left after five quiet minutes.
    if (await page.isVisible('#profile [data-act=dismiss]')) await click('#profile [data-act=dismiss]')
    await wait('#gather')
    if (['quick', 'stale', 'different'].includes(scenario)) {
      await noInvitation()
      await privateState()
      return
    }
    await wait(mixed ? '#gather:has-text("2 updates")' : '#gather:has-text("1 update")')
    await click('#gather')
    const card = '.standup-card'
    if (mixed) {
      await wait(card + ':has-text("One helper finished")')
      if (scenario === 'seen') await click(card + ' [data-act=advance]')
    }
    if (scenario !== 'retain') {
      await wait(card + ' [data-act=reviewDesk]')
      assert.match(await text(card), new RegExp('PR #' + number))
      assert.match(await text(card), /GitHub reported an approval/)
      assert.match(await text(card), /All reported checks passed/)
      assert.equal(await page.locator(card + ' [data-act=reviewMoment]').count(), 0)
    }
    await send('PermissionRequest')
    await click('#catchup[data-visit]')
    await wait('#profile [data-stop-pull]')
    assert.match(await text('#profile'), /Approval requested/)
    if (stopAtDesk) await click('#profile [data-stop-pull]')
    await send('PostToolUse')
    await click('#profile [data-act=dismiss]')
    if (stopAtDesk) {
      // Dropping a watch during a waiting-desk visit must remove just
      // its own unsaved caption, leaving an interrupted host update intact.
      if (scenario === 'retain') {
        await click('#gather:has-text("Resume standup")')
        await wait(card + ':has-text("One helper finished")')
        assert.match(await text(card), /1 of 1/i)
        assert.doesNotMatch(await text(card), /GitHub|Review desk/)
        await click(card + ' [data-act=advance]')
      }
      await cleared()
      return
    }
    await click('#gather:has-text("Resume standup")')
    moved = scenario === 'moved'
    await click(card + ' [data-act=reviewDesk]')
    if (moved) {
      await wait('[data-followed]:has-text("checkout changed")')
      assert.doesNotMatch(await text('[data-followed]'), /Checks passed|Approved/)
    } else await wait('[data-followed]:has-text("Approved")')
    assert.equal(previews, 2)
    assert.equal(checks, 2)
    await privateState()
    if (scenario === 'expiry') {
      console.log(
        'Verified the returned review and a live wait. Checking the ' + followMinutes + ' minute deadline.',
      )
      await hidden(true)
      await elapse(started + followMinutes * minute + 2000 - (await time()))
      assert.equal(checks, 2)
      await hidden(false)
      await wait('[data-followed]:has-text("follow period ended")')
      assert.doesNotMatch(await text('[data-followed]'), /Checks passed|Approved/)
    }
    await click('#changes [data-stop-pull]')
    await wait('#pull-number')
    await click('.modalHead button')
    assert.equal(await page.isVisible('[data-act=reviewDesk]'), false)
    if (await page.isVisible(card + ' [data-act=advance]')) await click(card + ' [data-act=advance]')
    await cleared()
  } catch (error) {
    console.error(
      scenario,
      { checks, previews },
      await page
        .evaluate(() =>
          ['#gather', '#profile', '#catchup', '.standup-card', '#pull-review'].map((query) => [
            query,
            document.querySelector(query)?.innerText?.slice(0, 100),
          ]),
        )
        .catch(() => []),
    )
    throw error
  } finally {
    await Promise.all([page.close(), app.close()])
    assert.deepEqual(errors, [])
  }
}

try {
  process.env.GARDEN_OFFICE_HOME = home
  delete process.env.GARDEN_RETURN
  delete process.env.GARDEN_SEAT
  browser = await chromium.launch({ channel, headless: true })
  // Scope the viewer's own read-only Git commands to an empty user profile.
  process.env.HOME = process.env.USERPROFILE = process.env.XDG_CONFIG_HOME = dir
  for (const scenario of realtime
    ? ['expiry']
    : ['approved', 'quick', 'stale', 'different', 'moved', 'expiry', 'cancelled', 'retain', 'seen']) {
    await check(scenario)
    console.log('Passed · ' + scenario)
  }
} finally {
  await browser?.close()
  assert.equal(dirname(dir), base)
  await rm(dir, { recursive: true, force: true })
}
