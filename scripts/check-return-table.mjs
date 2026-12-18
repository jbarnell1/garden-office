// Synthetic hook and board events through the real local journal.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'
import { publishUpdate } from '../observer/status.mjs'

const { values } = parseArgs({
  options: { channel: { type: 'string' }, shots: { type: 'string' }, motion: { type: 'boolean' } },
})
const projectPath = await mkdtemp(join(tmpdir(), 'garden-return-'))
process.env.GARDEN_OFFICE_HOME = join(projectPath, 'state')
let browser, server
try {
  server = await startServer({ projectPath })
  const { id } = await (await fetch(server.url + 'api/project')).json()
  const key = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  for (const seat of [1, 2]) {
    process.env.GARDEN_SEAT = String(seat)
    await recordHook(key, 'claude', {
      cwd: projectPath,
      session_id: 'desk-' + seat,
      hook_event_name: 'SessionStart',
    })
  }
  const note = (seat, kind, fields) =>
    publishUpdate(projectPath, { seat, kind, ...fields }, { enabled: true })
  await note(1, 'review', { to: 2, text: 'Review the calendar import.' })
  await note(2, 'reply', { to: 1, text: 'Checked leap days.' })
  await note(1, 'checks', { result: 'pass', text: 'Calendar checks passed.' })
  browser = await chromium.launch({ channel: values.channel, headless: true })
  const page = await browser.newPage({
    viewport: { width: 1280, height: 850 },
    reducedMotion: values.motion ? 'no-preference' : 'reduce',
  })
  page.setDefaultTimeout(25000)
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  await page.addInitScript(
    (project) => localStorage.setItem('atelier:' + project + ':away', String(Date.now() - 600000)),
    id,
  )
  await page.goto(server.url)
  await page.click('#gather:has-text("3 updates")')
  const card = page.locator('.standup-card')
  for (const [i, place] of ['Review table', 'Review table', 'Planning table'].entries()) {
    await card.filter({ hasText: place }).waitFor()
    if (values.shots) {
      if (values.motion) await page.waitForTimeout(1150)
      await page.screenshot({
        path: join(values.shots, (values.motion ? 'motion-' : '') + 'table-' + i + '.png'),
      })
    }
    await card.locator('[data-act=reviewMoment]').click()
    await card.locator('[aria-label=Reviewed]:disabled').waitFor()
    await card.locator('[data-act=advance]').click()
  }
  await page.close()
  await server.close()
  server = await startServer({ projectPath })
  const activity = await (await fetch(server.url + 'api/activity')).json()
  assert.equal(activity.reviewed.ids.length, 3)
  assert.ok(activity.notes.every((row) => activity.reviewed.ids.includes(row.id)))
  assert.deepEqual(issues, [])
  console.log('Joint review, planning table and three durable acknowledgements passed.')
} finally {
  await browser?.close()
  await server?.close()
  await rm(projectPath, { recursive: true, force: true, maxRetries: 3 })
}
