import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { returnSessions, returnTarget, selectSession } from '../observer/return.mjs'
import { digest, isOpaque } from '../observer/events.mjs'
import { hookConfig, readEvents, recordHook } from '../observer/index.mjs'
import { startServer } from '../server.mjs'

const env = { GARDEN_RETURN: 'tmux:42424', TMUX: '/private/socket,101,0', TMUX_PANE: '%42' }
const parent = { session: digest('example'), at: 1740000000000, returnTarget: returnTarget(env) }
const row = '101 %42 42424 @7 1739999999 0 1 0'

test('only an opted-in launch with numeric tmux fields can create an opaque binding', () => {
  assert.ok(isOpaque(parent.returnTarget))
  for (const bad of [
    { GARDEN_RETURN: undefined },
    { GARDEN_RETURN: 'tmux' },
    { GARDEN_RETURN: 'tmux:0' },
    { TMUX: '' },
    { TMUX: 'bad,1x,4' },
    { TMUX_PANE: '%1;new-window' },
    { TMUX_PANE: '%2\n' },
  ])
    assert.equal(returnTarget({ ...env, ...bad }), undefined)
})

test('an explicit selection resolves a live pane again and sends only a window and pane selector', async () => {
  const calls = []
  const native = async (args) => {
    calls.push(args)
    return row + '\n'
  }
  assert.deepEqual(await returnSessions([parent], native), [parent.session])
  assert.equal(calls.length, 1)
  assert.equal(await selectSession([parent], parent.session, native), true)
  assert.deepEqual(calls[0], [
    'list-panes',
    '-a',
    '-F',
    '#{pid} #{pane_id} #{pane_pid} #{window_id} #{start_time} #{pane_dead} #{session_attached} #{window_linked}',
  ])
  assert.deepEqual(calls[1], calls[0])
  assert.deepEqual(calls[2], ['select-pane', '-Z', '-t', '%42', ';', 'select-window', '-t', '@7'])
  assert.equal(calls.length, 3)
})

test('expired, detached, shared, linked, restarted and malformed targets fail closed', async () => {
  for (const output of [
    '',
    row.replace('101', '102'),
    row.replace('%42', '%25'),
    row.replace('42424', '42425'),
    row.replace('1739999999', '1740000001'),
    row.replace('@7', '@7;new-window'),
    ...['1 1 0', '0 0 0', '0 2 0', '0 1 1'].map((flags) => row.slice(0, -5) + flags),
  ]) {
    const calls = []
    assert.equal(
      await selectSession([parent], parent.session, async (args) => {
        calls.push(args[0])
        return output
      }),
      false,
    )
    assert.deepEqual(calls, ['list-panes'])
  }
  const unavailable = async () => {
    throw new Error('unavailable')
  }
  assert.deepEqual(await returnSessions([parent], unavailable), [])
  assert.equal(await selectSession([parent], parent.session, unavailable), false)
  assert.equal(
    await selectSession([parent], parent.session, (args) => (args[0] === 'list-panes' ? row : unavailable())),
    false,
  )
})

test('unknown sessions, subagents and replaced owners never issue a native request', async () => {
  let calls = 0
  const native = async () => {
    calls++
    return row
  }
  const other = { ...parent, session: digest('other') }
  assert.equal(await selectSession([other], parent.session, native), false)
  assert.equal(await selectSession([parent], '%42', native), false)
  assert.equal(await selectSession([parent, other], parent.session, native), false)
  assert.deepEqual(await returnSessions([{ ...parent, agent: digest('child') }], native), [])
  assert.deepEqual(await returnSessions([parent, { ...parent, returnTarget: undefined }], native), [])
  assert.equal(calls, 0)
  assert.deepEqual(await returnSessions([parent, other], native), [other.session])
})

test('return route keeps the binding private and requires a bounded, intentional same-origin POST', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'garden-return-'))
  const vars = { ...env, GARDEN_OFFICE_HOME: temp }
  const previous = { ...process.env }
  Object.assign(process.env, vars)
  t.after(async () => {
    for (const key in vars) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
    await rm(temp, { recursive: true, force: true })
  })
  const app = await startServer({ projectPath: temp })
  t.after(() => app.close())
  const origin = new URL(app.url).origin
  const url = app.url + 'api/return'
  const headers = { origin, 'x-garden': 'return', 'content-type': 'application/json' }
  const post = (payload, custom = headers) =>
    fetch(url, { method: 'POST', headers: custom, body: JSON.stringify(payload) })
  const session = parent.session
  assert.deepEqual(await (await fetch(url)).json(), { sessions: [] })
  assert.deepEqual(await (await post({ session })).json(), { selected: false })
  assert.equal((await post({ session }, { origin })).status, 403)
  assert.equal((await post({ session }, { 'x-garden': 'return' })).status, 403)
  assert.equal((await post({ session }, { ...headers, origin: 'https://foreign.invalid' })).status, 403)
  assert.equal((await post({ session, pane: '%42' })).status, 400)
  assert.equal((await post({ session: '%42' })).status, 400)
  assert.equal((await post({ session: 'x'.repeat(130) })).status, 413)
  const project = (await hookConfig(temp, 'claude')).hooks.SessionStart[0].hooks[0].args.at(-1)
  const input = {
    cwd: temp,
    hook_event_name: 'SessionStart',
    session_id: 'private-session',
    prompt: 'private-prompt',
  }
  await recordHook(project, 'claude', input)
  await recordHook(project, 'claude', {
    ...input,
    hook_event_name: 'SubagentStart',
    agent_id: 'private-child',
  })
  const events = await readEvents(temp, { targets: true })
  assert.equal(events.find((e) => !e.agent).returnTarget, parent.returnTarget)
  assert.equal(events.find((e) => e.agent).returnTarget, undefined)
  const dir = join(temp, 'events', project)
  for (const file of await readdir(dir)) {
    assert.doesNotMatch(await readFile(join(dir, file), 'utf8'), /private|%42|tmux:/)
  }
  const visible = await (await fetch(app.url + 'api/events')).text()
  assert.equal(visible.includes(parent.returnTarget), false)
  assert.equal(visible.includes('returnTarget'), false)
})

test('Windows bindings match only the dedicated process, start time and window, and reject expired targets', async () => {
  const key = '135:132456789012345600:345'
  const token = returnTarget({ GARDEN_RETURN: 'window:' + key })
  assert.ok(isOpaque(token))
  assert.equal(returnTarget({ GARDEN_RETURN: 'window:' + key + ';echo' }), undefined)
  const event = { ...parent, windowReturn: true, returnTarget: token }
  const calls = []
  const call = async (args) => {
    calls.push(args)
    return args[0] === 'List' ? key + '\r\n' : 'selected\n'
  }
  assert.deepEqual(await returnSessions([event], call, true), [event.session])
  assert.equal(await selectSession([event], event.session, call, true), true)
  assert.deepEqual(calls, [['List'], ['List'], ['Select', key]])
  assert.deepEqual(await returnSessions([event, { ...event, type: 'end' }], call, true), [])
  assert.deepEqual(await returnSessions([event], async () => key.replace('135:', '111:'), true), [])
  assert.equal(
    await selectSession([event], event.session, async (args) => (args[0] === 'List' ? key : ''), true),
    false,
  )
  assert.deepEqual(await returnSessions([parent], call, true), [])
})
