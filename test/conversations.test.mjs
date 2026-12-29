import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, realpath, mkdir, rm, rename, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { startServer } from '../server.mjs'
import { intakeTopic } from '../public/contracts-conversation.js'
import { intakeGuide } from '../public/contracts-intake.js'
import { deskPass } from '../lib/conversation-pass.mjs'
import { conversations } from '../lib/conversations.mjs'
import { chooseSeat, nextName } from '../public/desk-choice.js'
import { transitions } from '../public/work.js'
import { applyPresence } from '../public/desk-chat.js'

async function fixture(t) {
  const home = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'office-conversations-'))
  const dir = (process.env.GARDEN_OFFICE_HOME = join(root, 'state'))
  const path = join(root, 'project'),
    other = join(root, 'linked')
  await mkdir(path)
  await mkdir(other)
  const project = digest(path),
    tree = digest(other)
  const sources = [
    { path, row: { current: true, id: project } },
    { path: other, row: { id: tree } },
  ]
  const hosts = []
  const adapters = {
    stamp: 'first',
    async find(provider) {
      adapters.beforeFind?.()
      return { file: provider, stamp: adapters.stamp }
    },
    async open(provider, { emit, cwd, resumeId }) {
      if (adapters.beforeOpen) await adapters.beforeOpen(provider)
      const id = adapters.override ?? resumeId ?? randomUUID()
      const host = {
        provider,
        emit,
        cwd,
        id,
        messages: [],
        answers: [],
        async close() {
          host.closed = true
        },
        async send(text, images) {
          host.messages.push({ text, images })
          if (adapters.afterSend) await adapters.afterSend(host)
        },
        async interrupt() {
          host.interrupted = true
          emit({ type: 'done' })
        },
        async respond(key, value) {
          host.answers.push({ key, value })
        },
      }
      hosts.push(host)
      emit({ type: 'ready', hostId: id })
      return host
    },
  }
  const connections = {
    sources: async () => {
      if (adapters.unreadable) throw Error('Git is busy')
      return sources
    },
  }
  const create = () => conversations(connections, project, { settleMs: 5, retryMs: [0, 20, 20], ...adapters })
  let app = create()
  const request = (action, body = {}, signal) => app.request({ action, ...body }, signal)
  const preview = (overrides = {}) =>
    request('preview', {
      provider: 'codex',
      seat: 1,
      name: 'Finch',
      remember: false,
      tree: null,
      ...overrides,
    })
  const start = async (overrides) => {
    const plan = await preview(overrides)
    assert.equal(plan.status, 'preview')
    return request('open', { confirm: plan.confirm, trusted: true })
  }
  const status = async (id) => (await request('status', { id })).view
  const send = async (id, text = 'Private sample', attachments) =>
    request('send', { id, text, attachments, turn: (await status(id)).turn })
  t.after(async () => {
    await app.close()
    if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = home
    await rm(root, { recursive: true, force: true })
  })
  return {
    path,
    tree,
    other,
    sources,
    adapters,
    hosts,
    request,
    preview,
    start,
    send,
    status,
    history: join(dir, 'conversations', project + '.json'),
    canDiscuss: (id) => app.canDiscuss(id),
    async restart() {
      await app.close()
      app = create()
    },
    recheck: () => app.recheck(),
    suspend: () => app.suspend(),
    leaving: () => app.leaving(),
    place: join(dir, 'conversations', project + '.place.json'),
  }
}

test('preview binds the executable, physical checkout and one trust decision', async (t) => {
  const { request, preview, start, path, adapters, hosts } = await fixture(t)
  for (const bad of [
    { provider: 'other' },
    { name: '<script>' },
    { tree: '../' },
    { seat: 0 },
    { model: '--flags' },
    { cwd: path },
    { provider: 'claude', model: 'gpt-5' },
  ])
    await assert.rejects(preview(bad), RangeError)
  let { confirm } = await preview()
  assert.equal((await request('open', { confirm, trusted: false })).status, 'expired')
  assert.equal((await request('open', { confirm, trusted: true })).status, 'expired')
  confirm = (await preview()).confirm
  adapters.stamp = 'next'
  assert.equal((await request('open', { confirm, trusted: true })).status, 'changed')
  confirm = (await preview()).confirm
  await rename(path, path + '-old')
  await mkdir(path)
  assert.equal((await request('open', { confirm, trusted: true })).status, 'changed')
  const opens = await Promise.all([start(), start()])
  assert.deepEqual(opens.map((o) => o.status).sort(), ['busy', 'ok'])
  assert.equal(hosts.length, 1)
})

test('planning guidance is explicit, scoped to reception and absent from the human goal', async (t) => {
  const { start, request, status, hosts } = await fixture(t)
  const { id } = await start({ name: 'Maya' })
  const { id: intake } = await start({ name: 'Maya', seat: 2, topic: intakeTopic })
  const plan = async (id, flag) => request('send', { id, turn: (await status(id)).turn, text: 'Plan', intake: flag })
  await assert.rejects(plan(id, true), RangeError)
  await assert.rejects(plan(intake, 'yes'), RangeError)
  assert.equal(hosts[0].messages.length, 0)
  assert.equal(hosts[1].messages.length, 0)
  assert.equal((await plan(intake, true)).status, 'ok')
  assert.equal(hosts[1].messages[0].text, intakeGuide + 'Plan')
  assert.equal((await status(intake)).messages.at(-1).text, 'Plan')
  const goal = 'Check the release'
  const sendRelease = async (id, planning) =>
    request('send', { id, turn: (await status(id)).turn, text: goal, ...(planning ? { intake: true } : {}) })
  assert.equal((await sendRelease(id, false)).status, 'ok')
  assert.equal(hosts[0].messages[0].text, goal)
  hosts[1].emit({ type: 'done' })
  hosts[1].reportServices = async () => ['Grafana']
  assert.equal((await sendRelease(intake, true)).status, 'ok')
  assert.match(hosts[1].messages[1].text, /Session MCP hints: Grafana\./)
  assert.equal((await status(intake)).messages.at(-1).text, goal)
})

test('separate chats in one folder cannot reuse a turn, interrupt or an approval', async (t) => {
  const { start, request, status, send, hosts } = await fixture(t)
  const { id } = await start()
  const { id: other } = await start({ seat: 2, provider: 'claude' })
  assert.notEqual((await status(id)).session, (await status(other)).session)
  const turn = (await status(id)).turn
  const go = () => request('send', { id, turn, text: 'Run once' })
  const pair = await Promise.all([go(), go()])
  assert.equal(pair.filter((r) => r.status === 'ok').length, 1)
  await send(other)
  const approval = {
    type: 'approval',
    key: 7,
    scope: 'turn',
    title: 'Permit?',
    detail: 'notes.md',
    options: ['allow', 'deny'],
  }
  for (const host of hosts) host.emit(approval)
  const [pending] = (await status(id)).prompts
  assert.equal(pending.scope, 'turn')
  assert.equal(
    (await request('respond', { id: other, key: pending.key, decision: 'allow' })).status,
    'changed',
  )
  await assert.rejects(request('respond', { id, key: pending.key, decision: 'always' }), RangeError)
  await request('respond', { id, key: pending.key, decision: 'deny' })
  hosts[0].emit(approval)
  assert.equal((await request('respond', { id, key: pending.key, decision: 'allow' })).status, 'changed')
  assert.deepEqual(hosts[0].answers, [{ key: 7, value: { decision: 'deny' } }])
  assert.deepEqual(hosts[1].answers, [])
  assert.equal((await request('interrupt', { id, turn })).status, 'changed')
  await request('interrupt', { id, turn: (await status(id)).turn })
  assert.equal(hosts[0].interrupted, true)
  assert.equal((await go()).status, 'changed')
  assert.equal(hosts[0].messages.length, 1)
  assert.equal((await status(other)).state, 'waiting')
})

const settled = async (f, id, state = 'idle') => {
  for (let i = 0; i < 400; i++) {
    const view = await f.status(id)
    if (view?.state === state) return view
    await new Promise((ok) => setTimeout(ok, 5))
  }
  assert.fail('The desk never became ' + state)
}

test('a dropped connection comes back at the same desk without repeating anything', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start({ remember: true })
  await f.send(id)
  f.hosts[0].emit({ type: 'text', text: 'Halfway' })
  f.hosts[0].emit({ type: 'approval', key: 1, title: 'Run?', detail: '', options: ['allow', 'deny'] })
  const before = await f.status(id)
  const [asked] = before.prompts
  // The application may have updated itself in the meantime.
  f.adapters.stamp = 'updated'
  f.hosts[0].emit({ type: 'exit', text: 'Gone' })
  const after = await settled(f, id)
  assert.equal(f.hosts.length, 2)
  assert.equal(f.hosts[1].id, f.hosts[0].id)
  assert.equal(f.hosts[0].closed, true)
  assert.deepEqual([after.seat, after.session, after.name], [before.seat, before.session, before.name])
  assert.deepEqual(f.hosts[1].messages, [])
  assert.equal(after.prompts.length, 0)
  assert.ok(after.messages.some((m) => m.text === 'Halfway'))
  assert.match(after.messages.at(-1).text, /may be incomplete/)
  assert.equal((await f.request('respond', { id, key: asked.key, decision: 'allow' })).status, 'changed')
  assert.equal((await f.request('send', { id, turn: before.turn, text: 'Old' })).status, 'changed')
  // A late word from the old process changes nothing.
  f.hosts[0].emit({ type: 'text', text: 'Stale' })
  f.hosts[0].emit({ type: 'exit' })
  assert.equal((await f.status(id)).state, 'idle')
  assert.ok(!JSON.stringify(await f.status(id)).includes('Stale'))
})

test('nobody loses their desk when a connection keeps failing, and writing to them tries again', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start({ remember: true })
  await f.send(id)
  let gone = 0
  f.adapters.beforeOpen = async () => {
    gone++
    throw Error('Not now')
  }
  f.hosts[0].emit({ type: 'text', text: 'Halfway' })
  f.hosts[0].emit({ type: 'exit', text: 'Gone.' })
  for (let i = 0; i < 200 && gone < 3; i++) await new Promise((ok) => setTimeout(ok, 5))
  await new Promise((ok) => setTimeout(ok, 80))
  // Three tries, then it waits for its person instead of looping.
  assert.equal(gone, 3)
  const lost = await f.status(id)
  assert.deepEqual([lost.state, lost.lost, lost.seat], ['error', true, 1])
  assert.ok(lost.messages.some((m) => m.text === 'Halfway'))
  assert.equal(lost.messages.filter((m) => /desk is kept/.test(m.text)).length, 1)
  assert.equal((await f.start({ name: 'Wren' })).status, 'busy', 'the desk is still taken')
  assert.equal((await f.request('send', { id, turn: lost.turn, text: 'Are you there?' })).status, 'lost')
  assert.equal(f.hosts.length, 1)
  f.adapters.beforeOpen = undefined
  const { turn } = await f.status(id)
  assert.equal((await f.request('send', { id, turn, text: 'And now?' })).status, 'ok')
  assert.deepEqual(f.hosts[1].messages.map((m) => m.text), ['And now?'])
  assert.equal(f.hosts[1].id, f.hosts[0].id)
  assert.equal((await f.status(id)).lost, undefined)
})

test('an unconfirmed message, answer or interruption keeps the desk and repeats nothing', async (t) => {
  for (const action of ['send', 'respond', 'interrupt'])
    await t.test(action, async (t) => {
      const f = await fixture(t)
      const { id } = await f.start({ remember: true })
      const fail = async () => {
        throw Error('No word')
      }
      if (action === 'send') {
        f.adapters.afterSend = fail
        assert.equal((await f.send(id)).status, 'unavailable')
        f.adapters.afterSend = undefined
      } else {
        await f.send(id)
        const [host] = f.hosts
        host[action] = fail
        if (action === 'respond') host.emit({ type: 'approval', key: 1, title: 'Run?', detail: '', options: ['allow', 'deny'] })
        const view = await f.status(id)
        const body = action === 'respond' ? { key: view.prompts[0].key, decision: 'allow' } : { turn: view.turn }
        assert.equal((await f.request(action, { id, ...body })).status, 'unavailable')
      }
      const after = await settled(f, id)
      assert.equal(after.seat, 1)
      assert.ok(after.messages.some((m) => /not confirm/.test(m.text)))
      assert.equal(f.hosts.length, 2)
      assert.equal(f.hosts[0].closed, true)
      assert.deepEqual([f.hosts[1].messages, f.hosts[1].answers], [[], []])
    })
})

test('a desk nobody has written to yet gets a fresh thread instead of leaving', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start()
  f.hosts[0].emit({ type: 'exit' })
  assert.equal((await settled(f, id)).seat, 1)
  assert.notEqual(f.hosts[1].id, f.hosts[0].id)
  assert.equal((await f.send(id)).status, 'ok')
})

test('closing keeps unsent text, the open desk and a note about a reply cut short', async (t) => {
  const f = await fixture(t)
  const jot = async (id, text) => f.request('jot', { id, text, turn: (await f.status(id)).turn })
  const finch = await f.start({ remember: true, name: 'Finch' })
  const wren = await f.start({ remember: true, name: 'Wren', seat: 2 })
  assert.deepEqual(await jot(finch.id, 'Before the first message'), { status: 'ok', saved: false })
  assert.deepEqual(f.leaving(), { working: 0, waiting: 0, unsaved: 1 })
  // Opened before its first message, when there is nothing to keep yet.
  await f.request('look', { id: finch.id })
  for (const { id } of [finch, wren]) await f.send(id)
  assert.deepEqual(f.leaving(), { working: 2, waiting: 0, unsaved: 0 })
  f.hosts[0].emit({ type: 'done' })
  f.hosts[1].emit({ type: 'text', text: 'Private reply' })
  assert.deepEqual(await jot(finch.id, 'Sent already'), { status: 'ok', saved: true })
  await f.send(finch.id, 'Sent already')
  f.hosts[0].emit({ type: 'done' })
  const old = (await f.status(finch.id)).turn
  await jot(finch.id, 'Then check the harbor map')
  assert.deepEqual(f.leaving(), { working: 1, waiting: 0, unsaved: 0 })
  // A late jot for a message that has gone out brings nothing back.
  await f.send(finch.id, 'Next')
  f.hosts[0].emit({ type: 'done' })
  assert.equal((await f.request('jot', { id: finch.id, turn: old, text: 'Late' })).status, 'changed')
  await jot(finch.id, 'Then check the harbor map')
  assert.doesNotMatch(JSON.stringify((await f.request('status')).rows), /harbor/)
  await f.restart()
  assert.doesNotMatch(await readFile(f.place, 'utf8'), /Private|Next|Sent already|Finch|Wren/)
  await f.request('comeBack')
  let rows = []
  for (let i = 0; i < 400 && rows.filter((r) => r.state === 'idle').length < 2; i++) {
    await new Promise((ok) => setTimeout(ok, 5))
    rows = (await f.request('status')).rows
  }
  const back = Object.fromEntries(rows.map((r) => [r.name, r]))
  assert.deepEqual([back.Finch.wasOpen, back.Wren.wasOpen], [true, undefined])
  assert.equal((await f.status(back.Finch.id)).typed, 'Then check the harbor map')
  const cut = await f.status(back.Wren.id)
  assert.ok(cut.messages.some((m) => /closed before the last reply finished/.test(m.text)))
  assert.equal(cut.typed, undefined)
  assert.ok(f.hosts.slice(2).every((h) => !h.messages.length), 'nothing is sent by coming back')
  // Ending a conversation forgets its text too.
  await f.request('close', { id: back.Finch.id })
  await f.restart()
  assert.doesNotMatch(await readFile(f.place, 'utf8'), /harbor/)
})

test('only what cannot come back counts as lost, and a damaged place starts empty', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start({ remember: true })
  const other = await f.start({ remember: false, name: 'Wren', seat: 2 })
  assert.deepEqual(f.leaving(), { working: 0, waiting: 0, unsaved: 0 })
  for (const c of [id, other.id]) await f.send(c)
  for (const host of f.hosts) host.emit({ type: 'done' })
  assert.deepEqual(f.leaving(), { working: 0, waiting: 0, unsaved: 1 }, 'this one asked not to be kept')
  await f.request('close', { id: other.id })
  await f.request('attach', { id, name: 'note.txt', data: Buffer.from('hello').toString('base64') })
  assert.deepEqual(f.leaving(), { working: 0, waiting: 0, unsaved: 1 })
  await f.request('discard', { id })
  await f.request('jot', { id, turn: (await f.status(id)).turn, text: 'Kept' })
  await f.restart()
  await writeFile(f.place, '{"drafts":')
  await f.request('comeBack')
  let row
  for (let i = 0; i < 400 && row?.state !== 'idle'; i++) {
    await new Promise((ok) => setTimeout(ok, 5))
    ;[row] = (await f.request('status')).rows
  }
  const view = await f.status(row.id)
  assert.equal(view.typed, undefined)
  assert.equal((await f.request('jot', { id: row.id, turn: view.turn, text: 'Again' })).saved, true)
})

test('a completed reply earns another reconnection, and a closed desk is never reopened', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start()
  for (let i = 0; i < 3; i++) {
    await f.send(id)
    f.hosts[i].emit({ type: 'text', text: 'Done' })
    f.hosts[i].emit({ type: 'done' })
    f.hosts[i].emit({ type: 'exit' })
    const view = await settled(f, id)
    assert.doesNotMatch(view.messages.at(-1).text, /incomplete/)
  }
  let release
  const held = new Promise((ok) => (release = ok))
  f.adapters.beforeOpen = () => held
  await f.send(id)
  f.hosts[3].emit({ type: 'done' })
  f.hosts[3].emit({ type: 'exit' })
  const closing = f.request('close', { id })
  release()
  await closing
  assert.equal((await f.request('status')).rows.length, 0)
  assert.ok(f.hosts.slice(3).every((h) => h.closed))
})

test('open conversations return to their desks after a restart, and ended ones stay away', async (t) => {
  const f = await fixture(t)
  const kept = await f.start({ remember: true, name: 'Finch', topic: 'Refunds' })
  const linked = await f.start({ remember: true, name: 'Wren', seat: 2, tree: f.tree })
  const ended = await f.start({ remember: true, name: 'Lark', seat: 3 })
  const forgotten = await f.start({ remember: false, name: 'Robin', seat: 4 })
  for (const { id } of [kept, linked, ended, forgotten]) await f.send(id)
  for (const host of f.hosts) host.emit({ type: 'done' })
  await f.request('close', { id: ended.id })
  const threads = f.hosts.map((h) => h.id)
  await f.restart()
  assert.equal((await f.request('comeBack')).status, 'ok')
  const seated = async () => {
    let rows = []
    for (let i = 0; i < 600 && !(rows.length === 2 && rows.every((r) => r.state === 'idle')); i++) {
      await new Promise((ok) => setTimeout(ok, 10))
      rows = (await f.request('status')).rows
    }
    return rows
  }
  const rows = await seated()
  assert.deepEqual(rows.map((r) => [r.name, r.seat, r.tree]).sort(), [['Finch', 1, null], ['Wren', 2, f.tree]])
  const again = f.hosts.slice(4)
  assert.deepEqual(new Set(again.map((h) => h.id)), new Set(threads.slice(0, 2)))
  assert.ok(again.every((h) => !h.messages.length))
  // Asking twice opens nobody twice.
  await f.request('comeBack')
  await new Promise((ok) => setTimeout(ok, 30))
  assert.equal(f.hosts.length, 6)
  // Coming back once is enough to be here next time too.
  await f.restart()
  await f.request('comeBack')
  assert.equal((await seated()).length, 2)
})

test('nobody comes back to a replaced folder, a taken desk or a missing application', async (t) => {
  for (const change of ['folder', 'desk', 'application']) {
    await t.test(change, async (t) => {
      const f = await fixture(t)
      const { id } = await f.start({ remember: true })
      await f.send(id)
      f.hosts[0].emit({ type: 'done' })
      await f.request('catalog')
      if (change === 'application') f.adapters.find = async () => undefined
      await f.restart()
      if (change === 'folder') {
        await rename(f.path, f.path + '-old')
        await mkdir(f.path)
      }
      if (change === 'desk') await f.start({ name: 'Wren', provider: 'copilot' })
      const opened = f.hosts.length
      await f.request('comeBack')
      await new Promise((ok) => setTimeout(ok, 120))
      assert.equal(f.hosts.length, opened)
    })
  }
})

test('a folder that cannot be read for a moment sends nobody home', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start()
  f.adapters.unreadable = true
  await f.recheck()
  assert.equal((await f.request('send', { id, turn: (await f.status(id)).turn, text: 'Hi' })).status, 'unavailable')
  f.adapters.unreadable = false
  assert.equal((await f.status(id)).state, 'idle')
  assert.equal((await f.send(id)).status, 'ok')
  await rm(f.path, { recursive: true })
  await f.recheck()
  assert.equal((await f.request('status')).rows[0].state, 'closed')
})

test('questions, streaming, context and recovery are scoped to the open view', async (t) => {
  const { start, request, status, send, hosts, adapters } = await fixture(t)
  const { id } = await start()
  await send(id)
  const { emit } = hosts[0]
  const { revision } = await request('status')
  const changed = request('status', { revision, id })
  emit({ type: 'text', text: 'abc' })
  assert.equal((await changed).view.messages.at(-1).text, 'abc')
  emit({ type: 'text', text: 'def' })
  emit({ type: 'usage', tokens: 10, limit: 100 })
  emit({ type: 'question', key: 'native-key', title: 'Which folder?' })
  const detail = await status(id)
  assert.equal(detail.messages.at(-1).text, 'abcdef')
  assert.deepEqual(detail.usage, { tokens: 10, limit: 100 })
  assert.doesNotMatch(JSON.stringify(await request('status')), /abcdef|Which folder|Private sample/)
  assert.doesNotMatch(JSON.stringify(detail), /native-key/)
  const answer = { id, key: detail.prompts[0].key, answer: 'Folder B' }
  await request('respond', answer)
  assert.equal((await request('respond', answer)).status, 'changed')
  assert.deepEqual(hosts[0].answers, [{ key: 'native-key', value: { answer: 'Folder B' } }])
  emit({ type: 'error', text: 'Disconnected' })
  assert.equal((await status(id)).state, 'error')
  assert.equal(hosts[0].messages.length, 1)
  await send(id, 'Try once more')
  assert.equal(hosts[0].messages.length, 2)
  adapters.beforeOpen = async () => {
    throw Error('The provider is gone')
  }
  emit({ type: 'exit' })
  while ((await status(id)).state === 'starting') await new Promise((ok) => setTimeout(ok, 5))
  assert.ok((await status(id)).messages.length, 'the conversation stays readable')
  assert.equal((await send(id)).status, 'lost')
  assert.equal(hosts.length, 1)
})

test('a saved text copy survives restart for its verified thread only and never sends on restore', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start({ remember: true })
  const privateText = 'Review the mock budget\nwest coast'
  const save = { id, turn: (await f.status(id)).turn, draftKey: null, text: privateText }
  assert.equal((await f.request('saveDraft', save)).status, 'changed')
  await f.send(id)
  f.hosts[0].emit({ type: 'done' })
  await f.request('catalog')
  const { turn, draftKey } = await f.status(id)
  assert.equal(draftKey, null)
  assert.equal((await f.request('saveDraft', save)).status, 'changed')
  assert.equal((await f.request('saveDraft', { ...save, turn, text: '🍃'.repeat(1100) })).status, 'draftSize')
  assert.equal((await f.request('saveDraft', { ...save, turn })).status, 'ok')
  const key = (await f.status(id)).draftKey
  assert.ok(key)
  assert.equal((await f.request('saveDraft', { ...save, turn })).status, 'changed')
  assert.doesNotMatch(JSON.stringify(await f.status(id)), /mock budget/)
  assert.doesNotMatch(await readFile(f.history, 'utf8'), /Private sample/)
  await f.restart()
  const catalog = await f.request('catalog')
  assert.doesNotMatch(JSON.stringify(catalog), /mock budget|draftKey/)
  const [card] = catalog.recent
  assert.equal(card.savedDraft, true)
  const { id: wrong } = await f.start({ seat: 2, tree: f.tree, remember: false })
  const wrongView = await f.status(wrong)
  assert.equal(
    (await f.request('readDraft', { id: wrong, turn: wrongView.turn, draftKey: key })).status,
    'changed',
  )
  const { id: restored } = await f.start({ resume: card.id, remember: true })
  const ref = { id: restored, turn: (await f.status(restored)).turn, draftKey: key }
  assert.equal((await f.request('readDraft', ref)).text, privateText)
  assert.deepEqual(f.hosts.at(-1).messages, [])
  assert.equal((await f.request('saveDraft', { ...ref, text: 'Updated note' })).status, 'ok')
  assert.equal((await f.request('clearDraft', ref)).status, 'changed')
  assert.equal((await f.request('readDraft', ref)).status, 'changed')
  await f.send(restored, 'Different message')
  f.hosts.at(-1).emit({ type: 'done' })
  await f.request('catalog')
  const after = await f.status(restored)
  assert.equal(
    (await f.request('readDraft', { id: restored, turn: after.turn, draftKey: after.draftKey })).text,
    'Updated note',
  )
  await f.send(restored, 'Updated note')
  assert.equal((await f.status(restored)).draftKey, null)
  assert.doesNotMatch(await readFile(f.history, 'utf8'), /Updated note|mock budget/)
})

test('draft changes serialize, explicit deletion keeps the link, and replaced folders fail closed', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start({ remember: true })
  await f.send(id)
  f.hosts[0].emit({ type: 'done' })
  const [card] = (await f.request('catalog')).recent
  const base = { id, turn: (await f.status(id)).turn }
  const write = () => f.request('saveDraft', { ...base, draftKey: null, text: 'Held locally' })
  const [first, concurrent] = await Promise.all([write(), write()])
  assert.equal(first.status, 'ok')
  assert.equal(concurrent.status, 'busy')
  const clear = { ...base, draftKey: (await f.status(id)).draftKey }
  assert.equal((await f.request('clearDraft', clear)).status, 'ok')
  assert.equal((await f.request('catalog')).recent[0].id, card.id)
  assert.doesNotMatch(await readFile(f.history, 'utf8'), /Held locally/)
  await write()
  const draftKey = (await f.status(id)).draftKey
  await rename(f.path, f.path + '-old')
  await mkdir(f.path)
  assert.deepEqual(await f.request('readDraft', { ...base, draftKey }), { status: 'changed' })
  await f.request('forget', { resume: card.id })
  assert.doesNotMatch(await readFile(f.history, 'utf8'), /Held locally/)
  assert.equal((await f.request('catalog')).recent.length, 0)
})

test('incomplete history and newer external copies cannot be overwritten by an old editor', async (t) => {
  const f = await fixture(t)
  const { id } = await f.start({ remember: true })
  await f.send(id)
  f.hosts[0].emit({ type: 'done' })
  await f.request('catalog')
  const turn = (await f.status(id)).turn
  await f.request('saveDraft', { id, turn, draftKey: null, text: 'Private note' })
  const old = { id, turn, draftKey: (await f.status(id)).draftKey }
  const [card] = JSON.parse(await readFile(f.history, 'utf8'))
  const replacement = JSON.stringify([{ ...card, draft: { key: digest('another copy'), text: 'New text' } }])
  await writeFile(f.history, replacement)
  assert.equal((await f.request('readDraft', old)).status, 'changed')
  assert.equal((await f.request('clearDraft', old)).status, 'changed')
  assert.equal((await f.request('saveDraft', { ...old, text: 'Stale edit' })).status, 'changed')
  assert.equal(await readFile(f.history, 'utf8'), replacement)
  for (const corrupt of ['[', JSON.stringify([card, card]), JSON.stringify([{ ...card, draft: null }])]) {
    await writeFile(f.history, corrupt)
    assert.equal((await f.request('catalog')).historyUnavailable, true)
    await assert.rejects(f.request('readDraft', old), RangeError)
    await assert.rejects(f.request('clearDraft', old), RangeError)
    assert.equal(await readFile(f.history, 'utf8'), corrupt)
  }
  // A local cleanup failure must not look like a failed provider send.
  assert.equal((await f.send(id, 'Private note')).status, 'ok')
  assert.equal(f.hosts[0].messages.filter((message) => message.text === 'Private note').length, 1)
})

test('attachments stay in one draft, never in a status snapshot or another chat', async (t) => {
  const { start, request, status, send, hosts } = await fixture(t)
  const { id } = await start()
  const { id: other } = await start({ seat: 2 })
  const attach = (name, data) => request('attach', { id, name, data })
  const data = Buffer.from('private contents').toString('base64')
  for (const args of [
    ['a', data + '-'],
    ['../a', data],
    ['nul', 'AA=='],
    ['a', Buffer.alloc(131073, 32).toString('base64')],
  ])
    await assert.rejects(attach(...args), RangeError)
  const text = (await attach('doc.md', data)).file
  const image = (await attach('pic.png', 'iVBORw0KGgo=')).file
  await assert.rejects(send(other, 'Read', [text.id]), RangeError)
  await assert.rejects(send(id, 'Read', [text.id, text.id]), RangeError)
  await send(id, 'Read', [image.id, text.id])
  assert.match(hosts[0].messages[0].text, /private contents/)
  assert.equal(hosts[0].messages[0].images[0].mimeType, 'image/png')
  assert.doesNotMatch(JSON.stringify(await status(id)), /private contents|iVBOR/)
  hosts[0].emit({ type: 'done' })
  await assert.rejects(send(id, 'Again', [text.id]), RangeError)
  assert.equal(hosts[1].messages.length, 0)
  const files = await Promise.all([1, 2, 3, 4].map((i) => attach('orphan' + i, data)))
  assert.equal((await status(id)).staged, 4)
  await assert.rejects(attach('extra', data), RangeError)
  await request('discard', { id })
  assert.equal((await status(id)).staged, 0)
  await assert.rejects(send(id, 'Stale', [files[0].file.id]), RangeError)
  assert.ok((await attach('after-reload', data)).file.id)
})

test('two identically named workers keep the right thread and folder after a restart', async (t) => {
  const { start, preview, request, send, hosts, tree, other, path, history, restart, sources, recheck } =
    await fixture(t)
  const first = await start({ remember: true, topic: 'Morning check' })
  const second = await start({ remember: true, tree, seat: 2 })
  const third = await start({ seat: 3 })
  for (const [i, row] of [first, second, third].entries()) {
    await send(row.id)
    hosts[i].emit({ type: 'text', text: 'A private reply' })
    hosts[i].emit({ type: 'done' })
  }
  await restart()
  const contents = await readFile(history, 'utf8')
  assert.doesNotMatch(contents, /private|sample|reply|project|linked/i)
  assert.ok(!contents.includes(hosts[2].id))
  const { recent } = await request('catalog')
  assert.equal(recent.length, 2)
  assert.equal(recent.find((c) => c.seat === 1).topic, 'Morning check')
  assert.doesNotMatch(hosts[0].messages[0].text, /Morning check/)
  for (const card of recent) {
    const index = card.tree === null ? 0 : 1
    assert.equal((await preview({ resume: card.id, tree: index ? null : tree })).status, 'changed')
    const plan = { resume: card.id, seat: card.seat, tree: card.tree }
    assert.equal((await start(plan)).status, 'ok')
    assert.equal(hosts.at(-1).id, hosts[index].id)
    assert.equal(hosts.at(-1).cwd, index ? other : path)
    assert.equal((await start({ ...plan, seat: 4 })).status, 'busy')
  }
  sources.pop()
  await recheck()
  assert.equal((await request('catalog')).recent.find((c) => c.seat === 2).missing, true)
  assert.equal(hosts.slice(3).find((h) => h.cwd === other).closed, true)
  await request('forget', { resume: recent[0].id })
  assert.equal((await request('catalog')).recent.length, 1)
})

test('Recent only opens a confirmed matching provider, thread and connected physical checkout', async (t) => {
  const { request, start, hosts, send, restart, tree, adapters, other, canDiscuss } = await fixture(t)
  const original = await start({ remember: true, tree })
  await send(original.id)
  hosts[0].emit({ type: 'done' })
  const recent = async () => (await request('catalog')).recent[0]
  const card = await recent()
  assert.equal(card.open, original.id)
  assert.equal(await canDiscuss(card.id), true)
  await restart()
  adapters.override = hosts[0].id
  for (const options of [{ tree: null }, { tree, provider: 'claude' }]) {
    const otherSession = await start(options)
    assert.equal(otherSession.status, 'ok')
    assert.equal((await recent()).open, undefined)
    await request('close', { id: otherSession.id })
  }
  const open = adapters.open
  let starting, confirm
  const entered = new Promise((resolve) => {
    starting = resolve
  })
  const ready = new Promise((resolve) => {
    confirm = resolve
  })
  adapters.open = async (...args) => {
    starting()
    await ready
    return open(...args)
  }
  await restart()
  const pending = start({ tree, resume: card.id })
  await entered
  try {
    assert.equal((await recent()).open, undefined)
  } finally {
    confirm()
  }
  const resumed = await pending
  assert.equal(resumed.status, 'ok')
  assert.equal((await recent()).open, resumed.id)
  await rename(other, other + '-prior')
  await mkdir(other)
  const missing = await recent()
  assert.equal(missing.missing, true)
  assert.equal(missing.open, undefined)
  assert.equal(await canDiscuss(card.id), false)
})

test('identity mismatches and disconnected checkouts fail closed', async (t) => {
  const { start, request, send, hosts, adapters, path } = await fixture(t)
  const { id } = await start()
  adapters.override = hosts[0].id
  assert.equal((await start({ seat: 2 })).status, 'unavailable')
  await send(id)
  hosts[0].emit({ type: 'approval', key: 1, title: 'Read?', options: ['allow', 'deny'] })
  const { key } = (await request('status', { id })).view.prompts[0]
  await rename(path, path + '-prior')
  await mkdir(path)
  assert.equal((await request('respond', { id, key, decision: 'allow' })).status, 'changed')
  assert.equal(hosts[0].answers.length, 0)
  assert.ok(hosts[0].closed)
})

test('only explicit projects accept same-origin action-specific POSTs', async (t) => {
  const { path, adapters } = await fixture(t)
  for (const mode of [{ projectPath: path }, { projectPath: path, rehearsal: {} }, { exampleRoot: path }]) {
    const app = await startServer({ ...mode, conversationAdapters: adapters })
    try {
      const origin = new URL(app.url).origin
      const call = (body, headers = {}, route = 'conversations') =>
        fetch(app.url + 'api/' + route, {
          method: 'POST',
          headers: { origin, 'x-garden': 'conversations', 'content-type': 'application/json', ...headers },
          body: JSON.stringify(body),
        })
      const catalog = { action: 'catalog' }
      const enabled = !!mode.projectPath && !mode.rehearsal
      assert.equal((await call(catalog)).status, enabled ? 200 : 403)
      assert.equal((await call(catalog, { origin: 'https://example.invalid' })).status, 403)
      assert.equal((await call(catalog, { 'x-garden': 'drive' })).status, 403)
      assert.equal((await fetch(app.url + 'api/conversations')).status, 403)
      if (enabled) {
        assert.equal((await call({ action: 'attach' })).status, 400)
        assert.equal((await call(catalog, { 'x-garden': 'attachment' }, 'attachment')).status, 400)
        assert.equal((await call({ ...catalog, path })).status, 400)
      }
    } finally {
      await app.close()
    }
  }
})

test('switching project suspends all API requests, keeps work and retires old decision keys', async (t) => {
  const { path, adapters, hosts } = await fixture(t)
  const app = await startServer({ projectPath: path, native: true, conversationAdapters: adapters })
  try {
    const post = (body) =>
      fetch(app.url + 'api/conversations', {
        method: 'POST',
        headers: {
          origin: new URL(app.url).origin,
          'x-garden': 'conversations',
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      })
    async function action(action, data = {}) {
      const result = await post({ action, ...data })
      assert.equal(result.status, 200)
      return result.json()
    }
    const plan = { provider: 'codex', tree: null, seat: 1, remember: false, name: 'Aki' }
    const grant = await action('preview', plan)
    const { id } = await action('open', { confirm: grant.confirm, trusted: true })
    const { view } = await action('status', { id })
    const { confirm } = await action('preview', { ...plan, seat: 2 })
    await action('send', { id, text: 'Fixture', turn: view.turn })
    hosts[0].emit({ type: 'approval', title: 'Read?', key: 1, options: ['allow', 'deny'] })
    const before = (await action('status', { id })).view
    assert.ok(app.setResting(true))
    hosts[0].emit({ type: 'note', text: 'Arrived while away' })
    assert.equal((await post({ action: 'catalog' })).status, 423)
    assert.equal((await fetch(app.url + 'api/activity')).status, 423)
    assert.equal(
      (await post({ action: 'respond', id, key: before.prompts[0].key, decision: 'allow' })).status,
      423,
    )
    assert.equal(app.activeConversations(), 1)
    assert.ok(await app.setResting(false))
    assert.equal((await action('open', { confirm, trusted: true })).status, 'expired')
    const after = (await action('status', { id })).view
    assert.equal(after.session, before.session)
    assert.equal(after.messages.at(-1).text, 'Arrived while away')
    assert.notEqual(after.turn, before.turn)
    assert.notEqual(after.prompts[0].key, before.prompts[0].key)
    assert.equal(
      (await action('respond', { id, key: before.prompts[0].key, decision: 'allow' })).status,
      'changed',
    )
    await action('respond', { id, key: after.prompts[0].key, decision: 'deny' })
    assert.deepEqual(hosts[0].answers, [{ key: 1, value: { decision: 'deny' } }])
    app.setResting(true)
    await rename(path, path + '-old')
    await mkdir(path)
    assert.equal(await app.setResting(false), false)
    assert.equal((await post({ action: 'catalog' })).status, 423)
  } finally {
    await app.close()
  }
  assert.equal(hosts[0].closed, true)
})

test('delivered assignments produce one visual handoff per participant, even after polling twice', () => {
  const lead = { id: 'a', type: 'working' }
  const peer = { id: 'b', type: 'working', receipts: [{ id: 'x', from: 'a', kind: 'brief', at: 1000 }] }
  const rows = [lead, peer]
  assert.deepEqual(transitions([lead], rows, [], [], 1050), [
    { ...peer.receipts[0], to: 'b', source: 'Team assignment' },
  ])
  assert.deepEqual(transitions(rows, rows, [], [], 1060), [])
  assert.deepEqual(transitions([], rows, [], [], 40000), [])
})

test('seats overflow to the next floor and presence respects the connected checkout', () => {
  const occupied = new Map([
    [1, { name: 'Maya' }],
    [2, {}],
    [3, {}],
  ])
  assert.equal(chooseSeat(occupied, [{ seat: 4, state: 'idle' }], 1), 5)
  assert.notEqual(nextName(occupied, 1), 'Maya')
  const row = { id: 'desk', session: 'chat', tree: null, state: 'waiting', attention: 'approval', at: 40 }
  const [event] = applyPresence([], [row], [])
  assert.equal(event.request, 'permission')
  assert.equal(event.session, 'chat')
  assert.deepEqual(applyPresence([], [{ ...row, tree: 'missing' }], []), [])
})

test('switching projects during an interrupt never promotes the partial reply', async (t) => {
  const { start, hosts, request, send, status, suspend } = await fixture(t)
  const { id } = await start({ provider: 'copilot' })
  const host = hosts[0]
  host.interrupt = async () => {}
  await send(id)
  host.emit({ type: 'text', text: 'Partial reply' })
  const { turn } = await status(id)
  assert.equal((await request('interrupt', { id, turn })).status, 'ok')
  suspend()
  host.emit({ type: 'done' })
  assert.equal((await status(id)).hasReply, undefined)
  await send(id)
  host.emit({ type: 'text', text: 'Complete reply' })
  host.emit({ type: 'done' })
  const before = await status(id)
  assert.ok(before.hasReply)
  suspend()
  const after = await status(id)
  assert.notEqual(before.turn, after.turn)
  assert.ok(after.hasReply)
})

test('repeated project switches keep long simultaneous conversations bounded and distinct', async (t) => {
  const { start, hosts, request, send, status, suspend } = await fixture(t)
  const desks = []
  for (const provider of ['claude', 'codex', 'copilot']) {
    const { id } = await start({ provider, seat: desks.length + 1 })
    desks.push(id)
  }
  for (let n = 0; n < 105; n++) {
    await Promise.all(
      desks.map(async (id) => {
        assert.equal((await send(id, 'Round ' + n)).status, 'ok')
      }),
    )
    const before = (await request('status')).rows
    assert.ok(before.every((row) => row.state === 'working' && !row.hasReply))
    for (const host of hosts) {
      host.emit({ type: 'text', text: 'Private answer ' + n + ' from ' + host.provider })
      host.emit({ type: 'text', text: '.'.repeat(host === hosts[0] ? 3500 : 100) })
    }
    if (n % 3 === 0) suspend()
    for (const host of hosts) host.emit({ type: 'done' })
    if (n % 5 === 0) suspend()
    const { rows } = await request('status')
    assert.equal(rows.length, 3)
    assert.doesNotMatch(JSON.stringify(rows), /Private answer|Round /)
    assert.ok(rows.every((row) => row.state === 'idle' && row.hasReply))
    assert.equal(new Set(rows.map((row) => row.session)).size, 3)
  }
  for (const id of desks) {
    const { messages, provider } = await status(id)
    assert.ok(messages.length <= 181)
    assert.match(messages[0].text, /most recent part/)
    assert.ok(messages.slice(1).reduce((count, m) => count + m.text.length, 0) <= 256 * 1024)
    assert.ok(messages.at(-1).text.startsWith('Private answer 104 from ' + provider))
    assert.ok(messages.filter((m) => m.type === 'text').every((m) => m.text.includes('from ' + provider)))
  }
})

async function reviewPass(t, overrides = {}) {
  const f = await fixture(t)
  const { id } = await f.start({ tree: f.tree, name: 'Iris', seat: 3, topic: 'Office tests' })
  await f.send(id, 'Do not forward this')
  f.hosts[0].emit({ type: 'text', text: 'Private reply' })
  f.hosts[0].emit({ type: 'done' })
  const before = await f.status(id)
  const prepare = (patch = {}) =>
    f.request('previewPass', {
      id,
      turn: before.turn,
      provider: 'claude',
      remember: true,
      text: 'Public checkpoint',
      ...patch,
    })
  const { confirm, status } = await prepare(overrides)
  assert.equal(status, 'preview')
  const pass = (key = confirm) => f.request('pass', { confirm: key, trusted: true })
  return { ...f, id, before, confirm, prepare, pass }
}

test('a pass moves the person and task, never native authority, even when resumed', async (t) => {
  const { before, pass, request, status, restart, hosts, other } = await reviewPass(t)
  const { id } = await pass()
  const next = await status(id)
  assert.equal(next.name, 'Iris')
  assert.equal(next.previousProvider, 'codex')
  assert.equal(next.previousCharacter, before.character)
  assert.notEqual(next.character, before.character)
  assert.equal(next.seat, 3)
  assert.equal(next.topic, before.topic)
  assert.equal(next.tree, before.tree)
  assert.equal(hosts[1].cwd, other)
  assert.deepEqual(hosts[1].messages, [{ text: 'Public checkpoint', images: [] }])
  hosts[1].emit({ type: 'text', text: 'Confirmed' })
  hosts[1].emit({ type: 'done' })
  await restart()
  const { recent } = await request('catalog')
  assert.equal(recent.length, 1)
  const [card] = recent
  assert.equal(card.id, next.character)
  assert.equal(card.previousCharacter, before.character)
  assert.equal(card.previousProvider, 'codex')
  const plan = await request('preview', {
    provider: card.provider,
    remember: true,
    resume: card.id,
    name: card.name,
    tree: card.tree,
    seat: card.seat,
  })
  const restored = await request('open', { confirm: plan.confirm, trusted: true })
  const view = await status(restored.id)
  assert.equal(view.character, next.character)
  assert.equal(view.previousCharacter, before.character)
  assert.equal(plan.previousProvider, 'codex')
  assert.equal(view.previousProvider, 'codex')
  assert.deepEqual(hosts[2].messages, [])
  await request('send', { id: restored.id, text: 'New independent question', turn: view.turn })
  hosts[2].emit({ type: 'done' })
  await restart()
  const again = await request('catalog')
  assert.equal(again.recent.length, 1)
  assert.equal(again.recent[0].previousProvider, 'codex')
  assert.equal(again.recent[0].id, next.character)
})

test('ordinary opening authority and pass authority cannot substitute for each other', async (t) => {
  const { request, confirm, preview, pass, hosts, prepare } = await reviewPass(t)
  assert.equal((await request('open', { confirm, trusted: true })).status, 'expired')
  assert.equal((await pass((await preview()).confirm)).status, 'expired')
  assert.equal((await prepare({ provider: 'codex' })).status, 'changed')
  for (const text of [' ', 'x'.repeat(8001)]) await assert.rejects(prepare({ text }), RangeError)
  await assert.rejects(prepare({ seat: 5 }), RangeError)
  assert.equal(hosts.length, 1)
})

test('the service enforces preview expiry before and during a pass even with delayed browser timers', async (t) => {
  for (const stage of ['review', 'lookup', 'opening']) {
    await t.test(stage, async (t) => {
      let now = Date.now()
      t.mock.method(Date, 'now', () => now)
      const f = await reviewPass(t)
      const { validForMs, confirm } = await f.prepare()
      assert.equal(validForMs, 120000)
      if (stage === 'review') now += validForMs
      if (stage === 'lookup')
        f.adapters.beforeFind = () => {
          now += validForMs
        }
      if (stage === 'opening')
        f.adapters.beforeOpen = async () => {
          now += validForMs
        }
      const result = await f.pass(confirm)
      assert.deepEqual(
        result,
        stage === 'review' ? { status: 'expired' } : { status: 'notStarted', reason: 'reviewExpired' },
      )
      assert.equal((await f.pass(confirm)).status, 'expired')
      assert.equal(f.hosts.length, stage === 'opening' ? 2 : 1)
      assert.equal(f.hosts[1]?.messages.length ?? 0, 0)
      assert.equal((await f.status(f.id)).turn, f.before.turn)
      if (stage === 'opening') assert.equal(f.hosts[1].closed, true)
      f.adapters.beforeFind = f.adapters.beforeOpen = undefined
      const fresh = await f.prepare({ text: 'A newly reviewed note' })
      assert.equal((await f.pass(fresh.confirm)).status, 'ok')
      assert.deepEqual(f.hosts.at(-1).messages, [{ text: 'A newly reviewed note', images: [] }])
    })
  }
})

test('expiry after submission never offers recovery from a lost acknowledgement', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const f = await reviewPass(t)
  f.adapters.afterSend = async () => {
    now += 120000
    throw Error('Lost receipt')
  }
  const result = await f.pass()
  assert.equal(result.status, 'uncertain')
  assert.equal((await f.pass()).status, 'expired')
  assert.equal(f.hosts[1].messages.length, 1)
  assert.equal((await f.request('catalog')).passWarnings[0].id, result.id)
})

test('withdrawal consumes only the matching unused pass and cannot start a provider', async (t) => {
  const f = await reviewPass(t)
  const { confirm: sibling } = await f.prepare({ text: 'Second preview' })
  const { confirm: ordinary } = await f.preview({ seat: 4 })
  const key = { id: f.id, turn: f.before.turn, confirm: f.confirm }
  const withdraw = (edits = {}) => f.request('withdrawPass', { ...key, ...edits })
  for (const edits of [{ id: sibling }, { turn: sibling }, { confirm: ordinary }])
    assert.equal((await withdraw(edits)).status, 'expired')
  for (const edits of [{ confirm: '' }, { trusted: true }, { text: 'extra' }])
    await assert.rejects(withdraw(edits), RangeError)
  await assert.rejects(f.request('withdrawPass', { confirm: f.confirm }), RangeError)
  assert.equal((await withdraw()).status, 'ok')
  assert.equal((await withdraw()).status, 'expired')
  assert.equal((await f.pass()).status, 'expired')
  assert.equal(f.hosts.length, 1)
  assert.equal((await f.status(f.id)).turn, key.turn)
  assert.equal((await f.request('open', { confirm: ordinary, trusted: true })).status, 'ok')
  assert.equal((await f.pass(sibling)).status, 'ok')
  assert.deepEqual(f.hosts.at(-1).messages, [{ text: 'Second preview', images: [] }])
})

test('withdrawal cannot undo a pass once its confirmation has been consumed', async (t) => {
  const f = await reviewPass(t)
  const passing = f.pass()
  const stale = await f.request('withdrawPass', { id: f.id, turn: f.before.turn, confirm: f.confirm })
  assert.equal(stale.status, 'expired')
  assert.equal((await passing).status, 'ok')
  assert.equal(f.hosts[1].messages.length, 1)
  assert.equal((await f.pass()).status, 'expired')
})

test('a startup failure leaves a usable source and consumes the pass before any dispatch', async (t) => {
  const f = await reviewPass(t)
  f.adapters.beforeOpen = async () => {
    throw Error('startup failed')
  }
  assert.deepEqual(await f.pass(), { status: 'notStarted' })
  assert.equal((await f.pass()).status, 'expired')
  assert.equal(f.hosts.length, 1)
  assert.equal((await f.status(f.id)).turn, f.before.turn)
  assert.equal((await f.send(f.id, 'Continue here')).status, 'ok')
})

test('a handover in flight has one exact destination even if the browser loses the response', async (t) => {
  for (const ending of ['accepted', 'lost', 'exit', 'closed']) {
    await t.test(ending, async (t) => {
      const f = await reviewPass(t, { remember: false })
      let release, enter
      const started = new Promise((resolve) => {
        enter = resolve
      })
      const holding = new Promise((resolve) => {
        release = resolve
      })
      f.adapters.afterSend = async (host) => {
        enter()
        await holding
        if (ending === 'lost') throw Error('private error')
        if (ending === 'exit') host.emit({ type: 'exit', text: 'private exit' })
      }
      const pass = f.pass()
      await started
      const { rows } = await f.request('catalog')
      const [target] = rows
      assert.equal(rows.length, 1)
      assert.equal(target.provider, 'claude')
      assert.equal(target.previousProvider, 'codex')
      assert.equal(target.passPending, true)
      assert.equal((await f.pass()).status, 'expired')
      if (ending === 'closed') await f.request('close', { id: target.id })
      release()
      const result = await pass
      assert.equal(result.id, target.id)
      assert.equal(f.hosts[1].messages.length, 1)
      const after = await f.request('catalog')
      if (ending === 'accepted') {
        assert.equal(result.status, 'ok')
        assert.equal(after.rows[0].passPending, undefined)
        assert.equal(after.passWarnings, undefined)
        return
      }
      assert.equal(result.status, 'uncertain')
      assert.equal(after.rows.length, 0)
      const [warning] = after.passWarnings
      assert.ok(Number.isSafeInteger(warning.at))
      assert.deepEqual(warning, {
        id: target.id,
        previousProvider: 'codex',
        provider: 'claude',
        seat: 3,
        at: warning.at,
      })
      assert.deepEqual((await f.request('status')).passWarnings, [warning])
      await f.start({ seat: 3, name: 'Iris' })
      const next = await f.request('catalog')
      assert.deepEqual(next.passWarnings, [warning])
      assert.notEqual(next.rows[0].id, warning.id)
      assert.equal(next.rows[0].previousProvider, undefined)
      assert.equal(f.hosts[2].messages.length, 0)
      await f.restart()
      assert.equal((await f.request('catalog')).passWarnings, undefined)
    })
  }
})

test('a delayed arrival cannot outlive a closed desk, a cancelled request or a project change', async (t) => {
  for (const event of ['close', 'suspend', 'abort', 'conflict']) {
    await t.test(event, async (t) => {
      const f = await reviewPass(t)
      const second = await f.prepare()
      let release, enter
      const entered = new Promise((ok) => {
        enter = ok
      })
      const waiting = new Promise((ok) => {
        release = ok
      })
      f.adapters.beforeOpen = async () => {
        enter()
        await waiting
      }
      const stop = new AbortController()
      const passing = f.request('pass', { confirm: f.confirm, trusted: true }, stop.signal)
      await entered
      try {
        assert.equal((await f.request('catalog')).rows.length, 1)
        assert.equal((await f.pass(second.confirm)).status, 'busy')
        assert.equal((await f.send(f.id)).status, 'busy')
        if (event === 'close') await f.request('close', { id: f.id })
        if (event === 'suspend') f.suspend()
        if (event === 'abort') stop.abort()
      } finally {
        release()
      }
      const result = await passing
      assert.equal(result.status === 'ok', event === 'conflict')
      assert.equal(f.hosts[1].messages.length, event === 'conflict' ? 1 : 0)
    })
  }
})

test('context hints expire on the next send and never carry across interruption, error or provider change', async (t) => {
  const { start, send, hosts, status, request } = await fixture(t)
  const { id } = await start()
  const { emit } = hosts[0]
  const sample = { type: 'usage', tokens: 91, limit: 100 }
  const reply = () => {
    emit({ type: 'text', text: 'test' })
    emit({ type: 'done' })
  }
  const read = async () => (await status(id)).usage
  emit(sample)
  assert.equal(await read(), undefined)
  await send(id)
  emit(sample)
  reply()
  assert.deepEqual(await read(), { tokens: 91, limit: 100 })
  emit({ ...sample, tokens: 1 })
  assert.equal((await read()).tokens, 91)
  await send(id)
  assert.equal(await read(), undefined)
  emit(sample)
  emit({ ...sample, limit: 0 })
  reply()
  assert.equal(await read(), undefined)
  await send(id)
  emit(sample)
  emit({ type: 'error', text: 'Session unavailable' })
  assert.equal(await read(), undefined)
  await send(id)
  emit(sample)
  await request('interrupt', { id, turn: (await status(id)).turn })
  assert.equal(await read(), undefined)
  await send(id)
  emit(sample)
  reply()
  const { confirm } = await request('previewPass', {
    id,
    turn: (await status(id)).turn,
    text: 'Carry on',
    provider: 'claude',
    remember: false,
  })
  const target = await request('pass', { confirm, trusted: true })
  assert.equal(target.status, 'ok')
  assert.equal((await status(target.id)).usage, undefined)
  assert.equal(await read(), undefined)
})

test('two handovers keep one appearance reference, even after a restart and forgetting the middle desk', async (t) => {
  for (const edited of [false, true]) {
    await t.test(edited ? 'edited on Claude' : 'original Codex style', async (t) => {
      const { before, pass, request, status, restart, hosts, other, canDiscuss } = await reviewPass(t)
      const { id } = await pass()
      hosts[1].emit({ type: 'text', text: 'Middle desk reply' })
      hosts[1].emit({ type: 'done' })
      const middle = await status(id)
      const preview = {
        id,
        turn: middle.turn,
        provider: 'copilot',
        remember: true,
        text: 'Verify the boundary.',
      }
      for (const bad of [null, 1, before.character, {}, []])
        await assert.rejects(request('previewPass', { ...preview, useCurrentLook: bad }), RangeError)
      await assert.rejects(
        request('previewPass', { ...preview, previousCharacter: before.character }),
        RangeError,
      )
      const { confirm } = await request('previewPass', { ...preview, useCurrentLook: edited })
      const transfer = await pass(confirm)
      const arrived = await status(transfer.id)
      const expected = edited ? middle.character : before.character
      assert.equal(arrived.previousCharacter, expected)
      assert.equal(arrived.previousProvider, 'claude')
      assert.notEqual(arrived.character, expected)
      assert.equal(arrived.provider, 'copilot')
      assert.equal(arrived.tree, before.tree)
      assert.equal(arrived.seat, before.seat)
      assert.equal(hosts[2].cwd, other)
      assert.deepEqual(hosts[2].messages, [{ text: preview.text, images: [] }])
      hosts[2].emit({ type: 'text', text: 'Checked' })
      hosts[2].emit({ type: 'done' })
      await restart()
      const saved = (await request('catalog')).recent
      assert.equal(saved.length, 2)
      assert.equal((await request('forget', { resume: middle.character })).status, 'ok')
      await restart()
      const { recent } = await request('catalog')
      assert.equal(recent.length, 1)
      const [card] = recent
      assert.equal(card.previousCharacter, expected)
      assert.equal(card.previousProvider, 'claude')
      assert.equal(card.id, arrived.character)
      assert.equal(await canDiscuss(middle.character), false)
      assert.equal(await canDiscuss(card.id), true)
      const resume = {
        provider: card.provider,
        remember: true,
        name: card.name,
        tree: card.tree,
        seat: card.seat,
      }
      assert.equal((await request('preview', { ...resume, resume: middle.character })).status, 'changed')
      const plan = await request('preview', { ...resume, resume: card.id })
      const restored = await request('open', { confirm: plan.confirm, trusted: true })
      const view = await status(restored.id)
      assert.equal(view.previousCharacter, expected)
      assert.equal(view.previousProvider, 'claude')
      assert.equal(view.character, arrived.character)
      assert.equal(hosts[3].id, hosts[2].id)
      assert.deepEqual(hosts[3].messages, [])
    })
  }
})

test('closed handover notices keep only eight attempts and never duplicate a closure', () => {
  const transfer = deskPass({})
  for (let i = 0; i < 12; i++) {
    const row = { id: String(i), seat: 1, provider: 'claude', previousProvider: 'codex', passPending: true }
    transfer.lost(row)
    transfer.lost(row)
  }
  assert.deepEqual(
    transfer.notices().passWarnings.map((r) => r.id),
    ['11', '10', '9', '8', '7', '6', '5', '4'],
  )
})

test('a saved origin is optional display history and cannot replace the verified receiving thread', async (t) => {
  const f = await reviewPass(t)
  const { id } = await f.pass()
  const arrived = await f.status(id)
  f.hosts[1].emit({ type: 'text', text: 'Do not store this answer' })
  f.hosts[1].emit({ type: 'done' })
  await f.restart()
  const raw = await readFile(f.history, 'utf8')
  assert.doesNotMatch(raw, /Private reply|Public checkpoint|Do not store|Do not forward|confirm|trusted/)
  assert.ok(!raw.includes(f.hosts[0].id))
  const [saved] = JSON.parse(raw)
  assert.equal(saved.previousProvider, 'codex')
  assert.equal(saved.hostId, f.hosts[1].id)
  const store = (patch) => writeFile(f.history, JSON.stringify([{ ...saved, ...patch }]))
  const options = { tree: f.tree, provider: 'claude', seat: 3, resume: arrived.character }
  await assert.rejects(f.preview({ ...options, previousProvider: 'codex' }), RangeError)
  assert.equal((await f.preview({ ...options, tree: null })).status, 'changed')
  assert.equal((await f.preview({ ...options, provider: 'codex' })).status, 'changed')
  const stale = await f.preview(options)
  await store({ previousProvider: 'copilot' })
  assert.equal((await f.request('open', { confirm: stale.confirm, trusted: true })).status, 'changed')
  assert.equal(f.hosts.length, 2)
  for (const patch of [
    { previousProvider: 'other' },
    { previousProvider: 'claude' },
    { previousProvider: null },
    { previousProvider: ['codex'] },
    { previousCharacter: undefined },
    { previousCharacter: 'bad' },
  ]) {
    await store(patch)
    const catalog = await f.request('catalog')
    assert.equal(catalog.historyUnavailable, true)
    assert.deepEqual(catalog.recent, [])
    await assert.rejects(f.preview(options), RangeError)
  }
  await writeFile(f.history, raw.slice(0, -1))
  assert.equal((await f.request('catalog')).historyUnavailable, true)
  await store({ previousProvider: undefined })
  const [legacy] = (await f.request('catalog')).recent
  assert.equal(legacy.previousProvider, undefined)
  assert.equal(legacy.previousCharacter, f.before.character)
  const reopened = await f.start(options)
  assert.equal(reopened.status, 'ok')
  assert.equal((await f.status(reopened.id)).previousProvider, undefined)
  assert.equal(f.hosts[2].id, f.hosts[1].id)
  assert.deepEqual(f.hosts[2].messages, [])
})

test('only a confirmed interruption or typed limit may recover the prior completed exchange', async (t) => {
  for (const reason of ['interrupt', 'limit', 'generic']) {
    await t.test(reason, async (t) => {
      const f = await reviewPass(t)
      const host = f.hosts[0]
      await f.send(f.id, 'Later unverified attempt')
      host.emit({ type: 'text', text: 'Partial progress' })
      if (reason === 'interrupt') {
        await f.request('interrupt', { id: f.id, turn: (await f.status(f.id)).turn })
      } else {
        host.emit({
          type: 'error',
          text: 'Usage limit reported',
          providerLimit: reason === 'limit' ? { kind: 'usage' } : undefined,
        })
      }
      const row = await f.status(f.id)
      assert.equal(row.hasReply, undefined)
      assert.equal((await f.prepare({ turn: row.turn })).status, 'changed')
      assert.equal((await f.prepare({ turn: row.turn, recover: row.turn })).status, 'changed')
      assert.equal((await f.pass()).status, 'changed')
      if (reason === 'generic') {
        assert.equal(row.checkpoint, undefined)
        assert.equal(row.checkpointNote, undefined)
        return
      }
      assert.equal(row.checkpoint, f.before.turn)
      assert.match(row.checkpointNote, /Private reply/)
      assert.doesNotMatch(row.checkpointNote, /Later unverified|Partial progress/)
      assert.ok(!(await f.request('catalog')).rows.some((r) => r.checkpointNote))
      const grant = await f.prepare({ turn: row.turn, recover: row.checkpoint })
      assert.equal(grant.status, 'preview')
      await f.send(f.id, 'Replaced the active turn')
      assert.equal((await f.pass(grant.confirm)).status, 'changed')
      assert.equal(f.hosts.length, 1)
    })
  }
})

test('a completed attachment exchange erases the older checkpoint instead of resurrecting it', async (t) => {
  const f = await reviewPass(t)
  await f.send(f.id, '📎 sensitive.md')
  f.hosts[0].emit({ type: 'text', text: 'Sensitive reply' })
  f.hosts[0].emit({ type: 'done' })
  await f.send(f.id)
  f.hosts[0].emit({ type: 'error', providerLimit: { kind: 'rate' } })
  const row = await f.status(f.id)
  assert.equal(row.checkpoint, undefined)
  assert.equal(row.checkpointNote, undefined)
  assert.equal((await f.prepare({ turn: row.turn, recover: f.before.turn })).status, 'changed')
})
