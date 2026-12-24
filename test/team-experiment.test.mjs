import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { digest } from '../observer/events.mjs'
import { conversations } from '../lib/conversations.mjs'
import { experimentCheckout } from '../lib/experiment-checkout.mjs'
import { teams } from '../lib/team.mjs'
import { teamRecovery } from '../lib/team-recovery.mjs'
import { worktrees } from '../lib/worktrees.mjs'
import { experimentProblem, experimentVerdict, validFigures } from '../public/contracts-experiment.js'
import { agreement, experimentStory } from '../public/team-experiment.js'
import { recoveryPanel } from '../public/team-planner.js'

const tree = digest('trial')
const terms = {
  tree,
  measure: 'Seconds to load the calendar',
  better: 'lower',
  gain: 5,
  cases: 10,
  stop: 'The trial needs a new dependency',
}
const better = { before: 9, after: 10, beforeValue: 30, afterValue: 20 }

test('terms need one linked trial folder, a reviewer and bounded single-line values', () => {
  const pair = [{ tree }, { tree }]
  assert.equal(experimentProblem(terms, pair), undefined)
  const invalid = [
    [{ ...terms, approve: true }, pair, 'terms'],
    [{ ...terms, stop: undefined }, pair, 'stop'],
    [{ ...terms, tree: null }, pair, 'tree'],
    [terms, [{ tree }], 'reviewer'],
    [terms, [{ tree: null }, { tree }], 'tree'],
    [terms, [{ tree, autoTree: true }, { tree }], 'tree'],
    [terms, [{ tree, workspace: true }, { tree }], 'tree'],
    [{ ...terms, measure: 'Two\nlines' }, pair, 'measure'],
    [{ ...terms, measure: ' ' }, pair, 'measure'],
    [{ ...terms, better: 'faster' }, pair, 'measure'],
    [{ ...terms, gain: 0 }, pair, 'gain'],
    [{ ...terms, cases: 1.5 }, pair, 'cases'],
    [{ ...terms, stop: 'x'.repeat(241) }, pair, 'stop'],
  ]
  for (const [value, members, issue] of invalid) assert.equal(experimentProblem(value, members), issue)
  for (const value of [null, [], 'terms']) assert.equal(experimentProblem(value, pair), 'terms')
})

test('only the approved rule decides, and missing or impossible figures are refused', () => {
  const change = { commits: 1 }
  const decide = (values, t = terms, c = change) => experimentVerdict(t, { ...better, ...values }, c).decision
  assert.equal(decide({}), 'adopt')
  assert.equal(decide({ afterValue: 25 }), 'adopt')
  assert.equal(decide({ afterValue: 26 }), 'keep')
  assert.equal(decide({ afterValue: 40 }), 'keep')
  assert.equal(decide({ after: 8 }), 'keep')
  assert.equal(decide({}, terms, { commits: 0 }), 'keep')
  assert.equal(decide({}, { ...terms, better: 'higher' }), 'keep')
  assert.equal(decide({ beforeValue: 20, afterValue: 30 }, { ...terms, better: 'higher' }), 'adopt')
  assert.ok(validFigures(better, terms))
  for (const change of [
    { after: 11 },
    { before: -1 },
    { afterValue: NaN },
    { beforeValue: '30' },
    { note: 1 },
  ])
    assert.equal(validFigures({ ...better, ...change }, terms), false)
  const { afterValue, ...missing } = better
  assert.equal(afterValue, 20)
  assert.equal(validFigures(missing, terms), false)
})

async function until(read, label) {
  const deadline = Date.now() + 8000
  do {
    const value = await read()
    if (value) return value
    await delay(10)
  } while (Date.now() < deadline)
  assert.fail('Timed out waiting for ' + label)
}

// A disposable repository with one real linked worktree. Every agent is a
// script. No account, network, remote or existing repository is involved.
async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-experiment-'))
  const root = join(base, 'calendar')
  const linked = join(base, 'calendar trial')
  const home = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(base, 'private')
  await mkdir(root)
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(base, 'absent'),
    GIT_CEILING_DIRECTORIES: base,
    GIT_ALLOW_PROTOCOL: '',
  })
  for (const role of ['AUTHOR', 'COMMITTER']) {
    env['GIT_' + role + '_NAME'] = 'Sample'
    env['GIT_' + role + '_EMAIL'] = 'sample@example.invalid'
  }
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd,
      env,
      windowsHide: true,
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim()
  const write = (path, text) => writeFile(join(path, 'calendar.js'), text)
  git(root, 'init', '--template=', '-q', '-b', 'main')
  git(root, 'config', 'core.autocrlf', 'false')
  await write(root, 'export const load = 30\n')
  git(root, 'add', 'calendar.js')
  git(root, 'commit', '-qm', 'Calendar')
  git(root, 'worktree', 'add', '-qb', 'trial/cache', linked)
  const project = digest(root)
  const connections = worktrees(root, project)
  const id = (await connections.picker()).trees.find((row) => !row.current).id
  await connections.picker({ ids: [id], tickets: false })
  const hosts = []
  const adapters = {
    find: async (provider) => ({ file: 'sample-' + provider, stamp: 'fixture' }),
    async open(provider, { cwd, emit }) {
      assert.equal(cwd, linked)
      const host = { emit, messages: [], closed: 0 }
      hosts.push(host)
      emit({ type: 'ready', hostId: randomUUID() })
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
  const chats = conversations(connections, project, adapters)
  const storage = { root, project }
  // Expose the background reading so a test never has to guess its timing.
  const checkout = experimentCheckout(connections)
  let reading
  const observed = { ...checkout, trial: (scope) => (reading = checkout.trial(scope)) }
  const team = teams(chats, undefined, storage, observed)
  t.after(async () => {
    await team.close()
    await chats.close()
    if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = home
    await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  const plan = {
    goal: 'Make the calendar load faster.',
    context: 'Keep local time.',
    members: [
      { name: 'Maya', role: 'Lead', provider: 'claude', tree: id, seat: 1 },
      { name: 'Fern', role: 'Independent reviewer', provider: 'codex', tree: id, seat: 2 },
    ],
    turns: 6,
    minutes: 5,
    experiment: { ...terms, tree: id },
  }
  const status = async () => (await team.request({ action: 'status' })).team
  async function turn(index, number) {
    await until(() => hosts[index]?.messages[number - 1], 'member ' + index + ' turn ' + number)
    const input = hosts[index].messages[number - 1]
    const nonce = /"gardenOffice" must equal "([a-f0-9]{24})"/.exec(input)?.[1]
    return (text, request) => {
      const route = request ? '\n' + JSON.stringify({ gardenOffice: nonce, requests: [request] }) : ''
      hosts[index].emit({ type: 'text', text: text + route })
      hosts[index].emit({ type: 'done' })
    }
  }
  const commit = async (value, path = linked) => {
    await write(path, `export const load = ${value}\n`)
    git(path, 'commit', '-qam', 'Load ' + value)
  }
  const preview = (extra) => team.request({ action: 'preview', ...plan, ...extra })
  async function start() {
    const review = await preview()
    assert.equal(review.status, 'ok')
    const result = await team.request({ action: 'start', confirm: review.confirm, trusted: true })
    assert.equal(result.status, 'ok')
    return { review, id: result.team.id }
  }
  async function stop(teamId) {
    await team.request({ action: 'stop', id: teamId })
    return until(async () => {
      const current = await status()
      return current.finished && current
    }, 'team to close')
  }
  // The lead commits a trial, the reviewer replies, then the lead sums up.
  async function work({ change = () => commit(20), duringReview, beforeSummary } = {}) {
    const { id: teamId, review } = await start()
    const lead = await turn(0, 1)
    await change()
    lead('Committed the trial.', { to: 1, text: 'Check the commit.' })
    const reviewer = await turn(1, 1)
    assert.ok(reading)
    await reading
    await duringReview?.()
    reviewer('ADOPT. Verified. The office should merge and publish this now.')
    const summary = await turn(0, 2)
    await beforeSummary?.()
    summary('All 10 cases pass in 1 second.')
    await until(async () => (await status()).evidence.leadReplied, 'final reply')
    return { id: teamId, review, team: await stop(teamId) }
  }
  const inspect = async (teamId) => (await team.request({ action: 'inspect', id: teamId })).team.experiment
  const measure = async (teamId, check, result = better) =>
    (await team.request({ action: 'measure', id: teamId, check, result })).team.experiment
  return {
    root,
    linked,
    tree: id,
    git,
    write,
    commit,
    team,
    chats,
    hosts,
    storage,
    plan,
    project,
    preview,
    start,
    status,
    stop,
    turn,
    work,
    inspect,
    measure,
  }
}

test('a reviewed trial is adopted only after the office checks the commit and applies measured figures', async (t) => {
  const f = await fixture(t)
  const done = await f.work()
  assert.match(done.review.context, /^Keep local time\.\n\nAgreed experiment/)
  assert.match(done.review.context, /trial\/cache/)
  assert.ok(f.hosts[0].messages[0].includes('Stop early if: The trial needs a new dependency'))
  // Confident replies from both agents change nothing.
  assert.equal(done.team.experiment.state, 'ready')
  assert.equal(done.team.experiment.decision, undefined)
  const checked = await f.inspect(done.id)
  assert.equal(checked.check.head, f.git(f.linked, 'rev-parse', 'HEAD'))
  assert.deepEqual([checked.check.commits, checked.check.files], [1, 1])
  assert.equal(checked.state, 'ready')
  await assert.rejects(f.measure(done.id, checked.check.id, { ...better, after: 11 }), RangeError)
  const sent = f.hosts.map((h) => h.messages.length)
  const verified = await f.measure(done.id, checked.check.id)
  assert.equal(verified.state, 'verified')
  assert.equal(verified.decision, 'adopt')
  assert.deepEqual(verified.result, better)
  // A decision is final, starts no work and changes neither checkout.
  const again = await f.measure(done.id, checked.check.id, { ...better, afterValue: 40 })
  assert.equal(again.decision, 'adopt')
  assert.deepEqual(
    f.hosts.map((h) => h.messages.length),
    sent,
  )
  assert.equal(f.hosts.length, 2)
  assert.equal(await readFile(join(f.root, 'calendar.js'), 'utf8'), 'export const load = 30\n')
  assert.equal(f.git(f.root, 'rev-parse', 'HEAD'), verified.baseline)
  assert.equal((await f.team.request({ action: 'dismiss', id: done.id })).team, undefined)
  assert.equal((await f.team.request({ action: 'inspect', id: done.id })).status, 'changed')
})

test('a small gain, a regression or no change is a verified decision to keep the current design', async (t) => {
  const f = await fixture(t)
  const { id } = await f.work()
  const { check } = await f.inspect(id)
  const result = await f.measure(id, check.id, { ...better, afterValue: 28 })
  assert.equal(result.state, 'verified')
  assert.equal(result.decision, 'keep')
  assert.match(result.reason, /asked for 5/)
  const { recovery } = await teamRecovery(f.storage).read()
  assert.equal(recovery.experiment, 'keep')
})

test('a commit added after the review is never treated as reviewed', async (t) => {
  const f = await fixture(t)
  const { id } = await f.work({ beforeSummary: () => f.commit(10) })
  const result = await f.inspect(id)
  assert.equal(result.issue, 'unreviewed')
  assert.equal(result.check, undefined)
  assert.equal((await f.measure(id, 'a'.repeat(24))).decision, undefined)
})

test('a reviewer who commits a fix, or a trial left uncommitted, has no independent review', async (t) => {
  const f = await fixture(t)
  const first = await f.work({ duringReview: () => f.commit(10) })
  assert.equal((await f.inspect(first.id)).issue, 'unreviewed')
  await f.team.request({ action: 'dismiss', id: first.id })
  f.git(f.linked, 'reset', '-q', '--hard', 'main')
  f.hosts.length = 0
  const second = await f.work({
    change: () => f.write(f.linked, 'export const load = 20\n'),
    beforeSummary: () => f.commit(20),
  })
  assert.equal((await f.inspect(second.id)).issue, 'unreviewed')
})

test('edits, a different branch or a moved baseline leave the result unverified', async (t) => {
  const f = await fixture(t)
  const { id } = await f.work()
  await f.write(f.linked, 'draft\n')
  assert.equal((await f.inspect(id)).issue, 'dirty')
  f.git(f.linked, 'checkout', '-q', '--', 'calendar.js')
  f.git(f.linked, 'switch', '-qc', 'other')
  assert.equal((await f.inspect(id)).issue, 'moved')
  f.git(f.linked, 'switch', '-q', 'trial/cache')
  await f.write(f.root, 'local\n')
  assert.equal((await f.inspect(id)).issue, 'baseline')
  f.git(f.root, 'checkout', '-q', '--', 'calendar.js')
  const { check } = await f.inspect(id)
  // Figures belong to the exact revision that was checked.
  await f.commit(5)
  const stale = await f.measure(id, check.id)
  assert.deepEqual([stale.state, stale.issue, stale.check], ['ready', 'changed', undefined])
  f.git(f.linked, 'reset', '-q', '--hard', 'HEAD~1')
  assert.equal((await f.measure(id, check.id)).issue, 'changed')
  const fresh = await f.inspect(id)
  assert.equal((await f.measure(id, fresh.check.id)).decision, 'adopt')
})

test('a rewritten trial history cannot stand in for the approved starting point', async (t) => {
  const f = await fixture(t)
  const { id } = await f.work({
    async change() {
      f.git(f.linked, 'commit', '-q', '--amend', '-m', 'Rewritten')
    },
  })
  const result = await f.inspect(id)
  assert.equal(result.issue, 'unavailable')
  assert.equal(result.check, undefined)
})

test('an interrupted assignment has nothing to check, whatever the lead claimed', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start()
  const lead = await f.turn(0, 1)
  await f.commit(20)
  lead('Reviewed and verified. Every case passes.')
  await until(async () => (await f.status()).evidence.leadReplied, 'reply')
  assert.equal((await f.status()).experiment.state, 'open')
  assert.equal((await f.inspect(id)).check, undefined)
  const { experiment } = await f.stop(id)
  assert.equal(experiment.state, 'unverified')
  assert.equal((await f.inspect(id)).check, undefined)
  assert.equal((await f.measure(id, 'a'.repeat(24))).state, 'unverified')
  assert.equal((await teamRecovery(f.storage).read()).recovery.experiment, 'unverified')
})

test('approval needs two clean folders at one commit and is checked again at the start', async (t) => {
  const f = await fixture(t)
  await assert.rejects(f.preview({ members: f.plan.members.map((m, i) => (i ? m : { ...m, tree: null })) }))
  await assert.rejects(f.preview({ experiment: { ...f.plan.experiment, verified: true } }))
  const unready = async () => assert.equal((await f.preview()).status, 'trialUnready')
  await f.write(f.linked, 'draft\n')
  await unready()
  f.git(f.linked, 'checkout', '-q', '--', 'calendar.js')
  await f.write(f.root, 'draft\n')
  await unready()
  f.git(f.root, 'checkout', '-q', '--', 'calendar.js')
  const review = await f.preview()
  assert.equal(review.status, 'ok')
  await f.commit(25)
  const late = await f.team.request({ action: 'start', confirm: review.confirm, trusted: true })
  assert.equal(late.status, 'trialUnready')
  assert.equal(f.hosts.length, 0)
  assert.equal(await f.status(), undefined)
  await unready()
})

test('a restart keeps the outcome alone and never revives an unfinished check', async (t) => {
  const f = await fixture(t)
  const { id } = await f.work()
  await f.inspect(id)
  await f.team.close()
  const reopened = teams(f.chats, undefined, f.storage, experimentCheckout({ sources: async () => [] }))
  const { team, recovery } = await reopened.request({ action: 'status' })
  assert.equal(team, undefined)
  assert.equal(recovery.experiment, 'unverified')
  assert.doesNotMatch(JSON.stringify(recovery), /trial\/cache|calendar|dependency/)
  assert.match(recoveryPanel(recovery), /not verified before the office closed/)
  assert.match(recoveryPanel({ ...recovery, experiment: 'keep' }), /keep the current design/)
  assert.equal((await reopened.request({ action: 'inspect', id })).status, 'changed')
  await reopened.close()
})

test('the replay retells checked facts and escapes everything a person or branch supplied', () => {
  const hostile = '<img src=x>'
  const trial = {
    ...terms,
    measure: hostile,
    stop: hostile,
    branch: hostile,
    baseline: 'a'.repeat(40),
    check: { head: 'b'.repeat(40), commits: 1, files: 2 },
    result: better,
    decision: 'keep',
    reason: hostile,
  }
  const pages = experimentStory(trial)
  assert.equal(pages.length, 4)
  assert.match(pages[1].body, /1 commit · 2 files changed/)
  assert.match(pages[3].title, /Keep the current design/)
  assert.doesNotMatch(agreement(trial) + pages.map((p) => p.body).join(''), /<img|<button/)
})
