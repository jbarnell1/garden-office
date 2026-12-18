// Reception in the real studio with an isolated simulated provider.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { intakeGuide } from '../public/contracts-intake.js'
import { intakeRequest } from '../public/intake-prompt.js'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-reception-'))
process.env.GARDEN_OFFICE_HOME = join(root, 'private')
const browser = await chromium.launch({ channel: values.channel, headless: true })
const goal = 'Help me plan the garden calendar.'
const request = intakeRequest(goal, 'Sample ticket API-42 · Private excerpt for Maya')
const revised = goal + '\n\nChange the plan to keep one owner.'
const answer =
  'I’d split the calendar and the import.\n\n### Proposed team\n- Lead: Design the calendar\n- Helper: Import the planting dates\n- Reviewer: Verify seed dates'
async function check(phone) {
  const projectPath = join(root, phone ? 'Handheld' : 'Garden')
  await mkdir(projectPath)
  const sibling = join(root, phone ? 'Phone library' : 'Library')
  await mkdir(sibling)
  let launches = 0
  const sends = []
  const app = await startServer({
    projectPath,
    native: true,
    conversationAdapters: {
      find: async (provider) => ({ file: 'sample-' + provider, stamp: 'fixture' }),
      async open(provider, { emit }) {
        launches++
        emit({ type: 'ready', hostId: randomUUID() })
        return {
          async close() {},
          async send(text) {
            sends.push(text)
            emit({
              type: 'text',
              text:
                sends.length === 1
                  ? answer
                  : text === intakeGuide + revised
                    ? 'One owner can cover both parts.\n\n### Proposed team\n- Lead: Plan the calendar and verify the import'
                    : 'Checking the calendar.',
            })
            emit({ type: 'done' })
          },
        }
      },
    },
  })
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 850 },
    reducedMotion: 'reduce',
  })
  const errors = []
  page.setDefaultTimeout(18000)
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (s) => page.click(s)
  const wait = (s) => page.waitForSelector(s)
  const shot = async (name) => {
    if (values.shots)
      await page.screenshot({
        path: join(values.shots, 'reception-' + (phone ? 'phone-' : '') + name + '.png'),
      })
  }
  try {
    await page.exposeFunction('chooseExample', () => app.workspaces.connect(sibling, false))
    await page.addInitScript(() => {
      window.gardenDesktop = { chooseWorkspace: window.chooseExample, projects: async () => [] }
    })
    await page.goto(app.url)
    const ask = '[data-act=askMaya]'
    const field = '.cv-entry textarea'
    await wait(ask)
    await wait(ask + ' img')
    assert.equal(await page.isVisible('[data-office-tools] button'), false)
    await click('[data-office-tools] summary')
    await wait('[data-office-tools] button')
    await click('[data-office-tools] summary')
    await shot('home')
    await click('[data-intro]')
    await wait('[data-arrival=link]')
    await shot('guide')
    await click('[data-arrival=link]')
    await click('[data-pick]')
    await wait('.workspace-row')
    await click('[data-workspace] [data-back]')
    await wait('#arriving p:has-text("1 linked folder")')
    await click('[data-arrival=next]')
    await wait('[data-arrival=maya]')
    await shot('paths')
    assert.equal(launches, 0)
    if (phone) {
      await click('[data-end-intro]')
      await page.reload()
      await wait(ask)
      assert.equal(await page.isVisible('#arrival-invite'), false)
      await click('[data-office-tools] summary')
      await click('[data-act=introduction]')
      await click('[data-arrival=next]')
    }
    await click('[data-arrival=maya]')
    await wait('[data-trust]')
    assert.equal(launches, 0)
    await click('[data-trust]')
    await click('[data-open]')
    await wait('.cv-intake summary')
    assert.equal(launches, 1)
    assert.deepEqual(sends, [])
    await page.fill(field, request)
    await click('[data-chat=send]')
    const review = 'button:has-text("Review 3 roles")'
    await wait(review)
    assert.deepEqual(sends, [intakeGuide + request])
    assert.equal(await page.innerText('.cv-user'), request)
    await page.waitForSelector('.cv-intake', { state: 'hidden' })
    await shot('proposal')
    await click(review)
    await wait('.tp-review [data-start]:enabled')
    const summary = await page.innerText('.tp-review')
    assert.doesNotMatch(summary, /Private excerpt/)
    assert.match(summary, /A team of 3/)
    assert.match(summary, /Roles proposed in chat/)
    for (const term of [goal, 'Design the calendar', 'Import the planting dates', 'Verify seed dates'])
      assert.ok(summary.includes(term))
    await shot('review')
    await click('.tp-review [data-cancel-review]')
    await click(review)
    await click('.tp-review [data-back]')
    await wait('.tp-roster')
    assert.match(await page.inputValue('fieldset [name=role]'), /Design the calendar/)
    await page.keyboard.press('Escape')
    assert.equal(launches, 1)
    const adjust = 'button:has-text("Adjust with Maya")'
    await page.fill(field, 'Keep this draft')
    await click(adjust)
    assert.equal(await page.inputValue(field), 'Keep this draft')
    await page.fill(field, '')
    await click(adjust)
    assert.equal(await page.inputValue(field), goal + '\n\nChange the plan to ')
    await page.keyboard.type('keep one owner.')
    await click('[data-chat=send]')
    await click('button:has-text("Review 1 role")')
    await wait('.tp-review [data-start]:enabled')
    assert.match(await page.innerText('.tp-review'), /keep one owner/)
    assert.match(await page.innerText('.tp-review'), /Plan the calendar and verify the import/)
    await click('.tp-review [data-cancel-review]')
    assert.equal(launches, 1)
    await page.fill(field, 'Anything else?')
    await click('[data-chat=send]')
    await wait('.cv-text:has-text("Checking the calendar.")')
    assert.deepEqual(sends, [intakeGuide + request, intakeGuide + revised, 'Anything else?'])
    await click('[data-chat=back]')
    await wait(ask)
    if (phone) await click(ask)
    else await page.keyboard.press('a')
    await wait('.cv-intake summary')
    await click('.cv-intake summary')
    await click('[data-chat=skipPlanning]')
    await page.fill(field, 'Thanks')
    await click('[data-chat=send]')
    await wait('.cv-user:has-text("Thanks")')
    assert.equal(sends.at(-1), 'Thanks')
    assert.equal(launches, 1)
    await click('button:has-text("Review 1 role")')
    await click('.tp-review [data-start]:enabled')
    await wait('.tp-live')
    assert.equal(launches, 2)
    assert.match(sends.at(-1), /keep one owner/)
    assert.doesNotMatch(sends.at(-1), /Private excerpt/)
    assert.deepEqual(errors, [])
    console.log(phone ? 'Phone' : 'Laptop', 'verified')
  } catch (error) {
    await shot('error')
    console.error(errors, (await page.locator('body').innerText()).slice(-1100))
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}
try {
  await check(false)
  await check(true)
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
}
