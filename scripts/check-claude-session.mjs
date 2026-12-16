import assert from 'node:assert/strict'
import { spawn, execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { access, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { promisify } from 'node:util'
import { findClaude } from '../lib/drive-cli.mjs'
import { openClaude, supportedClaudeVersion } from '../lib/conversation-claude.mjs'

// Opt-in local smoke. This is a synthetic Anthropic Messages responder, not
// a proxy. It never forwards requests and rejects non-loopback destinations.
const cli = await findClaude([process.cwd()])
if (!cli) throw Error('Install the native Claude Code binary to run this optional check.')
const base = await realpath(await mkdtemp(join(tmpdir(), 'garden-chat-')))
const cwd = join(base, 'workspace')
const home = join(base, 'blank')
const file = join(cwd, 'denied.txt')
const sample = join(cwd, 'sample.txt')
const dummy = 'sk-ant-office-test-only'
const model = 'claude-sonnet-4-6'
let serial = 0,
  blocked = 0,
  resumed = false,
  read = false,
  denied = false
const last = (rows, type) => rows.findLast((item) => item.type === type)
const server = createServer(async (req, res) => {
  if (
    req.headers.host !== server.address().address + ':' + server.address().port ||
    !req.url.startsWith('/')
  ) {
    blocked++
    return res.writeHead(403).end()
  }
  if (req.method !== 'POST' || !/^\/v1\/messages(?:\?|$)/.test(req.url) || req.headers['x-api-key'] !== dummy)
    return res.writeHead(404).end()
  try {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const { messages, stream } = JSON.parse(Buffer.concat(chunks))
    const blocks = messages.flatMap((m) =>
      typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content,
    )
    const marker = blocks.findLast(
      (item) => item.type === 'text' && item.text.startsWith('Office fixture:'),
    )?.text
    const action = marker?.slice('Office fixture:'.length)
    const previous = last(blocks, 'tool_result')
    const followup = previous && previous.tool_use_id === 'toolu_' + serial
    const message = {
      type: 'message',
      role: 'assistant',
      id: 'msg_office_' + ++serial,
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: {
        input_tokens: 8,
        cache_creation_input_tokens: 11,
        cache_read_input_tokens: 17,
        output_tokens: 1,
      },
    }
    let tool
    if (action === 'write' && !followup)
      tool = {
        name: 'Edit',
        input: { file_path: file, old_string: '', new_string: 'should never be written' },
      }
    if (action === 'read' && !followup) tool = { name: 'Read', input: { file_path: sample } }
    if (action === 'write' && followup) denied = previous.is_error === true
    if (action === 'read' && followup)
      read = !previous.is_error && JSON.stringify(previous.content).includes('Office sample')
    if (action === 'resume')
      resumed = blocks.some((b) => b.type === 'text' && b.text === 'Office fixture:hello')
    const text = 'Received ' + (action || 'background')
    const content = tool ? { type: 'tool_use', id: 'toolu_' + serial, ...tool } : { type: 'text', text }
    const delta = { stop_reason: tool ? 'tool_use' : 'end_turn', stop_sequence: null }
    if (!stream)
      return res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ ...message, ...delta, content: [content] }))
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
    const event = (type, data = {}) =>
      res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...data }) + '\n\n')
    event('message_start', { message })
    event('content_block_start', {
      index: 0,
      content_block: tool ? { ...content, input: {} } : { type: 'text', text: '' },
    })
    if (tool)
      event('content_block_delta', {
        index: 0,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(tool.input) },
      })
    else {
      event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Received ' } })
      if (action === 'cancel') return
      await wait(35)
      event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: text.slice(9) } })
    }
    event('content_block_stop', { index: 0 })
    event('message_delta', { delta, usage: { output_tokens: 10 } })
    event('message_stop')
    res.end()
  } catch {
    res.destroy()
  }
})
server.on('connect', (_req, socket) => {
  blocked++
  socket.destroy()
})
const job = new AbortController()
let handle
try {
  await Promise.all([mkdir(cwd), mkdir(home)])
  await writeFile(sample, 'Office sample')
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
  const loopback = 'http://127.0.0.1:' + server.address().port
  const env = {
    HOME: home,
    USERPROFILE: home,
    CLAUDE_CONFIG_DIR: home,
    APPDATA: home,
    LOCALAPPDATA: home,
    TEMP: home,
    TMP: home,
    TMPDIR: home,
    ...(process.platform === 'win32'
      ? {
          SystemRoot: process.env.SystemRoot,
          WINDIR: process.env.WINDIR,
          PATH: join(process.env.SystemRoot, 'System32') + ';C:\\Program Files\\Git\\cmd',
        }
      : { PATH: '/usr/bin:/bin' }),
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DISABLE_AUTOUPDATER: '1',
    ANTHROPIC_BASE_URL: loopback,
    ANTHROPIC_API_KEY: dummy,
    HTTP_PROXY: loopback,
    HTTPS_PROXY: loopback,
    NO_PROXY: '127.0.0.1,localhost',
  }
  const { stdout } = await promisify(execFile)(cli.file, ['--version'], {
    cwd,
    env,
    windowsHide: true,
    timeout: 10000,
  })
  assert.ok(supportedClaudeVersion(stdout))
  console.log('Claude Code ' + stdout.trim().split(' ')[0] + ' · isolated local gateway')
  const events = []
  const start = (resumeId) =>
    openClaude(
      { binary: cli.file, cwd, resumeId, model, emit: (e) => events.push(e), signal: job.signal },
      {
        check: () => {},
        launch: (binary, args, options) =>
          spawn(
            binary,
            [
              ...args,
              '--bare',
              '--strict-mcp-config',
              '--tools',
              'Read',
              'Edit',
              '--settings',
              JSON.stringify({ permissions: { ask: ['Edit', 'Read'] } }),
            ],
            { ...options, env },
          ),
      },
    )
  async function next(type) {
    for (let i = 0; i < 400; i++) {
      if (events.some((item) => item.type === 'exit' || item.type === 'error'))
        throw Error('CLI stopped before ' + type)
      const found = last(events, type)
      if (found) return found
      await wait(30)
    }
    throw Error('No ' + type + ' after ' + events.map((e) => e.type).join(','))
  }
  const submit = async (action) => {
    events.length = 0
    await handle.send('Office fixture:' + action)
  }
  const reply = async (action) => {
    await next('done')
    assert.ok(
      events
        .filter((e) => e.type === 'text')
        .map((e) => e.text)
        .join('') ===
        'Received ' + action,
    )
  }
  await assert.rejects(start(randomUUID()), /Could not resume/)
  assert.equal(serial, 0)
  assert.deepEqual(events, [])
  console.log('✓ Missing resume target rejected before any model request')
  handle = await start()
  const id = (await next('ready')).hostId
  await submit('hello')
  await reply('hello')
  assert.equal(events.filter((e) => e.type === 'text').length, 2)
  const usage = last(events, 'usage')
  assert.equal(usage?.tokens, 36)
  assert.ok(usage.limit >= usage.tokens)
  console.log('✓ Initialized and streamed first reply')
  await submit('write')
  const prompt = await next('approval')
  assert.match(prompt.title, /Edit/)
  await handle.respond(prompt.key, { decision: 'deny' })
  await reply('write')
  assert.equal(last(events, 'usage')?.tokens, 36)
  assert.ok(denied)
  await assert.rejects(access(file), { code: 'ENOENT' })
  console.log('✓ Follow-up approval denied, file absent')
  await submit('read')
  const approval = await next('approval')
  assert.match(approval.title, /Read/)
  assert.equal(JSON.parse(approval.detail).file_path, sample)
  await handle.respond(approval.key, { decision: 'allow' })
  await assert.rejects(handle.respond(approval.key, { decision: 'allow' }))
  await reply('read')
  assert.ok(read)
  console.log('✓ Read approved once in the disposable checkout')
  await submit('cancel')
  await next('text')
  await handle.interrupt()
  await next('done')
  await submit('recovery')
  await reply('recovery')
  console.log('✓ Interrupted and continued')
  await handle.close()
  events.length = 0
  handle = await start(id)
  assert.equal((await next('ready')).hostId, id)
  await submit('resume')
  await reply('resume')
  assert.ok(resumed)
  assert.equal(blocked, 0)
  console.log('✓ Reopened same native conversation with history, no forwarding')
} finally {
  job.abort()
  await handle?.close()
  server.closeAllConnections()
  await new Promise((ok) => server.close(ok))
  await rm(base, { recursive: true, force: true, maxRetries: 3 })
}
