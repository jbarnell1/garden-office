import test from 'node:test'
import assert from 'node:assert/strict'
import { teamPlan } from '../lib/team.mjs'
import { recommend, sampleSummary } from '../lib/staffing.mjs'
import {
  minimumTurns,
  planProblem,
  reviewTeam,
  suggestTeam,
  teamUpdates,
  teamHeading,
} from '../public/team-planner.js'

const project = { folder: 'Studio', trees: [], occupied: new Map([[2, { name: 'Maya' }]]) }
const catalog = {
  installed: ['codex', 'claude'],
  rows: [{ id: 'other', seat: 3, state: 'idle', name: 'Ivy' }],
}
const goal = 'Improve the keyboard controls and update the README.'
const example = (size) => suggestTeam({ goal, size }, recommend(sampleSummary, size), project, catalog)
const prepare = (size) => {
  const { members, minutes, turns } = example(size)
  return { members, minutes, turns, goal, context: 'Keep existing shortcuts working.' }
}

test('recommended teams use the goal and project without launching, sharing context or touching occupied desks', () => {
  const draft = example('auto')
  assert.equal(draft.members.length, recommend(sampleSummary).suggested)
  assert.match(draft.members[0].role, /^Lead/)
  assert.match(draft.members.at(-1).role, /Independent reviewer/)
  assert.ok(draft.members.some((m) => m.role.includes('Accessibility reviewer')))
  assert.ok(draft.members.some((m) => m.role.includes('Technical writer')))
  assert.ok(draft.members.some((m) => m.role.includes('API builder')))
  for (const m of draft.members) {
    assert.ok(![2, 3].includes(m.seat))
    assert.ok(!['Maya', 'Ivy'].includes(m.name))
    assert.equal(m.provider, 'codex')
    assert.equal(m.tree, null)
    assert.ok(!m.role.includes('README'))
  }
  assert.equal(project.occupied.size, 1)
  assert.equal(catalog.rows.length, 1)
  assert.equal(suggestTeam({ goal, size: 'auto' }, null, project, catalog).members.length, 3)
})

test('sizes 1–12 produce valid plans and leave room for a final lead turn', () => {
  for (let n = 1; n <= 12; n++) {
    const draft = prepare(n)
    assert.equal(draft.members.length, n)
    assert.equal(new Set(draft.members.map((m) => m.seat)).size, n)
    assert.equal(new Set(draft.members.map((m) => m.name)).size, n)
    assert.equal(draft.turns, 2 * n + 2)
    assert.equal(minimumTurns(n), n === 1 ? 1 : n + 1)
    const check = (data) => planProblem(data, project, catalog)
    assert.equal(check(draft), undefined)
    assert.deepEqual(teamPlan(draft), draft)
    assert.equal(check({ ...draft, turns: minimumTurns(n), minutes: 480 }), undefined)
    assert.match(check({ ...draft, turns: minimumTurns(n) - 1 }), /turns/)
  }
})

test('only suggest an available provider, current folder and seats within the project limit', () => {
  const auto = { goal, size: 'auto' }
  const rec = { suggested: 18 }
  const full = {
    ...project,
    occupied: new Map(Array.from({ length: 49 }, (_, i) => [i + 1, { name: 'Other' }])),
  }
  const last = suggestTeam(auto, rec, full, { installed: ['claude'], rows: [] })
  assert.deepEqual(
    last.members.map((m) => m.seat),
    [50],
  )
  assert.equal(last.members[0].provider, 'claude')
  assert.throws(() => suggestTeam({ ...auto, size: 2 }, rec, full, catalog), /smaller/)
  assert.throws(() => suggestTeam(auto, rec, project, { installed: [], rows: [] }), /Connect/)
  assert.throws(() => suggestTeam(auto, rec, { ...project, trees: [{ id: 'linked' }] }, catalog), /folder/)
  const nearlyFull = {
    ...catalog,
    rows: Array.from({ length: 22 }, (_, i) => ({ seat: i + 1, id: 'chat-' + i, name: 'Other' })),
  }
  assert.equal(suggestTeam(auto, rec, project, nearlyFull).members.length, 2)
  assert.equal(suggestTeam(auto, rec, project, catalog).members.length, 12)
})

test('invalid edits, hidden controls, changed desks, unavailable checkouts and duplicate names block review', () => {
  const data = prepare(3)
  for (const update of [
    { minutes: 1.25 },
    { minutes: 481 },
    { turns: 101 },
    { goal: ' ' },
    { goal: 'x'.repeat(3001) },
    { context: 'x'.repeat(3001) },
    { context: 'hidden\u202e' },
    { goal: 'bad\0' },
  ])
    assert.ok(planProblem({ ...data, ...update }, project, catalog))
  const [first, ...rest] = data.members
  for (const edit of [
    { role: '' },
    { role: 'x'.repeat(101) },
    { role: 'hidden\u200b' },
    { name: 'a'.repeat(33) },
    { name: '-bad' },
    { name: rest[0].name.toUpperCase() },
    { seat: rest[0].seat },
    { seat: 2 },
    { seat: 3 },
    { provider: 'missing' },
    { tree: 'missing' },
  ])
    assert.ok(planProblem({ ...data, members: [{ ...first, ...edit }, ...rest] }, project, catalog))
})

test('review includes each verified provider, exact path, sharing and budget risks without interpreting markup', () => {
  const data = prepare(3)
  data.goal = '<script>untrusted</script>'
  data.members[1].provider = 'claude'
  data.members[2].role = 'Review <img src=x>'
  const locations = data.members.map((m) => ({ folder: '/a<studio>', binary: '/bin/' + m.provider }))
  const html = reviewTeam(data, locations)
  for (const m of data.members) assert.ok(html.includes(m.name))
  for (const text of [
    '/bin/claude',
    '/bin/codex',
    '/a&#60;studio&#62;',
    'Independent reviewer',
    'automatically between providers',
    'same files',
    'do not cap spending',
    'account',
    'folder trust',
    '8 turns total',
    '30 minutes',
    '3 launches',
    'data-start disabled',
    'data-trust',
  ])
    assert.ok(html.includes(text), text)
  assert.doesNotMatch(html, /<script>|<img| checked/)
  assert.throws(() => reviewTeam(data, locations.slice(0, 2)), /verify/)
  assert.throws(() => reviewTeam(data, [...locations.slice(0, 2), { folder: 'only' }]), /verify/)
})

test('only active turns count as working, with human requests and pauses taking precedence', () => {
  const team = {
    members: [{ name: 'Robin', state: 'idle' }],
    budget: { state: 'running', active: { turns: 0 }, remaining: { turns: 2 } },
    events: [],
  }
  assert.equal(teamHeading(team), 'Team ready')
  team.events.push({ state: 'answered', from: 'Robin', to: 'Office' })
  assert.equal(teamHeading(team), 'Lead replied')
  team.budget.active.turns = 1
  assert.equal(teamHeading(team), 'Team at work')
  team.members[0].state = 'waiting'
  assert.equal(teamHeading(team), 'Waiting for you')
  team.budget.state = 'paused'
  assert.equal(teamHeading(team), 'Team paused')
})

function fixture() {
  let open = true
  const requests = [],
    renders = [],
    errors = []
  const tasks = new Set()
  const team = (state = 'running', finished = false, id = 'team') => ({ id, budget: { state }, finished })
  const updates = teamUpdates({
    team: team(),
    active: () => open,
    render: (next) => renders.push(next),
    warn: (text) => errors.push(text),
    call: (body) => new Promise((resolve, reject) => requests.push({ body, resolve, reject })),
    schedule(fn, delay) {
      assert.equal(delay, 2000)
      tasks.add(fn)
      return fn
    },
    cancel(fn) {
      tasks.delete(fn)
    },
  })
  const tick = () => {
    assert.equal(tasks.size, 1)
    const [fn] = tasks
    tasks.delete(fn)
    return fn()
  }
  return {
    updates,
    requests,
    renders,
    errors,
    tasks,
    team,
    tick,
    hide: () => {
      open = false
    },
  }
}

test('a late status read cannot undo a pause, duplicate it or implicitly resume work', async () => {
  const { updates, requests, renders, tick, team, tasks } = fixture()
  const first = tick()
  const paused = updates.run('pause')
  await updates.run('pause')
  assert.deepEqual(
    requests.map((r) => r.body),
    [{ action: 'status' }, { action: 'pause', id: 'team' }],
  )
  requests[1].resolve({ team: team('paused') })
  await paused
  requests[0].resolve({ team: team() })
  await first
  assert.deepEqual(
    renders.map((t) => t.budget.state),
    ['running', 'paused'],
  )
  await updates.run('pause')
  await updates.run('dismiss')
  assert.equal(requests.length, 2)
  assert.equal(tasks.size, 1)
  const resume = updates.run('resume')
  requests[2].resolve({ team: team() })
  await resume
  assert.equal(renders.at(-1).budget.state, 'running')
  updates.clear()
  assert.equal(tasks.size, 0)
})

test('failed commands are never replayed, and dismissal waits for confirmed worker exits', async () => {
  const { updates, requests, renders, errors, tick, team, tasks } = fixture()
  const stop = updates.run('stop')
  requests[0].reject(Error('Disconnected'))
  await stop
  assert.deepEqual(errors, ['Disconnected'])
  const status = tick()
  assert.deepEqual(requests[1].body, { action: 'status' })
  requests[1].resolve({ team: team('stopped') })
  await status
  await updates.run('dismiss')
  assert.equal(requests.length, 2)
  const final = tick()
  requests[2].resolve({ team: team('stopped', true) })
  await final
  assert.equal(tasks.size, 0)
  const dismiss = updates.run('dismiss')
  assert.deepEqual(requests[3].body, { action: 'dismiss', id: 'team' })
  requests[3].resolve({ status: 'ok' })
  await dismiss
  assert.equal(renders.at(-1), null)
  assert.equal(tasks.size, 0)
})

test('clearing, hiding or replacing the sheet invalidates late results and every follow-up timer', async () => {
  for (const exit of ['clear', 'hide', 'replace']) {
    const { updates, tick, requests, team, renders, tasks, hide } = fixture()
    const poll = tick()
    if (exit === 'clear') updates.clear()
    if (exit === 'hide') hide()
    requests[0].resolve({ team: team('running', false, 'other') })
    await poll
    await updates.run('stop')
    assert.equal(requests.length, 1)
    assert.equal(tasks.size, 0)
    assert.ok(!renders.some((t) => t?.id === 'other'))
  }
})
