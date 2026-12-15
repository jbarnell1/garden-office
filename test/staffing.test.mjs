import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { analyzeRepo, recommend, sampleSummary } from '../lib/staffing.mjs'
import { workflowMemory } from '../lib/workflow.mjs'
import { proposeFloors } from '../public/planning.js'
import { buildOffice } from '../public/work.js'
import { startServer } from '../server.mjs'
import { hookConfig, recordHook } from '../observer/index.mjs'

// All fixture writes and Git operations stay inside this disposable directory.
function fixture(t) {
  const base = resolve(tmpdir())
  const dir = mkdtempSync(join(base, 'garden test-'))
  t.after(() => {
    assert.equal(dirname(dir), base)
    rmSync(dir, { recursive: true, force: true })
  })
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(dir, 'missing'),
    GIT_AUTHOR_EMAIL: 'hidden@example.invalid',
    GIT_AUTHOR_NAME: 'hidden',
    GIT_COMMITTER_EMAIL: 'hidden@example.invalid',
    GIT_COMMITTER_NAME: 'hidden',
  })
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, windowsHide: true })
  function commit(date, ...paths) {
    env.GIT_COMMITTER_DATE = env.GIT_AUTHOR_DATE = date
    for (const file of paths) {
      mkdirSync(dirname(join(dir, file)), { recursive: true })
      writeFileSync(join(dir, file), 'hidden contents ' + date)
    }
    git('add', '.')
    git('commit', '-qm', 'hidden message')
  }
  return { dir, git, commit }
}

test('missing path, non-repository and empty history stay usable', async (t) => {
  const { dir, git } = fixture(t)
  for (const path of [undefined, '', dir, join(dir, 'missing')]) {
    const history = await analyzeRepo(path)
    assert.equal(history.status, 'unavailable')
    assert.equal(recommend(history).count, 1)
  }
  git('init', '-q')
  assert.deepEqual(await analyzeRepo(dir), { status: 'empty', commits: 0, days: 0, areas: [] })
})

test('summarizes only the requested subtree and exposes no names, email, messages or content', async (t) => {
  const { dir, git, commit } = fixture(t)
  git('init', '-q')
  commit('2026-01-01T23:00:00Z', 'app/ui/hidden.tsx', 'app/ui/hidden bar.tsx', 'app/ui/hidden.test.tsx')
  commit('2026-01-03T01:00:00Z', 'app/ui/hidden.tsx', 'app/dist/hidden.js')
  commit('2026-01-05T10:00:00Z', 'other/hidden.sql')
  const history = await analyzeRepo(join(dir, 'app'))
  assert.deepEqual(history, {
    status: 'ok',
    commits: 2,
    days: 3,
    areas: [
      { name: 'Interface', commits: 2, solo: 1 },
      { name: 'Tests', commits: 1, solo: 0 },
    ],
  })
  assert.doesNotMatch(JSON.stringify(recommend(history, 10)), /hidden/)
  assert.equal(recommend(history).count, 1)
  assert.deepEqual(
    (await analyzeRepo(dir)).areas.find((a) => a.name === 'Data'),
    { name: 'Data', commits: 1, solo: 1 },
  )
})

test('only repeated independent commits justify automatic specialist seats', () => {
  const coupled = {
    commits: 15,
    areas: [
      { name: 'Core', commits: 14, solo: 1 },
      { name: 'Tests', commits: 13, solo: 0 },
    ],
  }
  assert.equal(recommend(coupled).count, 2)
  const auto = recommend(sampleSummary)
  assert.equal(auto.count, 5)
  assert.deepEqual(
    auto.roles.map((role) => role.title),
    ['Project lead', 'Reviewer', 'API builder', 'Test engineer', 'Technical writer'],
  )
})

test('exact plans keep unique named roles and a stable independent recommendation', () => {
  const source = structuredClone(sampleSummary)
  for (const n of [1, 2, 3, 5, 10, 25, 50]) {
    const { roles, suggested, count } = recommend(sampleSummary, n)
    assert.equal(count, n)
    assert.equal(suggested, 5)
    assert.equal(roles.length, n)
    assert.equal(new Set(roles.map((role) => role.title)).size, n)
    for (const { reason, room, voice } of roles) {
      assert.match(room, /^(front|studio|review|planning|github|teams)$/)
      assert.ok(reason && voice && voice.length < 100)
    }
  }
  const lineup = (n) => recommend(sampleSummary, n).roles.map((role) => role.title)
  assert.deepEqual(lineup(10).slice(0, 5), lineup(5))
  assert.equal(new Set(recommend(sampleSummary, 10).roles.map((role) => role.room)).size, 6)
  assert.deepEqual(source, sampleSummary)
  for (const n of [0, 51, null, Infinity, NaN, 2.5, '3']) {
    assert.throws(() => recommend(sampleSummary, n), RangeError)
  }
})

test('repeated changes across categories yield coordination advice without private paths', async (t) => {
  const { dir, git, commit } = fixture(t)
  git('init', '-q')
  for (const d of ['01', '02']) {
    commit('2026-01-' + d + 'T10:00:00Z', 'api/hidden.js', 'api/routes/secret.js', 'test/private.js')
  }
  const history = await analyzeRepo(dir)
  assert.deepEqual(history.pairing, { areas: ['Services', 'Tests'], commits: 2 })
  assert.match(recommend(history).coordination[0], /Services and Tests changed together in 2 commits/)
  assert.doesNotMatch(JSON.stringify(history), /hidden|private|secret/)
})

test('proposed footprints produce the pictured floor zones at every team size', () => {
  for (let count = 1; count <= 50; count++) {
    const proposal = proposeFloors(recommend(sampleSummary, count))
    const { floors, width, depth, capacity } = proposal
    const office = buildOffice('team', { roles: floors.flat(), width, depth })
    assert.equal(office.capacity, capacity)
    assert.equal(office.floors.length, Math.ceil(count / 6))
    assert.deepEqual(office.floors.flatMap((f) => f.plan.zones).slice(0, count), floors.flat())
  }
})

function workflowFixture(t) {
  const { dir } = fixture(t)
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = dir
  t.after(() => {
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
  })
  const id = 'e'.repeat(24)
  const path = join(dir, 'workflows', id + '.json')
  const clock = { time: new Date(2026, 10, 19, 12).valueOf() }
  const memory = workflowMemory(id, () => clock.time)
  const project = () => workflowMemory(id, () => clock.time)
  return { clock, memory, project, path }
}

test('trends need consent, contain only aggregate day flags, and survive session restarts until erased', async (t) => {
  const { clock, memory, project, path } = workflowFixture(t)
  const signals = () => [
    { session: 'private', type: 'working', at: clock.time - 3 },
    { session: 'private', type: 'start', agent: 'hidden', at: clock.time - 2 },
    { session: 'private', type: 'write', agent: 'hidden', at: clock.time - 1, prompt: 'secret' },
    { session: 'other', type: 'working', at: clock.time },
  ]
  await memory.observe(signals())
  const first = await memory.report(signals())
  assert.equal(first.enabled, false)
  assert.equal(first.peak, 3)
  assert.equal(first.repeated, 0)
  assert.equal(existsSync(path), false)
  const empty = { status: 'empty', commits: 0, days: 0, areas: [] }
  assert.equal(recommend(empty, 'auto', first).count, 1)
  await memory.setEnabled(true)
  await Promise.all([memory.observe(signals()), memory.observe(signals())])
  assert.equal((await memory.report([])).signals.write, 1)
  assert.doesNotMatch(readFileSync(path, 'utf8'), /private|other|hidden|secret|\d{13}/)
  clock.time += 86400000
  const second = await project().report(signals())
  assert.equal(second.repeated, 3)
  assert.equal(second.signals.write, 2)
  const rec = recommend(empty, 'auto', second)
  assert.equal(rec.count, 3)
  assert.deepEqual(
    rec.roles.map((r) => r.room),
    ['front', 'review', 'planning'],
  )
  assert.match(rec.roles[2].reason, /handoffs on 2 days/)
  assert.equal(recommend(empty, 1, second).count, 1)
  assert.equal(recommend(empty, 50, second).roles.length, 50)
  clock.time += 13 * 86400000
  const expired = await memory.report([])
  assert.equal(expired.days, 1)
  assert.equal(expired.repeated, 0)
  assert.equal(Object.keys(JSON.parse(readFileSync(path, 'utf8'))).length, 1)
  await memory.setEnabled(false)
  assert.equal(existsSync(path), false)
  assert.equal((await project().report([])).days, 0)
  await memory.setEnabled(true)
  await memory.clear()
  assert.equal(existsSync(path), false)
})

test('peak overlap releases completed, idle and inactive workers and rejects future signals', async (t) => {
  const { clock, memory } = workflowFixture(t)
  const at = clock.time
  const report = await memory.report(
    [
      { session: 'a', type: 'start', at: at - 100000 },
      { session: 'b', type: 'working', at: at - 2000 },
      { session: 'b', type: 'idle', at: at - 1500 },
      { session: 'c', type: 'start', at: at - 1000 },
      { session: 'c', type: 'end', at: at - 500 },
      { session: 'd', type: 'working', at },
      { session: 'e', type: 'test', at: at + 1 },
    ].reverse(),
  )
  assert.equal(report.peak, 1)
  assert.equal(report.signals.test, 0)
})

test('the planner API isolates examples, protects consent and clears saved trends with local data', async (t) => {
  workflowFixture(t)
  const projectPath = process.env.GARDEN_OFFICE_HOME
  const app = await startServer({ projectPath })
  try {
    const origin = new URL(app.url).origin
    const request = (path, headers) => fetch(app.url + 'api/' + path, headers && { method: 'POST', headers })
    const headers = { origin, 'x-garden': 'memory' }
    const getPlan = async (query = '') => (await request('plan' + query)).json()
    assert.equal((await request('memory?enable=1')).status, 403)
    assert.equal((await request('memory?enable=1', { origin })).status, 403)
    assert.equal((await request('memory?enable=2', headers)).status, 400)
    assert.equal((await getPlan()).workflow.enabled, false)
    assert.equal((await request('memory?enable=1', headers)).status, 200)
    const project = (await hookConfig(projectPath, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
    await recordHook(project, 'claude', {
      cwd: projectPath,
      session_id: 'private',
      hook_event_name: 'PostToolUse',
      tool_name: 'Edit',
    })
    assert.equal((await request('activity')).status, 200)
    const local = await getPlan()
    assert.equal(local.workflow.enabled, true)
    assert.equal(local.workflow.signals.write, 1)
    assert.equal((await getPlan('?sample=1')).workflow, undefined)
    assert.equal((await request('clear', { origin, 'x-garden': 'clear' })).status, 200)
    const cleared = await getPlan()
    assert.equal(cleared.workflow.enabled, false)
    assert.equal(cleared.workflow.days, 0)
  } finally {
    await app.close()
  }
})
