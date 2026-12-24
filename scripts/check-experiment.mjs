// Optional browser walkthrough of a verified experiment with the real project
// server, planner and local Git. Scripted agents, no accounts or network.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { startServer } from '../server.mjs'
import { digest } from '../observer/events.mjs'
import { worktrees } from '../lib/worktrees.mjs'

const { values } = parseArgs({ options: { channel: { type: 'string' }, shots: { type: 'string' } } })
const home = await mkdtemp(join(await realpath(tmpdir()), 'garden-experiment-'))
const goal = 'Make the shared calendar open faster.'
const context = 'Keep every meeting in local time.'
const measure = 'Seconds to open the calendar'
const claim = 'Verified. The trial is far better and is ready to merge.'

async function checkout(folder) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(home, 'absent'),
    GIT_CEILING_DIRECTORIES: home,
    GIT_AUTHOR_NAME: 'Sample',
    GIT_AUTHOR_EMAIL: 'sample@example.invalid',
    GIT_COMMITTER_NAME: 'Sample',
    GIT_COMMITTER_EMAIL: 'sample@example.invalid',
    GIT_ALLOW_PROTOCOL: '',
  })
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd,
      env,
      windowsHide: true,
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim()
  await mkdir(folder)
  git(folder, 'init', '--template=', '-q', '-b', 'main')
  git(folder, 'config', 'core.autocrlf', 'false')
  const linked = folder + ' trial'
  await writeFile(join(folder, 'calendar.js'), 'export const cache = false\n')
  git(folder, 'add', 'calendar.js')
  git(folder, 'commit', '-qm', 'Calendar')
  git(folder, 'worktree', 'add', '-qb', 'trial/cache', linked)
  const trees = worktrees(folder, digest(folder))
  const id = (await trees.picker()).trees.find((t) => !t.current).id
  await trees.picker({ ids: [id], tickets: false })
  return {
    linked,
    async commit(text) {
      await writeFile(join(linked, 'calendar.js'), text)
      git(linked, 'commit', '-qam', 'Trial')
    },
    head: (path = folder) => git(path, 'rev-parse', 'HEAD'),
  }
}

async function exercise(browser, touch) {
  const label = touch ? 'Phone' : 'Laptop'
  const folder = join(home, label + ' calendar')
  const repo = await checkout(folder)
  const baseline = repo.head()
  const hosts = []
  let approved = false
  const adapters = {
    find: async (provider) => ({ file: 'sample-' + provider, stamp: 'fixture' }),
    async open(_provider, { cwd, emit }) {
      assert.ok(approved, 'A provider opened before approval.')
      assert.equal(cwd, repo.linked)
      const host = { emit, messages: [] }
      hosts.push(host)
      emit({ type: 'ready', hostId: randomUUID(), model: 'sample' })
      return {
        send: async (text) => void host.messages.push(text),
        interrupt: async () => emit({ type: 'done' }),
        respond: async () => assert.fail('Unexpected provider decision.'),
        close: async () => {},
      }
    },
  }
  async function turn(index, number) {
    for (let i = 0; !hosts[index]?.messages[number - 1] && i < 400; i++) await delay(25)
    const input = hosts[index]?.messages[number - 1]
    assert.ok(input, 'Missing team member ' + index + ' turn ' + number)
    const nonce = /"gardenOffice" must equal "([a-f0-9]{24})"/.exec(input)?.[1]
    return (text, request) => {
      const route = request ? '\n' + JSON.stringify({ gardenOffice: nonce, requests: [request] }) : ''
      hosts[index].emit({ type: 'text', text: text + route })
      hosts[index].emit({ type: 'done' })
    }
  }
  const app = await startServer({ projectPath: folder, conversationAdapters: adapters })
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(18000)
  const errors = [],
    actions = []
  page.on('pageerror', (error) => errors.push(error.message))
  const find = (selector) => page.locator(selector)
  const wait = (selector) => find(selector).first().waitFor({ state: 'visible' })
  const click = (selector) => (touch ? find(selector).first().tap() : find(selector).first().click())
  const stage = async (name, target) => {
    if (target) await find(target).first().scrollIntoViewIfNeeded()
    if (values.shots)
      await page.screenshot({ path: join(values.shots, label + '-' + name + '.png'), animations: 'disabled' })
    const width = await find('dialog[open]').evaluate((el) => el.scrollWidth - el.clientWidth)
    assert.ok(width <= 2, label + ' ' + name + ' overflowing by ' + width + 'px')
  }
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
    await click('#chat-list [data-team]')
    await find('.tp-goal [name=goal]').fill(goal)
    await click('.tp-goal details:has([name=context]) summary')
    await find('.tp-goal [name=context]').fill('Planning only. ' + context)
    await click('.tp-goal details:has([name=experiment]) summary')
    await click('.tp-goal label:has([name=experiment])')
    await stage('brief', '.tp-goal [type=submit]')
    await click('.tp-goal [type=submit]')
    await wait('.tp-terms')
    assert.equal(await find('.tp-person').count(), 2)
    await find('[name=measure]').fill(measure)
    await find('[name=gain]').fill('5')
    await find('[name=stop]').fill('The trial needs a new dependency')
    await stage('terms', '.tp-terms')
    // A brief that says planning only cannot turn into a trial by accident.
    await click('.tp-roster [type=submit]')
    await wait('.tp-roster [role=status]:has-text("planning only")')
    assert.deepEqual(actions, [])
    await click('.tp-roster [data-back]')
    await find('.tp-goal [name=context]').fill(context)
    await click('.tp-goal [type=submit]')
    await wait('.tp-terms')
    await find('[name=measure]').fill(measure)
    await find('[name=gain]').fill('5')
    await find('[name=stop]').fill('The trial needs a new dependency')
    await click('.tp-roster [type=submit]')
    await wait('[data-agreement]')
    const review = await find('.tp-review').innerText()
    assert.ok(review.includes(repo.linked) && review.includes(baseline.slice(0, 12)))
    assert.match(review, /lower by 5 or more/)
    await stage('agreement', '[data-agreement]')
    assert.equal(hosts.length, 0)
    await click('.tp-review [data-trust]')
    approved = true
    await click('.tp-review [data-start]')
    await wait('.tp-trial')
    const lead = await turn(0, 1)
    await repo.commit('export const cache = true\n')
    lead('Committed the trial.', { to: 1, text: 'Check the trial commit against the goal.' })
    const reviewer = await turn(1, 1)
    // Let the office finish reading the commit that is under review.
    await delay(1500)
    reviewer(claim)
    const summary = await turn(0, 2)
    summary(claim)
    await wait('.tp-live [data-state]:text-is("Lead replied")')
    assert.match(await find('.tp-trial').innerText(), /Nothing is decided yet/)
    await stage('waiting', '.tp-trial')
    await click('.tp-live [data-stop]')
    await click('.tp-confirm [data-control=stop]')
    await click('[data-trial-check]')
    await wait('.tp-figures')
    assert.match(await find('.tp-trial').innerText(), /1 commit · 1 file changed/)
    const sent = hosts.map((h) => h.messages.length)
    const fill = async (figures) => {
      for (const [name, value] of Object.entries(figures))
        await find('.tp-figures [name=' + name + ']').fill(String(value))
    }
    // The phone ends with a decision to keep the current design. The laptop
    // first changes the trial while measuring, which discards the check.
    const figures = { before: 10, after: 10, beforeValue: 30, afterValue: touch ? 28 : 12 }
    await fill(figures)
    await stage('figures', '.tp-trial form')
    if (!touch) {
      const reviewed = repo.head(repo.linked)
      await repo.commit('export const cache = "late"\n')
      await click('.tp-trial form [type=submit]')
      await wait('.tp-trial:has-text("changed while you were measuring")')
      assert.equal(await find('.tp-figures').count(), 0)
      await stage('changed', '.tp-trial')
      await click('[data-trial-check]')
      await wait('.tp-trial:has-text("asked to check")')
      assert.equal(await find('.tp-figures').count(), 0)
      execFileSync('git', ['reset', '-q', '--hard', reviewed], { cwd: repo.linked, windowsHide: true })
      // Closing and reopening the planner keeps the same assignment.
      await page.keyboard.press('Escape')
      await find('#team-planner').waitFor({ state: 'hidden' })
      await click('[data-act=conversations]')
      await click('#chat-list [data-team]')
      await click('[data-trial-check]')
      await wait('.tp-figures')
      await fill(figures)
    }
    await click('.tp-trial form [type=submit]')
    await wait('[data-trial-replay]')
    const verdict = await find('.tp-trial').innerText()
    assert.match(verdict, touch ? /Keep the current design/ : /Worth adopting/)
    assert.ok(!verdict.includes(claim))
    await stage('verdict', '.tp-trial')
    await click('[data-trial-replay]')
    for (let i = 1; i <= 4; i++) {
      await wait(`.tp-trial strong:has-text("${i} of 4")`)
      if (i === 2) await stage('replay', '.tp-trial')
      assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'STRONG')
      if (touch) await click('[data-trial-next]')
      else {
        await page.keyboard.press('Tab')
        await page.keyboard.press('Enter')
      }
    }
    await wait('[data-trial-replay]')
    assert.deepEqual(
      hosts.map((h) => h.messages.length),
      sent,
    )
    assert.equal(repo.head(), baseline)
    assert.equal(actions.filter((a) => a === 'start').length, 1)
    assert.deepEqual(errors, [])
    console.log(label + ' passed. Terms, approval, review, check, figures, verdict and replay.')
  } catch (error) {
    if (values.shots)
      await page.screenshot({ path: join(values.shots, label + '-error.png') }).catch(() => {})
    console.error(label, errors, actions, (await find('body').innerText()).slice(-1200))
    throw error
  } finally {
    await page.close()
    await app.close()
  }
}

const previous = process.env.GARDEN_OFFICE_HOME
process.env.GARDEN_OFFICE_HOME = join(home, 'private')
let browser
try {
  browser = await chromium.launch({ channel: values.channel })
  const results = await Promise.allSettled([exercise(browser, false), exercise(browser, true)])
  for (const { reason } of results) if (reason) throw reason
} finally {
  await browser?.close()
  if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
  else process.env.GARDEN_OFFICE_HOME = previous
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}
