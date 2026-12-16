// Optional browser smoke with the real project server, team planner, budget
// and message routing. Provider processes and accounts are never used.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const home = await mkdtemp(join(await realpath(tmpdir()), 'garden-planner-'))
const goal = 'Check the calendar for overlapping meetings and add a boundary test.'
const context = 'Meetings may touch at an endpoint. Keep the calendar in local time.'
const providers = ['claude', 'codex', 'claude']
const testTask = 'Check the back-to-back meeting rule with a pair of adjacent slots.'
const result = '09:00–10:00 and 10:00–11:00 are adjacent. The strict overlap test passes.'
const reviewTask = 'Check the strict comparison independently against the calendar rule.'
const verdict = 'Verified both boundaries. Adjacent slots pass, and a one-minute overlap fails.'
const summary = 'The calendar allows adjacent meetings. Both boundary checks passed independent review.'

function fixture(folder) {
  const hosts = []
  let approved = false
  const adapters = {
    find: async (provider) => ({ file: 'sample-' + provider, stamp: 'fixture' }),
    async open(provider, { cwd, signal, emit }) {
      assert.ok(approved)
      assert.equal(cwd, folder)
      assert.equal(provider, providers[hosts.length])
      const host = { emit, signal, closed: 0, messages: [] }
      hosts.push(host)
      emit({ type: 'ready', hostId: randomUUID(), model: provider === 'codex' ? 'gpt-5' : 'claude-sonnet-4' })
      return {
        async send(text) {
          host.messages.push(text)
        },
        async interrupt() {
          emit({ type: 'done' })
        },
        async respond() {
          assert.fail('Unexpected provider decision.')
        },
        async close() {
          host.closed++
        },
      }
    },
  }
  // Wait for the actual provider input. Only use the nonce and sender
  // delivered by this particular turn, never a guessed internal identifier.
  async function turn(index, number, inbox) {
    for (let i = 0; !hosts[index]?.messages[number - 1] && i < 400; i++) await delay(25)
    const host = hosts[index]
    const input = host?.messages[number - 1]
    assert.ok(input, 'Missing team member ' + index + ' turn ' + number)
    assert.ok(input.startsWith('Garden Office assignment for team member ' + index + '.'))
    const data = JSON.parse(input.split('\n').find((line) => line.startsWith('{"goal":')))
    assert.equal(data.goal, goal)
    assert.equal(data.context, context)
    assert.deepEqual(
      data.members.map((member) => member.provider),
      providers,
    )
    assert.deepEqual(data.inbox, inbox)
    const nonce = /"gardenOffice" must equal "([a-f0-9]{24})"/.exec(input)?.[1]
    return (text, request) => {
      host.emit({ type: 'text', text })
      if (request) {
        assert.ok(nonce)
        const route = JSON.stringify({ gardenOffice: nonce, requests: [request] })
        host.emit({ type: 'text', text: '\n' + route.slice(0, 20) })
        host.emit({ type: 'text', text: route.slice(20) + (number === 2 ? '\r\n' : '') })
      }
      host.emit({ type: 'done' })
    }
  }
  return {
    hosts,
    adapters,
    turn,
    approve() {
      approved = true
    },
  }
}

async function exercise(browser, touch) {
  const label = touch ? 'Phone' : 'Laptop'
  const folder = join(home, label + ' calendar')
  await mkdir(folder)
  const { hosts, adapters, turn, approve } = fixture(folder)
  const app = await startServer({ projectPath: folder, conversationAdapters: adapters })
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  const errors = [],
    actions = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(18000)
  const find = (selector) => page.locator(selector)
  const wait = (selector) => find(selector).waitFor({ state: 'visible' })
  const click = (target) => {
    const locator = typeof target === 'string' ? find(target) : target
    return touch ? locator.tap() : locator.click()
  }
  const shot = async (name) => {
    if (!values.shots) return
    if (touch) await delay(400)
    else if (name === 'lead' || name === 'worker') await delay(1000)
    await page.screenshot({ path: join(values.shots, label + '-' + name + '.png'), animations: 'disabled' })
  }
  const stage = async (name) => {
    await shot(name)
    const width = await find('dialog[open]').evaluate((el) => el.scrollWidth - el.clientWidth)
    assert.ok(width <= 2, label + ' ' + name + ' overflowing by ' + width + 'px')
  }
  const planner = async () => click('#chat-list [data-team]')
  try {
    await page.route('**/*', async (route) => {
      const request = route.request()
      if (!request.url().startsWith(app.url)) {
        errors.push('Non-local request blocked.')
        return route.abort()
      }
      if (request.url() === app.url + 'api/team') {
        const { action } = request.postDataJSON()
        if (action !== 'status') actions.push(action)
      }
      return route.continue()
    })
    await page.goto(app.url)
    await click('[data-act=conversations]')
    await planner()
    await find('.tp-goal [name=goal]').fill(goal)
    await click('.tp-goal summary')
    await find('.tp-goal [name=context]').fill(context)
    await find('.tp-goal [name=size]').selectOption('3')
    await click('.tp-goal [type=submit]')
    await wait('.tp-roster')
    const people = find('.tp-person')
    assert.equal(await people.count(), 3)
    const names = []
    for (const [index, provider] of providers.entries()) {
      const person = people.nth(index)
      const select = person.locator('[name=provider]')
      if ((await select.inputValue()) !== provider) {
        await click(person.locator('summary'))
        await select.selectOption(provider)
        await click(person.locator('summary'))
      }
      names.push(await person.locator('[name=nickname]').inputValue())
    }
    assert.equal(new Set(names).size, 3)
    await find('.tp-budget [name=minutes]').fill('15')
    await find('.tp-budget [name=turns]').fill('8')
    await stage('roster')
    assert.equal(hosts.length, 0)
    await click('.tp-roster [type=submit]')
    await wait('.tp-review')
    assert.equal(await find('.tp-location').count(), 2)
    assert.match(await find('.tp-review').innerText(), /8 turns total · 15 minutes/)
    assert.ok(await find('.tp-review [data-start]').isDisabled())
    assert.equal(hosts.length, 0)
    await stage('review')
    await click('.tp-review [data-trust]')
    assert.ok(await find('.tp-review [data-start]').isEnabled())
    assert.deepEqual(actions, ['preview'])
    assert.equal(hosts.length, 0)
    approve()
    await click('.tp-review [data-start]')
    await wait('.tp-live')
    const lead = await turn(0, 1, [])
    assert.equal(hosts.length, 1)
    lead('I’ll ask for a boundary test.', { to: 1, text: testTask })
    const helper = await turn(1, 1, [{ from: 0, text: testTask }])
    assert.equal(hosts.length, 2)
    await click('[data-control=pause]')
    await wait('.tp-live [data-state]:text-is("Team paused")')
    helper(result)
    const handoff = find('.tp-events details').filter({ hasText: result })
    await click(handoff.locator('summary'))
    assert.equal(await handoff.locator('p').innerText(), result)
    await handoff.locator('p').scrollIntoViewIfNeeded()
    assert.deepEqual(
      hosts.map((h) => h.messages.length),
      [1, 1],
    )
    await stage('paused')
    await click('[data-control=resume]')
    const requestReview = await turn(0, 2, [{ from: 1, text: result }])
    requestReview('The test is ready for review.', { to: 2, text: reviewTask })
    const reviewer = await turn(2, 1, [{ from: 0, text: reviewTask }])
    reviewer(verdict)
    const finish = await turn(0, 3, [{ from: 2, text: verdict }])
    finish(summary)
    const final = find('.tp-events details').filter({ hasText: summary })
    await click(final.locator('summary'))
    assert.equal(await final.locator('p').innerText(), summary)
    await final.locator('p').scrollIntoViewIfNeeded()
    assert.deepEqual(
      hosts.map((h) => h.messages.length),
      [3, 1, 1],
    )
    assert.match(await find('[data-counts]').innerText(), /3 of 8 turns left/)
    await stage('returned')
    await click(find('.tp-members button').nth(1))
    await wait('#conversation .cv-who strong')
    assert.equal(await find('#conversation .cv-who strong').innerText(), names[1])
    await wait('.cv-feed:has-text("strict overlap test passes")')
    assert.doesNotMatch(await find('.cv-feed').innerText(), /Garden Office assignment|gardenOffice/)
    await shot('worker')
    await click('[data-chat=team]')
    await wait('.tp-live')
    await stage('live')
    await click(find('.tp-members button').first())
    await wait('.cv-feed:has-text("Both boundary checks passed independent review")')
    assert.equal(await find('#conversation .cv-who strong').innerText(), names[0])
    await shot('lead')
    const feed = await find('.cv-feed').innerText()
    assert.ok(
      !/Garden Office assignment|gardenOffice/.test(feed),
      'Private routing instructions appeared at the lead desk.',
    )
    assert.ok(feed.includes('Team request · ' + names[1]) && feed.includes('Team request · ' + names[2]))
    await click('[data-chat=switch]')
    await planner()
    await click('.tp-live [data-stop]')
    await click('.tp-confirm [data-cancel]')
    assert.ok(hosts.every((h) => !h.closed))
    await click('.tp-live [data-stop]')
    await click('.tp-confirm [data-control=stop]')
    await wait('.tp-live [data-control=dismiss]')
    assert.ok(hosts.every((h) => h.closed === 1 && h.signal.aborted))
    await stage('stopped')
    await click('[data-control=dismiss]')
    await find('#team-planner').waitFor({ state: 'hidden' })
    await click('[data-act=conversations]')
    await planner()
    await wait('.tp-goal')
    assert.equal(await find('.tp-goal [name=goal]').inputValue(), '')
    assert.deepEqual(actions, ['preview', 'start', 'pause', 'resume', 'stop', 'dismiss'])
    assert.deepEqual(errors, [])
    console.log(
      label +
        ' passed. Trust gate, three desks, both providers, pause, return, review, desk visit, stop and dismiss.',
    )
  } catch (error) {
    await shot('error')
    console.error(label, errors, actions, (await find('body').innerText()).slice(-900))
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}

const previous = process.env.GARDEN_OFFICE_HOME
let browser
try {
  process.env.GARDEN_OFFICE_HOME = join(home, 'settings')
  browser = await chromium.launch({ channel: values.channel, headless: true })
  await exercise(browser, false)
  await exercise(browser, true)
} finally {
  await browser?.close()
  if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = previous
  await rm(home, { recursive: true, force: true, maxRetries: 3 })
}
