import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough, Writable } from 'node:stream'
import { mkdtemp, realpath, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { claudeContinuation } from '../scripts/quality/claude-continuation.mjs'
import { openClaude } from '../lib/conversation-claude.mjs'

const result = {
  type: 'result',
  subtype: 'success',
  num_turns: 1,
  is_error: false,
  stop_reason: 'end_turn',
  permission_denials: [],
  result: 'Ready for review. 🌱',
}
const assistant = {
  type: 'assistant',
  message: { id: 'answer', role: 'assistant', content: [{ type: 'text', text: result.result }] },
}
const rejected = /^Error: Claude did not complete one isolated text turn\.$/

// The fake child exercises the production pipe decoder and never spawns an
// executable. Record only approved fields, excluding the process environment.
async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'office-text-only-'))
  const cwd = join(root, 'empty')
  await mkdir(cwd)
  t.after(() => rm(root, { recursive: true, force: true }))
  const inputs = [],
    starts = []
  const options = { cwd, binary: process.execPath, text: 'Review this public release checkpoint.' }
  const adapter = {
    check: () => {},
    launch(binary, args, { cwd, shell, stdio }) {
      const child = new EventEmitter()
      starts.push({ binary, args, cwd, shell, stdio, child })
      const session_id = args[args.indexOf('--session-id') + 1]
      const init = { type: 'system', subtype: 'init', cwd, session_id, tools: [], mcp_servers: [] }
      const push = (...frames) => child.stdout.write(frames.map(JSON.stringify).join('\n') + '\n')
      child.stdout = new PassThrough()
      child.stdin = new Writable({
        write(chunk, _encoding, done) {
          const input = JSON.parse(chunk)
          inputs.push(input)
          done()
          queueMicrotask(() => {
            if (input.type === 'control_request') {
              push({ type: 'system', subtype: 'ui_invalidate' })
              push({
                type: 'control_response',
                response: {
                  subtype: 'success',
                  request_id: input.request_id,
                  response: { session_id, ...adapter.handshake },
                },
              })
            } else {
              push({ type: 'command_lifecycle', state: 'started' })
              adapter.reply(push, init)
            }
          })
        },
      })
      child.exitCode = child.signalCode = null
      child.kill = () => {
        child.signalCode = 'SIGTERM'
        queueMicrotask(() => child.emit('close', null))
      }
      return child
    },
    reply: (push, init) =>
      push({ ...init, plugins: [{ name: 'sample', path: 'builtin' }] }, assistant, result),
  }
  const run = (overrides) => claudeContinuation({ ...options, ...overrides }, adapter)
  return { root, options, adapter, run, inputs, starts }
}

test('continuation submits one text frame, limits tools and returns only the completed answer', async (t) => {
  const { run, inputs, starts, options } = await fixture(t)
  assert.equal(await run(), result.result)
  assert.equal(starts.length, 1)
  const [{ binary, cwd, args, shell, stdio, child }] = starts
  assert.equal(binary, options.binary)
  assert.equal(cwd, options.cwd)
  assert.equal(shell, false)
  assert.deepEqual(stdio, ['pipe', 'pipe', 'ignore'])
  assert.equal(child.signalCode, 'SIGTERM')
  assert.ok(!args.includes(options.text))
  assert.ok(
    !args.some((arg) => /bypass|skip-permissions|--resume|--bare|--permission-mode|--settings/.test(arg)),
  )
  for (const flag of [
    '--safe-mode',
    '--restricted',
    '--no-chrome',
    '--disable-slash-commands',
    '--strict-mcp-config',
    '--no-session-persistence',
  ])
    assert.ok(args.includes(flag))
  for (const [flag, value] of [
    ['--tools', ''],
    ['--max-turns', '1'],
    ['--prompt-suggestions', 'false'],
    ['--permission-prompts', 'host'],
  ]) {
    assert.ok(args.includes(flag))
    assert.equal(args[args.indexOf(flag) + 1], value)
  }
  assert.equal(inputs.length, 2)
  assert.deepEqual(inputs[0].request, { subtype: 'initialize', hooks: null })
  assert.deepEqual(inputs[1].message, { role: 'user', content: options.text })
})

test('untrusted input, a checkout, or a directory that changed before launch cannot start a turn', async (t) => {
  const { run, root, options, starts, adapter } = await fixture(t)
  for (const text of ['', '@./notes.txt', 'Read @../file', 'x\0x', 'é'.repeat(16385), {}])
    await assert.rejects(run({ text }), rejected)
  await assert.rejects(run({ signal: AbortSignal.abort() }), rejected)
  await assert.rejects(run({ cwd: 'relative' }), rejected)
  const checkout = join(root, 'checkout')
  const nested = join(checkout, 'empty')
  await mkdir(nested, { recursive: true })
  await mkdir(join(checkout, '.git'))
  await assert.rejects(run({ cwd: nested }), rejected)
  adapter.check = () => writeFile(join(options.cwd, 'CLAUDE.md'), 'fixture')
  await assert.rejects(run(), rejected)
  await assert.rejects(run(), rejected)
  assert.equal(starts.length, 0)
})

test('tool attempts, permissions, control requests, extra turns and partial errors never return text', async (t) => {
  const { run, inputs, starts, adapter } = await fixture(t)
  const tool = { type: 'tool_use', name: 'Read', id: 'tool' }
  for (const frames of [
    [{ type: 'control_request', request_id: 'p', request: { subtype: 'can_use_tool', tool_name: 'Read' } }],
    [{ type: 'system', subtype: 'hook_started' }],
    [{ type: 'stream_event', event: { type: 'content_block_start', content_block: tool } }],
    [{ type: 'assistant', message: { ...assistant.message, content: [tool] } }],
    [{ type: 'assistant', message: { ...assistant.message, content: [{ type: 'text', text: {} }] } }],
    [{ type: 'assistant', message: { ...assistant.message, stop_reason: 'tool_use' } }],
    [{ type: 'assistant', message: { ...assistant.message, content: [{ type: 'server_tool_use' }] } }],
    [{ type: 'user', message: { content: [{ type: 'tool_result' }] } }],
    [{ ...assistant, parent_tool_use_id: 'tool' }],
    [{ ...assistant, message: { ...assistant.message, id: 'second' } }],
    [{ ...result, permission_denials: [tool] }],
    [{ ...result, is_error: true, result: 'private diagnostic' }],
    [{ ...result, num_turns: 2 }],
    [{ ...result, stop_reason: 'max_tokens' }],
    [{ ...result, result: '' }],
    [{ ...result, result: 'x'.repeat(32769) }],
    [result, { type: 'control_request', request_id: 'late', request: { subtype: 'can_use_tool' } }],
  ]) {
    adapter.reply = (push, init) => push(init, assistant, ...frames, result)
    await assert.rejects(run(), rejected)
  }
  for (const bad of [
    { tools: ['Bash'] },
    { mcp_servers: [{ name: 'unknown' }] },
    { plugins: [{ name: 'unknown' }] },
    { plugins: [{ name: 'installed', path: '/tmp/builtin' }] },
    { permissionMode: 'bypassPermissions' },
    { cwd: 'other' },
  ]) {
    adapter.reply = (push, init) => push({ ...init, ...bad }, assistant, result)
    await assert.rejects(run(), rejected)
  }
  adapter.handshake = { current_permission_mode: 'bypassPermissions' }
  await assert.rejects(run(), rejected)
  assert.ok(starts.every(({ child }) => child.signalCode === 'SIGTERM'))
  assert.ok(inputs.every((frame) => frame.type === 'user' || frame.request?.subtype === 'initialize'))
})

test('a cancellation closes the child and rejects every partial answer', async (t) => {
  const { adapter, starts, run } = await fixture(t)
  const controller = new AbortController()
  adapter.reply = (push, init) => {
    push(init, assistant)
    controller.abort()
  }
  await assert.rejects(run({ signal: controller.signal }), rejected)
  assert.equal(starts[0].child.signalCode, 'SIGTERM')
})

test('text-only sessions cannot resume, append files or queue a second turn', async (t) => {
  const { adapter, inputs, options } = await fixture(t)
  const params = { ...options, textOnly: true, emit: () => {} }
  await assert.rejects(openClaude({ ...params, resumeId: 'ad864dc2-8954-4711-8b8a-b36d55815d50' }, adapter))
  const session = await openClaude(params, adapter)
  try {
    await assert.rejects(session.send('text', [{ mimeType: 'image/png', data: 'iVBORw0KGgo=' }]))
    await session.send('one')
    await assert.rejects(session.send('two'))
    assert.equal(inputs.length, 2)
  } finally {
    await session.close()
  }
})
