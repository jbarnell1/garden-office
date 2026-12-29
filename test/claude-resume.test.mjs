import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { conversations } from '../lib/conversations.mjs'
import { projectKey } from '../observer/project.mjs'
import { digest, sessionKey } from '../observer/events.mjs'
import { chatModes } from '../public/contracts-chat-options.js'

const desk = { tree: null, name: 'Finch', seat: 1 }
const choices = { model: 'fable', mode: 'plan', trusted: true }

// Use real project stamps and card storage. The discoverer and both sides of
// the provider transport are local fixtures, even for the second office.
async function fixture(t) {
  const home = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-resume-'))
  const cwd = join(root, 'project')
  await mkdir(cwd)
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const project = digest(cwd)
  const row = {
    hostId: randomUUID(),
    at: Date.now(),
    title: 'Private title',
    readOnly: false,
    stamp: digest('one'),
  }
  const offices = [],
    hosts = [],
    queries = []
  const adapters = {
    stamp: 'first',
    async discover(path, { hostId }) {
      queries.push({ path, hostId })
      return path === cwd && (!hostId || row.hostId === hostId) ? [{ ...row }] : []
    },
    async find(provider) {
      return { file: provider, stamp: adapters.stamp }
    },
    async open(provider, options) {
      const { emit, resumeId, model } = options
      const host = {
        ...options,
        provider,
        messages: [],
        async send(text) {
          host.messages.push(text)
        },
        async close() {
          await host.beforeClose?.()
          host.closed = true
        },
      }
      hosts.push(host)
      emit({
        type: 'ready',
        hostId: adapters.override ?? resumeId ?? randomUUID(),
        model: model || 'sonnet',
        models: ['sonnet', 'fable', '--bad', 'sonnet'],
      })
      if (resumeId) emit({ type: 'history', messages: [{ type: 'text', text: 'Earlier reply' }] })
      return host
    },
  }
  function visit() {
    const sources = async () => [{ path: cwd, row: { id: project, current: true } }]
    const app = conversations({ sources }, project, { ...adapters, find: (...args) => adapters.find(...args) })
    offices.push(app)
    const request = (action, fields, signal) => app.request({ action, ...fields }, signal)
    const preview = (resume, fields) =>
      request('preview', {
        ...desk,
        provider: 'claude',
        remember: true,
        ...(resume && { resume }),
        ...fields,
      })
    const open = ({ confirm }, fields) =>
      request('open', { confirm, trusted: true, released: true, ...fields })
    return { request, preview, open }
  }
  const { request, preview, open } = visit()
  const history = async () => (await request('claudeHistory', { tree: null })).rows
  const save = (id, fields) => request('rememberClaude', { ...desk, id, ...fields })
  const link = async () => {
    const saved = await save((await history())[0].id)
    assert.equal(saved.status, 'ok')
    return saved.id
  }
  const status = async (id) => (await request('status', { id })).view
  const start = async () => {
    const result = await open(await preview(await link()))
    assert.equal(result.status, 'ok')
    return status(result.id)
  }
  t.after(async () => {
    await Promise.all(offices.map((app) => app.close()))
    if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = home
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  return {
    cwd,
    row,
    visit,
    adapters,
    hosts,
    queries,
    request,
    preview,
    open,
    history,
    save,
    link,
    status,
    start,
  }
}

test('only the current history row can be linked, once, without exposing a native identity', async (t) => {
  const { cwd, history, save, link, request, preview, row, hosts } = await fixture(t)
  row.readOnly = true
  const [entry] = await history()
  assert.deepEqual(entry, { id: entry.id, at: row.at, title: row.title, readOnly: true })
  for (const secret of [cwd, row.hostId, row.stamp]) assert.ok(!JSON.stringify(entry).includes(secret))
  await assert.rejects(save(row.hostId), RangeError)
  await assert.rejects(save(entry.id, { hostId: row.hostId }), RangeError)
  assert.equal((await save(digest('unlisted'))).status, 'changed')
  row.stamp = digest('replacement')
  assert.equal((await save(entry.id)).status, 'changed')
  const [current] = await history()
  const resume = await link()
  assert.equal((await save(current.id, { name: 'Renamed' })).status, 'changed')
  assert.deepEqual(await history(), [])
  const { recent } = await request('catalog')
  assert.equal(recent.length, 1)
  assert.equal(recent[0].id, resume)
  assert.equal(recent[0].name, desk.name)
  assert.equal(recent[0].imported, true)
  for (const secret of [row.hostId, row.title]) assert.ok(!JSON.stringify(recent).includes(secret))
  assert.equal((await preview(resume)).status, 'externalBusy')
  assert.equal(hosts.length, 0)
})

test('import requires one-shot trust and release, then rechecks the exact session at launch', async (t) => {
  const { cwd, link, preview, open, queries, row, hosts } = await fixture(t)
  const resume = await link()
  const plan = await preview(resume)
  assert.equal(plan.status, 'preview')
  assert.equal(plan.imported, true)
  assert.equal(plan.folder, cwd)
  assert.ok(!JSON.stringify(plan).includes(row.hostId))
  assert.equal((await open(plan, { trusted: false })).status, 'expired')
  const next = await preview(resume)
  assert.equal((await open(next, { released: false })).status, 'externalBusy')
  assert.equal((await open(next)).status, 'expired')
  const stale = await preview(resume)
  row.stamp = digest('changed')
  assert.equal((await open(stale)).status, 'changed')
  const contested = await preview(resume)
  row.readOnly = true
  assert.equal((await open(contested)).status, 'externalBusy')
  assert.deepEqual(queries.at(-1), { path: cwd, hostId: row.hostId })
  row.readOnly = false
  const missing = await preview(resume)
  row.hostId = randomUUID()
  assert.equal((await open(missing)).status, 'changed')
  assert.equal(hosts.length, 0)
})

// Hold the native process open until the test has attempted a competing action.
async function duringClose(host, action, compete) {
  let entered, release
  const started = new Promise((resolve) => {
    entered = resolve
  })
  const held = new Promise((resolve) => {
    release = resolve
  })
  host.beforeClose = () => {
    entered()
    return held
  }
  const work = action()
  try {
    await Promise.race([
      started,
      work.then((result) => assert.fail('Expected a native close, got ' + result.status)),
    ])
    await compete()
  } finally {
    release()
  }
  assert.equal((await work).status, 'ok')
}

test('two office visits cannot own the same Claude writer, including while it is closing', async (t) => {
  const { link, preview, open, visit, request, hosts, row, cwd } = await fixture(t)
  const resume = await link()
  const other = visit()
  const earlier = await other.preview(resume)
  const chat = await open(await preview(resume))
  assert.equal(chat.status, 'ok')
  const [host] = hosts
  assert.equal(host.provider, 'claude')
  assert.equal(host.cwd, cwd)
  assert.equal(host.resumeId, row.hostId)
  assert.equal(host.signal.aborted, false)
  assert.deepEqual(host.messages, [])
  assert.equal((await other.open(earlier)).status, 'externalBusy')
  await duringClose(
    host,
    () => request('close', { id: chat.id }),
    async () => {
      assert.equal(host.signal.aborted, true)
      assert.equal((await other.preview(resume)).status, 'externalBusy')
      assert.equal(hosts.length, 1)
    },
  )
  assert.equal(host.closed, true)
  assert.equal((await other.open(await other.preview(resume))).status, 'ok')
  assert.equal(hosts[1].resumeId, row.hostId)
})

test('a provider answering with a different session cannot become the imported desk', async (t) => {
  const { adapters, link, preview, open, hosts, request } = await fixture(t)
  adapters.override = randomUUID()
  assert.equal((await open(await preview(await link()))).status, 'unavailable')
  assert.equal(hosts[0].signal.aborted, true)
  assert.deepEqual(hosts[0].messages, [])
  assert.equal((await request('catalog')).recent[0].open, undefined)
})

test('a settings switch retires the old sender and preserves the desk without replaying history or prompts', async (t) => {
  const { start, hosts, status, request, row } = await fixture(t)
  const { id, turn, character, configurable, models } = await start()
  assert.equal(configurable, true)
  assert.deepEqual(models, ['sonnet', 'fable'])
  const [old] = hosts
  const send = (turn) => request('send', { id, turn, text: 'New message' })
  await duringClose(
    old,
    () => request('configure', { ...choices, id, turn }),
    async () => {
      const pending = await status(id)
      assert.equal(pending.state, 'starting')
      assert.equal((await send(turn)).status, 'changed')
      assert.equal((await send(pending.turn)).status, 'changed')
      assert.equal(hosts.length, 1)
    },
  )
  old.emit({ type: 'exit' })
  old.emit({ type: 'text', text: 'Stale reply' })
  const current = await status(id)
  assert.equal(current.state, 'idle')
  assert.equal(current.character, character)
  assert.equal(current.selectedModel, 'fable')
  assert.equal(current.mode, 'plan')
  assert.notEqual(current.turn, turn)
  assert.deepEqual(
    current.messages.filter((m) => m.type !== 'note'),
    [{ type: 'text', text: 'Earlier reply' }],
  )
  assert.equal(hosts[1].resumeId, row.hostId)
  assert.equal(hosts[1].mode, 'plan')
  assert.equal(hosts[1].model, 'fable')
  const [saved] = (await request('catalog')).recent
  assert.equal(saved.model, 'fable')
  assert.equal(saved.mode, 'plan')
  assert.equal((await send(turn)).status, 'changed')
  assert.equal((await request('configure', { ...choices, id, turn: current.turn })).status, 'ok')
  assert.deepEqual(
    hosts.map((host) => host.messages),
    [[], []],
  )
  assert.equal((await send(current.turn)).status, 'ok')
  assert.deepEqual(hosts[1].messages, ['New message'])
})

test('provider mode menus and settings reject foreign choices, stale turns, missing applications and unfinished work', async (t) => {
  const { request, preview, start, hosts, status, adapters } = await fixture(t)
  const menus = { claude: ['', 'manual', 'plan', 'settings'], codex: ['', 'read-only'], copilot: [''] }
  for (const [provider, modes] of Object.entries(menus)) {
    assert.deepEqual(
      chatModes(provider).map((m) => m.value),
      modes,
    )
    for (const mode of ['', 'plan', 'read-only', 'acceptEdits', 'bypassPermissions']) {
      const attempt = preview(undefined, { provider, mode })
      if (modes.includes(mode)) assert.equal((await attempt).status, 'preview')
      else await assert.rejects(attempt, RangeError)
    }
  }
  const { id, turn } = await start()
  const configure = (fields) => request('configure', { id, turn, ...choices, ...fields })
  for (const invalid of [
    { model: '--help' },
    { model: 'gpt-5' },
    { mode: 'read-only' },
    { mode: null },
    { trusted: false },
    { provider: 'claude' },
  ])
    await assert.rejects(configure(invalid), RangeError)
  assert.equal((await configure({ turn: digest('stale') })).status, 'busy')
  const { find } = adapters
  adapters.find = async () => undefined
  assert.equal((await configure()).status, 'missing')
  adapters.find = find
  assert.equal(
    (await request('attach', { id, name: 'notes.txt', data: Buffer.from('sample').toString('base64') }))
      .status,
    'ok',
  )
  assert.equal((await configure()).status, 'busy')
  await request('discard', { id })
  assert.equal((await request('send', { id, turn, text: 'Example' })).status, 'ok')
  assert.equal((await configure({ turn: (await status(id)).turn })).status, 'busy')
  hosts[0].emit({ type: 'question', title: 'Continue?', key: 'question' })
  assert.equal((await configure({ turn: (await status(id)).turn })).status, 'busy')
  assert.equal(hosts.length, 1)
  assert.deepEqual(hosts[0].messages, ['Example'])
  assert.equal(hosts[0].signal.aborted, false)
})

test('if the external session becomes busy during a switch, do not reconnect or retry', async (t) => {
  const { request, start, row, hosts } = await fixture(t)
  const { id, turn } = await start()
  hosts[0].beforeClose = () => {
    row.readOnly = true
  }
  assert.equal((await request('configure', { id, turn, ...choices })).status, 'resumeFailed')
  assert.equal(hosts.length, 1)
  assert.equal(hosts[0].closed, true)
  assert.equal((await request('send', { id, turn, text: 'Stale' })).status, 'changed')
  assert.deepEqual(hosts[0].messages, [])
})

test('an unconfirmed native close never hands the writer to a second office', async (t) => {
  const { request, start, visit, hosts } = await fixture(t)
  const { id, turn, character } = await start()
  hosts[0].beforeClose = () => {
    throw Error('Native process still running')
  }
  assert.equal((await request('configure', { id, turn, ...choices })).status, 'resumeFailed')
  assert.equal((await visit().preview(character)).status, 'externalBusy')
  assert.equal(hosts.length, 1)
})

test('a new Codex desk can switch before its first message or after a reply, and never resends the turn', async (t) => {
  const { request, preview, open, hosts, status } = await fixture(t)
  const { id } = await open(await preview(undefined, { provider: 'codex' }))
  const initial = await status(id)
  const settings = { id, model: 'gpt-5.4', mode: 'read-only', trusted: true }
  assert.equal((await request('configure', { ...settings, mode: '', turn: initial.turn })).status, 'ok')
  // Nothing had been said, so this is a new thread and not a resumed one.
  assert.equal(hosts[1].resumeId, undefined)
  assert.equal(hosts[0].closed, true)
  const { turn } = await status(id)
  assert.equal((await request('send', { id, turn, text: 'One message' })).status, 'ok')
  assert.equal((await request('configure', { ...settings, turn: (await status(id)).turn })).status, 'busy')
  hosts[1].emit({ type: 'text', text: 'One reply' })
  hosts[1].emit({ type: 'done' })
  const finished = await status(id)
  assert.equal((await request('configure', { ...settings, turn: finished.turn })).status, 'ok')
  assert.deepEqual(
    hosts.map((host) => host.messages),
    [[], ['One message'], []],
  )
  assert.equal(hosts[2].mode, 'read-only')
  const after = await status(id)
  assert.equal(after.character, finished.character)
  assert.deepEqual(
    after.messages.filter((m) => m.type !== 'note'),
    [
      { type: 'user', text: 'One message' },
      { type: 'text', text: 'One reply' },
    ],
  )
})

test('continue at the observed desk verifies release and current identity without a saved link', async (t) => {
  const { request, cwd, row, hosts, queries, open, status } = await fixture(t)
  const provider = 'claude'
  const session = sessionKey(await projectKey(cwd), provider, row.hostId)
  const data = { ...desk, provider, session }
  const preview = () => request('observed', data)
  await assert.rejects(request('observed', { ...data, session: row.hostId }), RangeError)
  await assert.rejects(request('observed', { ...data, target: session }), RangeError)
  assert.equal((await open(await preview(), { released: false })).status, 'externalBusy')
  assert.equal(queries.length, 0)
  row.readOnly = true
  assert.equal((await open(await preview())).status, 'externalBusy')
  row.readOnly = false
  assert.equal(
    (await open(await request('observed', { ...data, session: digest('other') }))).status,
    'resumeFailed',
  )
  assert.equal(hosts.length, 0)
  const result = await open(await preview())
  assert.equal(result.status, 'ok')
  assert.equal(hosts[0].resumeId, row.hostId)
  assert.deepEqual(hosts[0].messages, [])
  const chat = await status(result.id)
  assert.equal(chat.session, session)
  assert.equal(chat.messages[0].text, 'Earlier reply')
  assert.equal(JSON.stringify(chat).includes(row.hostId), false)
  assert.deepEqual((await request('catalog')).recent, [])
  assert.equal((await request('send', { id: result.id, turn: chat.turn, text: 'Hello again' })).status, 'ok')
  assert.deepEqual(hosts[0].messages, ['Hello again'])
})

for (const provider of ['codex', 'copilot'])
  test(provider + ' verifies the exact observed provider listing and pins the same desk', async (t) => {
    const { visit, cwd, row, adapters } = await fixture(t)
    adapters.open = resolve
    const { request, open } = visit()
    const sessionId = row.hostId
    const id = randomUUID()
    const session = sessionKey(await projectKey(cwd), provider, sessionId)
    const data = {
      ...desk,
      provider,
      session,
      ...(provider === 'codex' && { target: digest('chat', session, id) }),
    }
    const preview = () => request('observed', data)
    const record = {
      id,
      sessionId,
      cwd,
      source: 'cli',
      updatedAt: Math.floor(Date.now() / 1000),
      ephemeral: false,
    }
    let rows
    async function resolve(_, options) {
      const hostId = await options.resolveObserved(rows)
      options.emit({ type: 'ready', hostId })
      return { close() {} }
    }
    for (rows of [
      [],
      [{ ...record, cwd: join(cwd, 'another') }],
      [record, { ...record, id: randomUUID() }],
    ]) {
      assert.equal((await open(await preview())).status, 'resumeFailed')
    }
    rows = [record]
    const result = await open(await preview())
    assert.equal(result.status, 'ok')
    assert.equal((await request('status', { id: result.id })).view.session, session)
    assert.equal((await open(await request('observed', { ...data, seat: 2 }))).status, 'resumeFailed')
  })
