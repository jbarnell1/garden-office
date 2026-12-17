import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { projectDutyFixture } from '../scripts/quality/project-duty-fixture.mjs'
import { startServer } from '../server.mjs'

// Exercise the private HTTP boundary, scheduling and real team router. Only
// provider processes are simulated. Use the grant from the delivered prompt.
test('a scheduled finding requires approval before a lead can obtain independent review', async (t) => {
  const before = process.env.GARDEN_OFFICE_HOME
  let app
  const {
    root: projectPath,
    home,
    git,
    clock,
    start,
  } = await projectDutyFixture(t, async () => {
    await app?.close()
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
  })
  process.env.GARDEN_OFFICE_HOME = home
  clock.at = Date.now() - 2 * 3600000
  const { duty } = await start('tests')
  await writeFile(join(projectPath, 'private.js'), 'export const accepts = (n) => n > 0')
  git('add', 'private.js')
  git('commit', '-qm', 'after')

  const turns = [],
    launches = []
  const adapters = {
    find: async (provider) => ({ file: provider, stamp: 'fixture' }),
    async open(provider, { emit, cwd }) {
      launches.push(provider)
      emit({ type: 'ready', hostId: randomUUID() })
      return {
        async send(text) {
          turns.push({ provider, cwd, text, emit })
        },
        async close() {},
        async interrupt() {
          emit({ type: 'done' })
        },
      }
    },
  }
  app = await startServer({ projectPath, native: true, conversationAdapters: adapters })
  async function post(route, body, code = 200, key = route) {
    const res = await fetch(app.url + 'api/' + route, {
      method: 'POST',
      headers: { origin: new URL(app.url).origin, 'x-garden': key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const raw = await res.text()
    assert.equal(res.status, code)
    if (res.ok) return JSON.parse(raw)
  }
  const status = { action: 'status' }
  const request = (body) => post('project-duty', body)
  const team = (body) => post('team', body)
  await post('project-duty', status, 403, 'team')
  await post('project-duty', { action: 'tick' }, 400)
  app.setResting(true)
  await post('project-duty', status, 423)
  assert.equal((await fetch(app.url + 'api/activity')).status, 423)
  assert.ok(await app.setResting(false))
  assert.deepEqual((await request(status)).duty, duty)
  const feed = await fetch(app.url + 'api/activity')
  assert.equal(feed.status, 200)
  assert.doesNotMatch(await feed.text(), /private\.js/)
  let current
  for (let i = 0; i < 50 && !current?.finding; i++) {
    await delay(20)
    current = (await request(status)).duty
  }
  const verify = { action: 'verify', version: current.version }
  const { finding } = (await request(verify)).duty
  assert.deepEqual(finding, {
    from: duty.baseline,
    to: git('rev-parse', 'HEAD'),
    files: 1,
    code: 1,
    docs: 0,
    tests: 0,
  })
  const plan = {
    action: 'preview',
    goal: 'Review missing test coverage. Do not edit.',
    context: `Inspect ${finding.from}..${finding.to}. ${finding.code} code change, ${finding.tests} tests.`,
    members: [
      { name: 'Maya', role: 'Lead', provider: 'codex', tree: null, seat: 1 },
      { name: 'Fern', role: 'Independent reviewer', provider: 'claude', tree: null, seat: 2 },
    ],
    turns: 3,
    minutes: 1,
  }
  const rejected = await team(plan)
  assert.equal((await team({ action: 'start', confirm: rejected.confirm, trusted: false })).status, 'expired')
  const { confirm } = await team(plan)
  assert.deepEqual(launches, [])
  assert.equal((await team({ action: 'start', confirm, trusted: true })).status, 'ok')
  async function reply(index, inbox, text) {
    for (let i = 0; i < 400 && !turns[index]; i++) await delay(20)
    const turn = turns[index]
    assert.equal(turn?.provider, index === 1 ? 'claude' : 'codex')
    assert.equal(turn.cwd, projectPath)
    const data = JSON.parse(turn.text.split('\n').find((line) => line.startsWith('{"goal":')))
    assert.equal(data.context, plan.context)
    assert.deepEqual(data.inbox, inbox)
    if (!index) {
      const gardenOffice = /"gardenOffice" must equal "([0-9a-f]{24})"/.exec(turn.text)[1]
      text += '\n' + JSON.stringify({ gardenOffice, requests: [{ to: 1, text: question }] })
    }
    turn.emit({ type: 'text', text })
    turn.emit({ type: 'done' })
  }
  const question = 'What boundaries lack tests?'
  const answer = 'The zero case lacks a regression test.'
  await reply(0, [], 'Requesting review.')
  await reply(1, [{ from: 0, text: question }], answer)
  await reply(2, [{ from: 1, text: answer }], 'Recommend a zero case.')
  const result = (await team(status)).team
  assert.deepEqual(result.evidence, {
    review: 'returned',
    leadReplied: true,
    contributors: 0,
    incomplete: false,
  })
  assert.deepEqual(launches, ['codex', 'claude'])
  assert.equal(turns.length, 3)
  let final = (await team({ action: 'stop', id: result.id })).team
  for (let i = 0; i < 100 && !final.finished; i++) {
    await delay(20)
    final = (await team(status)).team
  }
  assert.ok(final.finished)
  assert.deepEqual(final.evidence, result.evidence)
  assert.ok(!Object.hasOwn(final, 'returned'))
  await post('practice', status, 403, 'team')
  const people = await post('practice', status)
  assert.deepEqual(
    people.eligible.map((e) => e.name),
    ['Maya', 'Fern'],
  )
  const ballot = {
    action: 'rate',
    version: people.version,
    team: result.id,
    member: 1,
    rating: 'useful',
    rememberName: false,
  }
  const recorded = await post('practice', ballot)
  assert.equal(recorded.week.useful, 1)
  assert.equal(recorded.profiles[0].name, undefined)
  assert.equal(recorded.profiles[0].role, 'Independent reviewer')
  assert.equal((await post('practice', ballot)).status, 'changed')
  await team({ action: 'dismiss', id: result.id })
  const stale = { ...ballot, member: 0, version: recorded.version }
  assert.equal((await post('practice', stale)).status, 'changed')
  assert.deepEqual((await post('practice', status)).eligible, [])
  assert.equal(git('status', '--porcelain'), '')
  assert.deepEqual(await request({ action: 'retire', version: current.version }), {
    status: 'ok',
    duty: null,
  })
  assert.equal((await request(verify)).status, 'changed')
})
