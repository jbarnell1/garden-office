import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServer } from '../server.mjs'
import { digest } from '../observer/events.mjs'

async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-conversation-folders-'))
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(base, 'private')
  const root = join(base, 'project')
  const other = join(base, 'sibling')
  await mkdir(root)
  await mkdir(other)
  const launches = [],
    messages = []
  let beforeFind
  const conversationAdapters = {
    async find(provider) {
      await beforeFind?.()
      return { file: 'example-' + provider, stamp: 'fixture' }
    },
    async open(provider, { cwd, emit, resumeId }) {
      const hostId = resumeId || randomUUID()
      launches.push({ cwd, provider, hostId })
      emit({ type: 'ready', hostId })
      return {
        async close() {},
        async send(text) {
          messages.push(text)
          emit({ type: 'text', text: 'Sample reply' })
          emit({ type: 'done' })
        },
      }
    },
  }
  let app
  async function restart(native = true, projectPath = root) {
    await app?.close()
    app = await startServer({ projectPath, native, conversationAdapters })
  }
  t.after(async () => {
    await app?.close()
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    await rm(base, { recursive: true, force: true, maxRetries: 3 })
  })
  await restart()
  async function post(body, route = 'conversations', status = 200) {
    const response = await fetch(app.url + 'api/' + route, {
      method: 'POST',
      headers: { origin: new URL(app.url).origin, 'x-garden': route, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    assert.equal(response.status, status)
    if (response.ok) return response.json()
  }
  const choose = (remember = false) => app.workspaces.connect(other, remember, () => true)
  const remove = (id) => app.workspaces.disconnect(id, () => true)
  const preview = (tree, opts = {}) => post({ ...plan, tree, ...opts })
  const open = (confirm, trusted = true) => post({ action: 'open', confirm, trusted })
  const catalog = () => post({ action: 'catalog' })
  return {
    post,
    choose,
    remove,
    preview,
    open,
    restart,
    catalog,
    messages,
    launches,
    other,
    onFind(callback) {
      beforeFind = callback
    },
    get app() {
      return app
    },
  }
}

const plan = { action: 'preview', name: 'Lark', provider: 'codex', remember: false, seat: 1 }

test('only a native personal conversation may use the selected independent folder', async (t) => {
  const f = await fixture(t)
  const { id } = await f.choose(true)
  assert.deepEqual((await f.catalog()).workspaces, [
    { id, label: 'sibling', path: f.other, missing: false, remembered: true },
  ])
  await f.post({ ...plan, tree: f.other }, 'conversations', 400)
  await f.post({ ...plan, tree: id, cwd: f.other }, 'conversations', 400)
  await f.post({ action: 'connect', path: f.other }, 'conversations', 400)
  assert.equal((await f.preview(digest(f.other))).status, 'changed')
  const team = await f.post(
    {
      action: 'preview',
      goal: 'Check the fixture',
      context: '',
      turns: 1,
      minutes: 5,
      members: [{ name: 'Lark', role: 'Lead', provider: 'codex', tree: id, seat: 1 }],
    },
    'team',
  )
  assert.equal(team.status, 'changed')
  const grant = await f.preview(id)
  assert.equal(grant.folder, f.other)
  assert.equal((await f.open(grant.confirm, false)).status, 'expired')
  assert.equal((await f.open(grant.confirm)).status, 'expired')
  assert.deepEqual(f.launches, [])
  const desk = await f.open((await f.preview(id)).confirm)
  assert.equal(desk.status, 'ok')
  assert.equal(f.launches[0].cwd, f.other)
  assert.equal((await f.remove(id)).status, 'busy')
  for (const action of ['review', 'delivery', 'bases', 'departure']) {
    const inspection = await f.post({ action, id: desk.id })
    assert.ok(['changed', 'unavailable'].includes(inspection.status))
  }
  assert.deepEqual(f.messages, [])
  await f.post({ action: 'close', id: desk.id })
  assert.equal((await f.remove(id)).status, 'ok')
  assert.equal((await f.preview(id)).status, 'changed')
})

test('unlinking during provider lookup cancels launch before an adapter opens', async (t) => {
  const f = await fixture(t)
  const { id } = await f.choose()
  const { confirm } = await f.preview(id)
  let removed
  f.onFind(async () => {
    removed = await f.remove(id)
  })
  const opened = await f.open(confirm)
  assert.equal(removed.status, 'ok')
  assert.deepEqual(f.launches, [])
  assert.equal(opened.status, 'changed')
})

test('a disconnected or physically replaced folder invalidates single-use launch approvals', async (t) => {
  const f = await fixture(t)
  const first = await f.choose()
  const stale = await f.preview(first.id)
  await f.remove(first.id)
  const next = await f.choose(true)
  assert.notEqual(first.id, next.id)
  assert.equal((await f.open(stale.confirm)).status, 'changed')
  const pending = await f.preview(next.id)
  await rename(f.other, f.other + '-old')
  await mkdir(f.other)
  assert.equal((await f.open(pending.confirm)).status, 'changed')
  assert.equal((await f.catalog()).workspaces[0].missing, true)
  assert.equal((await f.preview(next.id)).status, 'changed')
  assert.deepEqual(f.launches, [])
})

test('replacing the working folder after launch blocks the next turn', async (t) => {
  const f = await fixture(t)
  const link = await f.choose(true)
  const { id } = await f.open((await f.preview(link.id)).confirm)
  const { turn } = (await f.post({ action: 'status', id })).view
  await rename(f.other, f.other + '-old')
  await mkdir(f.other)
  const result = await f.post({ action: 'send', id, turn, text: 'Check this folder' })
  assert.equal(result.status, 'changed')
  assert.deepEqual(f.messages, [])
  assert.equal((await f.remove(link.id)).status, 'ok')
})

test('restart restores remembered links only in the owning desktop office', async (t) => {
  const f = await fixture(t)
  const temporary = await f.choose()
  await f.restart()
  assert.equal((await f.preview(temporary.id)).status, 'changed')
  const { id } = await f.choose(true)
  await f.restart(false)
  assert.equal(f.app.workspaces, undefined)
  assert.deepEqual((await f.catalog()).workspaces ?? [], [])
  assert.equal((await f.preview(id)).status, 'changed')
  await f.restart(true, f.other)
  assert.deepEqual((await f.catalog()).workspaces ?? [], [])
  assert.equal((await f.preview(id)).status, 'changed')
  await f.restart()
  assert.equal((await f.preview(id)).folder, f.other)
  assert.deepEqual(f.launches, [])
})

test('Recent follows the verified folder across visits, never a bare link or a same-name replacement', async (t) => {
  const f = await fixture(t)
  const { id: tree } = await f.choose()
  const { id } = await f.open((await f.preview(tree, { remember: true })).confirm)
  const { turn } = (await f.post({ action: 'status', id })).view
  assert.equal((await f.post({ action: 'send', id, turn, text: 'Example question' })).status, 'ok')
  await f.restart()
  const recent = async () => (await f.catalog()).recent[0]
  const card = await recent()
  assert.equal(card.missing, true)
  const resume = { remember: true, resume: card.id }
  assert.equal((await f.preview(null, resume)).status, 'changed')
  const saved = await f.choose(true)
  assert.notEqual(saved.id, tree)
  await f.restart()
  assert.equal((await recent()).tree, saved.id)
  assert.equal((await recent()).workspace, 'sibling')
  const second = await f.open((await f.preview(saved.id, resume)).confirm)
  assert.equal(second.status, 'ok')
  assert.equal(f.launches[0].hostId, f.launches[1].hostId)
  assert.equal(f.launches[1].cwd, f.other)
  assert.equal(f.messages.length, 1)
  await f.post({ action: 'close', id: second.id })
  await f.remove(saved.id)
  await rename(f.other, f.other + '-old')
  await mkdir(f.other)
  const replacement = await f.choose(true)
  assert.equal((await recent()).missing, true)
  assert.equal((await f.preview(replacement.id, resume)).status, 'changed')
  assert.equal(f.launches.length, 2)
})
