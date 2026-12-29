import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { openClaude, supportedClaudeVersion } from '../lib/conversation-claude.mjs'

const login = 'should never appear in a response'
const resumeId = 'ad864dc2-8954-4711-8b8a-b36d55815d50'
const picture = { mimeType: 'image/png', data: 'iVBORw0KGgo=' }
const user = '--exec "echo example"; & | $(pwd) \n @./private.md'
const complete = { type: 'result', subtype: 'success', result: 'Hello ☀', is_error: false }
const success = (id, response = {}) => ({
  type: 'control_response',
  response: { subtype: 'success', request_id: id, response },
})
const permission = (id, tool_name, input) => ({
  type: 'control_request',
  request_id: id,
  request: {
    subtype: 'can_use_tool',
    tool_name,
    input,
    tool_use_id: 'tool-' + id,
    permission_suggestions: [{ type: 'addRules', destination: 'userSettings' }],
  },
})
const cancel = (request_id) => ({ type: 'control_cancel_request', request_id })
const question = {
  header: 'Style',
  question: 'Which finish?',
  multiSelect: false,
  options: [
    { label: 'Maple', description: 'A warm wood' },
    { label: 'Birch', description: 'A paler alternative' },
  ],
}

async function until(check) {
  for (let i = 0; i < 500; i++) {
    const value = check()
    if (value) return value
    await wait(10)
  }
  assert.fail('Timed out waiting for disposable CLI')
}

// A real isolated child owns the pipes. A separate test-only IPC channel
// drives synthetic frames and records what the adapter writes to stdin.
async function fixture(t, options = {}, handshake = {}) {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'garden-claude-stream-')))
  const cwd = join(base, 'desk with spaces')
  await mkdir(cwd)
  const file = join(base, 'fixture.mjs')
  await writeFile(
    file,
    `
    import { createInterface } from 'node:readline'
    process.stderr.write('private diagnostic')
    process.send({args:process.argv.slice(2),cwd:process.cwd()})
    createInterface({input:process.stdin}).on('line',(line)=>process.send({input:JSON.parse(line)}))
    process.on('message',(action)=>{
      if (action.exit) process.exit(action.exit)
      if (action.raw) return process.stdout.write(action.raw)
      const bytes=Buffer.from(action.frames.map(JSON.stringify).join('\\n')+'\\n')
      const mid=bytes.indexOf(0xe2)
      if (mid<0) return process.stdout.write(bytes)
      process.stdout.write(bytes.subarray(0,mid+1))
      setImmediate(()=>process.stdout.write(bytes.subarray(mid+1)))
    })
  `,
  )
  let child, identity
  const input = [],
    events = []
  const controller = new AbortController()
  t.after(async () => {
    controller.abort()
    if (child && child.exitCode === null && !child.signalCode)
      await new Promise((ok) => child.once('close', ok))
    await rm(base, { recursive: true, force: true })
  })
  const launch = (binary, args, config) => {
    assert.equal(config.cwd, cwd)
    assert.equal(config.shell, false)
    assert.deepEqual(config.stdio, ['pipe', 'pipe', 'ignore'])
    // A desk has what the terminal has. Only the sealed text trial is quieter.
    assert.equal(
      config.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC,
      options.textOnly ? '1' : process.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC,
    )
    child = spawn(binary, [file, ...args], {
      ...config,
      stdio: [...config.stdio, 'ipc'],
      env: { SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR, HOME: base, USERPROFILE: base },
    })
    child.on('message', (line) => {
      if (line.input) input.push(line.input)
      else identity = line
    })
    return child
  }
  const opened = openClaude(
    { binary: process.execPath, cwd, emit: (e) => events.push(e), signal: controller.signal, ...options },
    { launch, check: () => {} },
  )
  const init = await until(() => input[0])
  assert.deepEqual(init.request, { subtype: 'initialize', hooks: null })
  assert.equal(init.type, 'control_request')
  assert.equal(events.length, 0)
  const push = (...frames) => child.send({ frames })
  if (handshake.startup_failure_reason) {
    push(
      {
        type: 'result',
        session_id: options.resumeId,
        is_error: true,
        subtype: 'error_during_execution',
        ...handshake,
      },
      success(init.request_id),
    )
    await assert.rejects(opened, /Could not resume/)
    assert.deepEqual(events, [])
    assert.equal(input.length, 1)
    return
  }
  const wanted = options.textOnly ? undefined : { manual: 'manual', plan: 'plan', settings: undefined, '': 'auto' }[options.mode ?? '']
  push(success(init.request_id, { ...(wanted === 'auto' && { current_permission_mode: 'auto' }), ...handshake }))
  if (
    handshake.current_permission_mode === 'bypassPermissions' ||
    (options.mode === 'plan' && handshake.current_permission_mode !== 'plan')
  ) {
    await assert.rejects(opened, /permission mode/)
    assert.deepEqual(events, [])
    return
  }
  if (handshake.resumes_deferred_tool) {
    await assert.rejects(opened, /deferred/)
    return
  }
  const handle = await opened
  const { args } = identity
  assert.equal(identity.cwd, cwd)
  assert.equal(events[0].type, 'ready')
  assert.ok(!args.some((arg) => /bypass|skip-permissions|--exec|--settings/.test(arg)))
  assert.equal(args.includes('--permission-mode'), !!wanted)
  if (wanted) assert.equal(args[args.indexOf('--permission-mode') + 1], wanted)
  for (const [flag, value] of [
    ['--output-format', 'stream-json'],
    ['--input-format', 'stream-json'],
    ['--permission-prompt-tool', 'stdio'],
    ['--permission-prompts', 'host'],
  ])
    assert.equal(args[args.indexOf(flag) + 1], value)
  for (const flag of ['--print', '--verbose', '--include-partial-messages']) assert.ok(args.includes(flag))
  return {
    handle,
    child,
    args,
    events,
    input,
    push,
    controller,
    cwd,
    hostId: events[0].hostId,
    event: (type, n = 0) => until(() => events.filter((e) => e.type === type)[n]),
    written: (n) => until(() => input[n]),
  }
}

test('Claude picks the fable alias and reports only the native selectable IDs', async (t) => {
  const f = await fixture(
    t,
    { model: 'fable' },
    {
      models: [
        { value: 'default' },
        { value: 'opus' },
        { value: 'fable', displayName: 'PRIVATE' },
        { value: 'sonnet' },
        { value: 'haiku' },
        { value: '--skip' },
        null,
        { value: 'opus' },
      ],
    },
  )
  assert.equal(f.args[f.args.indexOf('--model') + 1], 'fable')
  assert.deepEqual(f.events, [
    { type: 'ready', hostId: f.hostId, model: 'fable', models: ['opus', 'fable', 'sonnet', 'haiku'] },
  ])
  await f.handle.close()
})

test('Claude reports its own commands, what each model name means and whether it can be restarted', async (t) => {
  const f = await fixture(
    t,
    { mode: 'manual' },
    {
      models: [
        { value: 'default', resolvedModel: 'claude-opus-5-5', displayName: 'PRIVATE' },
        { value: 'fable[1m]', resolvedModel: 'claude-fable-5-2' },
        { value: 'opus', resolvedModel: '--bad' },
      ],
      commands: [{ name: 'compact', description: 'Shorter', argumentHint: '' }, { name: 'doctor' }],
      work_in_flight: { background_tasks: 0, session_crons: 0, busy: false },
    },
  )
  const [ready] = f.events
  assert.deepEqual(ready.models, ['fable[1m]', 'opus'])
  assert.deepEqual(ready.is, { default: 'claude-opus-5-5', 'fable[1m]': 'claude-fable-5-2' })
  assert.deepEqual(ready.commands.map((c) => c.name), ['compact', 'doctor'])
  assert.equal(await f.handle.occupied(), false)
  const { hostId } = f
  const system = (subtype, fields) => ({ type: 'system', subtype, session_id: hostId, ...fields })
  const init = system('init', { cwd: f.cwd, permissionMode: 'manual', slash_commands: ['compact', 'doctor', 'deploy'], terminal_slash_commands: ['doctor'] })
  const note = (n) => f.event('note', n)
  const done = (n) => f.event('done', n)
  const end = { type: 'result', session_id: hostId, subtype: 'success', result: '', is_error: false }
  const ran = (command, text) => ({
    type: 'user', session_id: hostId, parent_tool_use_id: null,
    message: { role: 'user', content: '<local-command-stdout>' + text + '</local-command-stdout>' },
    local_command_run: { command, args: '' },
  })

  await f.handle.send('/compact keep the map', [], true)
  assert.equal(await f.handle.occupied(), true)
  const sent = await f.written(1)
  assert.equal(sent.message.content, '/compact keep the map')
  // This mark asks Claude Code to read the text and run nothing.
  assert.equal(sent.client_composed, undefined)
  f.push(
    init, init,
    system('compact_boundary', { compact_metadata: { trigger: 'manual', pre_tokens: 45200, post_tokens: 2750 } }),
    { type: 'user', session_id: hostId, message: { role: 'user', content: 'PRIVATE summary' } },
    ran('compact', 'Compacted '),
    end,
  )
  await done(0)
  assert.equal((await note(0)).text, 'Conversation compacted. 45k → 3k tokens.')
  assert.equal(f.events.filter((e) => e.type === 'note').length, 1)
  assert.deepEqual(f.events.filter((e) => e.commands).at(-1).commands.map((c) => c.name), ['compact', 'deploy'])
  assert.equal(f.events.filter((e) => e.commands).length, 2)

  // A title Claude makes up by itself never replaces the person's label.
  await f.handle.send('/unknown thing')
  assert.equal((await f.written(2)).client_composed, true)
  f.push(system('session_title_changed', { title: 'Automatic' }), { ...end, result: 'Hi' })
  await done(1)
  assert.ok(!f.events.some((e) => e.type === 'title'))
  await f.handle.send('/rename Pond map')
  f.push(system('session_title_changed', { title: 'Pond map' }), ran('other', 'Printed'), end)
  await done(2)
  assert.equal((await f.event('title')).title, 'Pond map')
  assert.equal((await note(1)).text, 'Printed')

  f.push(system('background_tasks_changed', { tasks: [{ id: 'a' }] }))
  await until(() => f.handle.occupied())
  f.push(system('background_tasks_changed', { tasks: [] }))
  await until(() => !f.handle.occupied())
  assert.ok(!JSON.stringify(f.events).includes('PRIVATE'))
  await f.handle.close()

  const quiet = await fixture(t, { mode: 'manual' })
  assert.equal(await quiet.handle.occupied(), undefined)
  await quiet.handle.close()
})

test('Claude requires a confirmed native plan mode and stops if the mode changes', async (t) => {
  await fixture(t, { mode: 'plan' }, { current_permission_mode: 'acceptEdits' })
  await fixture(t, { mode: 'plan' })
  const plan = await fixture(t, { mode: 'plan' }, { current_permission_mode: 'plan' })
  await plan.handle.send('Please plan.')
  plan.push(permission('mode', 'ExitPlanMode', {}))
  assert.equal((await plan.written(2)).response.response.behavior, 'deny')
  await plan.handle.close()
  const f = await fixture(t, { mode: 'plan', resumeId }, { current_permission_mode: 'plan' })
  f.push({ type: 'system', subtype: 'init', session_id: resumeId, cwd: f.cwd, permissionMode: 'manual' })
  assert.match((await f.event('exit')).text, /permission mode/)
  assert.equal(f.input.length, 1)
})

test('auto is the default, follows Claude between its own modes and never becomes bypass', async (t) => {
  const f = await fixture(t)
  const frame = (permissionMode) => ({
    type: 'system',
    subtype: 'init',
    session_id: f.hostId,
    cwd: f.cwd,
    permissionMode,
  })
  for (const [n, mode] of ['auto', 'plan', 'default', 'acceptEdits', 'auto'].entries()) {
    await f.handle.send('Turn ' + n)
    f.push(frame(mode), { ...complete, session_id: f.hostId })
    await f.event('done', n)
  }
  assert.ok(!f.events.some((e) => e.type === 'note' || e.type === 'exit'))
  f.push(frame('bypassPermissions'))
  assert.match((await f.event('exit')).text, /permission mode/)
})

test('an account without auto still opens, asks first and says why', async (t) => {
  const f = await fixture(t, {}, { current_permission_mode: 'default' })
  assert.match((await f.event('note')).text, /ask first/)
  await f.handle.close()
  for (const mode of ['manual', 'settings']) {
    const chosen = await fixture(t, { mode }, { current_permission_mode: 'default' })
    await chosen.handle.close()
    assert.ok(!chosen.events.some((e) => e.type === 'note'))
  }
})

test('an agent that changes folder keeps its desk, but a session must open in the reviewed one', async (t) => {
  const f = await fixture(t)
  const frame = (cwd) => ({ type: 'system', subtype: 'init', session_id: f.hostId, cwd })
  await f.handle.send('Run the tests in web')
  f.push(frame(f.cwd), { ...complete, session_id: f.hostId })
  await f.event('done')
  await f.handle.send('And again')
  f.push(frame(join(f.cwd, 'web')), { ...complete, session_id: f.hostId })
  await f.event('done', 1)
  assert.ok(!f.events.some((e) => e.type === 'exit'))
  await f.handle.close()
  const other = await fixture(t)
  await other.handle.send('Hello')
  other.push({ type: 'system', subtype: 'init', session_id: other.hostId, cwd: join(other.cwd, 'web') })
  assert.match((await other.event('exit')).text, /unexpected/)
})

test('Claude team handoffs use the final result while progress remains visible at the desk', async (t) => {
  const { handle, push, event, events } = await fixture(t, { team: true })
  await handle.send('Please check.')
  push(
    {
      type: 'assistant',
      message: { id: 'm', role: 'assistant', content: [{ type: 'text', text: 'Checking.' }] },
    },
    { ...complete, result: 'Final result.' },
  )
  assert.equal((await event('done')).teamText, 'Final result.')
  assert.equal(events.find((e) => e.type === 'text').text, 'Checking.')
  await handle.close()
})

test('persistent Claude streams only assistant text and tool names once, with verbatim input and images', async (t) => {
  const { handle, input, args, events, hostId, push, written, event, cwd } = await fixture(t, {
    model: 'claude-sonnet-4-6',
  })
  assert.equal(args[args.indexOf('--session-id') + 1], hostId)
  assert.equal(args[args.indexOf('--model') + 1], 'claude-sonnet-4-6')
  assert.equal(args.includes('--resume'), false)
  assert.equal(args.includes(user), false)
  await handle.send(user, [picture])
  const submitted = await written(1)
  assert.equal(submitted.type, 'user')
  assert.equal(submitted.client_composed, true)
  assert.deepEqual(submitted.message, {
    role: 'user',
    content: [
      { type: 'image', source: { type: 'base64', media_type: picture.mimeType, data: picture.data } },
      { type: 'text', text: user },
    ],
  })
  await assert.rejects(handle.send('duplicate'), RangeError)
  const stream = (event) => ({ type: 'stream_event', parent_tool_use_id: null, session_id: hostId, event })
  const start = (index, content_block) => stream({ type: 'content_block_start', index, content_block })
  const text = (index, text) =>
    stream({ type: 'content_block_delta', index, delta: { type: 'text_delta', text } })
  const tool = { type: 'tool_use', id: 'tool_1', name: 'Read', input: { file_path: login } }
  push(
    { type: 'system', subtype: 'init', session_id: hostId, model: 'claude-sonnet-4-6', cwd, tools: [login] },
    stream({ type: 'message_start', message: { role: 'assistant', id: 'msg_1' } }),
    start(0, { type: 'thinking', thinking: login }),
    text(0, login),
    start(1, { type: 'text', text: '' }),
    text(1, 'Hello '),
    text(1, '☀'),
    start(2, tool),
    {
      type: 'assistant',
      message: { id: 'msg_1', role: 'assistant', content: [{ type: 'text', text: 'Hello ☀' }, tool] },
    },
    {
      type: 'assistant',
      parent_tool_use_id: 'sub1',
      message: { role: 'assistant', content: [{ type: 'text', text: login }] },
    },
    { type: 'user', message: { content: [{ type: 'tool_result', content: login }] } },
    complete,
  )
  await event('done')
  assert.deepEqual(events.slice(1), [
    { type: 'text', text: 'Hello ' },
    { type: 'text', text: '☀' },
    { type: 'tool', text: 'Read' },
    { type: 'done' },
  ])
  assert.doesNotMatch(JSON.stringify(events), /private|never appear/)
  await handle.send('next')
  assert.equal((await written(2)).message.content, 'next')
  push(
    {
      type: 'assistant',
      message: {
        id: 'msg_2',
        role: 'assistant',
        content: [
          { type: 'redacted_thinking', data: login },
          { type: 'text', text: 'Full reply' },
        ],
      },
    },
    complete,
  )
  await event('done', 1)
  assert.deepEqual(events.at(-2), { type: 'text', text: 'Full reply' })
  assert.equal(input.length, 3)
  await handle.close()
  assert.equal(events.at(-1).type, 'exit')
  assert.deepEqual(await readdir(cwd), [])
})

test('one-time approval retains exact original arguments, denies modifications and never saves permission rules', async (t) => {
  const { handle, input, push, event, written } = await fixture(t)
  const action = { command: 'echo "line" && echo next', description: 'example', timeout: 1000 }
  await handle.send('go')
  await written(1)
  push(permission('ask1', 'Bash', action))
  const request = await event('approval')
  assert.deepEqual(request.options, ['allow', 'deny'])
  assert.match(request.title, /Bash/)
  assert.deepEqual(JSON.parse(request.detail), action)
  assert.notEqual(request.key, 'ask1')
  assert.equal(input.length, 2)
  await assert.rejects(handle.respond(request.key, { decision: 'allow', updatedInput: {} }), RangeError)
  await assert.rejects(handle.respond('ask1', { decision: 'allow' }), RangeError)
  await handle.respond(request.key, { decision: 'allow' })
  await assert.rejects(handle.respond(request.key, { decision: 'allow' }), RangeError)
  assert.deepEqual(await written(2), success('ask1', { behavior: 'allow', updatedInput: action }))
  push(permission('ask2', 'Write', { file_path: 'some/path', content: 'body' }))
  const next = await event('approval', 1)
  assert.notEqual(next.key, request.key)
  await handle.respond(next.key, { decision: 'deny' })
  assert.equal((await written(3)).response.response.behavior, 'deny')
  assert.doesNotMatch(JSON.stringify(input), /updatedPermissions|userSettings/)
  push(complete)
  await event('done')
})

test('multi-question answers are explicit and sequential, with one reply per native request or a denial', async (t) => {
  const { handle, input, push, event, written } = await fixture(t)
  const questions = [question, { ...question, question: 'Pick accents', multiSelect: true }]
  await handle.send('ask')
  await written(1)
  push(permission('q1', 'AskUserQuestion', { questions }))
  const first = await event('question')
  assert.deepEqual(first.choices, ['Maple', 'Birch'])
  assert.match(first.detail, /warm wood/)
  await assert.rejects(handle.respond(first.key, { decision: 'allow' }), RangeError)
  await assert.rejects(handle.respond(first.key, { answer: 'x'.repeat(16001) }), RangeError)
  await handle.respond(first.key, { answer: 'Maple' })
  const second = await event('question', 1)
  assert.notEqual(first.key, second.key)
  assert.deepEqual(second.choices,['Maple','Birch'])
  assert.equal(second.multiSelect,true)
  assert.deepEqual([first.step,second.step,second.total],[1,2,2])
  assert.match(second.detail, /commas/)
  assert.equal(input.length, 2)
  await handle.respond(second.key, { answer: 'Maple, Birch' })
  assert.deepEqual(
    await written(2),
    success('q1', {
      behavior: 'allow',
      updatedInput: { questions, answers: { 'Which finish?': 'Maple', 'Pick accents': 'Maple, Birch' } },
    }),
  )
  push(permission('q2', 'AskUserQuestion', { questions }))
  await handle.respond((await event('question', 2)).key, { decision: 'deny' })
  assert.equal((await written(3)).response.response.behavior, 'deny')
})

test('withdrawal and interrupt revoke keys, then the same session receives the next submission', async (t) => {
  const { handle, events, push, event, written, hostId, args, cwd } = await fixture(t, { resumeId })
  assert.equal(hostId, resumeId)
  assert.equal(args[args.indexOf('--resume') + 1], resumeId)
  assert.equal(args.includes('--session-id'), false)
  await handle.send('turn')
  push({ type: 'system', subtype: 'init', session_id: hostId, cwd })
  push(permission('q1', 'AskUserQuestion', { questions: [question] }))
  const questionEvent = await event('question')
  push(cancel('q1'))
  assert.equal((await event('resolved')).key, questionEvent.key)
  await assert.rejects(handle.respond(questionEvent.key, { answer: 'ignored' }), RangeError)
  push(permission('ask1', 'Edit', { file_path: 'sample' }))
  const request = await event('approval')
  await handle.interrupt()
  const command = await written(2)
  assert.deepEqual(command.request, { subtype: 'interrupt' })
  assert.equal((await event('resolved', 1)).key, request.key)
  await assert.rejects(handle.respond(request.key, { decision: 'allow' }), RangeError)
  await assert.rejects(handle.send('too early'), RangeError)
  push(success(command.request_id), {
    type: 'result',
    subtype: 'error_during_execution',
    is_error: true,
    result: login,
  })
  await event('done')
  await handle.send('new turn')
  await written(3)
  push({ ...complete, result: 'recovered' })
  await event('done', 1)
  assert.deepEqual(
    events.filter((e) => e.type === 'text'),
    [{ type: 'text', text: 'recovered' }],
  )
})

test('unknown, oversized and malformed permission inputs fail closed, with no approval on idle or CLI noise', async (t) => {
  const { handle, child, events, push, written, event } = await fixture(t)
  push(permission('idling', 'Write', { file_path: 'sample' }))
  assert.equal((await written(1)).response.response.behavior, 'deny')
  await handle.send('turn')
  push(
    permission('large', 'Edit', { content: 'x'.repeat(33000) }),
    permission('bad', 'Bash', null),
    permission('empty', 'AskUserQuestion', { questions: [] }),
    { type: 'control_request', request_id: 'x', request: { subtype: 'other', input: login } },
  )
  for (const n of [3, 4, 5]) assert.equal((await written(n)).response.response.behavior, 'deny')
  assert.equal((await written(6)).response.subtype, 'error')
  assert.ok(!events.some((e) => e.type === 'approval' || e.type === 'question'))
  child.send({ raw: login + '\n' })
  await event('exit')
  assert.ok(!JSON.stringify(events).includes(login))
  await assert.rejects(handle.send('closed'))
  await handle.close()
})

test('Claude reports a limit only on a matching top-level failed turn, without account details', async (t) => {
  const { handle, hostId, push, events, event } = await fixture(t)
  const rejected = {
    type: 'rate_limit_event',
    session_id: hostId,
    rate_limit_info: { status: 'rejected', resetsAt: 1800000000, extra: 'PRIVATE' },
  }
  const assistant = { type: 'assistant', error: 'rate_limit', session_id: hostId }
  const failure = { type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['PRIVATE'] }
  const attempt = async (...frames) => {
    const index = events.filter((e) => e.type === 'error').length
    await handle.send('Check')
    push(...frames, failure)
    return (await event('error', index)).providerLimit
  }
  assert.deepEqual(await attempt(rejected, assistant), { kind: 'rate', resetAt: 1800000000000 })
  assert.equal(await attempt(), undefined)
  assert.deepEqual(await attempt(assistant), { kind: 'rate' })
  assert.deepEqual(
    await attempt({
      ...rejected,
      rate_limit_info: { status: 'rejected', errorCode: 'credits_required', resetsAt: 1800000000000 },
    }),
    { kind: 'usage' },
  )
  assert.equal(await attempt({ ...rejected, session_id: null }), undefined)
  assert.equal(await attempt({ ...rejected, parent_tool_use_id: 'helper' }), undefined)
  assert.equal(await attempt({ ...rejected, rate_limit_info: { status: 'allowed_warning' } }), undefined)
  assert.equal(await attempt(rejected, { ...assistant, error: 'authentication_failed' }), undefined)
  assert.equal(await attempt(rejected, { ...assistant, error: 'billing_error' }), undefined)
  await handle.send('Successful retry')
  push(rejected, { ...complete, result: 'Done' })
  assert.equal((await event('done')).providerLimit, undefined)
  assert.equal(await attempt(), undefined)
  assert.ok(!JSON.stringify(events).includes('PRIVATE'))
  await handle.close()
})

test('a failed turn says what to do about it without repeating the provider', async (t) => {
  const { handle, hostId, push, events, event } = await fixture(t)
  const cause = async (error) => {
    const index = events.filter((e) => e.type === 'error').length
    await handle.send('Check')
    // Claude Code 2.1.346 reports a refused account as a successful result.
    push(
      {
        type: 'assistant',
        error,
        session_id: hostId,
        message: { role: 'assistant', content: [{ type: 'text', text: 'PRIVATE https://example.invalid' }] },
      },
      { type: 'result', subtype: 'success', is_error: true, api_error_status: 403, result: 'PRIVATE' },
    )
    return (await event('error', index)).text
  }
  for (const error of ['oauth_org_not_allowed', 'account_on_hold', 'billing_error'])
    assert.match(await cause(error), /plan and billing/)
  assert.match(await cause('authentication_failed'), /isn’t signed in/)
  assert.match(await cause('model_not_found'), /Choose another/)
  assert.match(await cause('server_error'), /Try again shortly/)
  for (const error of ['unknown', 'constructor', { toString: 'PRIVATE' }])
    assert.match(await cause(error), /could not finish this turn/)
  assert.ok(!JSON.stringify(events).includes('PRIVATE'))
  await handle.close()
})

test('model errors are recoverable but foreign session identity, abort and deferred resumes shut down safely', async (t) => {
  const { handle, events, push, written, event } = await fixture(t)
  await handle.send('turn')
  await written(1)
  push(
    {
      type: 'assistant',
      error: 'authentication_failed',
      message: { role: 'assistant', content: [{ type: 'text', text: login }] },
    },
    { type: 'result', subtype: 'error_during_execution', is_error: true, errors: [login] },
  )
  await event('error')
  assert.ok(!events.some((e) => e.type === 'done'))
  await handle.send('second')
  push({ ...complete, session_id: resumeId, result: login })
  await event('exit')
  assert.ok(!JSON.stringify(events).includes(login))
  const other = await fixture(t)
  other.controller.abort()
  await other.event('exit')
  await other.handle.close()
  await fixture(t, { resumeId }, { resumes_deferred_tool: true })
})

test('no options, paths, media or injected commands can be smuggled in as session parameters', async (t) => {
  for (const overrides of [
    { model: '--print' },
    { model: 'unknown' },
    { binary: './claude' },
    { resumeId: '--resume' },
    { resumeId: 'friendly name' },
    { cwd: 'relative' },
  ]) {
    await assert.rejects(
      openClaude(
        { binary: process.execPath, cwd: process.cwd(), emit() {}, ...overrides },
        { check: () => assert.fail('unexpected version check') },
      ),
      RangeError,
    )
  }
  const { handle, input } = await fixture(t)
  for (const images of [
    [{ ...picture, data: 'AAAA' }],
    [{ ...picture, mimeType: 'image/svg+xml' }],
    [{ ...picture, path: 'private' }],
    Array(5).fill(picture),
    [{ ...picture, data: 'x'.repeat(4194305) }],
  ])
    await assert.rejects(handle.send('sample', images), RangeError)
  await assert.rejects(handle.send('\0'), RangeError)
  await assert.rejects(handle.send('x'.repeat(640 * 1024 + 1)), RangeError)
  assert.equal(input.length, 1)
})

test('gate stream controls to the tested native CLI line', () => {
  for (const value of ['2.1.346', '2.2.0', '2.1.999'])
    assert.equal(supportedClaudeVersion(value + ' (Claude Code)\n'), true)
  for (const value of ['2.1.345', '2.0.999', '3.0.0', 'not a number', '2.1.346-beta'])
    assert.equal(supportedClaudeVersion(value + ' (Claude Code)'), false)
})

test('missing resumes and bypass mode fail before opening, resume must report its exact target', async (t) => {
  await fixture(t, { resumeId }, { startup_failure_reason: 'resume_target_not_found', errors: [login] })
  await fixture(t, {}, { current_permission_mode: 'bypassPermissions' })
  for (const error of ['absent', 'different', 'unconfirmed', 'unscoped']) {
    const { handle, push, cwd, event, events } = await fixture(t, { resumeId })
    await handle.send('first')
    if (error !== 'absent' && error !== 'unconfirmed')
      push({
        type: 'system',
        subtype: 'init',
        session_id: error === 'different' ? 'f24b681f-2aaa-4d1c-a50d-0c1a2065eff4' : resumeId,
        ...(error === 'different' && { cwd }),
      })
    if (error === 'unconfirmed') push(permission('unsafe', 'Read', { path: login }))
    push({ ...complete, result: login })
    await event('exit')
    assert.deepEqual(
      events.map((e) => e.type),
      ['ready', 'exit'],
    )
    assert.ok(!JSON.stringify(events).includes(login))
  }
})

test('context uses only the last completed main request and a matching model window', async (t) => {
  const { handle, push, event, events } = await fixture(t)
  const model = 'claude-sonnet-4-6'
  const usage = {
    input_tokens: 50,
    cache_read_input_tokens: 900,
    cache_creation_input_tokens: 10,
    output_tokens: 200,
  }
  const assistant = (id, usage) => ({
    type: 'assistant',
    message: { role: 'assistant', model, id, usage, content: [] },
  })
  const stream = (type, extra) => ({ type: 'stream_event', event: { type, ...extra } })
  const windows = { [model]: { contextWindow: 200000, inputTokens: 45000 } }
  const result = { ...complete, modelUsage: windows, usage: { input_tokens: 654321 } }
  await handle.send('first turn')
  push(
    assistant('old', { ...usage, input_tokens: 5000 }),
    stream('message_start', { message: { id: 'recent', role: 'assistant', model, usage } }),
    assistant('recent', usage),
    stream('message_delta', { usage: { input_tokens: 75, output_tokens: 501 } }),
    stream('message_stop'),
    { ...assistant('helper', { ...usage, input_tokens: 99999 }), parent_tool_use_id: 'hidden' },
    { ...result, model_usage_since_last_result: { [model]: { contextWindow: 1000000 } } },
  )
  await event('done')
  assert.deepEqual(await event('usage'), { type: 'usage', tokens: 985, limit: 1000000 })
  await handle.send('second turn')
  push(assistant('message', usage), result)
  await event('done', 1)
  assert.deepEqual(await event('usage', 1), { type: 'usage', tokens: 960, limit: 200000 })
  let i = 2
  for (const frames of [
    [result],
    [assistant('a', { input_tokens: 12 }), result],
    [assistant('a', { ...usage, input_tokens: -1 }), result],
    [assistant('a', { ...usage, input_tokens: 0.5 }), result],
    [assistant('a', { ...usage, input_tokens: 999999 }), result],
    [assistant('a', usage), { ...result, modelUsage: { other: { contextWindow: 200000 } } }],
    [assistant('a', usage), { ...result, model_usage_since_last_result: {} }],
    [assistant('a', usage), { type: 'system', subtype: 'compact_boundary' }, result],
    [
      assistant('a', usage),
      stream('message_start', { message: { role: 'assistant', model, id: 'new', usage } }),
      result,
    ],
  ]) {
    await handle.send('another turn')
    push(...frames)
    await event('done', i++)
  }
  assert.equal(events.filter((e) => e.type === 'usage').length, 2)
})

test('native model updates are scoped to the exact checkout and effective permission mode', async (t) => {
  const { handle, hostId, cwd, push, event, events } = await fixture(t, { model: 'sonnet' })
  const init = {
    type: 'system',
    subtype: 'init',
    session_id: hostId,
    cwd,
    model: 'claude-sonnet-4-6',
    permissionMode: 'default',
  }
  await handle.send('first')
  push(init, init, { ...init, model: login }, complete)
  await event('done')
  assert.deepEqual(
    events.filter((e) => e.type === 'ready').map((e) => e.model),
    ['sonnet', init.model],
  )
  await handle.send('second')
  push({ ...init, cwd: 'other' }, permission('changed', 'Read', { path: login }))
  await event('exit')
  assert.ok(!events.some((e) => e.type === 'approval'))
  assert.ok(!JSON.stringify(events).includes(login))

  const other = await fixture(t)
  await other.handle.send('hello')
  other.push(
    { ...init, session_id: other.hostId, cwd: other.cwd, permissionMode: 'bypassPermissions' },
    complete,
  )
  await other.event('exit')
  assert.deepEqual(
    other.events.map((e) => e.type),
    ['ready', 'exit'],
  )
})

test('unreviewable and withdrawn controls never approve tools on another session', async (t) => {
  const { handle, push, written, event, events } = await fixture(t)
  await handle.send('go')
  push(permission('bad', 'AskUserQuestion', { questions: [{ ...question, multiSelect: 'true' }] }))
  assert.equal((await written(2)).response.response.behavior, 'deny')
  push(permission('safe', 'Bash', { command: 'echo \u202etest' }))
  const prompt = await event('approval')
  assert.match(prompt.detail, /\\u202e/)
  push({ ...permission('foreign', 'Bash', { command: login }), session_id: resumeId })
  await event('exit')
  assert.equal(events.filter((e) => e.type === 'approval').length, 1)
  assert.equal(events.find((e) => e.type === 'resolved').key, prompt.key)
  assert.ok(!JSON.stringify(events).includes(login))
  await assert.rejects(handle.respond(prompt.key, { decision: 'allow' }), RangeError)
})
