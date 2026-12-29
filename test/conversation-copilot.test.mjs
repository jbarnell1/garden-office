import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { isolatedProfile } from '../scripts/desktop-profile.mjs'
import { findCopilot } from '../lib/conversation-binary.mjs'
import { openCopilot } from '../lib/conversation-copilot.mjs'

const uuid = '051a2343-1b8b-4567-8901-999999999999'
async function agent(mode, sessionId) {
  const assert = (await import('node:assert/strict')).default
  const { createInterface } = await import('node:readline')
  const output = (f) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...f }) + '\n')
  const update = (sessionUpdate, text, session = sessionId) =>
    output({
      method: 'session/update',
      params: { sessionId: session, update: { sessionUpdate, content: { type: 'text', text } } },
    })
  const message = (text) => update('agent_message_chunk', text)
  const model = (currentValue) => ({
    configOptions: [
      {
        type: 'select',
        category: 'model',
        id: 'engine',
        currentValue,
        options: [{ value: 'model-a' }, { value: 'model-b' }],
      },
    ],
  })
  let prompt
  for await (const line of createInterface({ input: process.stdin })) {
    const { id, method, params, result, jsonrpc } = JSON.parse(line)
    assert.equal(jsonrpc, '2.0')
    const reply = (result) => output({ id, result })
    if (method === 'initialize') {
      assert.deepEqual(params.clientCapabilities, {})
      reply({
        protocolVersion: 1,
        agentCapabilities: {
          ...(mode === 'observed' && { sessionCapabilities: { list: {} } }),
          loadSession: mode !== 'unsupported',
          promptCapabilities: { image: true },
        },
      })
    } else if (method === 'session/list') {
      assert.equal(params.cwd, process.cwd())
      reply({ sessions: [{ cwd: process.cwd(), sessionId }] })
    } else if (method === 'session/load' || method === 'session/new') {
      const offer = (names, session = sessionId) =>
        output({
          method: 'session/update',
          params: {
            sessionId: session,
            update: { sessionUpdate: 'available_commands_update', availableCommands: names.map((name) => ({ name, description: 'About ' + name })) },
          },
        })
      if (mode === 'commands') {
        offer(['compact'])
        setTimeout(() => offer(['compact', 'plan']), 60)
        setTimeout(() => offer(['foreign'], 'foreign'), 90)
      }
      if (mode === 'observed') assert.equal(method, 'session/load')
      assert.equal(params.cwd, process.cwd())
      assert.deepEqual(params.mcpServers, [])
      if (method === 'session/load') {
        assert.equal(params.sessionId, sessionId)
        update('user_message_chunk', 'Earlier')
        update('agent_thought_chunk', 'Do not display')
        message('Reply')
      }
      if (mode === 'legacy') {
        reply({
          sessionId,
          models: { currentModelId: 'old', availableModels: [{ modelId: 'old' }, { modelId: 'second' }] },
        })
        continue
      }
      const initial = model('model-a')
      if (mode === 'menu') {
        initial.configOptions[0].options = [
          { value: 'model-a' },
          {
            name: 'PRIVATE',
            options: [{ value: 'model-b' }, { value: 'broken model' }, { value: 'model-a' }],
          },
        ]
      }
      reply({ sessionId: mode === 'wrong' ? 'invalid' : sessionId, ...initial })
    } else if (method === 'session/set_config_option') {
      assert.deepEqual(params, { sessionId, configId: 'engine', value: 'model-b' })
      reply(model('model-b'))
    } else if (method === 'session/prompt') {
      prompt = id
      assert.equal(params.sessionId, sessionId)
      assert.equal(params.prompt[0].text, 'Please check')
      if (mode === 'image')
        assert.deepEqual(params.prompt[1], { type: 'image', data: 'eA==', mimeType: 'image/png' })
      update('agent_message_chunk', 'Other session', 'foreign')
      update('agent_thought_chunk', 'Private')
      if (mode === 'policy' || mode === 'ordinary') {
        message('Err')
        message('or: You are not authorized to use this Copilot feature')
        if (mode === 'policy') message(', an organization policy is required. (Request ID: sample-only)')
        reply({ stopReason: 'end_turn' })
        continue
      }
      message('Working')
      update('tool_call', 'checking')
      const toolCall = {
        toolCallId: 't',
        title: 'Example',
        ...(mode !== 'incomplete' && { rawInput: { command: 'sample command' } }),
      }
      const options = [
        { kind: 'allow_always', optionId: 'persist' },
        { kind: 'reject_once', optionId: 'refuse' },
        { kind: 'allow_once', optionId: 'once' },
      ]
      output({
        id: 99,
        method: 'session/request_permission',
        params: { sessionId: mode === 'foreign' ? 'other' : sessionId, options, toolCall },
      })
    } else if (method === 'session/cancel') {
      assert.equal(params.sessionId, sessionId)
      output({ id: prompt, result: { stopReason: 'cancelled' } })
    } else if (id === 99) {
      const expected = ['foreign', 'cancel'].includes(mode)
        ? { outcome: 'cancelled' }
        : { outcome: 'selected', optionId: ['incomplete', 'deny'].includes(mode) ? 'refuse' : 'once' }
      assert.deepEqual(result.outcome, expected)
      if (mode === 'cancel') continue
      message('Final ')
      message('answer')
      output({ id: prompt, result: { stopReason: mode === 'truncated' ? 'max_tokens' : 'end_turn' } })
    } else throw Error('Unexpected method')
  }
}

async function fixture(t, mode) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'garden-acp-')))
  const cwd = join(home, 'project')
  await mkdir(cwd)
  const env = await isolatedProfile(home)
  const exe = process.platform === 'win32' ? 'copilot.exe' : 'copilot'
  const binary = join(home, exe)
  const magic = { win32: '4d5a0000', darwin: 'cffaedfe' }[process.platform] ?? '7f454c46'
  await writeFile(binary, Buffer.from(magic, 'hex'), { mode: 0o700 })
  let child, handle
  const events = []
  t.after(async () => {
    await handle?.close()
    if (child && child.exitCode === null) child.kill()
    await rm(home, { recursive: true, force: true, maxRetries: 3 })
  })
  const cli = await findCopilot([cwd], home)
  assert.equal(cli.file, binary)
  assert.equal(await findCopilot([home], home), undefined)
  const open = async (extra = {}) =>
    (handle = await openCopilot(
      { binary, cwd, stamp: cli.stamp, team: true, emit: (e) => events.push(e), ...extra },
      (file, args, options) => {
        assert.equal(file, binary)
        assert.deepEqual(args, ['--acp', '--stdio'])
        assert.equal(options.shell, false)
        const code = '(' + agent + ')(' + JSON.stringify(mode) + ',' + JSON.stringify(uuid) + ')'
        child = spawn(process.execPath, ['--input-type=module', '-e', code], { ...options, env })
        return child
      },
    ))
  const wait = async (type) => {
    for (let i = 0; i < 200; i++) {
      const event = events.find((e) => e.type === type)
      if (event) return event
      if (events.some((e) => e.type === 'exit')) break
      await delay(10)
    }
    assert.fail(JSON.stringify(events))
  }
  return { events, open, wait }
}

test('Copilot reads grouped config selections and legacy model IDs without descriptions', async (t) => {
  const current = await fixture(t, 'menu')
  await current.open({ model: 'model-b' })
  assert.deepEqual(await current.wait('ready'), {
    type: 'ready',
    hostId: uuid,
    model: 'model-b',
    models: ['model-a', 'model-b'],
  })
  const legacy = await fixture(t, 'legacy')
  await legacy.open()
  assert.deepEqual(await legacy.wait('ready'), {
    type: 'ready',
    hostId: uuid,
    model: 'old',
    models: ['old', 'second'],
  })
})

test('Copilot reports the commands it offers, from the first moment and when they change', async (t) => {
  const f = await fixture(t, 'commands')
  const desk = await f.open()
  assert.deepEqual((await f.wait('ready')).commands, [{ name: 'compact', description: 'About compact' }])
  await delay(250)
  const lists = f.events.filter((e) => e.commands).map((e) => e.commands.map((c) => c.name))
  assert.deepEqual(lists, [['compact'], ['compact', 'plan']])
  // It cannot say whether something still runs, so nobody assumes.
  assert.equal(desk.occupied, undefined)
})

test('Copilot rejects mode overrides instead of silently ignoring them', async (t) => {
  const f = await fixture(t, 'deny')
  await assert.rejects(f.open({ mode: 'plan' }), /Invalid/)
  await assert.rejects(f.open({ mode: 'allow-all' }), /Invalid/)
  assert.deepEqual(f.events, [])
})

for (const mode of ['image', 'deny', 'incomplete', 'foreign', 'cancel', 'truncated']) {
  test('Copilot ACP handles ' + mode + ' without permanent tool grants or private output', async (t) => {
    const f = await fixture(t, mode)
    const desk = await f.open({ model: 'model-b' })
    assert.equal((await f.wait('ready')).model, 'model-b')
    assert.equal(desk.images, true)
    await desk.send('Please check', mode === 'image' ? [{ data: 'eA==', mimeType: 'image/png' }] : [])
    if (mode !== 'foreign') {
      const q = await f.wait('approval')
      assert.deepEqual(q.options, mode === 'incomplete' ? ['deny'] : ['allow', 'deny'])
      if (mode === 'incomplete') await assert.rejects(desk.respond(q.key, { decision: 'allow' }))
      else assert.match(q.detail, /sample command/)
      if (mode === 'cancel') await desk.interrupt()
      else await desk.respond(q.key, { decision: ['deny', 'incomplete'].includes(mode) ? 'deny' : 'allow' })
      await assert.rejects(desk.respond(q.key, { decision: 'allow' }))
    }
    const done = await f.wait(mode === 'truncated' ? 'error' : 'done')
    assert.equal(done.teamText, ['truncated', 'cancel'].includes(mode) ? undefined : 'Final answer')
    assert.doesNotMatch(JSON.stringify(f.events), /Other session|Private|persist/)
    if (mode === 'foreign') assert.ok(!f.events.some((e) => e.type === 'approval'))
  })
}
test('Copilot resumes only the exact saved session with bounded public history', async (t) => {
  const f = await fixture(t, 'resume')
  await f.open({ resumeId: uuid })
  assert.deepEqual((await f.wait('history')).messages, [
    { type: 'user', text: 'Earlier' },
    { type: 'text', text: 'Reply' },
  ])
})
for (const mode of ['unsupported', 'wrong']) {
  test('Copilot refuses ' + mode + ' resume without creating a fallback', async (t) => {
    const f = await fixture(t, mode)
    await assert.rejects(f.open({ resumeId: uuid }))
    assert.deepEqual(f.events, [])
  })
}

test('a policy denial in ACP text cannot complete a handoff or leak a request ID', async (t) => {
  const f = await fixture(t, 'policy')
  const h = await f.open()
  await h.send('Please check')
  const error = await f.wait('error')
  assert.equal(error.reason, 'copilotPolicy')
  assert.match(error.text, /administrator/)
  assert.ok(!f.events.some((e) => e.type === 'done' || e.type === 'text'))
  assert.doesNotMatch(JSON.stringify(f.events), /sample-only/)
})

test('similar text without a policy notice stays visible and is emitted once', async (t) => {
  const f = await fixture(t, 'ordinary')
  const h = await f.open()
  await h.send('Please check')
  const done = await f.wait('done')
  const parts = f.events.filter((e) => e.type === 'text')
  assert.equal(parts.length, 1)
  assert.equal(done.teamText, parts[0].text)
})

test('observed Copilot chat checks list support and loads the listed session only', async (t) => {
  const resolveObserved = ([row]) => row.sessionId
  const absent = await fixture(t, 'resume')
  await assert.rejects(absent.open({ resolveObserved }), /list unavailable/)
  const f = await fixture(t, 'observed')
  await f.open({ resolveObserved })
  assert.equal((await f.wait('ready')).hostId, uuid)
  assert.equal((await f.wait('history')).messages[0].text, 'Earlier')
})
