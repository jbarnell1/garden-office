import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { digest, fromDisk, fromHook, isOpaque, sessionKey } from '../observer/events.mjs'
import { inProject, projectKey } from '../observer/project.mjs'
import { copilotSignal } from '../observer/copilot.mjs'
import { hookConfig, readEvents } from '../observer/index.mjs'
import { officeEvents, readActivity } from '../lib/activity.mjs'
import { claudeSessions } from '../lib/claude.mjs'
import { claudeWatch, withClaude } from '../public/claude.js'
import { namedLook, outfit } from '../public/wardrobe.js'
import { roster } from '../public/roster.js'
import { familyRole } from '../public/helpers.js'
import { eventLabel, journal } from '../public/journal.js'
import { profile, profileFacts, relatedDesks } from '../public/profile.js'
import { peekFacts, peekLinks } from '../public/peek.js'
import { buildOffice, transitions } from '../public/work.js'
import { returnStory } from '../public/return-story.js'

const raw = '4ccb01c4-755c-4b4a-a9be-9622320b29c3'
const secret = 'private-marker-8237'
const input = {
  session_id: raw,
  agent_id: secret,
  agent_type: secret,
  teammate_name: secret,
  team_name: secret,
  task_id: '3',
  task_subject: secret,
  task_description: secret,
}
const key = digest('test')
const now = Date.now()
const signal = (name, patch = {}, at = now) =>
  fromHook(key, 'claude', { ...input, hook_event_name: name, ...patch }, at)
const main = (name, at) => signal(name, { agent_id: undefined }, at)

test('Claude model switches use only verified session and model fields', () => {
  const change = {
    session_id: raw,
    hook_event_name: 'PostModelSwitch',
    from_model: secret,
    requested_model: secret,
    to_model: 'claude-opus-5[1m]',
    model: 'claude-sonnet-5',
    context_tokens: 12345,
    pricing: secret,
  }
  const emit = (patch = {}, host = 'claude') => fromHook(key, host, { ...change, ...patch }, now)
  const row = emit()
  assert.deepEqual(row, {
    id: row.id,
    session: sessionKey(key, 'claude', raw),
    host: 'claude',
    type: 'model',
    at: now,
    model: change.to_model,
  })
  assert.deepEqual(fromDisk({ ...row, seat: 1, returnTarget: key, task: secret }), row)
  for (const update of [{ agent: key }, { host: 'codex' }, { model: secret }, { model: 'gpt-5' }])
    assert.equal(fromDisk({ ...row, ...update }), undefined)
  for (const to_model of [undefined, '', ' ', false, {}, null]) assert.equal(emit({ to_model }), undefined)
  for (const to_model of [secret, 'gpt-5', 'claude-opus-5/private']) {
    const unknown = emit({ to_model })
    assert.equal(unknown.model, null)
    assert.deepEqual(fromDisk(unknown), unknown)
  }
  for (const host of ['codex', 'copilot']) assert.equal(emit({}, host), undefined)
  assert.equal(emit({ agent_id: secret }), undefined)
  assert.equal(emit({ hook_event_name: 'PreModelSwitch' }), undefined)
})

test('task lifecycle uses explicit worker IDs and skips ambiguous reports', () => {
  for (const [name, label] of [
    ['TaskCreated', 'Creating a task'],
    ['TaskCompleted', 'Closing a task'],
    ['TeammateIdle', 'Teammate going idle'],
  ]) {
    for (const agent_id of [undefined, null, 0, '', ' ', true, {}, 'x'.repeat(513)])
      assert.equal(signal(name, { agent_id }), undefined)
    for (const host of ['codex', 'copilot'])
      assert.equal(fromHook(key, host, { ...input, hook_event_name: name }), undefined)
    const event = signal(name)
    assert.equal(eventLabel(event), label)
    assert.equal(event.teammate, true)
    assert.equal(event.parent, event.session)
    assert.equal(event.agent, signal('SubagentStart').agent)
    assert(!JSON.stringify(event).includes(secret))
    assert.deepEqual(fromDisk({ ...event, task_subject: secret, teammate_name: secret }), event)
    const altered = fromDisk({ ...event, host: 'codex', task: secret })
    assert.equal(altered.teammate, undefined)
    assert.equal(altered.task, undefined)
  }
  assert.equal(signal('TaskCompleted', { task_id: undefined }), undefined)
  assert.equal(signal('TaskCreated', { teammate_name: undefined }).teammate, undefined)
})

test('teammate task activity does not complete a worker, resolve a request or invent a handoff', () => {
  const start = main('SessionStart', now - 2000)
  const request = signal('PermissionRequest', {}, now - 1000)
  const task = signal('TaskCompleted')
  const events = [start, request, task]
  const sessions = roster(events, {}, now)
  const [parent, child] = [sessions.find((p) => !p.parent), sessions.find((p) => p.parent)]
  assert.equal(child.role, 'Teammate')
  assert.equal(child.type, 'waiting')
  assert.equal(child.at, request.at)
  assert.equal(familyRole(parent, child), 'Teammate')
  assert.equal(familyRole(child, parent), 'Lead')
  const office = buildOffice('A', {}, sessions, now)
  const inspect = {
    p: parent,
    local: true,
    office,
    sessions,
    now,
    seat: office.assigned[parent.id],
    zone: 'studio',
  }
  const peeks = peekLinks(relatedDesks(inspect), office, false)
  assert.equal(peeks[0].relationship, 'Teammate')
  assert.equal(peeks[0].state, 'Approval requested')
  assert.match(peekFacts(inspect, now).team, /1 teammate/)
  const markup = profile(inspect)
  assert.match(markup, /1 teammate/)
  assert.match(markup, /1 needs you/)
  const facts = profileFacts({ ...inspect, p: child })
  assert.equal(facts.state, 'Approval requested')
  assert.equal(facts.timeline[0].title, 'Closing a task')
  const story = returnStory({ events, sessions, office, now })
  assert.equal(story.needs[0].id, request.id)
  assert.deepEqual(story.moments, [])
  assert.deepEqual(transitions([parent], sessions, [], [], now), [])
  const j = journal({ events, sessions, notes: [], reviewed: { ids: [] }, office })
  assert.equal(j.rows[0].members[0].event.id, request.id)
  assert.equal(j.rows[0].history.at(-1).label, 'Closing a task')
  const idle = roster([...events, signal('TeammateIdle')], {}, now).find((p) => p.parent)
  assert.equal(idle.type, 'idle')
  assert.equal(idle.id, child.id)
  assert.equal(idle.teammate, true)
  const working = roster([...events, signal('PostToolUse', { tool_name: 'Read' })], {}, now).find(
    (p) => p.parent,
  )
  assert.equal(working.role, 'Teammate')
  assert.equal(working.type, 'read')
})

test('a visit requires a fresh start and a matching, live lead on the same checkout', () => {
  const start = main('SessionStart', now - 3000)
  const child = signal('SubagentStart', {}, now - 2500)
  const task = signal('TaskCreated')
  const team = roster([start, child, task], {}, now)
  const lead = team.find((p) => !p.parent)
  const member = team.find((p) => p.parent)
  const visit = (parent, helper = member) => transitions([lead], [parent, helper], [], [], now)
  assert.equal(visit(lead)[0].source, 'Teammate started')
  for (const changed of [
    { host: undefined },
    { host: 'copilot' },
    { worktree: 'moved' },
    { type: 'end' },
    { type: 'stale' },
    { history: [{ ...start, branchChanged: true }] },
  ])
    assert.deepEqual(visit({ ...lead, ...changed }), [])
  assert.deepEqual(visit(lead, { ...member, history: [{ ...child, at: now - 60_000 }, task] }), [])
})

test('replaying historical role changes never transfers an expired sweater', () => {
  const first = main('SessionStart', now - 13 * 3600_000)
  const other = signal('SessionStart', { agent_id: undefined, session_id: 'other' }, now - 5_000)
  const back = main('UserPromptSubmit', now)
  const team = roster(
    [first, other, back],
    { studio: { cast: { claude1: { role: 'Reviewer', knit: 'mint', name: 'Ada' } } } },
    now,
  )
  const returning = team.find((p) => p.id === back.session)
  const current = team.find((p) => p.id === other.session)
  assert.equal(current.role, 'Reviewer')
  assert.equal(returning.role, 'Session')
  // They come back in their own name's sweater, not the one saved for the other seat.
  assert.equal(current.knit, 'mint')
  const own = outfit(namedLook(returning.name)).name
  assert.equal(returning.knit, own === 'Original' ? undefined : own)
  assert.notEqual(current.worker, returning.worker)
})

test('a parent exit retires pending child requests without inventing a successful handoff', () => {
  const start = main('SessionStart', now - 5000)
  const wait = signal('PermissionRequest', {}, now - 4000)
  const close = main('SessionEnd', now - 3000)
  const late = signal('PermissionRequest', {}, now - 2000)
  const resume = main('SessionStart', now - 1000)
  for (const events of [
    [start, wait, close],
    [start, close, late],
    [start, wait, close, resume],
    [start, close, late, resume],
  ]) {
    const sessions = roster(events, {}, now)
    const child = sessions.find((p) => p.parent)
    assert.equal(child.type, 'stale')
    assert.equal(child.retired, true)
    const office = buildOffice('A', {}, sessions, now)
    assert.equal(office.assigned[child.id], undefined)
    const story = returnStory({ events, sessions, office, now })
    assert.deepEqual([story.needs, story.check, story.moments], [[], [], []])
    assert.deepEqual(transitions([], sessions, [], [], now), [])
  }
  const back = roster([start, wait, close, resume, signal('PermissionRequest')], {}, now).find(
    (p) => p.parent,
  )
  assert.equal(back.type, 'waiting')
  assert.equal(back.retired, undefined)
})

test('Copilot reports a helper only for a stable ID and unambiguous parentage', () => {
  const body = {
    sessionId: raw,
    agentName: secret,
    agentId: secret,
    toolName: 'view',
    response: secret,
    toolResult: secret,
  }
  const convert = (name, changes = {}) =>
    fromHook(key, 'copilot', copilotSignal(name, { ...body, ...changes }))
  const event = convert('postToolUse')
  assert.equal(event.type, 'read')
  assert.ok(isOpaque(event.agent))
  assert.equal(convert('subagentStop').agent, event.agent)
  assert.equal(convert('notification', { notification_type: 'permission_prompt' }).request, 'permission')
  for (const patch of [
    { agentId: '' },
    { agentId: 0 },
    { agent_id: 'other' },
    { parentAgentId: 'nested' },
    { parent_agent_id: 'nested' },
  ])
    assert.equal(convert('postToolUse', patch), undefined)
  for (const name of ['sessionStart', 'sessionEnd', 'agentStop', 'subagentStart'])
    assert.equal(convert(name), undefined)
  assert.equal(convert('subagentStop', { agentId: undefined }), undefined)
  assert.equal(convert('postToolUse', { agentId: undefined, agentType: 'task' }), undefined)
})

test('a burst on another checkout cannot replace an approval with a task preview', () => {
  const start = main('SessionStart', now - 3000)
  const wait = signal('PermissionRequest', {}, now - 2000)
  const closing = signal('TaskCompleted', {}, now - 1000)
  const burst = Array.from({ length: 600 }, (_, i) => ({
    id: digest('other', i),
    type: 'read',
    host: 'codex',
    session: digest('busy'),
    at: now,
  }))
  const events = officeEvents([start, wait, closing, ...burst])
  assert.equal(events.length, 600)
  assert.deepEqual(events.slice(0, 2), [start, wait])
  const sessions = roster(events, {}, now)
  assert.equal(returnStory({ events, sessions, now }).needs[0].id, wait.id)
})

test('reordering, leaving or adding a status-only desk preserves the other workers in that checkout', () => {
  const person = (id) => ({ session: digest(id), kind: 'interactive', type: 'working' })
  const alice = person('a'),
    ben = person('b'),
    cora = person('c')
  const prefs = { studio: { cast: { claude2: { name: 'Ben', sprite: 4, role: 'Reviewer' } } } }
  const load = (rows, prev = []) =>
    roster(withClaude([], { tree: null, at: now, rows }, [], now), prefs, now, prev)
  let prior = load([alice, ben])
  for (const rows of [[ben, alice], [ben], [cora, ben], [ben, cora], [cora, alice, ben]]) {
    prior = load(rows, prior)
    const active = prior.find((p) => p.id === ben.session)
    assert.equal(active.worker, 'claude2')
    assert.equal(active.name, 'Ben')
    assert.equal(active.sprite, 4)
    assert.equal(active.role, 'Reviewer')
    assert.equal(new Set(prior.map((p) => p.worker)).size, rows.length)
  }
  const actor = prior.find((p) => p.id === ben.session)
  for (const change of [
    { worktree: 'elsewhere' },
    { parent: 'other' },
    { host: 'copilot' },
    { worker: 'claudeChild2' },
  ]) {
    assert.equal(load([ben], [{ ...actor, ...change }])[0].worker, 'claude1')
  }
})

test('CLI polling never turns a quiet session into a newly stopped turn', async () => {
  let at = now
  let type = 'idle'
  const row = { session: digest('agent'), kind: 'interactive' }
  const watch = claudeWatch(
    () => {},
    async () => ({ status: 'ok', rows: [{ ...row, type }] }),
    () => at,
  )
  watch.toggle(null)
  await Promise.resolve()
  const poll = async () => {
    at += 21000
    await watch.tick()
    return withClaude([], watch.state.snapshot, [], at)
  }
  for (let i = 0; i < 8; i++) assert.equal((await poll())[0].at, now)
  const idle = roster(await poll(), {}, at)
  // Still open in its terminal, so still at the desk.
  assert.equal(buildOffice('A', {}, idle, at).occupied.size, 1)
  assert.equal(buildOffice('A', {}, idle, now + 40 * 3600000).occupied.size, 1)
  const previous = [{ ...row, type: 'idle', host: 'claude', at: now - 240001 }]
  assert.equal(withClaude(previous, watch.state.snapshot, [], at), previous)
  type = 'working'
  assert.equal((await poll())[0].at, at)
  type = 'idle'
  assert.equal((await poll())[0].at, at)
})

test('a contradictory process listing never transfers the active session to a guessed owner', () => {
  const path = tmpdir()
  const row = { kind: 'interactive', status: 'busy', cwd: path, sessionId: raw, pid: 123, startedAt: now }
  for (const other of [{ pid: 456 }, { startedAt: now - 1 }, { status: 'unavailable' }]) {
    const conflict = { ...row, ...other }
    for (const rows of [
      [row, conflict],
      [conflict, row],
      [row, conflict, row],
    ])
      assert.deepEqual(claudeSessions(rows, path, key), [])
  }
})

test('three command adapters and a nested worktree keep identities, approvals and history separate', async (t) => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'garden-team-test-')))
  const project = join(base, 'current project')
  const linked = join(project, 'other checkout')
  const child = join(linked, 'src')
  const home = join(base, 'observer')
  const prior = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  t.after(async () => {
    if (prior === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = prior
    await rm(base, { recursive: true, force: true })
  })
  await mkdir(child, { recursive: true })
  await mkdir(join(project, '.git'))
  await writeFile(join(linked, '.git'), 'gitdir: private')
  const currentKey = await projectKey(project)
  const linkedKey = await projectKey(linked)
  assert.equal(await inProject(currentKey, child), false)
  assert.equal(await inProject(linkedKey, child), true)
  const source = (path, current) => ({
    path,
    since: 0,
    row: { id: digest(path), current, label: current ? 'Current' : 'Worktree 1' },
  })
  const sources = [source(project, true), source(linked, false)]
  const connections = { sources: async () => sources }
  const agents = ['claude', 'copilot', 'codex']
  const hooks = Object.fromEntries(
    await Promise.all(agents.map(async (host) => [host, (await hookConfig(project, host)).hooks])),
  )
  const other = (await hookConfig(linked, 'claude')).hooks
  const script = fileURLToPath(new URL('../observer/capture.mjs', import.meta.url))
  const env = { GARDEN_OFFICE_HOME: home }
  for (const name of ['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT'])
    if (process.env[name]) env[name] = process.env[name]
  function run(host, name, extra = {}, config = hooks[host]) {
    const handler = config[name][0]
    const args =
      host === 'copilot'
        ? handler.args
        : host === 'claude'
          ? handler.hooks[0].args
          : [script, host, currentKey]
    if (host === 'codex') assert.ok(handler.hooks[0].command.includes(currentKey))
    const result = spawnSync(process.execPath, args, {
      input: JSON.stringify({
        cwd: project,
        ...(host === 'copilot' ? { sessionId: raw } : { session_id: raw, hook_event_name: name }),
        prompt: secret,
        tool_input: secret,
        response: secret,
        transcript_path: secret,
        ...extra,
      }),
      env,
      windowsHide: true,
      encoding: 'utf8',
      timeout: 5000,
    })
    assert.equal(result.status, 0)
    assert.equal(result.stdout + result.stderr, '')
  }
  for (const host of agents) run(host, host === 'copilot' ? 'sessionStart' : 'SessionStart')
  run('claude', 'PostModelSwitch', { to_model: 'claude-opus-5', requested_model: secret })
  run('claude', 'TaskCreated', input)
  run('claude', 'PermissionRequest', input)
  run('claude', 'TaskCompleted', input)
  run('claude', 'TeammateIdle', { teammate_name: secret })
  run('claude', 'PermissionRequest', { cwd: child })
  run('claude', 'SessionStart', { cwd: child }, other)
  run('codex', 'SubagentStart', { agent_id: secret })
  run('copilot', 'postToolUse', { agentId: secret, toolName: 'edit' })
  const { events, worktrees } = await readActivity(connections)
  assert.equal(events.length, 9)
  assert.equal((await readEvents(linked)).length, 1)
  const at = Date.now()
  const snapshot = {
    tree: worktrees[0].id,
    at,
    rows: claudeSessions(
      [{ sessionId: raw, cwd: project, status: 'busy', kind: 'interactive' }],
      project,
      currentKey,
    ),
  }
  const people = roster(withClaude(events, snapshot, worktrees, at), {}, at)
  assert.deepEqual(
    people.filter((p) => p.model).map((p) => [p.id, p.model]),
    [[sessionKey(currentKey, 'claude', raw), 'claude-opus-5']],
  )
  assert.equal(people.length, 7)
  assert.equal(new Set(people.map((p) => p.worker).filter(Boolean)).size, 5)
  assert.equal(new Set(people.map((p) => p.id)).size, 7)
  assert.equal(people.filter((p) => p.linked).length, 1)
  assert.equal(people.find((p) => p.linked).id, sessionKey(linkedKey, 'claude', raw))
  const office = buildOffice('A', {}, people, at)
  const story = returnStory({ events, sessions: people, office, now: at })
  assert.equal(story.needs.length, 1)
  assert.equal(story.needs[0].kind, 'permission')
  assert.equal(story.needs[0].personId, people.find((p) => p.teammate).id)
  for (const agent of people.filter((p) => p.parent)) {
    const lead = people.find((p) => p.id === agent.parent)
    assert.equal(lead.id, sessionKey(currentKey, agent.host, raw))
    assert.equal(lead.worktree, agent.worktree)
    assert.notEqual(lead.name, agent.name)
    assert.equal(familyRole(lead, agent), agent.host === 'claude' ? 'Teammate' : 'Subagent')
  }
  run('copilot', 'subagentStop', { agentId: secret })
  run('claude', 'TeammateIdle', input)
  const after = await readActivity(connections)
  const next = roster(after.events, {}, Date.now(), people)
  const scenes = transitions(people, next, [], [])
  // A subagent finishing changes its lead's count, not the room.
  assert.deepEqual(scenes, [])
  assert.deepEqual(returnStory({ events: after.events, sessions: next }).needs, [])
  for (const project of [currentKey, linkedKey]) {
    const dir = join(home, 'events', project)
    for (const name of await readdir(dir)) {
      const text = await readFile(join(dir, name), 'utf8')
      for (const marker of [secret, raw, base, 'current project', 'other checkout'])
        assert.ok(!text.includes(marker))
    }
  }
})
