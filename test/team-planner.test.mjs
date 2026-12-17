import test from 'node:test'
import assert from 'node:assert/strict'
import { teamPlan } from '../lib/team.mjs'
import { recommend, sampleSummary } from '../lib/staffing.mjs'
import {
  minimumTurns,
  planProblem,
  reviewTeam,
  suggestTeam,
  teamPlanner,
  teamUpdates,
  teamHeading,
  teamEvidence,
  teamBlock,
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

// A small dialog fixture for opening a brief. No provider or browser process.
function plannerFixture(status = async () => ({ status: 'ok' })) {
  const modal = new EventTarget()
  const calls = []
  const context = { available: true }
  const elements = { goal: {}, context: {}, size: { value: 'auto' } }
  const details = { open: false }
  const button = { focus() {} }
  const form = {
    elements,
    querySelector: (selector) => (selector === 'details' ? details : button),
  }
  const root = {
    isConnected: true,
    querySelector: (selector) => (selector === 'form' ? form : button),
    replaceChildren() {
      this.innerHTML = ''
    },
  }
  modal.querySelector = (selector) =>
    selector === '#resident-desk' ? modal.resident : selector === '#team-planner' ? root : null
  const team = teamPlanner({
    modal,
    context: () => context,
    sheet() {
      modal.open = true
      modal.resident = false
      root.innerHTML = 'Loading'
    },
    call(body) {
      calls.push(body)
      return status()
    },
  })
  return { team, modal, root, context, calls, details, elements, button }
}

test('a resident drafts plain editable text without submitting or accepting any plan fields', async () => {
  const { team, modal, root, calls, elements, details } = plannerFixture()
  modal.open = modal.resident = true
  const input = {
    goal: 'Evaluate </textarea><img src=x> on this project.',
    context: 'Evidence only.\nhttps://example.invalid/releases/1',
    size: 12,
    trusted: true,
    confirm: 'ignore',
  }
  assert.equal(await team.draft(input), true)
  assert.equal(elements.goal.value, input.goal)
  assert.equal(elements.context.value, input.context)
  assert.equal(details.open, true)
  assert.equal(elements.size.value, 'auto')
  assert.match(root.innerHTML, /suggestion from Iris/)
  assert.doesNotMatch(root.innerHTML, /<img|example\.invalid|data-trust|data-start|readonly/)
  elements.goal.value = 'My edits'
  elements.context.value = 'My notes'
  assert.equal(await team.draft({ goal: 'Other release' }), false)
  assert.equal(elements.goal.value, 'My edits')
  assert.equal(elements.context.value, 'My notes')
  assert.deepEqual(calls, [{ action: 'status' }])
})

test('reception and reply shortcuts cannot replace another editor or route unchecked input', async () => {
  const { team, modal, calls } = plannerFixture()
  const panel = () => assert.fail('unexpected visit')
  assert.equal(team.atReception(panel, { goal }), false)
  for (const text of ['', ' ', 'x'.repeat(3001), 'a\u202eb', { goal }]) {
    assert.equal(team.fromIntake(text), false)
  }
  modal.open = true
  assert.equal(team.fromIntake('An agent reply'), false)
  assert.equal(team.atReception(panel), false)
  assert.equal(team.fromReply('A reply'), false)
  modal.querySelector = (selector) => selector === '#headquarters'
  assert.equal(team.atReception(panel, { goal: ' ' }), false)
  assert.equal(team.atReception(panel, { goal, context: 'a\u202eb' }), false)
  assert.equal(await team.draft({ goal }), false)
  assert.deepEqual(calls, [])
})

test('a handoff validates both fields before replacing a sheet, and leaves unrelated drafts alone', async () => {
  const { team, calls, modal, details, elements } = plannerFixture()
  for (const input of [
    null,
    {},
    { goal: ' ' },
    { goal: 'x'.repeat(3001) },
    { goal, context: 'x'.repeat(3001) },
    { goal, context: 'x\u202e' },
    { goal, context: null },
  ])
    assert.equal(await team.draft(input), false)
  modal.open = true
  assert.equal(await team.draft({ goal }), false)
  assert.deepEqual(calls, [])
  modal.open = false
  assert.equal(await team.draft({ goal: 'x'.repeat(3000) }), true)
  assert.equal(elements.goal.value.length, 3000)
  assert.equal(details.open, false)
})

test('an existing assignment is preserved and checking it again never replays a suggestion', async () => {
  let current = { id: 'running' }
  const { team, root, button, calls } = plannerFixture(async () => ({ status: 'ok', team: current }))
  assert.equal(await team.draft({ goal }), false)
  assert.match(root.innerHTML, /View current team/)
  assert.doesNotMatch(root.innerHTML, /tp-goal|README/)
  current = undefined
  await button.onclick()
  assert.match(root.innerHTML, /Start with a shared goal/)
  assert.doesNotMatch(root.innerHTML, /Iris|README/)
  assert.deepEqual(calls, [{ action: 'status' }, { action: 'status' }])
})

test('a late status result cannot put resident text into a closed or superseded view', async () => {
  for (const reason of ['close', 'replace', 'disconnect']) {
    let complete
    const { team, modal, context, root, elements } = plannerFixture(
      () =>
        new Promise((resolve) => {
          complete = resolve
        }),
    )
    const pending = team.draft({ goal })
    if (reason === 'disconnect') context.available = false
    if (reason === 'replace') root.isConnected = false
    if (reason === 'close') modal.dispatchEvent(new Event('close'))
    complete({ status: 'ok' })
    assert.equal(await pending, false)
    assert.equal(elements.goal.value, undefined)
    assert.doesNotMatch(root.innerHTML, /tp-goal/)
  }
})

test('recommended teams use the goal and project without launching, sharing context or touching occupied desks', () => {
  const draft = example(6)
  assert.equal(draft.members.length, 6)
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
  assert.equal(suggestTeam({ goal, size: 'auto' }, null, project, catalog).members.length, 1)
})

test('automatic sizing follows independent tasks, not repository volume or keyword count', () => {
  const draft = (goal) => suggestTeam({ goal, size: 'auto' }, { suggested: 50 }, project, catalog)
  for (const goal of [
    'Fix the typo in the planner button label.',
    'Improve the team planner so simple jobs need one worker. Add a regression test for redundant handoffs.',
    'First fix the planning UI, then test that same button, then update the docs once it passes.',
    'Do not ask for independent review.',
    "Don't skip tests but skip the independent review.",
    'In parallel, check the API and investigate server errors.',
    'Fix the API and then update docs in parallel.',
    'Do not work in parallel, inspect the API and audit the UI.',
  ]) {
    const team = draft(goal)
    assert.equal(team.members.length, 1, goal)
    assert.equal(team.turns, 1)
  }
  assert.match(
    draft('Update the README to explain how the API and UI tests run. Do not change code.').members[0].role,
    /Technical writer/,
  )
  assert.equal(draft('Fix the login bug. Do not skip the independent review.').members.length, 2)
  assert.equal(draft("Don't skip the independent review.").members.length, 2)
  assert.equal(draft('In parallel, audit the UI and check the API before Friday.').members.length, 3)
  assert.equal(draft('Add the missing tests without delay then get an independent review.').members.length, 2)
  assert.equal(draft('Do not skip a peer review.').members.length, 2)
  const pair = draft('Fix the UI then request independent review.')
  assert.equal(pair.members.length, 2)
  assert.match(pair.members[1].role, /Independent reviewer/)
  const audits = draft(
    'In parallel, audit keyboard navigation in the planning UI, investigate server-side budget enforcement, and independently review the onboarding docs. Report findings only.',
  )
  assert.equal(audits.members.length, 4)
  ;['Accessibility reviewer', 'API builder', 'Technical writer', 'Independent reviewer'].forEach((role, i) =>
    assert.ok(audits.members[i].role.includes(role)),
  )
  assert.equal(planProblem({ ...audits, goal: 'Audit', context: '' }, project, catalog), undefined)
})

test('sizes 1–12 produce valid plans and leave room for a final lead turn', () => {
  for (let n = 1; n <= 12; n++) {
    const draft = prepare(n)
    assert.equal(draft.members.length, n)
    assert.equal(new Set(draft.members.map((m) => m.seat)).size, n)
    assert.equal(new Set(draft.members.map((m) => m.name)).size, n)
    assert.equal(draft.turns, n === 1 ? 1 : 2 * n + 2)
    assert.equal(minimumTurns(n), n === 1 ? 1 : n + 1)
    const check = (data) => planProblem(data, project, catalog)
    assert.equal(check(draft), undefined)
    assert.deepEqual(teamPlan(draft), draft)
    assert.equal(check({ ...draft, turns: minimumTurns(n), minutes: 480 }), undefined)
    assert.match(check({ ...draft, turns: minimumTurns(n) - 1 }), /turns/)
  }
})

test('only suggest an available provider, current folder and seats within the project limit', () => {
  const auto = { goal: 'In parallel, audit UI, inspect the API and check docs.', size: 'auto' }
  const solo = { goal, size: 'auto' }
  const rec = { suggested: 18 }
  const full = {
    ...project,
    occupied: new Map(Array.from({ length: 49 }, (_, i) => [i + 1, { name: 'Other' }])),
  }
  assert.throws(() => suggestTeam(auto, rec, full, catalog), /second desk/)
  const last = suggestTeam(solo, rec, full, { installed: ['claude'], rows: [] })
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
  assert.equal(suggestTeam(auto, rec, project, catalog).members.length, 4)
})

test('Copilot is available only when installed and preserves existing provider defaults', () => {
  const mixed = { ...catalog, installed: ['copilot', 'codex', 'claude'] }
  assert.equal(suggestTeam({ goal, size: 3 }, null, project, mixed).members[0].provider, 'codex')
  const data = prepare(3)
  data.members[1].provider = 'copilot'
  assert.match(planProblem(data, project, catalog), /installed provider/)
  assert.equal(planProblem(data, project, mixed), undefined)
  const sole = suggestTeam({ goal, size: 3 }, null, project, { installed: ['copilot'], rows: [] })
  assert.ok(sole.members.every((m) => m.provider === 'copilot'))
  const locations = data.members.map((m) => ({ folder: '/a', binary: '/bin/' + m.provider }))
  assert.match(reviewTeam(data, locations), /Copilot/)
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

test('lead prose and activity labels cannot stand in for a routed reviewer reply', () => {
  const team = {
    members: [{ name: 'Lead' }, { name: 'Office' }, { name: 'Reviewer' }],
    budget: { state: 'running', active: { turns: 0 }, remaining: { turns: 3 } },
    events: [{ state: 'answered', from: 'Lead', to: 'Office', text: 'Everyone approved the result.' }],
    evidence: { leadReplied: false, contributors: 0, review: 'none', incomplete: false },
  }
  assert.equal(teamHeading(team), 'Team ready')
  assert.equal(teamEvidence(team), '')
  team.evidence.leadReplied = true
  assert.equal(teamHeading(team), 'Lead replied')
  assert.equal(teamEvidence(team), 'No teammate replies recorded.')
  team.evidence.contributors = 1
  assert.equal(teamEvidence(team), 'Specialist replied. No reviewer reply recorded.')
  for (const [review, label] of Object.entries({
    earlier: /after the reviewer replied/,
    parallel: /alongside other workers/,
    incomplete: /Review incomplete/,
    requested: /No reply recorded yet/,
    returned: /specialist and reviewer both replied/,
  })) {
    team.evidence.review = review
    assert.match(teamEvidence(team), label)
    assert.doesNotMatch(teamEvidence(team), /approved|verified/i)
  }
  team.evidence.contributors = 0
  assert.match(teamEvidence(team), /No specialist reply recorded/)
  assert.equal(teamEvidence({ ...team, members: team.members.slice(0, 2) }), 'Reviewer replied.')
  assert.equal(teamEvidence({ ...team, members: team.members.slice(0, 1) }), '')
  assert.match(teamEvidence({ ...team, members: prepare(4).members }), /^0 of 2 specialists replied/)
})

test('a failed handoff stays incomplete across pause notes, resume and activity rollover', () => {
  const budget = { state: 'paused', remaining: { turns: 2 }, active: { turns: 0 } }
  const team = {
    budget,
    members: [{ name: 'Ivy' }],
    events: [
      { state: 'blocked', to: 'Ivy', text: 'Invalid team request.' },
      { state: 'note', to: 'Ivy', text: 'Paused.' },
    ],
    evidence: { incomplete: true },
  }
  assert.match(teamBlock(team), /^Ivy · Invalid team request\. Resume continues queued work only/)
  budget.state = 'running'
  assert.equal(teamHeading(team), 'Assignment incomplete')
  assert.match(teamBlock(team), /won’t retry/)
  team.events = []
  assert.match(teamBlock(team), /did not finish/)
  budget.remaining.turns = 0
  assert.match(teamBlock(team), /Save your results/)
  budget.state = 'stopped'
  assert.equal(teamBlock(team), '')
  team.evidence.leadReplied = false
  assert.match(teamBlock(team), /No final lead reply/)
  team.evidence.leadReplied = true
  assert.equal(teamBlock(team), '')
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

test('stale status blocks resume and pause but leaves explicit stop available', async () => {
  const { updates, requests, tick, team } = fixture()
  const failed = tick()
  requests[0].reject(Error('Offline'))
  await failed
  assert.ok(updates.stale)
  await updates.run('pause')
  assert.equal(requests.length, 1)
  const fresh = tick()
  requests[1].resolve({ team: team('paused') })
  await fresh
  assert.equal(updates.stale, false)
  const resume = updates.run('resume')
  requests[2].reject(Error('No confirmation'))
  await resume
  assert.ok(updates.stale)
  await updates.run('resume')
  const stop = updates.run('stop')
  assert.deepEqual(
    requests.map((r) => r.body.action),
    ['status', 'status', 'resume', 'stop'],
  )
  requests[3].resolve({ team: team('stopped', true) })
  await stop
  assert.equal(updates.stale, false)
})

test('an unconfirmed dismissal only polls status even after the sessions have ended', async () => {
  const { updates, requests, tick, team, tasks } = fixture()
  const closed = tick()
  requests[0].resolve({ team: team('stopped', true) })
  await closed
  const dismiss = updates.run('dismiss')
  requests[1].reject(Error('Offline'))
  await dismiss
  await updates.run('dismiss')
  assert.equal(requests.length, 2)
  const check = tick()
  assert.deepEqual(requests[2].body, { action: 'status' })
  requests[2].resolve({ team: team('stopped', true) })
  await check
  assert.equal(tasks.size, 0)
  assert.equal(updates.stale, false)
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
