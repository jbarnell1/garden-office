import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { mkdtemp, mkdir, rm, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { conversationLocation, conversations } from '../lib/conversations.mjs'
import { writerLease } from '../lib/writer-lease.mjs'
import { digest } from '../observer/events.mjs'

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-external-'))
  const cwd = join(root, 'project')
  await mkdir(cwd)
  const original = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(root, 'private')
  t.after(async () => {
    if (original === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = original
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  return { root, cwd }
}

for (const provider of ['copilot', 'codex'])
  test(provider + ' imports only reviewed folder metadata and rechecks before resuming', async (t) => {
    const { cwd, root } = await fixture(t)
    const project = digest(cwd)
    const ctx = { tree: null, provider }
    const hostId = randomUUID()
    const row = (id) =>
      provider === 'codex'
        ? {
            id,
            cwd,
            updatedAt: 123,
            source: 'cli',
            ephemeral: false,
            status: { type: 'idle' },
            name: 'Willow',
            preview: 'sample private text',
          }
        : { cwd, sessionId: id, updatedAt: '2026-01-01T12:00:00Z', title: 'Willow' }
    const duplicate = row(randomUUID())
    const items = [row(hostId), { ...row(randomUUID()), cwd: root }, duplicate, duplicate]
    const starts = []
    let stamp = 'a',
      lists = 0
    const app = conversations(
      { sources: async () => [{ path: cwd, row: { current: true, id: project } }] },
      project,
      {
        async find() {
          return { file: 'fixture', stamp }
        },
        async open(p, opts) {
          assert.equal(p, provider)
          if (opts.listOnly) {
            lists++
            return items
          }
          const id = await opts.resolveObserved(items)
          starts.push(id)
          opts.emit({ type: 'ready', hostId: id })
          return { async close() {} }
        },
      },
    )
    t.after(() => app.close())
    const req = (action, data = {}) => app.request({ action, ...data })
    const preview = async () => (await req('previewHistory', ctx)).confirm
    const browse = async (confirm) => req('nativeHistory', { ...ctx, confirm, trusted: true })
    const stale = await preview()
    stamp = 'b'
    assert.equal((await browse(stale)).status, 'changed')
    assert.equal(lists, 0)
    const proof = await preview()
    const result = await browse(proof)
    assert.equal((await browse(proof)).status, 'changed')
    assert.equal(result.rows.length, 1)
    assert.equal(result.rows[0].title, 'Willow')
    assert.ok(!JSON.stringify(result).includes(hostId))
    assert.ok(!JSON.stringify(result).includes('private text'))
    const desk = { ...ctx, seat: 1, name: 'Willow' }
    const { id: resume } = await req('rememberNative', { ...desk, id: result.rows[0].id })
    const activate = async (released) => {
      const { confirm } = await req('preview', { ...desk, resume, remember: true })
      return req('open', { confirm, trusted: true, released })
    }
    assert.equal((await activate(false)).status, 'externalBusy')
    items[0].cwd = root
    assert.equal((await activate(true)).status, 'resumeFailed')
    assert.deepEqual(starts, [])
    items[0].cwd = cwd
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal((await activate(true)).status, 'ok')
    assert.deepEqual(starts, [hostId])
  })

test('several folders are reviewed together, and one confirmation never covers another', async (t) => {
  const { root } = await fixture(t)
  const project = 'a'.repeat(24)
  const dirs = {}
  for (const name of ['one', 'two']) {
    dirs[name] = join(root, 'several-' + name)
    await mkdir(dirs[name])
  }
  const ids = { one: 'b'.repeat(24), two: 'c'.repeat(24) }
  const listed = []
  const app = conversations({ sources: async () => [{ path: root, row: { current: true, id: project } }] }, project, {
    workspaces: {
      catalog: async () => [],
      sources: async () => [],
      async resolve(id) {
        const name = Object.keys(ids).find((key) => ids[key] === id)
        if (!name) return
        const source = { path: dirs[name], row: { id, label: name, workspace: true } }
        return { ...source, folder: (await conversationLocation(source)).folder }
      },
    },
    find: async () => ({ file: 'fixture', stamp: 'a' }),
    async open(provider, { cwd, listOnly }) {
      assert.ok(listOnly)
      listed.push(cwd)
      return [
        {
          cwd,
          id: randomUUID(),
          ephemeral: false,
          source: 'cli',
          updatedAt: 1767268800,
          status: { type: 'notLoaded' },
          name: 'Seed dates',
        },
      ]
    },
  })
  t.after(() => app.close())
  const ask = (action, tree, data) => app.request({ action, provider: 'codex', tree, ...data })
  const one = await ask('previewHistory', ids.one)
  const two = await ask('previewHistory', ids.two)
  const list = (tree, confirm) => ask('nativeHistory', tree, { confirm, trusted: true })
  assert.equal((await list(ids.one, two.confirm)).status, 'changed')
  assert.deepEqual(listed, [])
  const first = await list(ids.one, one.confirm)
  const second = await list(ids.two, two.confirm)
  assert.deepEqual(listed, [dirs.one, dirs.two])
  const save = (tree, id, seat) => ask('rememberNative', tree, { id, seat, name: 'June', topic: 'Seed dates' })
  assert.equal((await save(ids.two, first.rows[0].id, 1)).status, 'changed')
  assert.equal((await save(ids.one, first.rows[0].id, 1)).status, 'ok')
  assert.equal((await save(ids.two, second.rows[0].id, 2)).status, 'ok')
  assert.equal((await save(ids.two, second.rows[0].id, 3)).status, 'changed')
})

test('a second service cannot take a live writer and can recover a dead writer', async (t) => {
  const { root } = await fixture(t)
  const id = randomUUID()
  const child = () =>
    spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        "import {writerLease} from './lib/writer-lease.mjs'; process.exitCode=writerLease('codex',process.argv[1],process.argv[2])?0:2",
        id,
        root,
      ],
      { windowsHide: true },
    )
  const release = writerLease('codex', id, root)
  assert.ok(release)
  assert.equal(child().status, 2)
  release()
  assert.equal(child().status, 0)
  const recover = writerLease('codex', id, root)
  assert.ok(recover)
  recover()
})
