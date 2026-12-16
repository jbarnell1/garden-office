import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { terminalReturns, returnTarget } from '../observer/return.mjs'
import { digest, isOpaque } from '../observer/events.mjs'
import { hookConfig, readEvents, recordHook } from '../observer/index.mjs'
import { startServer } from '../server.mjs'
import { briefingMarkup } from '../public/briefing.js'
import { journal, journalMarkup } from '../public/journal.js'
import { returnStory } from '../public/return-story.js'
import { buildOffice } from '../public/work.js'
import { roster } from '../public/roster.js'

const env = { GARDEN_RETURN: 'tmux:42424', TMUX: '/private/socket,101,0', TMUX_PANE: '%42' }
const now = 1740000000000
const parent = {
  id: digest('start'),
  host: 'claude',
  type: 'start',
  session: digest('example'),
  at: now,
  returnTarget: returnTarget(env),
}
const row = '101 %42 42424 @7 1739999999 $3 0 1 0'
const next = (source, type, changes = {}) => ({
  ...source,
  id: digest(source.id, type),
  at: source.at + 1,
  type,
  ...changes,
})

function fixture(events = [parent], desktop = false) {
  const state = { events, output: row + '\n', now: now + 1000, calls: [] }
  const terminals = terminalReturns(() => state.events, {
    desktop,
    clock: () => state.now,
    async call(args, fresh) {
      state.calls.push(args)
      if (args[0] === 'list-panes' || args[0] === 'List') {
        if (fresh) state.onClick?.()
        if (state.failList) throw Error('unavailable')
        return state.output
      }
      if (state.failFocus) throw Error('unavailable')
      return 'selected\n'
    },
  })
  return Object.assign(state, terminals)
}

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

test('the rendered grant identifies only the original launch and native pane', async () => {
  const f = fixture()
  const links = await f.list()
  const grant = links.grants[parent.session]
  assert.deepEqual(links.sessions, [parent.session])
  assert.ok(isOpaque(grant))
  assert.ok(!JSON.stringify(links).includes(parent.returnTarget))
  assert.doesNotMatch(JSON.stringify(links), /%42|42424|@7|1739999999/)
  assert.equal(await f.select(parent.session, grant), true)
  assert.deepEqual(f.calls[0], [
    'list-panes',
    '-a',
    '-F',
    '#{pid} #{pane_id} #{pane_pid} #{window_id} #{start_time} #{session_id} #{pane_dead} #{session_attached} #{window_linked}',
  ])
  assert.deepEqual(f.calls[1], f.calls[0])
  assert.deepEqual(f.calls[2], ['select-pane', '-Z', '-t', '$3:@7.%42', ';', 'select-window', '-t', '$3:@7'])
  assert.equal(f.calls.length, 3)
  f.events.push(next(parent, 'working'))
  assert.deepEqual(await f.list(), links)
  const secondViewer = fixture()
  assert.equal(await secondViewer.select(parent.session, grant), false)
  assert.equal(await f.select('%42', grant), false)
  assert.equal(await f.select(parent.session, parent.returnTarget), false)
  assert.equal(await f.select(digest('unknown'), grant), false)
  f.events.push(next(f.events.at(-1), 'start'))
  assert.equal(await f.select(parent.session, grant), false)
  assert.notDeepEqual(await f.list(), links)
  assert.equal(f.calls.filter(([cmd]) => cmd === 'select-pane').length, 1)
})

test('detached, shared, moved, linked, restarted, duplicate and partial targets fail closed', async () => {
  for (const output of [
    '',
    row.replace('101', '102'),
    row.replace('%42', '%25'),
    row.replace('42424', '42425'),
    row.replace('1739999999', '1740000001'),
    row.replace('1739999999', '1739999998'),
    row.replace('@7', '@10'),
    row.replace('$3', '$4'),
    row.replace('@7', '@7;new-window'),
    row + '\n' + row,
    row + '\n101 %42',
    ...['1 1 0', '0 0 0', '0 2 0', '0 1 1'].map((flags) => row.slice(0, -5) + flags),
  ]) {
    const f = fixture()
    const grant = (await f.list()).grants[parent.session]
    f.output = output
    assert.equal(await f.select(parent.session, grant), false)
    assert.deepEqual(
      f.calls.map(([cmd]) => cmd),
      ['list-panes', 'list-panes'],
    )
  }
  const f = fixture()
  const grant = (await f.list()).grants[parent.session]
  f.failList = true
  assert.deepEqual((await f.list()).sessions, [])
  assert.equal(await f.select(parent.session, grant), false)
  f.failList = false
  f.failFocus = true
  assert.equal(await f.select(parent.session, grant), false)
})

test('helper jobs cannot bind, displace, revive or close a parent shortcut', async () => {
  const helper = next(parent, 'start', { agent: digest('helper'), parent: parent.session })
  const finish = next(helper, 'end')
  const close = next(parent, 'end')
  const f = fixture([helper, finish])
  assert.deepEqual((await f.list()).sessions, [])
  f.events = [parent, close, finish]
  assert.deepEqual((await f.list()).sessions, [])
  assert.equal(f.calls.length, 0)
  f.events = [parent, helper, finish]
  assert.deepEqual((await f.list()).sessions, [parent.session])
})

test('simultaneous owners in different checkouts stay unavailable until an unambiguous handoff', async () => {
  const second = next(parent, 'start', {
    session: digest('linked'),
    worktree: digest('worktree'),
    host: 'codex',
  })
  const close = next(parent, 'end', { at: second.at + 1 })
  const late = next(close, 'working')
  const f = fixture([parent, second])
  assert.deepEqual((await f.list()).sessions, [])
  f.events.push(close, late, next(late, 'idle'))
  assert.deepEqual((await f.list()).sessions, [second.session])
  f.events = [parent, second, next(second, 'end')]
  assert.deepEqual((await f.list()).sessions, [])
  f.events = [parent, close, late, next(late, 'idle')]
  assert.deepEqual((await f.list()).sessions, [])
  f.events.push(next(f.events.at(-1), 'start'))
  assert.deepEqual((await f.list()).sessions, [parent.session])
})

test('a changed checkout, revoked or malformed latest evidence cannot navigate, even during a lookup', async () => {
  for (const update of [
    next(parent, 'end'),
    next(parent, 'waiting', { branchChanged: true }),
    next(parent, 'read', { returnTarget: undefined }),
    next(parent, 'working', { returnTarget: digest('another') }),
    next(parent, 'working', { worktree: digest('moved') }),
    next(parent, 'working', { windowReturn: '1' }),
    next(parent, 'working', { at: now + 90000 }),
    next(parent, 'working', { at: now - 1000 }),
    next(parent, 'working', { id: undefined }),
    next(parent, 'working', { type: undefined }),
  ]) {
    const f = fixture()
    const grant = (await f.list()).grants[parent.session]
    f.onClick = () => f.events.push(update)
    assert.equal(await f.select(parent.session, grant), false)
    assert.equal(await f.select(parent.session, grant), false)
    assert.ok(f.calls.every(([cmd]) => cmd === 'list-panes'))
  }
})

test('history and a waiting child can only send the rendered grant for its lead', async () => {
  const grant = (await fixture().list()).grants[parent.session]
  const returnable = new Map([[parent.session, grant]])
  const events = [
    parent,
    next(parent, 'waiting', { agent: digest('helper'), parent: parent.session, request: 'permission' }),
  ]
  const at = now + 50
  const sessions = roster(events, {}, at)
  const office = buildOffice('test', {}, sessions, at)
  const input = { events, sessions, office, now: at, notes: [], reviewed: { ids: [] } }
  const options = { office, now: at, reviewed: input.reviewed, returnable, icon: () => '' }
  for (const render of [
    (settings) => journalMarkup(journal(input), 'all', settings),
    (settings) => briefingMarkup(returnStory(input), settings),
  ]) {
    const html = render(options)
    assert.equal(html.match(/data-return="([^"]+)"/)?.[1], grant)
    assert.ok(!html.includes(parent.returnTarget))
    assert.doesNotMatch(render({ ...options, offline: true }), /data-return/)
    assert.doesNotMatch(render({ ...options, returnable: new Map() }), /data-return/)
  }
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
  const grant = digest('invalid')
  assert.deepEqual(await (await post({ session, grant })).json(), { selected: false })
  assert.equal((await post({ session })).status, 400)
  assert.equal((await post({ session, grant: '%42' })).status, 400)
  assert.equal((await post({ session, grant, pane: '%42' })).status, 400)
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

test('Windows rechecks process, start time, exact handle, unique owner and freshness on click', async () => {
  const key = '135:132456789012345600:345'
  const token = returnTarget({ GARDEN_RETURN: 'window:' + key })
  assert.ok(isOpaque(token))
  assert.equal(returnTarget({ GARDEN_RETURN: 'window:' + key + ';echo' }), undefined)
  const event = { ...parent, windowReturn: true, returnTarget: token }
  const f = fixture([event], true)
  f.output = key + '\r\n'
  const links = await f.list()
  const grant = links.grants[parent.session]
  assert.ok(isOpaque(grant))
  assert.ok(!JSON.stringify(links).includes(key))
  assert.equal(await f.select(parent.session, grant), true)
  assert.deepEqual(f.calls, [['List'], ['List'], ['Select', key]])
  f.now = now + 300001
  assert.equal(await f.select(parent.session, grant), false)
  assert.deepEqual((await f.list()).sessions, [])
  f.events.push(next(event, 'read', { at: f.now }))
  const renewed = await f.list()
  assert.deepEqual(renewed.sessions, [parent.session])
  assert.notEqual(renewed.grants[parent.session], grant)
  assert.equal(await f.select(parent.session, grant), false)
  for (const changed of [
    key.replace('135:', '111:'),
    key.replace('132456', '132457'),
    key.replace(':345', ':346'),
    key + '\n' + key,
  ]) {
    f.output = changed
    assert.equal(await f.select(parent.session, renewed.grants[parent.session]), false)
  }
  f.output = key
  const fresh = f.events.at(-1)
  const replacement = next(fresh, 'start', { session: digest('new') })
  f.now += 10
  f.events.push(replacement)
  assert.deepEqual((await f.list()).sessions, [])
  const close = next(fresh, 'end', { at: replacement.at + 1 })
  f.events.push(close, next(close, 'idle'))
  const newLinks = await f.list()
  assert.deepEqual(newLinks.sessions, [replacement.session])
  assert.equal(await f.select(replacement.session, grant), false)
  assert.equal(await f.select(parent.session, grant), false)
  assert.equal(f.calls.filter(([cmd]) => cmd === 'Select').length, 1)
  f.events.push(next(replacement, 'end'))
  assert.deepEqual((await f.list()).sessions, [])
  assert.deepEqual((await fixture([parent], true).list()).sessions, [])
})

test('Windows refuses a process that started after a claimed signal', async () => {
  const key = '135:133999999999999999:345'
  const f = fixture(
    [{ ...parent, windowReturn: true, returnTarget: returnTarget({ GARDEN_RETURN: 'window:' + key }) }],
    true,
  )
  f.output = key
  assert.deepEqual((await f.list()).sessions, [])
})
