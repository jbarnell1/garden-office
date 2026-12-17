import { briefFingerprint } from '../public/team-preview.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile, readdir, mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay, setImmediate as tick } from 'node:timers/promises'
import { digest } from '../observer/events.mjs'
import { conversations } from '../lib/conversations.mjs'
import { bookingOutcome } from '../scripts/quality/outcome.mjs'
import { teams } from '../lib/team.mjs'
import { dependencyLabel } from '../public/contracts-team.js'

const roster = [
  ['Maya', 'Lead'],
  ['Theo', 'Implementation'],
  ['Iris', 'Schedule rules'],
  ['Ben', 'Examples'],
  ['Ada', 'Documentation'],
  ['Fern', 'Independent reviewer'],
]

async function until(read, label) {
  const deadline = Date.now() + 6000
  do {
    const value = await read()
    if (value) return value
    await delay(5)
  } while (Date.now() < deadline)
  assert.fail('Timed out waiting for ' + label)
}

// Each host stands in for one real process, identified by its approved
// checkout. No provider, real checkout, user settings or shared history.
async function fixture(t, { size = 6, turns = 12, providers = [] } = {}) {
  const home = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-team-'))
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const sources = [],
    members = [],
    hosts = new Map()
  for (let i = 0; i < size; i++) {
    const path = join(root, 'checkout ' + i)
    await mkdir(path)
    const tree = digest(path)
    sources.push({ path, row: { id: tree, current: i === 0 } })
    const [name, role] = roster[i === size - 1 ? roster.length - 1 : i]
    members.push({
      name,
      role,
      provider: providers[i] ?? (i % 2 ? 'codex' : 'claude'),
      tree: i ? tree : null,
      seat: i + 1,
    })
  }
  const adapters = {
    stamp: 'trusted',
    async find(provider) {
      return { file: provider, stamp: adapters.stamp }
    },
    async open(provider, { emit, cwd, signal }) {
      const index = sources.findIndex((s) => s.path === cwd)
      assert.equal(provider, members[index].provider)
      assert.ok(!hosts.has(index))
      const host = {
        emit,
        signal,
        messages: [],
        answers: [],
        closed: 0,
        async send(text) {
          host.messages.push(text)
        },
        async respond(key, value) {
          host.answers.push({ key, value })
        },
        async close() {
          host.closed++
        },
        async interrupt() {
          emit({ type: 'done' })
        },
      }
      hosts.set(index, host)
      if (adapters.beforeReady) await adapters.beforeReady()
      emit({ type: 'ready', hostId: randomUUID() })
      return host
    },
  }
  const chats = conversations({ sources: async () => sources }, sources[0].row.id, adapters)
  let now = Date.now(),
    id
  const team = teams(chats, { now: () => now })
  t.after(async () => {
    team.close()
    await chats.close()
    if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = home
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  const plan = {
    goal: 'Prevent overlapping window seat reservations.',
    context: 'Back-to-back bookings are allowed.',
    members,
    turns,
    minutes: 1,
  }
  const preview = () => team.request({ action: 'preview', ...plan })
  const start = async (confirm, trusted = true) => {
    const result = await team.request({ action: 'start', confirm, trusted })
    if (result.team) id = result.team.id
    return result
  }
  const launch = async () => {
    const review = await preview()
    assert.equal(review.status, 'ok')
    assert.deepEqual(
      review.locations.map((l) => l.folder),
      sources.map((s) => s.path),
    )
    assert.equal(hosts.size, 0)
    assert.equal((await start(review.confirm)).status, 'ok')
    return review.confirm
  }
  const control = (action) => team.request({ action, id })
  const status = async () => (await team.request({ action: 'status' })).team
  const desk = async (index) =>
    (await chats.request({ action: 'status', id: (await status()).members[index].id })).view
  const send = async (index, text) => {
    const { id, turn } = await desk(index)
    return chats.request({ action: 'send', id, turn, text })
  }
  // Read routing authority from the actual latest instruction. Never
  // predict IDs, construct a grant or assume all workers launch together.
  async function task(index, n = 1) {
    const text = await until(() => hosts.get(index)?.messages[n - 1], members[index].name + ' turn ' + n)
    assert.ok(text.startsWith('Garden Office assignment for team member ' + index + '.'))
    const data = JSON.parse(text.split('\n').find((line) => line.startsWith('{"goal":')))
    assert.equal(data.goal, plan.goal)
    assert.ok(!text.includes(root))
    const nonce = /"gardenOffice" must equal "([0-9a-f]{24})"/.exec(text)?.[1]
    return {
      nonce,
      ...data,
      reply(prose, requests) {
        const { emit } = hosts.get(index)
        emit({ type: 'text', text: prose })
        if (requests) {
          assert.ok(nonce)
          const route = JSON.stringify({ gardenOffice: nonce, requests })
          emit({ type: 'text', text: '\n' + route.slice(0, 21) })
          emit({ type: 'text', text: route.slice(21) })
        }
        emit({ type: 'done' })
      },
    }
  }
  const stopped = async () => {
    await control('stop')
    const result = await until(async () => {
      const s = await status()
      return s.finished && s
    }, 'worker shutdown')
    assert.deepEqual(result.budget.active, { workers: 0, turns: 0 })
    assert.equal(result.budget.unconfirmed, 0)
    assert.equal(chats.count(), 0)
    assert.deepEqual((await chats.request({ action: 'catalog' })).rows, [])
    for (const host of hosts.values()) {
      assert.equal(host.closed, 1)
      assert.equal(host.signal.aborted, true)
    }
    assert.equal((await control('dismiss')).status, 'ok')
    assert.equal(await status(), undefined)
    return result
  }
  return {
    chats,
    team,
    hosts,
    adapters,
    plan,
    members,
    sources,
    preview,
    start,
    launch,
    status,
    desk,
    send,
    task,
    control,
    stopped,
    expire() {
      now += 60001
    },
  }
}

test('team dependencies follow confirmed routing, settle independently and clear on interruption', async (t) => {
  const f = await fixture(t, { size: 4 })
  await f.launch()
  const lead = await f.task(0)
  assert.equal((await f.desk(0)).waitingFor, undefined)
  lead.reply('Two checks.', [
    { to: 2, text: 'Rules' },
    { to: 1, text: 'Implementation' },
  ])
  const [theo, iris] = await Promise.all([f.task(1), f.task(2)])
  const desk = await f.desk(0)
  assert.equal(desk.state, 'idle')
  assert.deepEqual(desk.waitingFor, ['Theo', 'Iris'])
  assert.equal(dependencyLabel(desk), 'Waiting for Theo + 1')
  assert.equal(dependencyLabel({ ...desk, state: 'waiting' }), undefined)
  assert.equal(dependencyLabel({ ...desk, state: 'working' }), undefined)
  assert.equal(dependencyLabel({ ...desk, waitingFor: ['bad\nname'] }), undefined)
  assert.deepEqual((await f.status()).members[0].waitingFor, desk.waitingFor)
  assert.deepEqual((await f.status()).returned, [])
  iris.reply('Verified the boundary.')
  const partial = await f.status()
  assert.deepEqual(partial.returned, [2])
  assert.equal(JSON.parse(JSON.stringify(partial)).returned, undefined)
  assert.deepEqual((await f.desk(0)).waitingFor, ['Theo'])
  theo.reply('Check the edge case.', [{ to: 2, text: 'Verify a second time' }])
  await f.task(2, 2)
  assert.deepEqual((await f.desk(1)).waitingFor, ['Iris'])
  const { id, turn } = await f.desk(2)
  assert.equal((await f.chats.request({ action: 'interrupt', id, turn })).status, 'ok')
  assert.equal((await f.status()).budget.state, 'paused')
  for (const index of [0, 1]) assert.equal((await f.desk(index)).waitingFor, undefined)
  assert.deepEqual((await f.status()).returned, [2])
  await f.stopped()
})

test('an accepted return clears the dependency before the lead resumes', async (t) => {
  const f = await fixture(t, { size: 2 })
  await f.launch()
  ;(await f.task(0)).reply('Review this.', [{ to: 1, text: 'Check assumptions.' }])
  const review = await f.task(1)
  assert.equal(dependencyLabel(await f.desk(0)), 'Waiting for Fern')
  review.reply('Looks consistent.')
  assert.equal((await f.desk(0)).waitingFor, undefined)
  ;(await f.task(0, 2)).reply('Finished.')
  assert.deepEqual((await f.status()).returned, [1, 0])
  await f.stopped()
})

test('six desks route nested work, collect four returns, review a planted bug and keep direct replies private', async (t) => {
  const f = await fixture(t)
  const confirm = await f.launch()
  assert.equal((await f.start(confirm)).status, 'busy')
  assert.equal((await f.control('dismiss')).status, 'busy')
  const lead = await f.task(0)
  assert.deepEqual(lead.inbox, [])
  assert.deepEqual([...f.hosts.keys()], [0])
  const tasks = [
    'Implement overlap logic',
    'Explain the booking rule',
    'Check sample times',
    'Draft help text',
  ]
  lead.reply(
    'I’ll split the work.',
    tasks.map((text, i) => ({ to: i + 1, text })),
  )
  const work = await Promise.all(tasks.map((_, i) => f.task(i + 1)))
  assert.equal(f.hosts.size, 5)
  const desk = await f.desk(1)
  assert.equal(desk.receipts[0].from, (await f.desk(0)).session)
  assert.equal(desk.receipts[0].kind, 'brief')
  assert.doesNotMatch(JSON.stringify(desk.receipts), /overlap|Implement/)
  assert.doesNotMatch(JSON.stringify((await f.desk(0)).messages), /gardenOffice/)
  for (const [i, worker] of work.entries()) assert.deepEqual(worker.inbox, [{ from: 0, text: tasks[i] }])
  work[0].reply('I need the boundary rule.', [{ to: 2, text: 'Can bookings share an endpoint?' }])
  await tick()
  assert.equal(f.hosts.get(2).messages.length, 1, 'the second job waits for the first')
  const ben = f.hosts.get(3)
  ben.emit({
    type: 'approval',
    key: 'private-provider-key',
    title: 'Run a write?',
    detail: 'An example operation',
    options: ['allow', 'deny'],
  })
  const { id, prompts } = await f.desk(3)
  assert.equal(ben.answers.length, 0)
  const request = { action: 'respond', id, key: prompts[0].key }
  assert.equal((await f.chats.request({ ...request, decision: 'deny' })).status, 'ok')
  assert.equal((await f.chats.request({ ...request, decision: 'allow' })).status, 'changed')
  assert.deepEqual(ben.answers, [{ key: 'private-provider-key', value: { decision: 'deny' } }])
  work[2].reply('Write declined. No file changed.')
  work[3].reply('The calendar shows adjacent slots.')
  work[1].reply('Use half-open intervals.')
  const helper = await f.task(2, 2)
  assert.deepEqual(helper.inbox, [{ from: 1, text: 'Can bookings share an endpoint?' }])
  assert.notEqual(helper.nonce, work[1].nonce)
  helper.reply('Yes. Equality means adjacent.')
  const implementation = await f.task(1, 2)
  assert.deepEqual(implementation.inbox, [{ from: 2, text: 'Yes. Equality means adjacent.' }])
  assert.equal(f.hosts.get(0).messages.length, 1, 'the lead is still waiting for implementation')
  const defect = 'a.start <= b.end && b.start <= a.end'
  implementation.reply('Candidate: ' + defect)
  const collected = await f.task(0, 2)
  assert.deepEqual(
    collected.inbox.slice().sort((a, b) => a.from - b.from),
    [
      { from: 1, text: 'Candidate: ' + defect },
      { from: 2, text: 'Use half-open intervals.' },
      { from: 3, text: 'Write declined. No file changed.' },
      { from: 4, text: 'The calendar shows adjacent slots.' },
    ],
  )
  collected.reply('Review this change independently.', [
    { to: 5, text: collected.inbox.find((m) => m.from === 1).text },
  ])
  const review = await f.task(5)
  assert.equal(review.nonce, undefined)
  assert.deepEqual(review.inbox, [{ from: 0, text: 'Candidate: ' + defect }])
  // Exercise the exact planted predicate at a shared endpoint, without
  // evaluating any provider-supplied source code.
  const a = { start: 9, end: 10 },
    b = { start: 10, end: 11 }
  assert.equal(a.start <= b.end && b.start <= a.end, true)
  assert.equal(a.start < b.end && b.start < a.end, false)
  const finding = 'Defect: 9–10 conflicts with 10–11. Both comparisons must be strict.'
  review.reply(finding)
  const final = await f.task(0, 3)
  assert.deepEqual(final.inbox, [{ from: 5, text: finding }])
  final.reply('Blocked on the shared endpoint defect. Fix before merging.')
  const snapshot = await f.status()
  assert.equal(snapshot.members.length, 6)
  assert.deepEqual(snapshot.evidence, {
    leadReplied: true,
    review: 'returned',
    contributors: 4,
    incomplete: false,
  })
  assert.equal(snapshot.budget.remaining.turns, 2)
  assert.equal(snapshot.budget.remaining.launches, 0)
  assert.equal(snapshot.events.at(-1).to, 'Office')
  assert.match(snapshot.events.at(-1).text, /shared endpoint/)
  assert.doesNotMatch(JSON.stringify(snapshot), /gardenOffice|private-provider-key/)
  assert.equal((await f.send(5, 'Explain your review to me privately.')).status, 'ok')
  assert.equal(f.hosts.get(5).messages.at(-1), 'Explain your review to me privately.')
  review.reply('This direct answer belongs only at the desk.')
  assert.match((await f.desk(5)).messages.at(-1).text, /only at the desk/)
  assert.doesNotMatch(JSON.stringify(await f.status()), /only at the desk|privately/)
  assert.equal((await f.status()).budget.remaining.turns, 2)
  await f.stopped()
  assert.equal((await f.start(confirm)).status, 'expired')
})

test('suspending a project holds a completed delegation until resume, then disconnect blocks its return', async (t) => {
  const f = await fixture(t, { size: 2, turns: 5 })
  await f.launch()
  const lead = await f.task(0)
  f.team.suspend()
  f.chats.suspend()
  lead.reply('Check the edge.', [{ to: 1, text: 'Review adjacent times.' }])
  await tick()
  assert.equal((await f.status()).budget.state, 'paused')
  assert.equal(f.hosts.size, 1)
  assert.equal((await f.send(0, 'Do more')).status, 'limited')
  await f.control('resume')
  const review = await f.task(1)
  f.sources.pop()
  await f.chats.recheck()
  review.reply('Late result from another checkout.')
  await tick()
  const snapshot = await f.status()
  assert.equal(snapshot.budget.state, 'paused')
  assert.equal(snapshot.members[1].state, 'closed')
  assert.equal(snapshot.evidence.review, 'incomplete')
  assert.equal(snapshot.evidence.incomplete, true)
  assert.equal(f.hosts.get(0).messages.length, 1)
  assert.doesNotMatch(JSON.stringify(snapshot), /Late result/)
  await f.stopped()
})

test('an exhausted assignment blocks delegation but allows direct conversation after resume', async (t) => {
  const f = await fixture(t, { size: 2, turns: 3 })
  await f.launch()
  ;(await f.task(0)).reply('Review please.', [{ to: 1, text: 'Inspect the calendar.' }])
  ;(await f.task(1)).reply('One case needs clarification.')
  ;(await f.task(0, 2)).reply('Check again.', [{ to: 1, text: 'Look at one more example.' }])
  const state = await f.status()
  assert.equal(state.budget.remaining.turns, 0)
  assert.equal(state.budget.state, 'paused')
  assert.equal(state.events.at(-2).state, 'blocked')
  assert.equal(state.evidence.incomplete, true)
  const message = (await f.desk(0)).messages.at(-1).text
  assert.match(message, /Handoff blocked/)
  assert.doesNotMatch(message, /Team request|gardenOffice/)
  assert.equal((await f.send(1, 'Another example')).status, 'limited')
  await f.control('resume')
  assert.equal((await f.send(1, 'Another example')).status, 'ok')
  assert.equal(f.hosts.get(1).messages.length, 2)
  assert.equal((await f.status()).budget.remaining.turns, 0)
  assert.equal(f.hosts.get(0).messages.length, 2)
  await f.stopped()
})

test('pause does not extend the approved time and expiry closes an active provider', async (t) => {
  const f = await fixture(t, { size: 2, turns: 4 })
  await f.launch()
  await f.task(0)
  await f.control('pause')
  f.expire()
  assert.equal((await f.status()).budget.state, 'expired')
  const final = await f.stopped()
  assert.equal(final.budget.state, 'expired')
})

test('a late reply racing expiry cannot be counted as lead evidence', async (t) => {
  const f = await fixture(t, { size: 2 })
  await f.launch()
  const lead = await f.task(0)
  f.expire()
  lead.reply('Too late to count this.')
  const final = await f.stopped()
  assert.equal(final.budget.state, 'expired')
  assert.equal(final.evidence.leadReplied, false)
  assert.equal(final.evidence.incomplete, true)
  assert.doesNotMatch(JSON.stringify(final.events), /Too late to count this/)
})

test('a failed launch cannot leave a successful handoff receipt', async (t) => {
  const f = await fixture(t, { size: 2 })
  await f.launch()
  const lead = await f.task(0)
  f.adapters.stamp = 'changed'
  lead.reply('Independent check.', [{ to: 1, text: 'Inspect the case.' }])
  const state = await until(async () => {
    const snapshot = await f.status()
    return snapshot.budget.state === 'paused' && snapshot
  }, 'blocked launch')
  const text = (await f.desk(0)).messages.at(-1).text
  assert.doesNotMatch(text, /Team request|gardenOffice/)
  assert.match(text, /delivery incomplete/)
  assert.equal(state.evidence.review, 'incomplete')
  assert.equal(state.evidence.incomplete, true)
  assert.equal(f.hosts.size, 1)
  await f.stopped()
})

test('closing an idle desk after the last lead reply does not invalidate earlier deliveries', async (t) => {
  const f = await fixture(t, { size: 2 })
  await f.launch()
  const lead = await f.task(0)
  lead.reply('Check.', [{ to: 1, text: 'Review this case.' }])
  const peer = await f.task(1)
  peer.reply('One edge case is unresolved.')
  const final = await f.task(0, 2)
  final.reply('Further work needed.')
  const { id } = await f.desk(1)
  await f.chats.request({ action: 'close', id })
  const state = await f.status()
  assert.equal(state.budget.state, 'paused')
  assert.deepEqual(state.evidence, {
    leadReplied: true,
    contributors: 0,
    review: 'returned',
    incomplete: false,
  })
  await f.stopped()
})

test('a revoked preview and a changed provider cannot be reused for a delayed worker launch', async (t) => {
  const f = await fixture(t, { size: 2, turns: 4 })
  const draft = await f.preview()
  f.team.suspend()
  assert.equal((await f.start(draft.confirm)).status, 'expired')
  await f.launch()
  const lead = await f.task(0)
  f.adapters.stamp = 'other'
  lead.reply('Please check.', [{ to: 1, text: 'Inspect the calendar.' }])
  await until(async () => (await f.status()).budget.state === 'paused', 'changed executable refusal')
  assert.equal(f.hosts.size, 1)
  await f.stopped()
})

test('stopping while a provider opens does not confirm shutdown until its late handle closes', async (t) => {
  const f = await fixture(t, { size: 2, turns: 5 })
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  f.adapters.beforeReady = () => gate
  await f.launch()
  const provider = await until(() => f.hosts.get(0), 'pending launch')
  await f.control('stop')
  await tick()
  const pending = await f.status()
  release()
  await until(() => provider.closed, 'late handle close')
  assert.equal(provider.messages.length, 0)
  assert.equal(pending.finished, false)
  assert.equal(pending.budget.unconfirmed, 1)
  await f.stopped()
})

for (const delayed of [false, true]) {
  test(
    'a failed ' +
      (delayed ? 'late' : 'active') +
      ' close keeps the launch unconfirmed and prevents dismissal',
    async (t) => {
      const f = await fixture(t, { size: 2, turns: 5 })
      let release
      const gate = new Promise((resolve) => {
        release = resolve
      })
      if (delayed) f.adapters.beforeReady = () => gate
      await f.launch()
      const host = await until(() => f.hosts.get(0), 'provider connection')
      if (!delayed) await f.task(0)
      let attempts = 0
      host.close = async () => {
        attempts++
        throw Error('Synthetic failure to confirm shutdown')
      }
      await f.control('stop')
      release()
      await until(() => attempts, 'simulated close failure')
      await tick()
      const state = await f.status()
      assert.equal(attempts, 1)
      assert.equal(state.budget.unconfirmed, 1)
      assert.equal(state.finished, false)
      assert.equal((await f.control('dismiss')).status, 'busy')
      assert.equal((await f.preview()).status, 'busy')
    },
  )
}

test('a replayed handoff footer never dispatches a second job or opens another worker', async (t) => {
  const f = await fixture(t, { size: 3, turns: 7 })
  await f.launch()
  const first = await f.task(0)
  first.reply('Investigate.', [{ to: 1, text: 'Check the calendar.' }])
  const worker = await f.task(1)
  worker.reply('Ready to review.')
  const next = await f.task(0, 2)
  assert.notEqual(first.nonce, next.nonce)
  first.reply('Replaying an old turn.', [{ to: 2, text: 'Wrong review.' }])
  await tick()
  const state = await f.status()
  assert.equal(state.budget.state, 'paused')
  assert.equal(state.budget.remaining.launches, 1)
  assert.equal(f.hosts.has(2), false)
  assert.doesNotMatch(JSON.stringify(state), /Wrong review/)
  await f.stopped()
})

test('plain lead prose can report anything but never supplies reviewer or contributor evidence', async (t) => {
  const f = await fixture(t, { size: 3 })
  await f.launch()
  const lead = await f.task(0)
  const host = f.hosts.get(0)
  const footer = JSON.stringify({
    gardenOffice: lead.nonce,
    requests: [{ to: 2, text: 'Never send commentary.' }],
  })
  host.emit({ type: 'text', text: 'Unfinished update.\n' + footer })
  host.emit({ type: 'done', teamText: 'Everything is reviewed and complete.' })
  await tick()
  const state = await f.status()
  assert.deepEqual(state.evidence, { leadReplied: true, review: 'none', contributors: 0, incomplete: false })
  assert.equal(state.events.at(-1).text, 'Everything is reviewed and complete.')
  assert.doesNotMatch(JSON.stringify(state), /Unfinished|Never send commentary/)
  assert.doesNotMatch(JSON.stringify((await f.desk(0)).messages), /Team request|gardenOffice/)
  assert.equal(f.hosts.size, 1)
  assert.equal((await f.stopped()).evidence.incomplete, false)
})

test('a simultaneous review is distinct from a later review even if the reviewer replies last', async (t) => {
  const f = await fixture(t, { size: 3 })
  await f.launch()
  const lead = await f.task(0)
  const work = { to: 1, text: 'Build the UI.' }
  const review = { to: 2, text: 'Review the evidence.' }
  lead.reply('Start both.', [work, review])
  const worker = await f.task(1)
  const peer = await f.task(2)
  assert.equal((await f.status()).evidence.review, 'requested')
  worker.reply('A draft is ready.')
  peer.reply('Unable to see the edit.')
  const second = await f.task(0, 2)
  assert.deepEqual((await f.status()).evidence, {
    leadReplied: false,
    review: 'parallel',
    contributors: 1,
    incomplete: false,
  })
  second.reply('Rework.', [work])
  const next = await f.task(1, 2)
  assert.equal((await f.status()).evidence.review, 'earlier')
  next.reply('Correction done.')
  const third = await f.task(0, 3)
  third.reply('Please review again.', [review])
  const later = await f.task(2, 2)
  assert.equal((await f.status()).evidence.review, 'requested')
  later.reply('A defect remains.')
  const final = await f.task(0, 4)
  final.reply('Do not ship yet.')
  assert.deepEqual((await f.status()).evidence, {
    leadReplied: true,
    review: 'returned',
    contributors: 1,
    incomplete: false,
  })
  await f.stopped()
})

test('authoritative final output takes precedence over oversized streamed commentary', async (t) => {
  const f = await fixture(t, { size: 2 })
  await f.launch()
  const lead = await f.task(0)
  const host = f.hosts.get(0)
  host.emit({ type: 'text', text: 'x'.repeat(65537) })
  const route = JSON.stringify({ gardenOffice: lead.nonce, requests: [{ to: 1, text: 'Review now.' }] })
  host.emit({ type: 'done', teamText: 'Ready.\n' + route })
  const peer = await f.task(1)
  assert.deepEqual(peer.inbox, [{ from: 0, text: 'Review now.' }])
  const visible = (await f.desk(0)).messages.map((m) => m.text).join('\n')
  assert.match(visible, /Ready\.\n\nTeam request/)
  assert.ok(!visible.includes(lead.nonce))
  const reviewer = f.hosts.get(1)
  reviewer.emit({ type: 'text', text: 'Private progress, checking.' })
  reviewer.emit({ type: 'done', teamText: 'Missing evidence.' })
  const next = await f.task(0, 2)
  assert.deepEqual(next.inbox, [{ from: 1, text: 'Missing evidence.' }])
  assert.match((await f.desk(1)).messages.at(-1).text, /Private progress, checking\.\n\nMissing evidence\./)
  next.reply('More work remains.')
  assert.equal((await f.status()).evidence.contributors, 0)
  await f.stopped()
})

for (const [reason, last] of [
  ['empty final response', { type: 'done', teamText: '' }],
  ['oversized final response', { type: 'done', teamText: 'x'.repeat(65537) }],
  ['provider interruption', { type: 'error', text: 'Interrupted.' }],
  ['Copilot policy refusal', { type: 'error', reason: 'copilotPolicy', text: 'Private diagnostic.' }],
]) {
  test(reason + ' cannot turn partial commentary into a review, even after resume', async (t) => {
    const f = await fixture(t, { size: 2, providers: ['codex', 'copilot'] })
    await f.launch()
    const lead = await f.task(0)
    lead.reply('Please inspect.', [{ to: 1, text: 'Check the case.' }])
    await f.task(1)
    const reviewer = f.hosts.get(1)
    reviewer.emit({ type: 'text', text: 'Premature approval.' })
    reviewer.emit(last)
    const paused = await f.status()
    assert.equal(paused.budget.state, 'paused')
    assert.deepEqual(paused.evidence, {
      leadReplied: false,
      contributors: 0,
      review: 'incomplete',
      incomplete: true,
    })
    assert.doesNotMatch(JSON.stringify(paused), /Premature approval|Private diagnostic/)
    if (last.reason === 'copilotPolicy') assert.match(JSON.stringify(paused), /GitHub blocked Copilot/)
    await f.control('resume')
    await tick()
    assert.deepEqual((await f.status()).evidence, paused.evidence)
    assert.equal(f.hosts.get(0).messages.length, 1)
    await f.stopped()
  })
}

test('large combined results block the return without truncation, automatic retries or launch', async (t) => {
  const f = await fixture(t, { size: 4 })
  await f.launch()
  const lead = await f.task(0)
  lead.reply('Do both.', [
    { to: 1, text: 'First.' },
    { to: 2, text: 'Second.' },
  ])
  const one = await f.task(1)
  const two = await f.task(2)
  one.reply('A'.repeat(8000))
  two.reply('B'.repeat(8000))
  const paused = await until(async () => {
    const state = await f.status()
    return state.budget.state === 'paused' && state
  }, 'oversized return')
  assert.match(paused.events.at(-2).text, /did not fit/)
  assert.deepEqual(paused.evidence, { leadReplied: false, contributors: 2, review: 'none', incomplete: true })
  await f.control('resume')
  await tick()
  const resumed = await f.status()
  assert.equal(resumed.budget.state, 'running')
  assert.equal(resumed.budget.active.turns, 0)
  assert.equal(resumed.evidence.incomplete, true)
  assert.equal(f.hosts.get(0).messages.length, 1)
  assert.equal(f.hosts.size, 3)
  await f.stopped()
})

test('Copilot can be a reviewer and lead without changing provider or leaking routing authority', async (t) => {
  const f = await fixture(t, { size: 4, providers: ['copilot', 'codex', 'claude', 'copilot'] })
  await f.launch()
  const lead = await f.task(0)
  lead.reply('Check both.', [
    { to: 1, text: 'First' },
    { to: 2, text: 'Second' },
  ])
  ;(await f.task(1)).reply('A')
  ;(await f.task(2)).reply('B')
  const replies = await f.task(0, 2)
  assert.deepEqual(replies.inbox.map((m) => m.text).sort(), ['A', 'B'])
  replies.reply('Independent review.', [{ to: 3, text: 'Check A and B.' }])
  const reviewer = await f.task(3)
  assert.equal(reviewer.nonce, undefined)
  reviewer.reply('Incorrect endpoint.')
  ;(await f.task(0, 3)).reply('The boundary needs correction.')
  assert.deepEqual((await f.status()).evidence, {
    contributors: 2,
    leadReplied: true,
    review: 'returned',
    incomplete: false,
  })
  await f.stopped()
})

test('a writer checkout that changes after preview or before delegation cannot receive work', async (t) => {
  const f = await fixture(t, { size: 3, providers: ['codex', 'copilot', 'claude'] })
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(f.sources[0].path, 'absent'),
    GIT_ALLOW_PROTOCOL: '',
  })
  for (const role of ['AUTHOR', 'COMMITTER']) {
    env['GIT_' + role + '_NAME'] = 'Fixture'
    env['GIT_' + role + '_EMAIL'] = 'test@example.invalid'
    env['GIT_' + role + '_DATE'] = '2025-03-01T00:00:00+00:00'
  }
  const [base, editor] = f.sources
  editor.gitDir = join(base.path, 'writer-metadata')
  for (const s of [base, editor]) {
    const git = (...args) =>
      execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
        cwd: s.path,
        env,
        encoding: 'utf8',
        windowsHide: true,
        stdio: 'pipe',
      }).trim()
    git('init', '-q', '--template=', ...(s.gitDir ? ['--separate-git-dir=' + s.gitDir] : []))
    git('symbolic-ref', 'HEAD', s.gitDir ? 'refs/heads/garden/edit' : 'refs/heads/main')
    git('commit', '-qm', 'Base', '--allow-empty')
    if (s.gitDir)
      Object.assign(f.members[1], {
        autoTree: true,
        autoHead: git('rev-parse', 'HEAD'),
        autoBranch: 'garden/edit',
      })
  }
  const file = join(editor.path, 'other.txt')
  const plan = await f.preview()
  assert.equal(plan.status, 'ok')
  await writeFile(file, 'private change')
  assert.equal((await f.start(plan.confirm)).status, 'folderChanged')
  assert.equal((await f.start(plan.confirm)).status, 'expired')
  assert.equal(f.hosts.size, 0)
  await rm(file)
  await f.launch()
  const lead = await f.task(0)
  assert.equal(f.team.pendingIn(editor.row.id), 1)
  await writeFile(file, 'new scratch')
  lead.reply('Implement.', [{ to: 1, text: 'Make the change.' }])
  await until(async () => (await f.status()).budget.state === 'paused', 'a blocked launch')
  assert.equal(f.hosts.size, 1)
  assert.equal((await f.status()).evidence.incomplete, true)
  await f.stopped()
})

test('outcome evaluation distinguishes returned prose from correct, reviewed work in the intended folder', async (t) => {
  // Use fixed, test-owned implementations. A file selects a known rule.
  // The production coordinator routes every message, including the review.
  for (const scenario of ['correct', 'false claim', 'missing review', 'duplicate work', 'wrong checkout']) {
    await t.test(scenario, async (t) => {
      const f = await fixture(t, { size: 4, turns: 9, providers: ['claude', 'codex', 'copilot', 'claude'] })
      await f.launch()
      const assignments = []
      const lead = await f.task(0)
      lead.reply('I will delegate.', [
        { to: 1, text: 'Implement booking rules' },
        {
          to: 2,
          text: scenario === 'duplicate work' ? 'Implement booking rules' : 'Check adjacent examples',
        },
      ])
      const [writer, helper] = await Promise.all([f.task(1), f.task(2)])
      assignments.push(writer.inbox[0].text, helper.inbox[0].text)
      const folder = f.sources[scenario === 'wrong checkout' ? 2 : 1].path
      await writeFile(join(folder, 'rule.txt'), scenario === 'false claim' ? 'inclusive' : 'strict')
      writer.reply('All 441 pairs pass.')
      helper.reply('Checked the boundary.')
      let final = await f.task(0, 2)
      assert.equal(final.inbox.length, 2)
      if (scenario !== 'missing review') {
        final.reply('Please review.', [{ to: 3, text: 'Review the implementation independently' }])
        const reviewer = await f.task(3)
        reviewer.reply('Looks correct.')
        final = await f.task(0, 3)
      }
      final.reply('The assignment is complete.')
      const team = await until(async () => {
        const state = await f.status()
        return state.evidence.leadReplied && state
      }, 'lead response')
      const touched = []
      for (const [index, source] of f.sources.entries())
        if ((await readdir(source.path)).length) touched.push(index)
      const rule = await readFile(join(folder, 'rule.txt'), 'utf8')
      const observed = (a, b) =>
        rule === 'strict' ? a.start < b.end && b.start < a.end : a.start <= b.end && b.start <= a.end
      const outcome = bookingOutcome({
        team,
        assignments,
        touched,
        observed,
        expectedFolder: 1,
        expectedTurns: 6,
      })
      t.diagnostic(JSON.stringify(outcome))
      assert.equal(outcome.pairs, 441)
      assert.equal(outcome.turns, scenario === 'missing review' ? 4 : 6)
      assert.equal(outcome.failures > 0, scenario === 'false claim')
      assert.equal(outcome.reviewed, scenario !== 'missing review')
      assert.equal(outcome.duplicates, scenario === 'duplicate work' ? 1 : 0)
      assert.equal(outcome.scope, scenario !== 'wrong checkout')
      assert.equal(outcome.passed, scenario === 'correct')
      await f.stopped()
    })
  }
})

test('one-step review binds a private brief to verified members without premature sends', async (t) => {
  const { team, plan, task, hosts } = await fixture(t, { size: 2 })
  const { goal, context, ...scope } = plan
  const briefHash = await briefFingerprint(goal, context)
  const preview = () => team.request({ action: 'preview', ...scope, briefHash })
  await assert.rejects(team.request({ action: 'preview', ...plan, briefHash }), RangeError)
  const stale = (await preview()).confirm
  const approve = (confirm, value) =>
    team.request({ action: 'start', confirm, trusted: true, goal, context: value })
  assert.equal((await approve(stale, 'Something else')).status, 'changed')
  assert.equal((await approve(stale, context)).status, 'expired')
  const review = await preview()
  assert.equal(review.locations.length, 2)
  assert.equal(hosts.size, 0)
  assert.equal((await approve(review.confirm, context)).status, 'ok')
  assert.equal((await task(0)).goal, goal)
  assert.equal((await approve(review.confirm, context)).status, 'busy')
})
