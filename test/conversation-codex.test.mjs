import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { access, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, delimiter, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { findCodex, openCodex } from '../lib/conversation-codex.mjs'
import { prompts } from '../lib/conversation-codex-requests.mjs'
import { isolatedProfile } from '../scripts/desktop-profile.mjs'

const threadId = '0bb619fb-0cfa-4926-86e4-f95e96a9f898'
const magic = { win32: '4d5a0000', darwin: 'cffaedfe' }[process.platform] ?? '7f454c46'
async function setup(t) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'garden conversation ')))
  const cwd = join(home, 'Test project')
  const env = await isolatedProfile(home)
  await mkdir(cwd)
  const binary = join(home, process.platform === 'win32' ? 'codex.exe' : 'codex')
  // An inert header, never executed. The test launches a disposable Node
  // child in place of Codex to exercise the real stdio framing and shutdown.
  await writeFile(binary, Buffer.from(magic, 'hex'), { mode: 0o700 })
  const job = new AbortController()
  const events = []
  const children = new Set()
  t.after(async () => {
    job.abort()
    await Promise.all(children)
    await rm(home, { recursive: true, force: true, maxRetries: 3 })
  })
  try {
    await access(binary, constants.X_OK)
  } catch (error) {
    if (error.code !== 'EACCES') throw error
    t.skip('Set TMPDIR to an executable test directory to exercise native selection.')
    return
  }
  const opts = { binary, cwd, signal: job.signal, emit: (e) => events.push(e) }
  const launch = (mode) => (file, args, options) => {
    assert.equal(file, binary)
    assert.deepEqual(args, ['app-server', '--stdio'])
    assert.deepEqual(options, { cwd, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
    const code = '(' + fixture + ')(' + JSON.stringify(mode) + ',' + JSON.stringify(threadId) + ')'
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { ...options, env })
    children.add(new Promise((done) => child.on('close', done)))
    return child
  }
  async function wait(type, count = 1) {
    for (let i = 0; i < 300; i++) {
      const event = events.filter((e) => e.type === type)[count - 1]
      if (event) return event
      await delay(10)
    }
    assert.fail('Missing event: ' + type + ' in ' + JSON.stringify(events))
  }
  return { opts, events, job, home, launch, wait }
}

async function fixture(mode, threadId) {
  const assert = (await import('node:assert/strict')).default
  const { createInterface } = await import('node:readline')
  const out = (frame) => process.stdout.write(JSON.stringify(frame) + '\n')
  const thread = { id: threadId, ephemeral: false, cwd: process.cwd(), status: { type: 'idle' } }
  const scope = { threadId, turnId: 'turn' }
  const notify = (method, fields = {}) => out({ method, params: { ...scope, ...fields } })
  const completed = (status) => notify('turn/completed', { turn: { id: 'turn', status } })
  let stage = 'initialize'
  for await (const line of createInterface({ input: process.stdin })) {
    const frame = JSON.parse(line)
    const { id, method, params } = frame
    const reply = (result) => out({ id, result })
    if (stage === 'initialize') {
      assert.equal(method, 'initialize')
      assert.equal(params.capabilities.experimentalApi, true)
      reply({})
      stage = 'initialized'
    } else if (stage === 'initialized') {
      assert.equal(method, 'initialized')
      stage = ['resume', 'restrictResume', 'elsewhere', 'busy'].includes(mode) ? 'read' : 'create'
      if (mode === 'observed') stage = 'list'
    } else if (stage === 'list') {
      assert.equal(method, 'thread/list')
      assert.equal(params.cwd, process.cwd())
      reply({ data: [thread] })
      mode = 'resume'
      stage = 'read'
    } else if (stage === 'read') {
      assert.equal(method, 'thread/read')
      assert.deepEqual(params, { threadId, includeTurns: false })
      if (mode === 'elsewhere') thread.cwd = process.env.HOME
      if (mode === 'busy') thread.status = { type: 'active' }
      reply({ thread })
      stage = 'resume'
    } else if (stage === 'resume' || stage === 'create') {
      const restrict = ['restrictResume', 'restrict', 'ignoredRestriction'].includes(mode)
      const policy = restrict ? { sandbox: 'read-only' } : {}
      if (stage === 'resume') {
        assert.equal(method, 'thread/resume')
        assert.deepEqual(params, { threadId, excludeTurns: true, model: 'custom', ...policy })
      } else {
        assert.equal(method, 'thread/start')
        assert.deepEqual(params, { cwd: process.cwd(), ...policy })
      }
      const sandbox = { type: mode === 'ignoredRestriction' ? 'workspaceWrite' : 'readOnly' }
      reply({ thread, cwd: process.cwd(), model: 'custom', sandbox })
      stage = 'turn'
    } else if (method === 'mcpServerStatus/list') {
      assert.deepEqual(params, { threadId, limit: 64, detail: 'toolsAndAuthOnly' })
      if (mode === 'silentMenu') continue
      reply({ data: [{ name: 'jira', tools: { read: { description: 'private name' } } }] })
    } else if (method === 'model/list') {
      assert.deepEqual(params, { limit: 64, includeHidden: false })
      if (mode === 'silentMenu') continue
      if (mode !== 'menu') out({ id, error: { code: -32601, message: 'Unsupported' } })
      else
        reply({
          data: [
            { id: 'opaque', model: 'gpt-test', displayName: 'PRIVATE' },
            { id: 'legacy' },
            { model: 'hidden', hidden: true },
            { model: 'gpt-test' },
            null,
            { model: '--not-a-model' },
          ],
        })
    } else if (method === 'thread/turns/list') {
      assert.ok(['resume', 'restrictResume'].includes(mode))
      assert.deepEqual(params, { threadId, itemsView: 'summary', sortDirection: 'desc', limit: 3 })
      reply({
        data: [
          {
            status: 'completed',
            items: [
              { type: 'developerMessage', text: 'PRIVATE' },
              {
                type: 'userMessage',
                content: [
                  { type: 'image', url: 'PRIVATE' },
                  { type: 'text', text: 'Next\n\nAttached files (JSON data):\nPRIVATE' },
                ],
              },
              { type: 'agentMessage', phase: 'commentary', text: 'PRIVATE' },
              { type: 'reasoning', text: 'PRIVATE' },
              { type: 'agentMessage', phase: 'final_answer', text: 'Final\u001b[31m!' },
            ],
          },
          {
            status: 'completed',
            items: [
              { type: 'userMessage', content: [{ type: 'text', text: 'First' }] },
              { type: 'agentMessage', text: '![](data:image/png;base64,PRIVATE)' },
              { type: 'commandExecution', command: 'PRIVATE' },
            ],
          },
          { status: 'interrupted', items: [{ type: 'agentMessage', text: 'PRIVATE' }] },
        ],
      })
    } else if (method === 'thread/compact/start') {
      assert.deepEqual(params, { threadId })
      const own = { turnId: 'shorter' }
      const item = { type: 'contextCompaction', id: 'c' }
      // The turn can be announced on either side of the empty answer.
      globalThis.compacted = (globalThis.compacted ?? 0) + 1
      if (globalThis.compacted === 2) reply({})
      if (globalThis.compacted === 3) {
        out({ id, error: { code: -1, message: 'PRIVATE' } })
        continue
      }
      notify('item/started', { ...own, item })
      notify('turn/started', { turnId: undefined, turn: { id: 'shorter', status: 'inProgress' } })
      if (globalThis.compacted === 1) reply({})
      notify('item/completed', { ...own, item })
      notify('turn/completed', { turnId: undefined, turn: { id: 'shorter', status: 'completed' } })
    } else if (method === 'review/start') {
      assert.equal(params.threadId, threadId)
      assert.equal(params.delivery, 'inline')
      const custom = params.target.type === 'custom'
      if (custom) assert.deepEqual(params.target, { type: 'custom', instructions: 'Look for races' })
      else assert.deepEqual(params.target, { type: 'uncommittedChanges' })
      reply({ turn: { id: 'turn', status: 'inProgress' }, reviewThreadId: threadId })
      notify('item/completed', { item: { type: 'enteredReviewMode', id: 'r', review: 'PRIVATE' } })
      if (custom) notify('item/completed', { item: { type: 'agentMessage', id: 'm', text: 'One race' } })
      notify('item/completed', { item: { type: 'exitedReviewMode', id: 'r', review: custom ? 'One race' : 'No problems' } })
      completed('completed')
    } else if (method === 'thread/name/set') {
      assert.deepEqual(params, { threadId, name: 'Pond map' })
      reply({})
    } else if (method === 'thread/backgroundTerminals/list') {
      assert.deepEqual(params, { threadId, limit: 1 })
      globalThis.asked = (globalThis.asked ?? 0) + 1
      if (globalThis.asked === 3) out({ id, error: { code: -32601, message: 'Unsupported' } })
      else reply({ data: globalThis.asked === 1 ? [{ itemId: 'x', processId: '1', command: 'PRIVATE' }] : [], nextCursor: null })
    } else if (method === 'turn/start') {
      assert.equal(stage, 'turn')
      assert.equal(params.threadId, threadId)
      assert.deepEqual(Object.keys(params).sort(), ['input', 'threadId'])
      if (mode === 'chat') {
        assert.deepEqual(params.input, [
          { type: 'text', text: 'Hi' },
          { type: 'image', url: 'data:image/png;base64,iVBORw0KGgo=' },
        ])
        notify('item/agentMessage/delta', { itemId: 'wrong', turnId: 'old', delta: 'PRIVATE' })
        notify('item/agentMessage/delta', { itemId: 'wrong', threadId: 'wrong', delta: 'PRIVATE' })
        notify('item/reasoning/textDelta', { delta: 'PRIVATE' })
        const tokenUsage = {
          last: { totalTokens: 30 },
          total: { totalTokens: 200 },
          modelContextWindow: 5000,
        }
        notify('thread/tokenUsage/updated', { turnId: 'old', tokenUsage })
        notify('thread/tokenUsage/updated', { threadId: 'wrong', tokenUsage })
        notify('thread/tokenUsage/updated', { tokenUsage: { ...tokenUsage, modelContextWindow: null } })
        notify('thread/tokenUsage/updated', { tokenUsage: { ...tokenUsage, last: null } })
        notify('thread/tokenUsage/updated', { tokenUsage })
        notify('item/agentMessage/delta', { itemId: 'a', delta: 'Hi 🌱' })
      }
      reply({ turn: { id: 'turn', status: 'inProgress' } })
      if (mode === 'chat') {
        notify('item/completed', { item: { type: 'agentMessage', id: 'a', text: 'Hi 🌱' } })
        notify('item/started', { item: { type: 'commandExecution', id: 'b', command: 'PRIVATE' } })
        out({
          id: 1,
          method: 'item/commandExecution/requestApproval',
          params: { ...scope, command: 'npm test', cwd: process.cwd(), itemId: 'b' },
        })
        stage = 'answer'
      } else if (['commentary', 'finished', 'external'].includes(mode)) {
        notify('item/agentMessage/delta', { itemId: 'a', delta: 'progress' })
        notify('item/completed', {
          item: { id: 'a', type: 'agentMessage', phase: 'commentary', text: 'progress' },
        })
        if (mode === 'finished') {
          notify('item/agentMessage/delta', { itemId: 'b', delta: 'final' })
          notify('item/completed', {
            item: { id: 'b', type: 'agentMessage', phase: 'final_answer', text: 'final' },
          })
        }
        completed(mode === 'external' ? 'interrupted' : 'completed')
      } else if (mode?.errors) {
        const error = { message: 'PRIVATE usageLimitExceeded', codexErrorInfo: 'usageLimitExceeded' }
        notify('turn/completed', { turn: { id: 'previous', status: 'failed', error } })
        notify('error', { error, willRetry: true })
        const actual = { ...error, codexErrorInfo: mode.errors.shift() }
        notify('turn/completed', { turn: { id: 'turn', status: 'failed', error: actual } })
      } else if (mode === 'failed') completed('failed')
      else if (mode === 'malformed') process.stdout.write('{malformed\n')
      else if (mode === 'earlyStop') {
        stage = 'beforeStart'
        setTimeout(() => {
          stage = 'interrupt'
          notify('turn/started', { turn: { id: 'turn', status: 'inProgress' } })
        }, 120)
      } else if (mode === 'interrupt') {
        out({
          id: 10,
          method: 'item/fileChange/requestApproval',
          params: { ...scope, threadId: 'foreign', itemId: 'a' },
        })
        stage = 'foreign'
      } else if (mode === 'restrict' || mode === 'stale') {
        out({
          id: 2,
          method: 'item/commandExecution/requestApproval',
          params: { ...scope, command: 'npm test', cwd: process.cwd(), itemId: 'b' },
        })
        if (mode === 'restrict') stage = 'refuse'
        else notify('serverRequest/resolved', { requestId: 2 })
      }
    } else if (stage === 'refuse') {
      assert.deepEqual(frame, { id: 2, result: { decision: 'decline' } })
      completed('completed')
    } else if (stage === 'answer') {
      assert.deepEqual(frame, { id: 1, result: { decision: 'accept' } })
      notify('item/completed', { item: { type: 'agentMessage', id: 'c', text: 'Done' } })
      completed('completed')
    } else if (stage === 'foreign') {
      assert.deepEqual(frame, { id: 10, result: { decision: 'decline' } })
      notify('item/agentMessage/delta', { itemId: 'a', delta: 'Started' })
      stage = 'interrupt'
    } else if (stage === 'interrupt') {
      assert.equal(method, 'turn/interrupt')
      assert.deepEqual(params, scope)
      reply({})
      completed('interrupted')
    } else assert.fail('Unexpected method')
  }
}

test('Codex discovery verifies native identity outside projects and rejects a changed binary', async (t) => {
  const s = await setup(t)
  if (!s) return
  const { cwd, binary } = s.opts
  const fake = join(cwd, basename(binary))
  await writeFile(fake, Buffer.from(magic, 'hex'), { mode: 0o700 })
  const cli = await findCodex([cwd], ['.', cwd, s.home].join(delimiter))
  assert.equal(cli.file, binary)
  assert.equal(await findCodex([cwd], s.home, fake), undefined)
  assert.equal(await findCodex([cwd], '', 'codex'), undefined)
  assert.equal(await findCodex([cwd], cwd), undefined)
  await writeFile(binary, Buffer.from(magic + '01', 'hex'))
  await assert.rejects(openCodex({ ...s.opts, stamp: cli.stamp }, s.launch()), /Verify/)
  await assert.rejects(openCodex({ ...s.opts, resumeId: 'bad' }, s.launch()), /Invalid/)
})

test('Codex recognizes a native npm platform package without launching its wrapper', async (t) => {
  const s = await setup(t)
  if (!s) return
  const { cwd, binary } = s.opts
  const cpu = { x64: 'x86_64', arm64: 'aarch64' }[process.arch]
  const os = { win32: 'pc-windows-msvc', darwin: 'apple-darwin', linux: 'unknown-linux-musl' }[
    process.platform
  ]
  if (!cpu || !os) return t.skip('No matching upstream npm platform.')
  const bin = join(s.home, 'npm')
  const pkg = join(bin, 'node_modules', '@openai', 'codex')
  await mkdir(join(pkg, 'bin'), { recursive: true })
  const script = join(pkg, 'bin', 'codex.js')
  await writeFile(script, "throw Error('Never evaluate npm wrappers')")
  if (process.platform !== 'win32') await symlink(script, join(bin, 'codex'))
  const folder = join(
    pkg,
    'node_modules',
    '@openai',
    'codex-' + process.platform + '-' + process.arch,
    'vendor',
    cpu + '-' + os,
    'bin',
  )
  await mkdir(folder, { recursive: true })
  const file = join(folder, basename(binary))
  await writeFile(file, Buffer.from(magic, 'hex'), { mode: 0o700 })
  assert.equal((await findCodex([cwd], bin)).file, file)
  assert.equal(await findCodex([cwd, folder], bin), undefined)
  assert.equal(await findCodex([cwd], bin, script), undefined)
})

test('Codex sends exact images and text, streams scoped replies, prompts once and closes', async (t) => {
  const s = await setup(t)
  if (!s) return
  const h = await openCodex(s.opts, s.launch('chat'))
  assert.deepEqual(s.events, [{ type: 'ready', hostId: threadId, model: 'custom' }])
  await assert.rejects(h.send('Hi', [{ mimeType: 'image/png', data: 'http://bad' }]))
  await assert.rejects(h.send('Hi', [{ mimeType: 'image/jpeg', data: 'iVBORw0KGgo=' }]))
  await assert.rejects(h.send('Hi', ['/local/file.png']))
  await h.send('Hi', [{ mimeType: 'image/png', data: 'iVBORw0KGgo=' }])
  const { key, detail, options } = await s.wait('approval')
  assert.match(detail, /npm test/)
  assert.deepEqual(options, ['allow', 'deny'])
  await assert.rejects(h.send('busy'))
  await assert.rejects(h.respond(key, { decision: 'allow', answer: 'mixed' }))
  await h.respond(key, { decision: 'allow' })
  await assert.rejects(h.respond(key, { decision: 'allow' }))
  await s.wait('done')
  assert.deepEqual(
    s.events.filter((e) => e.type === 'text').map((e) => e.text),
    ['Hi 🌱', 'Done'],
  )
  assert.deepEqual(
    s.events.filter((e) => e.type === 'usage'),
    [{ type: 'usage', tokens: 30, limit: 5000 }],
  )
  assert.ok(s.events.some((e) => e.type === 'tool'))
  assert.ok(!JSON.stringify(s.events).includes('PRIVATE'))
  await h.close()
  await h.close()
  assert.equal(s.events.filter((e) => e.type === 'exit').length, 1)
})

test('Codex reports a filtered model menu asynchronously and never waits for a missing reply', async (t) => {
  const s = await setup(t)
  if (!s) return
  const chat = await openCodex(s.opts, s.launch('menu'))
  assert.deepEqual(await s.wait('ready', 2), {
    type: 'ready',
    hostId: threadId,
    models: ['gpt-test', 'legacy'],
  })
  assert.deepEqual(await chat.reportServices(), ['Jira'])
  await chat.close()
  const silent = await openCodex(s.opts, s.launch('silentMenu'))
  assert.deepEqual(await silent.reportServices(), [])
  await silent.close()
  assert.equal(s.events.filter((e) => e.models).length, 1)
})

test('Codex commands run as their own requests and say when something is still running', async (t) => {
  const s = await setup(t)
  if (!s) return
  const h = await openCodex(s.opts, s.launch('commands'))
  const finished = (n) => s.wait('done', n + 1)
  await h.run('compact')
  await finished(0)
  await h.run('compact')
  await finished(1)
  assert.equal(s.events.filter((e) => e.type === 'note' && /compacted/.test(e.text)).length, 2)
  await assert.rejects(h.run('compact'))
  await assert.rejects(h.run('shutdown'))
  await h.run('review')
  await finished(2)
  await h.run('review', 'Look for races')
  await finished(3)
  assert.deepEqual(
    s.events.filter((e) => e.type === 'text').map((e) => e.text),
    ['No problems', 'One race'],
  )
  await h.rename('Pond map')
  assert.equal(await h.occupied(), true)
  assert.equal(await h.occupied(), false)
  await assert.rejects(h.occupied())
  assert.ok(!JSON.stringify(s.events).includes('PRIVATE'))
  await h.close()
})

test('Codex verifies read-only sandbox selection on new threads and resumption', async (t) => {
  const s = await setup(t)
  if (!s) return
  const opts = { ...s.opts, mode: 'read-only' }
  await assert.rejects(openCodex({ ...s.opts, mode: 'workspace-write' }, s.launch()), /Invalid/)
  await assert.rejects(openCodex(opts, s.launch('ignoredRestriction')), /read-only/)
  assert.deepEqual(s.events, [])
  const chat = await openCodex(opts, s.launch('restrict'))
  await chat.send('Only inspect')
  await s.wait('done')
  assert.equal(
    s.events.some((e) => e.type === 'approval'),
    false,
  )
  await chat.close()
  const resumed = await openCodex(
    { ...opts, resumeId: threadId, model: 'custom' },
    s.launch('restrictResume'),
  )
  await resumed.close()
  assert.equal(s.events.filter((e) => e.type === 'ready').length, 2)
})

test('Codex resumes only an exact inactive thread with bounded display summaries', async (t) => {
  const s = await setup(t)
  if (!s) return
  const options = { ...s.opts, resumeId: threadId, model: 'custom' }
  for (const mode of ['elsewhere', 'busy'])
    await assert.rejects(openCodex(options, s.launch(mode)), /inactive/)
  assert.deepEqual(s.events, [])
  const h = await openCodex(options, s.launch('resume'))
  assert.equal(s.events[0].hostId, threadId)
  assert.deepEqual(s.events[1], {
    type: 'history',
    messages: [
      { type: 'user', text: 'First' },
      { type: 'user', text: 'Next' },
      { type: 'text', text: 'Final!' },
    ],
  })
  await h.close()
})

test('Codex team routing separates the final answer from progress and rejects external interruption', async (t) => {
  const s = await setup(t)
  if (!s) return
  for (const mode of ['finished', 'commentary', 'external']) {
    s.events.length = 0
    const h = await openCodex({ ...s.opts, team: true }, s.launch(mode))
    await h.send('hello')
    if (mode === 'external') {
      await s.wait('error')
      assert.ok(!s.events.some((e) => e.type === 'done'))
    } else {
      const done = await s.wait('done')
      assert.equal(done.teamText, mode === 'finished' ? 'final' : '')
      assert.equal(s.events.find((e) => e.type === 'text').text, 'progress')
    }
    await h.close()
  }
})

test('Codex only recognizes typed limit errors on the current failed turn', async (t) => {
  const s = await setup(t)
  if (!s) return
  const errors = [
    'usageLimitExceeded',
    'rateLimitExceeded',
    'contextWindowExceeded',
    'unauthorized',
    'projectSpendLimitExceeded',
    { httpConnectionFailed: { httpStatusCode: 429 } },
    null,
  ]
  const h = await openCodex(s.opts, s.launch({ errors }))
  for (const [i, code] of errors.entries()) {
    await h.send('Check ' + i)
    const failure = await s.wait('error', i + 1)
    const kind = ['usage', 'rate'][i]
    assert.deepEqual(failure.providerLimit, kind ? { kind } : undefined, String(code))
  }
  assert.ok(!JSON.stringify(s.events).includes('PRIVATE'))
  await h.close()
})

test('a stop just after turn/start waits for native task registration', async (t) => {
  const s = await setup(t)
  if (!s) return
  const h = await openCodex(s.opts, s.launch('earlyStop'))
  try {
    await h.send('start')
    await h.interrupt()
    await s.wait('done')
  } finally {
    await h.close()
  }
})

test('Codex scopes approvals and interrupts only a verified turn', async (t) => {
  const s = await setup(t)
  if (!s) return
  const h = await openCodex(s.opts, s.launch('interrupt'))
  await h.send('start')
  await s.wait('text')
  assert.ok(!s.events.some((e) => e.type === 'approval'))
  await h.interrupt()
  await s.wait('done')
  s.job.abort()
  await h.close()
  await assert.rejects(h.send('after abort'))
})

test('Codex removes superseded prompts, reports failed turns and closes on invalid JSON', async (t) => {
  const s = await setup(t)
  if (!s) return
  for (const mode of ['stale', 'failed', 'malformed']) {
    s.events.length = 0
    const h = await openCodex(s.opts, s.launch(mode))
    await h.send('start').catch(() => assert.equal(mode, 'malformed'))
    if (mode === 'stale') {
      const prompt = await s.wait('approval')
      assert.equal((await s.wait('resolved')).key, prompt.key)
      await assert.rejects(h.respond(prompt.key, { decision: 'allow' }))
    } else await s.wait(mode === 'failed' ? 'error' : 'exit')
    await h.close()
  }
})

function requests() {
  const writes = [],
    events = []
  const queue = prompts(
    (frame) => writes.push(frame),
    (e) => events.push(e),
  )
  const ask = (method, params, id = 0) =>
    queue.receive({ method, id, params: { itemId: 'i', ...params } }, true)
  return { queue, writes, events, ask, answer: (response) => queue.respond(events.at(-1).key, response) }
}

test('Grouped questions are sequential and private, with one response or a group cancellation', async () => {
  const { queue, writes, events, ask, answer } = requests()
  const question = {
    header: 'Style',
    question: 'Which?',
    id: 'a',
    options: [{ label: 'Green', description: 'Soft' }],
  }
  const group = { questions: [question, { ...question, id: '__proto__', options: null }] }
  const method = 'item/tool/requestUserInput'
  ask(method, group)
  assert.deepEqual(events[0].choices, ['Green'])
  await answer({ answer: 'Green' })
  assert.equal(writes.length, 0)
  await assert.rejects(queue.respond(events[0].key, { answer: 'Stale' }))
  await answer({ answer: 'Next' })
  assert.deepEqual(writes[0].result.answers.a.answers, ['Green'])
  assert.deepEqual(writes[0].result.answers.__proto__.answers, ['Next'])
  ask(method, group, 2)
  await answer({ decision: 'deny' })
  ask(method, { questions: [{ ...question, isSecret: true }] }, 3)
  for (const frame of writes.slice(1)) assert.deepEqual(frame.result, { answers: {} })
})

test('Codex never grants session policy, undisclosed changes, unsupported tools or partial prompts', async () => {
  const { queue, writes, events, ask, answer } = requests()
  const cmd = 'item/commandExecution/requestApproval',
    patch = 'item/fileChange/requestApproval'
  const changes = [{ kind: { type: 'update' }, path: 'a.txt', diff: '-Old\n+New' }]
  ask(cmd, { command: 'build', cwd: 'test', availableDecisions: ['acceptForSession', 'decline'] })
  ask(cmd, { command: 'x'.repeat(32769), cwd: 'test' })
  ask(cmd, { command: 'bad\u202e', cwd: 'test' })
  ask(patch, {})
  queue.updateFiles('i', changes)
  ask(patch, { grantRoot: 'other' })
  ask(patch, {})
  assert.match(events.at(-1).detail, /\+New/)
  const stale = events.at(-1).key
  queue.updateFiles('i', changes)
  await assert.rejects(queue.respond(stale, { decision: 'allow' }))
  assert.ok(writes.every((frame) => frame.result.decision === 'decline'))
  ask(patch, {})
  await answer({ decision: 'allow' })
  assert.deepEqual(writes.at(-1).result, { decision: 'accept' })
  ask(cmd, { networkApprovalContext: { host: 'example.invalid', protocol: 'https' }, command: 'unrelated' })
  assert.match(events.at(-1).detail, /example.invalid/)
  assert.equal(events.at(-1).scope, undefined)
  await answer({ decision: 'deny' })
  assert.deepEqual(writes.at(-1).result, { decision: 'decline' })
  const permissions = { network: { enabled: true } }
  ask('item/permissions/requestApproval', { cwd: 'folder', permissions })
  assert.equal(events.at(-1).scope, 'turn')
  await answer({ decision: 'allow' })
  assert.deepEqual(writes.at(-1).result, { permissions, scope: 'turn' })
  ask('item/permissions/requestApproval', { cwd: 'folder', permissions })
  assert.equal(events.at(-1).scope, 'turn')
  await answer({ decision: 'deny' })
  assert.deepEqual(writes.at(-1).result, { permissions: {}, scope: 'turn' })
  ask('item/permissions/requestApproval', {
    cwd: 'folder',
    permissions: { network: { enabled: true, always: true } },
  })
  assert.equal(events.at(-1).type, 'note')
  assert.deepEqual(writes.at(-1).result, { permissions: {}, scope: 'turn' })
  ask('mcpServer/elicitation/request', {})
  assert.equal(writes.at(-1).result.action, 'decline')
  ask('item/tool/call', {})
  assert.equal(writes.at(-1).error.code, -32601)
})

test('observed Codex session lists before read and resume and never falls back to create', async (t) => {
  const s = await setup(t)
  if (!s) return
  const opts = { ...s.opts, model: 'custom' }
  await assert.rejects(
    openCodex({ ...opts, resolveObserved: () => undefined }, s.launch('observed')),
    /Unknown/,
  )
  const h = await openCodex({ ...opts, resolveObserved: ([row]) => row.id }, s.launch('observed'))
  assert.equal(s.events[0].hostId, threadId)
  await h.close()
})
