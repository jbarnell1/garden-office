// Optional browser smoke with the real project server, team planner, budget
// and message routing. Provider processes and accounts are never used.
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
import { worktrees } from '../lib/worktrees.mjs'
import { digest } from '../observer/events.mjs'

const { values } = parseArgs({
  options: {
    channel: { type: 'string' },
    shots: { type: 'string' },
    worktrees: { type: 'boolean' },
    workspace: { type: 'boolean' },
  },
})
assert.ok(
  !(values.worktrees && values.workspace),
  'Choose automatic worktrees or manual workspace placement.',
)
const home = await mkdtemp(join(await realpath(tmpdir()), 'garden-planner-'))
const typo = 'Fix the typo in the planner button label.'
const hint = 'Keep the existing keyboard shortcut.'
const goal = 'Check the calendar for overlapping meetings and add a boundary test.'
const context = 'Meetings may touch at an endpoint. Keep the calendar in local time.'
const providers = ['claude', 'codex', 'claude']
const testTask = 'Check the back-to-back meeting rule with a pair of adjacent slots.'
const result = '09:00–10:00 and 10:00–11:00 are adjacent. The strict overlap test passes.'
const reviewTask = 'Check the strict comparison independently against the calendar rule.'
const verdict = 'Verified both boundaries. Adjacent slots pass, and a one-minute overlap fails.'
const summary = 'The calendar allows adjacent meetings. Both boundary checks passed independent review.'

// Optional --worktrees. A single clean, explicitly connected worktree on
// the same commit. No clone, network access or existing Git repository.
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
  const git = (...args) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: folder,
      env,
      windowsHide: true,
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim()
  git('init', '--template=', '-q', '-b', 'main')
  assert.equal(await realpath(git('rev-parse', '--show-toplevel')), folder)
  git('config', 'core.autocrlf', 'false')
  const linked = folder + ' branch'
  const branch = 'feature/calendar'
  const original = 'export const startHour = 9\n'
  await writeFile(join(folder, 'calendar.js'), original)
  git('add', 'calendar.js')
  git('commit', '-qm', 'Calendar')
  git('worktree', 'add', '-qb', branch, linked)
  const trees = worktrees(folder, digest(folder))
  const id = (await trees.picker()).trees.find((t) => !t.current).id
  await trees.picker({ ids: [id], tickets: false })
  return {
    linked,
    id,
    branch,
    head: git('rev-parse', 'HEAD'),
    dirty: (value) => writeFile(join(linked, 'calendar.js'), value ? 'changed\n' : original),
  }
}

function fixture(folder, tree) {
  const hosts = []
  const solo = []
  let approved
  const adapters = {
    find: async (provider) => ({ file: 'sample-' + provider, stamp: 'fixture' }),
    async open(provider, { cwd, signal, emit }) {
      assert.ok(approved)
      const ordinary = approved === 'solo'
      assert.equal(cwd, !ordinary && tree && hosts.length === 1 ? tree.linked : folder)
      assert.equal(provider, ordinary ? 'codex' : providers[hosts.length])
      const host = { emit, signal, closed: 0, messages: [] }
      if (ordinary) {
        solo.push(host)
        approved = undefined
      } else hosts.push(host)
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
    solo,
    adapters,
    turn,
    approve(scope) {
      approved = scope
    },
  }
}

async function exercise(browser, touch) {
  const label = touch ? 'Phone' : 'Laptop'
  const folder = join(home, label + ' calendar')
  await mkdir(folder)
  const tree = values.worktrees ? await checkout(folder) : undefined
  const workspace = values.workspace ? { linked: join(home, label + ' service') } : undefined
  const { hosts, solo, adapters, turn, approve } = fixture(folder, tree ?? workspace)
  const launch = () =>
    startServer({ projectPath: folder, native: !!workspace, conversationAdapters: adapters })
  let app = await launch()
  if (workspace) {
    await mkdir(workspace.linked)
    const picked = await app.workspaces.connect(workspace.linked)
    assert.equal(picked.status, 'ok')
    workspace.id = picked.id
  }
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: touch ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  })
  const errors = [],
    actions = [],
    previews = []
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
    const width = await find('dialog[open]').evaluate((el) => {
      const surface = el.querySelector('.hq-panel') ?? el
      return surface.scrollWidth - surface.clientWidth
    })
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
      if ([typo, hint].some((text) => request.postData()?.includes(text))) {
        errors.push('Unsent planner text left the browser.')
        return route.abort()
      }
      if (request.url() === app.url + 'api/team') {
        const { action } = request.postDataJSON()
        if (action === 'preview') previews.push(request.postDataJSON().members)
        if (action !== 'status') actions.push(action)
      }
      return route.continue()
    })
    await page.goto(app.url)
    await click('[data-act=conversations]')
    await planner()
    // One owner uses the normal conversation path. Back preserves the brief
    // and connecting prepares an editable draft without dispatching a turn.
    await find('.tp-goal [name=goal]').fill(typo)
    await click('.tp-goal details:has([name=context]) summary')
    await find('.tp-goal [name=context]').fill(hint)
    await click('.tp-goal [type=submit]')
    await wait('.chat-launch')
    assert.equal(await find('.tp-roster').count(), 0)
    await click('[data-back-draft]')
    assert.equal(await find('.tp-goal [name=goal]').inputValue(), typo)
    assert.equal(await find('.tp-goal [name=context]').inputValue(), hint)
    assert.equal(await find('.tp-goal [name=size]').inputValue(), 'auto')
    if (touch) await find('.tp-goal [name=size]').selectOption('1')
    await click('.tp-goal [type=submit]')
    await click('.chat-launch label[data-provider=codex]')
    await click('[data-preview]')
    await wait('[data-trust]')
    assert.ok(await find('[data-open]').isDisabled())
    assert.equal(solo.length, 0)
    await click('[data-trust]')
    approve('solo')
    await click('[data-open]')
    const entry = find('#conversation .cv-entry textarea')
    await entry.waitFor()
    assert.ok(await entry.isEditable())
    assert.equal(await entry.inputValue(), typo + '\n\n' + hint)
    await shot('solo')
    await click('[data-chat=end]')
    await click('.cv-danger')
    await entry.waitFor({ state: 'hidden' })
    assert.equal(solo.length, 1)
    assert.deepEqual(solo[0].messages, [])
    assert.equal(solo[0].closed, 1)
    assert.deepEqual(actions, [])
    // Let the camera finish leaving the solo desk before entering HQ.
    for (let retry = 0; retry < 20 && !(await find('#hq-visit').count()); retry++) {
      await delay(200)
      await page.keyboard.press('q')
    }
    await click('#hq-visit [data-purpose]')
    await click('#headquarters [data-plan]')
    await find('#headquarters textarea:not([data-reference])').fill(typo + ' Then get an independent review.')
    await click('#headquarters [data-brief]')
    await wait('.hq-panel .tp-review')
    assert.deepEqual(actions, ['preview'])
    assert.equal(await find('.tp-review [data-trust]').count(), 0)
    await click('.tp-review [data-back]')
    assert.equal(await find('.tp-person').count(), 2)
    await click('.tp-roster [data-back]')
    await find('.tp-goal [name=goal]').fill(goal)
    await click('.tp-goal [data-back-draft]')
    await wait('#headquarters textarea:not([data-reference])')
    assert.equal(await find('#headquarters textarea:not([data-reference])').inputValue(), goal)
    await click('#headquarters [data-brief]')
    await wait('.hq-panel .tp-review')
    await click('.tp-review [data-back]')
    await click('.tp-roster [data-back]')
    await wait('.hq-panel .tp-goal')
    await click('.tp-goal details:has([name=context]) summary')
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
    if (workspace) {
      for (const draft of previews) assert.ok(draft.every((m) => m.tree === null && !m.workspace))
      const specialist = people.nth(1)
      await click(specialist.locator('summary'))
      const choice = specialist.locator('[name=tree]')
      assert.equal(await choice.inputValue(), '')
      await choice.selectOption(workspace.id)
      await click(specialist.locator('summary'))
      assert.ok((await specialist.locator('.tp-tree').innerText()).includes(workspace.linked))
    }
    if (tree) {
      const specialist = people.nth(1)
      const choice = specialist.locator('[name=tree]')
      const autoBadge = specialist.locator('[data-auto]')
      await autoBadge.waitFor()
      assert.equal(await choice.inputValue(), tree.id)
      assert.ok((await autoBadge.innerText()).includes(tree.branch))
      if (touch) {
        await click(specialist.locator('summary'))
        await choice.selectOption('')
        await click('[data-check-trees]')
        await wait('[data-check-trees]:enabled')
        assert.equal(await choice.inputValue(), '')
        await choice.selectOption(tree.id)
        await click(specialist.locator('summary'))
      }
      await click('[data-auto-trees]')
      assert.equal(await choice.inputValue(), touch ? tree.id : '')
      await click('[data-auto-trees]')
      await wait('[data-check-trees]:enabled')
      assert.equal(await choice.inputValue(), tree.id)
      assert.equal(await autoBadge.count(), touch ? 0 : 1)
      if (!touch) {
        await tree.dirty(true)
        await click('.tp-roster [type=submit]')
        await wait('.tp-roster [role=status]:has-text("automatic folder")')
        assert.equal(hosts.length, 0)
        await tree.dirty(false)
        await click('[data-check-trees]')
        await wait('[data-check-trees]:enabled')
        assert.equal(await find('.tp-roster [role=status]').textContent(), '')
      }
    }
    assert.equal(await find('.tp-budget').isVisible(), false)
    await click('.tp-advanced summary')
    await find('.tp-budget [name=minutes]').fill('15')
    await find('.tp-budget [name=turns]').fill('8')
    await stage('roster')
    assert.equal(hosts.length, 0)
    await click('.tp-roster [type=submit]')
    await wait('.tp-review')
    if (workspace) {
      const planned = previews.at(-1)
      assert.equal(planned[1].tree, workspace.id)
      assert.deepEqual(
        planned.map((m) => !!m.workspace),
        [false, true, false],
      )
      assert.ok(planned.every((m) => !m.autoTree))
      assert.ok((await find('.tp-review').innerText()).includes(workspace.linked))
    }
    if (tree) {
      const planned = previews.at(-1)
      assert.equal(planned[1].tree, tree.id)
      assert.deepEqual(
        planned.map((m) => !!m.autoTree),
        [false, !touch, false],
      )
      if (touch) assert.ok(!('autoBranch' in planned[1] || 'autoHead' in planned[1]))
      else {
        assert.equal(planned[1].autoBranch, tree.branch)
        assert.equal(planned[1].autoHead, tree.head)
        assert.ok((await find('.tp-review').innerText()).includes(tree.branch))
      }
    }
    assert.equal(await find('.tp-location').count(), 2)
    assert.match(await find('.tp-review').innerText(), /8 turns total · 15 minutes/)
    assert.ok(await find('.tp-review [data-start]').isDisabled())
    assert.equal(hosts.length, 0)
    await stage('review')
    await click('.tp-review [data-trust]')
    assert.ok(await find('.tp-review [data-start]').isEnabled())
    const checks = Array(tree && !touch ? 4 : 3).fill('preview')
    assert.deepEqual(actions, checks)
    assert.equal(hosts.length, 0)
    approve('team')
    await click('.tp-review [data-start]')
    await wait('.hq-panel .tp-live')
    if (tree) assert.match(await find('.tp-members button').nth(1).innerText(), /Worktree 1/)
    if (workspace)
      assert.ok((await find('.tp-members button').nth(1).innerText()).includes(label + ' service'))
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
    await click('.tp-usage summary')
    assert.match(await find('[data-counts]').innerText(), /3 of 8 turns left/)
    await stage('returned')
    // Visit HQ during the illustrated return. Feedback requires an actual
    // result and a human choice. No feedback action should send a turn.
    await page.keyboard.press('Escape')
    await find('#team-planner').waitFor({ state: 'hidden' })
    await click('#hq-visit [data-purpose]')
    await click('#headquarters [data-hq-people]')
    await wait('[data-practice-member="0"]')
    assert.equal(await find('[data-practice-member]').count(), 3)
    await stage('practice')
    await click('[data-practice-member="1"]')
    await click('[name=rating][value=useful]')
    await find('[name=reason]').selectOption('defect')
    assert.equal(await find('[name=rememberName]').isChecked(), false)
    await click('[name=rememberName]')
    await stage('feedback')
    await click('[data-practice-save]')
    await wait('[data-practice-member="1"]:has-text("Useful")')
    await click('[data-practice-tab="people"]')
    const specialist = find('[data-practice-person="0"]')
    assert.ok((await specialist.innerText()).includes(names[1]))
    await click(specialist)
    await click('#people-practice summary:has-text("Review evidence")')
    await wait('#people-practice .pp-history:has-text("Defect caught")')
    await click('#people-practice summary:has-text("Take a card")')
    const localCard = await find('#people-practice textarea').inputValue()
    assert.ok(localCard.includes(names[1]))
    await click('[data-preference=retired]')
    await wait('[data-practice-person="0"]:has-text("Retired")')
    await click(specialist)
    await click('[data-preference=normal]')
    await wait('[data-practice-person="0"]:has-text("Available")')
    await click('[data-bring-specialist]')
    await find('[data-bring-card] textarea').fill(localCard)
    await wait('[data-preview]:has-text("already here")')
    await find('[data-bring-card] textarea').fill(
      'Ren · Architect · claude · 4 useful · 1 rework · 0 repeated',
    )
    await click('[data-bring-card] button')
    await wait('[data-practice-person="1"]:has-text("On call")')
    await click('[data-practice-week]')
    await wait('#people-practice p:has-text("Too few")')
    await stage('retrospective')
    await click('[data-practice-back]')
    await click('[data-practice-back]')
    await click('#headquarters [data-visit]:text-is("See the team")')
    await wait('.hq-panel .tp-live')
    assert.deepEqual(
      hosts.map((h) => h.messages.length),
      [3, 1, 1],
    )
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
    if (touch) {
      // Simulate leaving after Stop without dismissing the last assignment.
      await page.goto('about:blank')
      await app.close()
      app = await launch()
      await page.goto(app.url)
      await click('[data-act=conversations]')
      await planner()
      await click('.tp-recovery summary')
      await stage('recovered')
      assert.equal(await find('.tp-recovery .tp-seat').count(), 3)
      const saved = await find('#team-planner').innerText()
      assert.match(saved, /The lead replied/)
      assert.ok(![goal, context, summary, ...names].some((value) => saved.includes(value)))
      await click('[data-new-plan]')
      assert.equal(await find('.tp-goal [name=context]').inputValue(), '')
      assert.equal(await find('.tp-goal [name=goal]').inputValue(), '')
      await page.keyboard.press('Escape')
      await click('[data-act=conversations]')
      await planner()
      await click('details:has([data-forget-summary]) summary')
      await click('[data-forget-summary]')
      assert.deepEqual(
        hosts.map((host) => host.messages.length),
        [3, 1, 1],
      )
    } else {
      await click('[data-control=dismiss]')
      await find('#team-planner').waitFor({ state: 'hidden' })
      await click('[data-act=conversations]')
      await planner()
    }
    await wait('.tp-goal')
    assert.equal(await find('.tp-goal [name=goal]').inputValue(), '')
    assert.deepEqual(actions, [...checks, 'start', 'pause', 'resume', 'stop', touch ? 'forget' : 'dismiss'])
    assert.deepEqual(errors, [])
    console.log(
      label +
        ' passed. Unsent solo draft, trust gate, three desks, both providers, pause, return, review, private feedback, desk visit, stop and ' +
        (touch ? 'recovery.' : 'dismissal.'),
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
