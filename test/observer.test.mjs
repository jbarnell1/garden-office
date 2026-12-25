import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readdir, appendFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { readEvents, recordHook, hookConfig, clearEvents } from '../observer/index.mjs'
import { fromDisk, fromHook, handledMark, isOpaque, sessionKey } from '../observer/events.mjs'
import { settleRequests } from '../lib/settle.mjs'
import { readOfficeCounts } from '../desktop/campus.mjs'
import { nodePath } from '../observer/node-path.mjs'
import { observe } from '../public/core.js'
import { gatherCrews } from '../public/crew.js'
import { transitions } from '../public/work.js'

const fixture = await mkdtemp(join(tmpdir(), 'garden-observer-'))
const project = join(fixture, 'local files')
const cwd = join(project, 'child')
const home = join(fixture, 'cache')
await mkdir(cwd, { recursive: true })
process.env.GARDEN_OFFICE_HOME = home
after(async () => {
  delete process.env.GARDEN_OFFICE_HOME
  await rm(fixture, { recursive: true, force: true })
})
const secret = 'example-unique-private-marker'
const base = {
  cwd,
  session_id: secret,
  model: 'gpt-5.2-codex',
  transcript_path: secret,
  prompt: secret,
  last_assistant_message: secret,
  permission_mode: secret,
  tool_input: { command: secret },
  tool_response: { text: secret },
  hook_event_name: 'PreToolUse',
  tool_name: 'Bash',
  tool_use_id: secret,
}
const config = await hookConfig(project, 'claude')
const observer = config.hooks.SessionStart[0].hooks[0]
const key = observer.args.at(-1)
const cache = join(home, 'events', key)

test('Copilot preview uses direct commands and passes only status to the shared journal', async () => {
  const { version, hooks } = await hookConfig(project, 'copilot')
  assert.equal(version, 1)
  assert.deepEqual(Object.keys(hooks).sort(), [
    'agentStop',
    'notification',
    'postToolUse',
    'postToolUseFailure',
    'sessionEnd',
    'sessionStart',
    'subagentStop',
  ])
  assert.equal(hooks.notification[0].matcher, 'permission_prompt|elicitation_dialog')
  const payload = {
    sessionId: secret,
    cwd,
    toolName: 'view',
    toolArgs: secret,
    toolResult: secret,
    message: secret,
    initialPrompt: secret,
    transcriptPath: secret,
    hook_event_name: 'PermissionRequest',
  }
  const run = (event, patch = {}) => {
    const handler = hooks[event][0]
    assert.equal(handler.exec, nodePath())
    assert.equal(handler.args.at(-1), event)
    assert.equal(handler.timeoutSec, 3)
    for (const name of ['bash', 'powershell', 'command', 'env']) assert.equal(handler[name], undefined)
    const r = spawnSync(handler.exec, handler.args, {
      input: JSON.stringify({ ...payload, ...patch }),
      encoding: 'utf8',
      windowsHide: true,
    })
    assert.equal(r.status, 0)
    assert.equal(r.stdout + r.stderr, '')
  }
  await clearEvents(project)
  run('sessionStart')
  run('postToolUse')
  run('postToolUse', { toolName: 'edit' })
  run('notification', { notification_type: 'agent_completed' })
  run('notification', { notification_type: 'permission_prompt' })
  run('notification', { notification_type: 'elicitation_dialog' })
  run('postToolUseFailure')
  run('subagentStop', { agentName: secret, response: secret })
  run('subagentStop', { agentId: secret, agentName: secret, response: secret })
  run('agentStop')
  run('sessionEnd')
  run('sessionStart', { cwd: fixture })
  const items = await readEvents(project)
  assert.deepEqual(
    items.map((row) => row.type),
    ['start', 'read', 'write', 'waiting', 'waiting', 'error', 'end', 'idle', 'end'],
  )
  assert.equal(items[6].parent, items[0].session)
  assert.ok(isOpaque(items[6].agent))
  assert.equal(items.filter((e) => e.agent).length, 1)
  assert.deepEqual(
    items.filter((row) => row.type === 'waiting').map((row) => row.request),
    ['permission', 'question'],
  )
  assert.ok(items.every((row) => row.host === 'copilot' && row.session === items[0].session && !row.model))
  for (const host of ['codex', 'claude']) assert.notEqual(items[0].session, fromHook(key, host, base).session)
  for (const part of await readdir(cache))
    assert.equal((await readFile(join(cache, part), 'utf8')).includes(secret), false)
  await clearEvents(project)
})

test('preview is local only and every configured hook can run in the background', async () => {
  const cli = fileURLToPath(new URL('../observer/setup.mjs', import.meta.url))
  for (const host of ['claude', 'codex']) {
    const result = spawnSync(process.execPath, [cli, '--project', project, '--host', host], {
      encoding: 'utf8',
    })
    assert.equal(result.status, 0)
    const preview = JSON.parse(result.stdout)
    assert.deepEqual(preview, await hookConfig(project, host))
    assert.equal(!!preview.hooks.PostModelSwitch, host === 'claude')
    assert.equal(preview.hooks.PreModelSwitch, undefined)
    if (host === 'claude') assert.equal(preview.hooks.SessionEnd[0].hooks[0].timeout, 1)
    else assert.ok(!preview.hooks.SessionEnd)
    assert.ok(preview.hooks.PermissionRequest)
    if (host === 'claude') assert.ok(!preview.hooks.Interrupt)
    for (const group of Object.values(preview.hooks)) {
      const handler = group[0].hooks[0]
      assert.equal(handler.async, true)
      assert.equal(handler.type, 'command')
      assert.ok(JSON.stringify(handler).includes(key))
    }
  }
  assert.deepEqual(await readdir(project), ['child'])
  assert.deepEqual(await readEvents(project), [])
})

test('Claude teardown is separate from turn completion, and never ends a subagent', () => {
  const end = { ...base, hook_event_name: 'SessionEnd' }
  assert.equal(fromHook(key, 'claude', end).type, 'end')
  assert.equal(fromHook(key, 'claude', { ...end, agent_id: 'child' }), undefined)
  assert.equal(fromHook(key, 'claude', { ...end, hook_event_name: 'Stop' }).type, 'idle')
  assert.equal(fromHook(key, 'codex', end), undefined)
})

test('questions and permissions retain only a safe category, including after disk reads', () => {
  for (const [host, hook_event_name, fields, kind] of [
    ['codex', 'PermissionRequest', {}, 'permission'],
    ['claude', 'Notification', { notification_type: 'permission_prompt' }, 'permission'],
    ['claude', 'Notification', { notification_type: 'agent_needs_input' }, 'question'],
    ['claude', 'PreToolUse', { tool_name: 'AskUserQuestion' }, 'question'],
    ['codex', 'PreToolUse', { tool_name: 'request_user_input' }, 'question'],
  ]) {
    const event = fromHook(key, host, { ...base, ...fields, hook_event_name, message: secret })
    assert.equal(event.type, 'waiting')
    assert.equal(fromDisk(event).request, kind)
    assert.equal(fromDisk({ ...event, type: 'idle' }).request, undefined)
    assert.equal(fromDisk({ ...event, request: secret }).request, undefined)
    assert.ok(!JSON.stringify(event).includes(secret))
  }
})

test('only allowlisted metadata survives, with a child attached to the session', () => {
  const emit = (fields) => fromHook(key, 'codex', { ...base, ...fields })
  const root = emit({})
  assert.equal(root.type, 'working')
  assert.ok(isOpaque(root.session))
  assert.ok(!JSON.stringify(root).includes(secret))
  assert.equal(root.model, base.model)
  assert.equal(emit({ model: 'gpt-5-' + secret }).model, undefined)
  assert.equal(emit({ model: 'claude-opus-5[1m]' }).model, 'claude-opus-5[1m]')
  assert.equal(emit({ model: 'claude-opus-5[' + secret + ']' }).model, undefined)
  assert.equal(emit({ hook_event_name: 'PermissionRequest' }).type, 'waiting')
  assert.equal(emit({ hook_event_name: 'SessionEnd' }), undefined)
  assert.equal(emit({ hook_event_name: 'SubagentStop' }), undefined)
  assert.equal(emit({ session_id: '' }), undefined)
  const child = emit({ hook_event_name: 'SubagentStart', agent_id: secret })
  assert.ok(isOpaque(child.agent))
  assert.notEqual(child.agent, root.session)
  assert.equal(child.parent, root.session)
  assert.equal(child.agent, emit({ agent_id: secret, tool_name: 'Read' }).agent)
  assert.equal(emit({ hook_event_name: 'SubagentStop', agent_id: secret }).type, 'end')
  assert.equal(emit({ hook_event_name: 'Stop' }).type, 'idle')
  assert.equal(emit({ tool_name: 'apply_patch' }).type, 'write')
  assert.equal(emit({ tool_name: 'mcp__github__' + secret }).type, 'github')
  assert.equal(emit({ tool_name: 'mcp__teams__' + secret }).type, 'teams')
  assert.equal(emit({ tool_name: 'update_plan' }).type, 'plan')
  assert.equal(emit({ tool_name: 'RunTests' }).type, 'test')
  assert.equal(emit({ hook_event_name: 'Notification', notification_type: 'idle_prompt' }), undefined)
  assert.equal(
    emit({ hook_event_name: 'Notification', notification_type: 'elicitation_url_dialog' }).type,
    'waiting',
  )
  assert.equal(
    emit({ hook_event_name: 'Notification', notification_type: 'permission_prompt' }).type,
    'waiting',
  )
})

test('seat numbers accept plain decimal assignments for parent sessions only', async () => {
  for (const [value, seat, agent_id] of [
    ['1', 1],
    ['50', 50],
    ['51', undefined],
    ['2e1', undefined],
    ['0x10', undefined],
    ['7', undefined, secret],
  ]) {
    const result = spawnSync(observer.command, observer.args, {
      input: JSON.stringify({ ...base, agent_id, hook_event_name: 'SessionStart' }),
      env: { ...process.env, GARDEN_SEAT: value, CLAUDE_CODE_SESSION_ID: base.session_id },
    })
    assert.equal(result.status, 0)
    const events = await readEvents(project)
    assert.equal(events.length, 1)
    assert.equal(events[0].seat, seat)
    await clearEvents(project)
  }
})

test('real child process is silent on errors, drops oversized payloads and ignores other projects', async () => {
  function run(input, extra = {}) {
    const result = spawnSync(observer.command, observer.args, {
      input,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_CODE_SESSION_ID: base.session_id, ...extra },
    })
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
    assert.equal(result.stderr, '')
  }
  run('bad json')
  run(JSON.stringify({ ...base, prompt: 'z'.repeat(1024 * 1024) }))
  run(JSON.stringify({ ...base, cwd: fixture }))
  run(JSON.stringify({ ...base, cwd: undefined }))
  run(JSON.stringify(base), { GARDEN_OFFICE_HOME: observer.args[0] })
  assert.deepEqual(await readEvents(project), [])
  run(JSON.stringify(base))
  const seen = await readEvents(project)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].host, 'claude')
  const text = await readFile(join(cache, (await readdir(cache))[0]), 'utf8')
  assert.ok(!text.includes(secret))
  assert.ok(!text.includes('child'))
  assert.deepEqual(await readEvents(fixture), [])
  await clearEvents(project)
})

test('a discovered Claude hook drops Copilot envelopes and mismatched launch metadata silently', async () => {
  const env = { GARDEN_OFFICE_HOME: home }
  for (const name of ['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT'])
    if (process.env[name]) env[name] = process.env[name]
  const launch = (fields, marker) => {
    const r = spawnSync(observer.command, observer.args, {
      env: marker ? { ...env, CLAUDE_CODE_SESSION_ID: marker } : env,
      input: JSON.stringify({ cwd, ...fields }),
      windowsHide: true,
      encoding: 'utf8',
    })
    assert.equal(r.status, 0)
    assert.equal(r.stdout + r.stderr, '')
  }
  const start = { session_id: secret, hook_event_name: 'SessionStart', source: 'startup' }
  const timestamp = '2026-12-15T08:00:00.123Z'
  await clearEvents(project)
  launch(start, 'inherited-different-session')
  launch({ ...start, timestamp, initial_prompt: secret })
  launch({ ...start, timestamp, hook_event_name: 'Stop', transcript_path: secret })
  launch({
    ...start,
    timestamp,
    hook_event_name: 'PostToolUse',
    tool_result: { text_result_for_llm: secret },
  })
  launch({ ...start, timestamp, hook_event_name: 'SubagentStop', agent_id: secret })
  launch({ ...start, sessionId: 'mixed', timestamp: Date.now() })
  assert.deepEqual(await readEvents(project), [])
  launch(start)
  launch({ ...start, timestamp }, secret)
  const seen = await readEvents(project)
  assert.deepEqual(
    seen.map((event) => event.type),
    ['start', 'start'],
  )
  assert.equal(seen[0].session, seen[1].session)
  assert.ok(seen.every((event) => event.host === 'claude'))
  for (const part of await readdir(cache)) {
    const data = await readFile(join(cache, part), 'utf8')
    assert.ok(!data.includes(secret) && !data.includes(timestamp))
  }
  await clearEvents(project)
})

test('model changes leave pending requests, activity clocks and real actions untouched', async () => {
  const at = Date.now()
  const send = (hook_event_name, fields, delta) =>
    recordHook(key, 'claude', { cwd, session_id: secret, hook_event_name, ...fields }, at + delta)
  const change = { to_model: 'claude-opus-5', requested_model: secret, from_model: secret }
  await send('PostModelSwitch', { ...change, session_id: 'no-session' }, -100)
  assert.deepEqual(await readEvents(project), [])
  await send('SessionStart', { model: 'claude-sonnet-5' }, -90)
  await send('SubagentStart', { agent_id: secret, model: 'claude-haiku-4' }, -80)
  await send('PermissionRequest', {}, -70)
  const logged = await readEvents(project)
  const before = observe(logged, at)
  await send('PostModelSwitch', change, -60)
  const switched = await readEvents(project)
  assert.deepEqual(switched, [...logged.slice(0, -1), { ...logged.at(-1), sessionModel: change.to_model }])
  const after = observe(switched, at)
  assert.deepEqual(transitions(before, after, [], [], at), [])
  assert.equal(after[0].model, change.to_model)
  assert.equal(after[0].history[0].model, 'claude-sonnet-5')
  assert.equal(after[0].type, 'waiting')
  assert.equal(after[0].at, before[0].at)
  assert.equal(after[1].model, 'claude-haiku-4')
  assert.equal(observe(switched, at + 300000)[0].type, 'waiting')
  assert.equal(observe(switched, at + 300000)[1].type, 'stale')
  await send('Stop', {}, -50)
  assert.equal(observe(await readEvents(project), at)[0].model, change.to_model)
  await send('PostModelSwitch', { to_model: secret }, -40)
  assert.equal(observe(await readEvents(project), at)[0].model, undefined)
  await send('SessionStart', { model: 'claude-sonnet-5' }, -30)
  assert.equal(observe(await readEvents(project), at)[0].model, 'claude-sonnet-5')
  for (const file of await readdir(cache)) {
    const data = await readFile(join(cache, file), 'utf8')
    assert.ok(!data.includes(secret))
  }
  await clearEvents(project)
})

test('a metadata-only segment does not count toward the 600 activity limit or replace an older request', async () => {
  const now = Date.now()
  await recordHook(
    key,
    'claude',
    { cwd, session_id: secret, hook_event_name: 'PermissionRequest' },
    now - 3600000,
  )
  const change = fromHook(
    key,
    'claude',
    { ...base, hook_event_name: 'PostModelSwitch', to_model: 'claude-opus-5' },
    now,
  )
  const switches = Array.from({ length: 600 }, (_, i) =>
    JSON.stringify({ ...change, id: String(i).padStart(24, '0') }),
  )
  await appendFile(join(cache, now - (now % 3600000) + '-00000.jsonl'), switches.join('\n'))
  const seen = await readEvents(project)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].type, 'waiting')
  assert.equal(seen[0].sessionModel, change.model)
  await clearEvents(project)
})

test('a crowd reporting at once loses nothing as the log starts a new file', async () => {
  const each = 1200
  for (let i = 0; i < each; i += 16)
    await Promise.all(
      Array.from({ length: 16 }, (_, k) =>
        recordHook(key, 'claude', { cwd, session_id: 'worker-' + k, hook_event_name: 'PreToolUse', tool_name: 'Read', tool_use_id: 't' + (i + k) }),
      ),
    )
  let kept = 0
  const files = await readdir(cache)
  for (const file of files) kept += (await readFile(join(cache, file), 'utf8')).split('\n').filter(Boolean).length
  assert.ok(files.length > 1)
  assert.equal(kept, each)
  await clearEvents(project)
})

test('a crowd cannot push somebody else’s fresh request out of the office', async () => {
  const now = Date.now()
  await recordHook(key, 'claude', { cwd, session_id: 'asking', hook_event_name: 'PermissionRequest' }, now - 200000)
  // Fifteen helpers, each at an ordinary pace, over three minutes.
  const burst = Array.from({ length: 1700 }, (_, i) =>
    fromHook(key, 'claude', { ...base, session_id: 'lead', agent_id: 'helper-' + (i % 15), hook_event_name: 'PreToolUse', tool_name: 'Read', tool_use_id: 'b' + i }, now - 190000 + i * 100),
  )
  for (const [part, from] of [[1, 0], [2, 850]])
    await appendFile(join(cache, now - (now % 3600000) + '-0000' + part + '.jsonl'), burst.slice(from, from + 850).map((e) => JSON.stringify(e)).join('\n') + '\n')
  const seen = await readEvents(project)
  assert.ok(seen.length <= 600)
  assert.ok(seen.some((e) => e.type === 'waiting'), 'the request is still there')
  assert.deepEqual(seen.map((e) => e.at), seen.map((e) => e.at).sort((a, b) => a - b))
  await clearEvents(project)
})

test('a request nobody answered outlasts a busy hour, and an answer still ends it', async () => {
  const now = Date.now()
  const hour = now - (now % 3600000) - 3600000
  const line = (session, event, at, extra = {}) =>
    JSON.stringify(fromHook(key, 'claude', { ...base, session_id: session, hook_event_name: event, ...extra }, at))
  const write = (part, rows) => appendFile(join(cache, hour + '-0000' + part + '.jsonl'), rows.join('\n') + '\n')
  await recordHook(key, 'claude', { cwd, session_id: 'first', hook_event_name: 'SessionStart' }, now)
  const old = now - 50 * 60000
  await write(0, [
    line('asking', 'PermissionRequest', old),
    line('answered', 'PermissionRequest', old),
    line('left', 'PermissionRequest', old),
    line('lead', 'UserPromptSubmit', old - 1),
    line('lead', 'PermissionRequest', old, { agent_id: 'helper' }),
    line('stopped', 'PermissionRequest', old, { agent_id: 'helper' }),
  ])
  await write(1, [line('answered', 'PostToolUse', old + 1000, { tool_name: 'Bash' }), line('left', 'SessionEnd', old + 1000), line('stopped', 'Stop', old + 1000), line('stopped', 'UserPromptSubmit', old + 2000)])
  for (const [part, from] of [[2, 0], [3, 800]])
    await write(part, Array.from({ length: 800 }, (_, i) => line('busy', 'PreToolUse', now - 1500000 + (from + i) * 900, { tool_name: 'Read', tool_use_id: 'o' + (from + i) })))
  const asking = async () => {
    const seen = await readEvents(project)
    assert.ok(seen.length <= 600)
    return { seen, open: observe(seen, Date.now()).filter((p) => p.type === 'waiting') }
  }
  const { seen, open } = await asking()
  assert.equal(open.length, 2)
  assert.equal(open.filter((p) => p.parent).length, 1)
  assert.ok(open.every((p) => p.at === old))
  const person = open.find((p) => !p.parent)
  // What is remembered between reads is never handed out to be changed.
  seen.find((e) => e.session === person.id).type = 'idle'
  assert.equal((await asking()).open.length, 2)
  // Returning to a window still depends on recent signals alone.
  assert.ok(!(await readEvents(project, { targets: true })).some((e) => e.session === person.id))
  await recordHook(key, 'claude', { cwd, session_id: 'asking', hook_event_name: 'PostToolUse', tool_name: 'Bash' })
  assert.deepEqual((await asking()).open.map((p) => !!p.parent), [true])
  await recordHook(key, 'claude', { cwd, session_id: 'lead', hook_event_name: 'SessionEnd' })
  assert.deepEqual((await asking()).open, [])
  await clearEvents(project)
})

// The order real Claude Code 2.1.346 uses: helpers run in the background, the
// lead finishes its turn while one of them asks, and a reminder follows.
test('a helper’s request counts once and outlasts its lead’s later turns', async () => {
  const say = (hook_event_name, at, extra = {}) =>
    recordHook(key, 'claude', { cwd, session_id: 'busy lead', hook_event_name, ...extra }, at)
  const [asker, other] = [{ agent_id: 'asker' }, { agent_id: 'other' }]
  const people = async () => gatherCrews(observe(await readEvents(project), Date.now()))
  const waiting = async () => (await people()).filter((p) => p.type === 'waiting')
  for (const minutes of [1, 90]) {
    // A request in an earlier segment is found and confirmed the same way.
    const old = Date.now() - minutes * 60000 - 360000
    await say('UserPromptSubmit', old)
    await say('SubagentStart', old + 1, asker)
    await say('SubagentStart', old + 2, other)
    await say('Stop', old + 3)
    await say('PermissionRequest', old + 4, { ...asker, tool_name: 'Bash' })
    await say('Notification', old + 6000, { notification_type: 'permission_prompt' })
    assert.equal((await readEvents(project)).filter((e) => e.type === 'waiting').length, 1)
    // Another helper finishes, which starts and ends a turn of the lead's.
    await say('SubagentStop', old + 7000, other)
    await say('UserPromptSubmit', old + 7001)
    await say('Stop', old + 9000)
    const lead = (await waiting()).find((p) => !p.parent)
    assert.equal(lead?.own.type, 'idle', minutes + ' minutes on, the lead still speaks for its helper')
    assert.equal(lead.crew.asking.count, 1)
    await say('PostToolUse', old + 10000, { ...asker, tool_name: 'Bash', tool_use_id: 'x' + minutes })
    assert.deepEqual(await waiting(), [])
    await clearEvents(project)
  }
  // With nobody else asking, the reminder is the only word there is.
  await say('Notification', Date.now() - 1000, { notification_type: 'permission_prompt' })
  assert.equal((await waiting()).length, 1)
  await clearEvents(project)
})

test('a request marked as handled stays quiet in every office, and the next one does not', async () => {
  const old = Date.now() - 1800000
  const ask = (session_id, at, extra = {}) =>
    recordHook(key, 'claude', { cwd, session_id, hook_event_name: 'PermissionRequest', ...extra }, at)
  await ask('settled', old)
  await ask('helped', old, { agent_id: 'helper' })
  await ask('still', old)
  const sources = { sources: async () => [{}, { path: project }] }
  const people = async () => observe(await readEvents(project), Date.now())
  const before = await people()
  const idOf = (p) => p.history.at(-1).id
  const still = sessionKey(key, 'claude', 'still')
  const marked = before.filter((p) => p.type === 'waiting' && p.id !== still)
  assert.equal(marked.length, 2)
  assert.equal(await settleRequests(sources, [...marked.map(idOf), 'f'.repeat(24)]), 2)
  const waiting = async () => (await people()).filter((p) => p.type === 'waiting').map((p) => p.id)
  assert.deepEqual(await waiting(), [still])
  assert.deepEqual(
    (await people()).filter((p) => marked.some((q) => q.id === p.id)).map((p) => p.type),
    ['stale', 'stale'],
  )
  // The other offices on this computer read the same log.
  assert.equal((await readOfficeCounts(project)).waiting, 1)
  // Once is enough, and only a request can be settled.
  assert.equal(await settleRequests(sources, marked.map(idOf)), 0)
  for (const bad of [[], ['x'], 'text', null, Array(51).fill(idOf(marked[0]))])
    await assert.rejects(settleRequests(sources, bad), RangeError)
  // Returning to a window treats the mark as if it were not there.
  assert.ok((await readEvents(project, { targets: true })).every((e) => !e.returnUncertain && !e.handled))
  await ask('settled', Date.now())
  assert.equal((await waiting()).length, 2)
  await clearEvents(project)
})

test('a busy hour cannot bring back a request marked as handled', async () => {
  const now = Date.now()
  const hour = now - (now % 3600000) - 3600000
  const line = (session, event, at, extra = {}) =>
    fromHook(key, 'claude', { ...base, session_id: session, hook_event_name: event, ...extra }, at)
  const write = (part, rows) =>
    appendFile(join(cache, hour + '-0000' + part + '.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
  await recordHook(key, 'claude', { cwd, session_id: 'first', hook_event_name: 'SessionStart' }, now)
  const [one, two] = ['one', 'two'].map((s) => line(s, 'PermissionRequest', now - 3000000))
  await write(0, [one, two, handledMark(one, now - 2900000)])
  for (const [part, from] of [[1, 0], [2, 800]])
    await write(part, Array.from({ length: 800 }, (_, i) => line('busy', 'PreToolUse', now - 1500000 + (from + i) * 900, { tool_name: 'Read', tool_use_id: 'h' + (from + i) })))
  const open = observe(await readEvents(project), Date.now()).filter((p) => p.type === 'waiting')
  assert.deepEqual(open.map((p) => p.id), [two.session])
  await clearEvents(project)
})

test('Codex shell command receives a synthetic request with no response or context', async () => {
  const generated = await hookConfig(project, 'codex')
  const { command } = generated.hooks.PermissionRequest[0].hooks[0]
  const result = spawnSync(command, {
    shell: true,
    cwd,
    encoding: 'utf8',
    input: JSON.stringify({ ...base, hook_event_name: 'PermissionRequest' }),
  })
  assert.equal(result.status, 0)
  assert.equal(result.stdout, '')
  assert.equal(result.stderr, '')
  const seen = await readEvents(project)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].host, 'codex')
  assert.equal(seen[0].type, 'waiting')
  await clearEvents(project)
})

test('concurrent writers, expiry, damaged records, duplicate hooks, and project-scoped clear', async () => {
  const now = Date.now()
  const write = (i, delta) => recordHook(key, 'codex', { ...base, tool_use_id: String(i) }, now - delta)
  await write(100, 14 * 3600 * 1000)
  await Promise.all(Array.from({ length: 22 }, (_, i) => write(i, i * 50)))
  await write(7, 0)
  const file = join(cache, (await readdir(cache)).sort().at(-1))
  await appendFile(file, '{invalid json')
  await write(30, 0)
  const seen = await readEvents(project)
  assert.equal(seen.length, 23)
  assert.equal(seen[0].at, now - 21 * 50)
  assert.equal(seen.at(-1).at, now)
  await appendFile(file, JSON.stringify({ ...seen[0], id: '1'.repeat(24), unexpected: secret }) + '\n')
  assert.ok(!JSON.stringify(await readEvents(project)).includes(secret))
  await clearEvents(project)
  assert.deepEqual(await readEvents(project), [])
})
