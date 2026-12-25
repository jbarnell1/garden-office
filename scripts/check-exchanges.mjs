// A connected office with two fictional sessions in a disposable project.
// Their recorded hooks and local notes are the only things that move anyone.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { pretendPointer } from './pretend-pointer.mjs'
import { recordHook } from '../observer/index.mjs'
import { projectKey } from '../observer/project.mjs'
import { publishUpdate } from '../observer/status.mjs'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const saved = { home: process.env.GARDEN_OFFICE_HOME, seat: process.env.GARDEN_SEAT }
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-exchanges-'))
const browser = await chromium.launch({ channel: values.channel })
if (values.shots) await mkdir(values.shots, { recursive: true })

// Hooks read their seat from the environment, so record them one at a time.
let recording = Promise.resolve()
async function office(name, scene, seats = [1, 2]) {
  const project = join(root, name)
  await mkdir(project)
  const key = await projectKey(project)
  const hook = (seat, event) =>
    (recording = recording.then(async () => {
      process.env.GARDEN_SEAT = String(seat)
      await recordHook(key, 'claude', { session_id: 'sample-' + seat, cwd: project, ...event })
      delete process.env.GARDEN_SEAT
    }))
  const note = (seat, to, kind, text) => publishUpdate(project, { seat, to, kind, text }, { enabled: true })
  for (const seat of seats) {
    await hook(seat, { hook_event_name: 'SessionStart' })
    await hook(seat, { hook_event_name: 'PreToolUse', tool_name: 'Edit' })
  }
  const app = await startServer({ projectPath: project })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })
  const issues = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.setDefaultTimeout(15000)
  await pretendPointer(page)
  try {
    await page.route('**/*', (route) => {
      if (route.request().url().startsWith(app.url)) return route.continue()
      issues.push('Unexpected network request')
      return route.abort()
    })
    await page.goto(app.url)
    // Nobody takes a notebook out in the rain, so don't leave the sky to the clock.
    await page.evaluate(async () => {
      const { id } = await (await fetch('api/project')).json()
      localStorage.setItem('atelier:' + id, JSON.stringify({ sky: 'clear' }))
    })
    await page.reload()
    await page.waitForFunction(() => document.querySelectorAll('#labels .label:not([hidden])').length >= 1)
    await page.waitForTimeout(1800)
    await scene({ page, hook, note })
    assert.deepEqual(issues, [])
  } catch (error) {
    if (values.shots) await page.screenshot({ path: join(values.shots, name + '-error.png') })
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}
const heading = (page) => page.locator('#observations h2').first()
const shot = async (page, name) => {
  if (values.shots) await page.screenshot({ path: join(values.shots, name + '.png') })
}

try {
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const review = office('Review', async ({ page, hook, note }) => {
    await note(1, 2, 'review', 'Please check the garden gate')
    await heading(page).filter({ hasText: 'Terrace review' }).waitFor()
    await page.waitForTimeout(7000)
    await shot(page, 'review-outside')
    // Someone needs an answer. The picture ends and the request is on show.
    await hook(2, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' })
    await heading(page).filter({ hasText: 'Terrace review' }).waitFor({ state: 'detached' })
    await shot(page, 'review-interrupted')
    console.log('Observed review went outside and a permission request ended it')
  })
  const talk = office('Talk', async ({ page, note }) => {
    const wait = () => page.waitForTimeout(3500)
    await note(1, 2, 'request', 'Which gate do you mean?')
    await wait()
    await note(2, 1, 'reply', 'The one by the pond')
    await wait()
    assert.equal(await heading(page).filter({ hasText: /Illustration/ }).count(), 0, 'a quick reply stays indoors')
    await note(1, 2, 'request', 'Should it open inwards?')
    await wait()
    await note(2, 1, 'reply', 'Yes, away from the water')
    await heading(page).filter({ hasText: /Illustration/ }).waitFor()
    console.log(await heading(page).textContent())
    await page.waitForTimeout(6000)
    await shot(page, 'talk-outside')
    console.log('A quick reply stayed indoors and a lasting exchange went outside')
  })
  // Desks 1 and 6 are on different floors. The viewer chooses to follow.
  const upstairs = async ({ page, note }) => {
    await note(1, 6, 'review', 'Please check the upstairs gate')
    await page.click('[data-act=follow]')
    await heading(page).filter({ hasText: 'Terrace review' }).waitFor({ timeout: 40000 })
  }
  const floorOf = (page) => page.evaluate(() => document.querySelector('#floor').textContent.trim())
  const trip = office(
    'Trip',
    async (scene) => {
      const { page } = scene
      const home = await floorOf(page)
      await upstairs(scene)
      assert.notEqual(await floorOf(page), home, 'the visit happens upstairs')
      await page.waitForTimeout(12000)
      await shot(page, 'trip-upstairs')
      await heading(page).filter({ hasText: 'Terrace review' }).waitFor({ state: 'detached', timeout: 40000 })
      await heading(page).filter({ hasText: 'seated' }).waitFor({ timeout: 40000 })
      assert.equal(await floorOf(page), home, 'the visitor and the viewer come home')
      console.log('A followed review rode the lift, met on the upstairs terrace and came home')
    },
    [1, 6],
  )
  const recalled = office(
    'Recalled',
    async (scene) => {
      const { page, hook } = scene
      const home = await floorOf(page)
      await upstairs(scene)
      await hook(1, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' })
      await heading(page).filter({ hasText: 'seated' }).waitFor()
      assert.equal(await floorOf(page), home, 'the request is shown at its own desk')
      await shot(page, 'trip-interrupted')
      console.log('A permission request ended the lift visit at once')
    },
    [1, 6],
  )
  // An illustration waits while somebody walks about, so stepping out is just
  // when one begins. Stepping back in has to work there and then.
  // Four pages at a time is plenty, so this one follows the shortest.
  const visitor = review.catch(() => {}).then(() => office('Visitor', async ({ page, note }) => {
    const walking = (on) => page.waitForFunction((on) => document.body.classList.contains('walking') === on, on, { timeout: 5000 })
    await note(1, 2, 'review', 'Please check the garden gate')
    await heading(page).filter({ hasText: 'Terrace review' }).waitFor()
    await page.keyboard.press('i')
    await walking(true)
    await heading(page).filter({ hasText: 'Terrace review' }).waitFor({ state: 'detached' })
    await page.waitForFunction(() => !document.querySelector('.walk-veil.on'))
    await page.waitForTimeout(1500)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    await page.keyboard.press('Escape')
    await walking(false)
    console.log('Stepping inside ended an illustration instead of waiting for it')
  }))
  const results = await Promise.allSettled([review, talk, trip, recalled, visitor])
  const failed = results.filter((r) => r.status === 'rejected')
  if (failed.length) throw new AggregateError(failed.map((r) => r.reason), failed.map((r) => r.reason.message).join('\n'))
} finally {
  await browser.close()
  for (const [key, value] of [['GARDEN_OFFICE_HOME', saved.home], ['GARDEN_SEAT', saved.seat]])
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
