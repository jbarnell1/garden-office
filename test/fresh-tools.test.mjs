import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { conversations } from '../lib/conversations.mjs'
import { digest } from '../observer/events.mjs'

// Made-up providers that can be updated while the office is open.
async function fixture(t) {
  const before = process.env.GARDEN_OFFICE_HOME
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-fresh-'))
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  const path = join(root, 'project')
  await mkdir(path)
  const project = digest(path)
  const hosts = []
  const world = { stamp: 'one', opus: 'claude-opus-5-5', occupied: false, commands: undefined, menu: undefined }
  const app = () =>
    conversations({ sources: async () => [{ path, row: { id: project, current: true } }] }, project, {
      settleMs: 5,
      retryMs: [0, 20, 20],
      freshMs: 15,
      find: async (provider) => ({ file: provider, stamp: world.stamp }),
      async open(provider, { emit, resumeId, model, mode, stamp }) {
        if (world.beforeOpen) await world.beforeOpen(stamp)
        const id = resumeId ?? randomUUID()
        const host = {
          provider, emit, id, resumeId, model, mode, stamp,
          messages: [],
          runs: [],
          names: [],
          close: async () => void (host.closed = true),
          ran: [],
          send: async (text, images, command) => {
            host.messages.push(text)
            if (command) host.ran.push(text)
          },
          occupied: async () => world.occupied,
          interrupt: async () => emit({ type: 'done' }),
          ...(provider === 'codex' && {
            run: async (name, args) => void host.runs.push([name, args]),
            rename: async (name) => void host.names.push(name),
          }),
        }
        assert.ok(hosts.every((h) => h.id !== id || h.closed), 'Never two processes on one thread')
        hosts.push(host)
        const claude = provider === 'claude' && {
          is: { default: world.opus, opus: world.opus, sonnet: 'claude-sonnet-5-5' },
          models: ['opus', 'sonnet', 'claude-opus-5-5', ...(world.opus === 'claude-opus-5-5' ? [] : [world.opus])],
          model: { '': world.opus, opus: world.opus }[model ?? ''] ?? model,
        }
        emit({ type: 'ready', hostId: id, ...claude, ...(world.menu && { models: world.menu }), ...(world.commands && { commands: world.commands }) })
        return host
      },
    })
  let office = app()
  const request = (action, body = {}) => office.request({ action, ...body })
  const status = async (id) => (await request('status', { id })).view
  const start = async (fields = {}) => {
    const plan = await request('preview', { provider: 'claude', seat: 1, name: 'Finch', topic: 'Checkout tests', remember: true, tree: null, ...fields })
    const opened = await request('open', { confirm: plan.confirm, trusted: true })
    assert.equal(opened.status, 'ok')
    return opened.id
  }
  const send = async (id, text) => request('send', { id, text, turn: (await status(id)).turn })
  const reply = (host, text = 'Made-up reply') => {
    host.emit({ type: 'text', text })
    host.emit({ type: 'done' })
  }
  const talk = async (id) => {
    assert.equal((await send(id, 'Hello')).status, 'ok')
    reply(hosts.at(-1))
  }
  t.after(async () => {
    await office.close()
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  const until = async (check) => {
    for (let i = 0; i < 400; i++) {
      const value = await check()
      if (value) return value
      await wait(5)
    }
    assert.fail('It never happened')
  }
  return {
    world, hosts, request, status, start, send, reply, talk, until,
    texts: async (id) => (await status(id)).messages.map((m) => m.type + ': ' + m.text),
    async reopen() {
      await office.close()
      office = app()
      await request('comeBack')
      return until(async () => (await request('status')).rows.find((r) => r.state === 'idle'))
    },
    async saved() {
      const dir = join(root, 'state', 'conversations')
      return (await Promise.all((await readdir(dir)).map((f) => readFile(join(dir, f), 'utf8')))).join()
    },
  }
}

test('somebody resting carries on in an updated provider with nothing to see or repeat', async (t) => {
  const f = await fixture(t)
  const id = await f.start()
  await f.talk(id)
  await f.request('jot', { id, turn: (await f.status(id)).turn, text: 'Half a thought' })
  const before = await f.status(id)
  f.world.stamp = 'two'
  await f.until(() => f.hosts.length === 2 && f.hosts[1].stamp === 'two')
  const after = await f.until(async () => {
    const view = await f.status(id)
    return view.commands && view
  })
  assert.equal(f.hosts[0].closed, true)
  assert.equal(f.hosts[1].resumeId, f.hosts[0].id)
  for (const key of ['state', 'turn', 'session', 'character', 'hasReply', 'typed', 'seat'])
    assert.deepEqual(after[key], before[key], key)
  assert.equal(after.typed, 'Half a thought')
  assert.deepEqual(after.messages, before.messages)
  assert.deepEqual(f.hosts[1].messages, [])
  await f.send(id, 'Carry on')
  assert.deepEqual(f.hosts[1].messages, ['Carry on'])
  assert.ok((await f.texts(id)).includes('note: Now on the updated Claude Code.'))
})

test('a message sent during the change waits and goes once, to the new process', async (t) => {
  const f = await fixture(t)
  const id = await f.start()
  await f.talk(id)
  const { turn } = await f.status(id)
  let release
  const held = new Promise((ok) => (release = ok))
  let changing = false
  f.world.beforeOpen = async () => {
    changing = true
    await held
  }
  f.world.stamp = 'two'
  await f.until(() => changing)
  assert.equal((await f.status(id)).state, 'idle')
  const sent = f.request('send', { id, turn, text: 'Right away' })
  await wait(20)
  release()
  assert.equal((await sent).status, 'ok')
  assert.deepEqual(
    f.hosts.map((h) => h.messages),
    [['Hello'], ['Right away']],
  )
})

test('nobody is moved while working, waiting, running something or unable to say', async (t) => {
  const f = await fixture(t)
  const id = await f.start()
  await f.send(id, 'Long job')
  f.world.stamp = 'two'
  await wait(90)
  assert.equal(f.hosts.length, 1)
  f.hosts[0].emit({ type: 'approval', key: 1, title: 'Run?', options: ['allow', 'deny'] })
  await wait(60)
  assert.equal(f.hosts.length, 1)
  f.world.occupied = true
  f.hosts[0].emit({ type: 'resolved', key: 1 })
  f.reply(f.hosts[0])
  await wait(90)
  assert.equal(f.hosts.length, 1)
  f.world.occupied = undefined
  await wait(60)
  assert.equal(f.hosts.length, 1)
  f.world.occupied = false
  await f.until(() => f.hosts.length === 2)
  assert.equal(f.hosts[0].closed, true)
})

test('an update that will not start stops with one person, whose desk is kept', async (t) => {
  const f = await fixture(t)
  const first = await f.start()
  await f.talk(first)
  const second = await f.start({ seat: 2, name: 'Maya' })
  await f.talk(second)
  f.world.beforeOpen = async (stamp) => {
    if (stamp === 'two') throw Error('Broken update')
  }
  f.world.stamp = 'two'
  await f.until(async () => (await f.request('status')).rows.some((r) => r.lost))
  await wait(150)
  const { rows } = await f.request('status')
  assert.equal(rows.length, 2)
  assert.equal(rows.filter((r) => r.lost).length, 1)
  assert.equal(f.hosts.filter((h) => !h.closed).length, 1)
  // The next version works. Writing to them is enough.
  f.world.beforeOpen = undefined
  const lost = rows.find((r) => r.lost)
  assert.equal((await f.send(lost.id, 'Still there?')).status, 'ok')
})

test('a new model is offered, never taken, and choosing it moves only that person', async (t) => {
  const f = await fixture(t)
  const id = await f.start({ model: 'opus' })
  await f.talk(id)
  const other = await f.start({ seat: 2, name: 'Maya', model: 'sonnet' })
  await f.talk(other)
  assert.equal((await f.request('status')).models, undefined)
  f.world.stamp = 'two'
  f.world.opus = 'claude-opus-5-6'
  // People move one at a time. Until Finch's turn, the earlier version still
  // calls this model opus.
  await f.until(() => f.hosts.findLast((h) => h.id === f.hosts[0].id).model === 'claude-opus-5-5')
  await f.until(async () => (await f.request('status')).rows.every((r) => r.state === 'idle'))
  const row = (await f.request('status')).rows.find((r) => r.id === id)
  assert.equal(row.model, 'claude-opus-5-5')
  assert.equal((await f.status(id)).selectedModel, 'claude-opus-5-5')
  assert.ok(f.hosts.findLast((h) => h.id === f.hosts[0].id).model === 'claude-opus-5-5')
  const { rows, models } = await f.request('status')
  assert.deepEqual(models.map((m) => m.model), ['claude-opus-5-6'])
  assert.equal(rows.find((r) => r.id === other).newer, undefined)
  assert.deepEqual(row.newer, { note: models[0].id, model: 'opus' })
  const { turn } = await f.status(id)
  assert.equal((await f.request('configure', { id, turn, model: 'opus', mode: '', trusted: true })).status, 'ok')
  const now = await f.status(id)
  assert.equal(now.model, 'claude-opus-5-6')
  assert.equal(now.newer, undefined)
  assert.ok((await f.request('catalog')).models.claude.includes('claude-opus-5-6'))
  await f.request('modelSeen', { note: models[0].id })
  assert.equal((await f.request('status')).models, undefined)
})

test('the model also stays when the update came while the office was closed', async (t) => {
  const f = await fixture(t)
  const id = await f.start()
  await f.talk(id)
  assert.equal((await f.status(id)).model, 'claude-opus-5-5')
  f.world.stamp = 'two'
  f.world.opus = 'claude-opus-5-6'
  const row = await f.reopen()
  assert.equal(row.model, 'claude-opus-5-5')
  assert.equal(f.hosts.at(-1).model, 'claude-opus-5-5')
  assert.equal(row.newer.model, '')
  assert.match(await f.saved(), /claude-opus-5-5/)
})

test('each agent gets its own commands, and the list is only fetched when it changes', async (t) => {
  const f = await fixture(t)
  f.world.commands = [{ name: 'compact', description: 'Shorter' }, { name: 'usage' }]
  const id = await f.start()
  const names = async (id) => (await f.request('commands', { id })).commands.map((c) => c.name)
  assert.deepEqual(await names(id), ['compact', 'usage', 'model', 'clear', 'rename'])
  const { commands } = await f.status(id)
  f.hosts[0].emit({ type: 'ready', hostId: f.hosts[0].id, commands: [{ name: 'deploy' }] })
  assert.notEqual((await f.status(id)).commands, commands)
  assert.deepEqual(await names(id), ['deploy', 'model', 'clear', 'rename'])
  f.world.commands = undefined
  const codex = await f.start({ provider: 'codex', seat: 2, name: 'Maya' })
  assert.deepEqual(await names(codex), ['model', 'clear', 'rename', 'compact', 'review'])
  // Claude reads the text itself. Codex needs the request behind it.
  await f.send(id, 'Hello')
  f.reply(f.hosts[0])
  await f.send(id, '/deploy the pond')
  assert.deepEqual(f.hosts[0].messages, ['Hello', '/deploy the pond'])
  assert.deepEqual(f.hosts[0].ran, ['/deploy the pond'])
  assert.deepEqual(await f.send(codex, '/review look for races'), { status: 'ok', command: true })
  assert.deepEqual(f.hosts[1].runs, [['review', 'look for races']])
  assert.deepEqual(f.hosts[1].messages, [])
  f.reply(f.hosts[1])
  await f.send(codex, '/unknown thing')
  assert.deepEqual(f.hosts[1].messages, ['/unknown thing'])
})

test('a command without an answer keeps the reply before it', async (t) => {
  const f = await fixture(t)
  f.world.commands = [{ name: 'compact' }]
  const id = await f.start()
  await f.talk(id)
  await f.send(id, '/compact')
  f.hosts[0].emit({ type: 'note', text: 'Conversation compacted.' })
  f.hosts[0].emit({ type: 'done' })
  const view = await f.status(id)
  assert.equal(view.state, 'idle')
  assert.equal(view.hasReply, true)
  assert.equal(view.configurable, true)
  assert.ok((await f.texts(id)).includes('note: Conversation compacted.'))
})

test('rename names the conversation here, in Recent and at the provider', async (t) => {
  const f = await fixture(t)
  const codex = await f.start({ provider: 'codex' })
  await f.talk(codex)
  assert.equal((await f.send(codex, '/rename')).status, 'badName')
  assert.equal((await f.send(codex, '/rename ' + 'x'.repeat(200))).status, 'badName')
  assert.equal((await f.send(codex, '/rename  Pond   map ')).status, 'ok')
  assert.equal((await f.status(codex)).topic, 'Pond map')
  assert.deepEqual(f.hosts[0].names, ['Pond map'])
  assert.deepEqual(f.hosts[0].messages, ['Hello'])
  await f.until(async () => (await f.request('catalog')).recent.some((r) => r.topic === 'Pond map'))
  // Claude names it itself, and says which name it settled on.
  f.world.commands = [{ name: 'rename' }]
  const claude = await f.start({ seat: 2, name: 'Maya' })
  await f.talk(claude)
  await f.send(claude, '/rename')
  assert.deepEqual(f.hosts[1].messages, ['Hello', '/rename'])
  f.hosts[1].emit({ type: 'title', title: 'Lantern\nrepairs' })
  f.hosts[1].emit({ type: 'done' })
  assert.equal((await f.status(claude)).topic, 'Lantern repairs')
})

test('clear starts over at the same desk and leaves the old conversation in Recent', async (t) => {
  const f = await fixture(t)
  f.world.commands = [{ name: 'clear' }]
  const id = await f.start()
  await f.talk(id)
  const before = await f.status(id)
  assert.equal((await f.send(id, '/clear Lanterns')).status, 'ok')
  const after = await f.status(id)
  assert.deepEqual(f.hosts[0].messages, ['Hello'])
  assert.equal(f.hosts[0].closed, true)
  assert.equal(f.hosts[1].resumeId, undefined)
  assert.notEqual(f.hosts[1].id, f.hosts[0].id)
  assert.deepEqual([after.id, after.seat, after.state, after.topic], [before.id, before.seat, 'idle', 'Lanterns'])
  assert.deepEqual(await f.texts(id), ['note: Started over. The earlier conversation is in Recent.'])
  assert.equal(after.hasReply, undefined)
  await f.talk(id)
  const { recent } = await f.request('catalog')
  assert.equal(recent.length, 2)
  assert.deepEqual(recent.map((r) => !!r.open).sort(), [false, true])
  // Only the new one returns to the desk.
  const row = await f.reopen()
  assert.equal(row.topic, 'Lanterns')
  assert.equal(f.hosts.at(-1).id, f.hosts[1].id)
})

test('model by name switches this agent, and an unknown one changes nothing', async (t) => {
  const f = await fixture(t)
  const id = await f.start()
  await f.talk(id)
  assert.equal((await f.send(id, '/model')).status, 'unknownModel')
  assert.equal((await f.send(id, '/model gpt-5.4')).status, 'unknownModel')
  assert.equal(f.hosts.length, 1)
  assert.equal((await f.send(id, '/model Sonnet')).status, 'ok')
  assert.equal(f.hosts[1].model, 'sonnet')
  assert.equal(f.hosts[1].resumeId, f.hosts[0].id)
  assert.deepEqual(f.hosts.map((h) => h.messages), [['Hello'], []])
})
