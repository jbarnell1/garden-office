import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, realpath, rename, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startServer } from '../server.mjs'
import { conversationHistory } from '../lib/conversation-history.mjs'
import { conversationLocation } from '../lib/conversations.mjs'
import { digest } from '../observer/events.mjs'

const config = { source: 'copilot', interval: 6, budget: 4, keep: 5, quiet: false }
const start = { action: 'start', config }
const status = { action: 'status' }
const release = { tag: 'v1.2.3', published: Date.UTC(2026, 0, 3) }
const act = ({ id, version }, action) => ({ id, version, action })

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-resident-api-'))
  const projectPath = join(root, 'office')
  const home = process.env.GARDEN_OFFICE_HOME
  const reads = []
  let app
  const close = async () => {
    await app?.close()
    app = undefined
  }
  t.after(async () => {
    try {
      await close()
    } finally {
      if (home === undefined) delete process.env.GARDEN_OFFICE_HOME
      else process.env.GARDEN_OFFICE_HOME = home
      await rm(root, { recursive: true, force: true, maxRetries: 3 })
    }
  })
  process.env.GARDEN_OFFICE_HOME = join(root, 'state')
  await mkdir(projectPath)
  async function open(options = { projectPath }) {
    await close()
    app = await startServer({
      ...options,
      async residentRead(source, signal, topics) {
        reads.push(source)
        assert.ok(signal instanceof AbortSignal)
        return {
          ...release,
          body: 'Private release body',
          url: 'https://outside.invalid/',
          ...(topics === true && { topics: ['worktrees'] }),
        }
      },
    })
    return app
  }

  async function request(input, options = {}) {
    const { origin } = new URL(app.url)
    const { method = 'POST', route = 'api/resident', token = true } = options
    const headers = { origin, 'x-garden': 'resident', 'content-type': 'application/json' }
    for (const [key, value] of Object.entries(options.headers ?? {})) {
      if (value === null) delete headers[key]
      else headers[key] = value
    }
    const body = method === 'GET' ? undefined : (options.raw ?? JSON.stringify(input))
    const response = await fetch((token ? app.url : origin + '/') + route, { method, headers, body })
    const text = await response.text()
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.status, options.code ?? 200)
    if (response.ok) return JSON.parse(text)
  }
  const activity = async () => {
    const response = await fetch(app.url + 'api/activity')
    assert.equal(response.status, 200)
    return response.json()
  }
  async function latest() {
    for (let i = 0; i < 20; i++) {
      const watch = (await activity()).resident
      if (watch?.state !== 'checking') return watch
    }
    assert.fail('The synthetic release did not settle')
  }
  return { root, projectPath, reads, close, open, request, activity, latest }
}

test('Example and rehearsal cannot activate a watch or disclose an existing watch', async (t) => {
  const { open, projectPath, request, reads, activity, latest } = await fixture(t)
  await open()
  assert.equal((await request(start)).status, 'ok')
  assert.equal((await latest()).items[0].tag, release.tag)
  for (const mode of [{ exampleRoot: projectPath }, { projectPath, rehearsal: { status: () => ({}) } }]) {
    await open(mode)
    await request(status, { code: 403 })
    await request(start, { code: 403 })
    assert.ok(!Object.hasOwn(await activity(), 'resident'))
  }
  assert.deepEqual(reads, [config.source])
})

test('resident requires the private route, origin, action header and bounded allowlisted requests', async (t) => {
  const { open, request, reads } = await fixture(t)
  await open()
  for (const options of [
    { method: 'GET' },
    { method: 'PUT' },
    { token: false },
    { route: 'api/resident?source=codex' },
    { headers: { origin: null } },
    { headers: { origin: 'https://outside.invalid' } },
    { headers: { 'x-garden': null } },
    { headers: { 'x-garden': 'conversations' } },
  ])
    await request(start, { ...options, code: 403 })
  await request(start, { route: 'api/resident/extra', code: 405 })
  await request(start, { raw: '{', code: 400 })
  await request(start, { raw: Uint8Array.of(0xff), code: 400 })
  await request(start, { raw: JSON.stringify(start).padEnd(1025), code: 413 })
  for (const bad of [
    null,
    [],
    { action: 'tick' },
    { action: 'finish', release },
    { ...start, path: 'elsewhere' },
    { ...start, config: { ...config, source: 'https://outside.invalid' } },
    { ...start, config: { ...config, source: 'constructor' } },
    { ...start, config: { ...config, headers: {} } },
    { ...start, config: { ...config, budget: 13 } },
  ])
    assert.deepEqual(await request(bad), { status: 'invalid', watch: null })
  assert.deepEqual(await request(status), { status: 'ok', watch: null })
  assert.deepEqual(reads, [])
})

test('one release reaches activity, survives reopening and retires only from a fresh view', async (t) => {
  const { open, projectPath, request, reads, latest } = await fixture(t)
  await open()
  assert.equal(await latest(), null)
  assert.equal((await request(start)).status, 'ok')
  const watch = await latest()
  assert.equal(watch.used, 1)
  assert.equal(watch.state, 'waiting')
  assert.deepEqual(watch.items, [{ ...release, at: watch.lastSuccess, unread: true }])
  assert.doesNotMatch(JSON.stringify(watch), /Private release body|outside\.invalid/)
  assert.equal((await request(start)).status, 'changed')
  const seen = await request({ ...act(watch, 'seen'), tag: release.tag })
  assert.equal(seen.watch.items[0].unread, false)
  assert.equal((await request(act(watch, 'retire'))).status, 'changed')

  const app = await open({ projectPath, native: true })
  assert.deepEqual(await latest(), seen.watch)
  assert.deepEqual(reads, [config.source])
  await app.setResting(true)
  await request(act(seen.watch, 'run'), { code: 423 })
  assert.ok(await app.setResting(false))
  assert.deepEqual(await request(act(seen.watch, 'retire')), { status: 'ok', watch: null })
  assert.equal(await latest(), null)
  await open()
  assert.equal(await latest(), null)
  assert.deepEqual(reads, [config.source])
})

test('an explicit opt-in reaches the bound reader and legacy settings remove topics from activity', async (t) => {
  const { open, request, reads, latest } = await fixture(t)
  await open()
  assert.equal((await request({ action: 'start', config: { ...config, topics: true } })).status, 'ok')
  const watch = await latest()
  assert.deepEqual(watch.items, [{ ...release, at: watch.lastSuccess, unread: true, topics: ['worktrees'] }])
  const disabled = await request({ ...act(watch, 'revise'), config })
  assert.deepEqual(disabled.watch.items, [{ ...release, at: watch.lastSuccess, unread: true }])
  assert.deepEqual(await latest(), disabled.watch)
  assert.deepEqual(reads, [config.source])
})

test('quiet desk and local bookmarks survive restart without affecting reads or the schedule', async (t) => {
  const { open, request, reads, latest } = await fixture(t)
  await open()
  await request({ action: 'start', config: { ...config, topics: true } })
  const first = await latest()
  const { watch: quiet } = await request({
    ...act(first, 'revise'),
    config: { ...first.config, quietDesk: true },
  })
  assert.deepEqual(quiet, { ...first, version: quiet.version, config: { ...first.config, quietDesk: true } })
  const mark = (watch, follow) => request({ ...act(watch, 'follow'), tag: release.tag, follow })
  const { watch: saved } = await mark(quiet, true)
  assert.deepEqual(saved, { ...quiet, version: saved.version, items: [{ ...first.items[0], follow: true }] })
  await open()
  assert.deepEqual(await latest(), saved)
  const { watch: seen } = await request({ ...act(saved, 'seen'), tag: release.tag })
  assert.deepEqual(seen.items, [{ ...first.items[0], unread: false, follow: true }])
  const { watch: restored } = await request({
    ...act(seen, 'revise'),
    config: { ...seen.config, quietDesk: false },
  })
  assert.deepEqual(restored.items, seen.items)
  assert.equal((await mark(seen, false)).status, 'changed')
  const { watch: cleared } = await mark(restored, false)
  assert.deepEqual(cleared.items, [{ ...first.items[0], unread: false }])
  assert.equal(cleared.next, first.next)
  assert.equal(cleared.used, 1)
  assert.deepEqual(await latest(), cleared)
  assert.deepEqual(reads, [config.source])
})

test('a private discussion link needs an exact saved thread in this project and a present folder', async (t) => {
  const { open, request, root, projectPath, latest, reads } = await fixture(t)
  const { folder } = await conversationLocation({ path: projectPath })
  const history = conversationHistory(digest(projectPath))
  const foreign = conversationHistory(digest('different-project'))
  const card = {
    provider: 'codex',
    name: 'Finch',
    topic: 'Private title',
    folder,
    seat: 1,
    model: '',
    at: Date.now(),
  }
  const hostId = randomUUID()
  await foreign.remember({ ...card, hostId: randomUUID() })
  const [outside] = await foreign.list()
  await history.remember({ ...card, hostId: randomUUID(), folder: digest('disconnected') })
  await history.remember({ ...card, hostId })
  const [saved, missing] = await history.list()
  let calls = 0
  const options = {
    projectPath,
    conversationAdapters: {
      find() {
        calls++
        throw Error()
      },
      open() {
        calls++
        throw Error()
      },
    },
  }
  await open(options)
  await request(start)
  const first = await latest()
  const link = (w, discussion) => request({ ...act(w, 'discussion'), discussion })
  for (const bad of [undefined, '', 'Finch', hostId, [saved.id], { id: saved.id }])
    assert.equal((await link(first, bad)).status, 'invalid')
  for (const id of [outside.id, missing.id, digest('unknown')])
    assert.equal((await link(first, id)).status, 'changed')
  const { watch: linked } = await link(first, saved.id)
  assert.deepEqual(linked, { ...first, version: linked.version, discussion: saved.id })
  assert.notEqual(linked.version, first.version)
  assert.equal((await link(first, null)).status, 'changed')
  assert.equal((await latest()).discussion, undefined)
  const file = join(root, 'state', 'residents', digest(projectPath, folder), 'watch.json')
  const raw = await readFile(file, 'utf8')
  assert.doesNotMatch(raw, /Finch|Private title|hostId|codex/)
  assert.ok(!raw.includes(hostId))
  await open(options)
  assert.deepEqual((await request(status)).watch, linked)
  const { watch: cleared } = await link(linked, null)
  assert.deepEqual(cleared, { ...first, version: cleared.version })
  assert.deepEqual(await history.list(), [saved, missing])
  const { watch: restored } = await link(cleared, saved.id)
  await history.forget(saved.id)
  await history.remember({ ...card, hostId: randomUUID() })
  assert.deepEqual((await request(status)).watch, restored)
  const { watch: detached } = await link(restored, null)
  assert.equal((await link(detached, saved.id)).status, 'changed')
  assert.equal((await request(status)).watch.discussion, undefined)
  assert.equal(calls, 0)
  assert.deepEqual(reads, [config.source])
})

test('a replacement folder at the same path cannot inherit the old desk or use its controls', async (t) => {
  const { open, projectPath, root, request, reads, latest, activity } = await fixture(t)
  await open()
  assert.equal((await request(start)).status, 'ok')
  const first = await latest()
  await rename(projectPath, join(root, 'original'))
  await mkdir(projectPath)
  const blocked = { status: 'unavailable', watch: null }
  assert.deepEqual(await request(status), blocked)
  assert.deepEqual(await request(act(first, 'run')), blocked)
  assert.ok(!Object.hasOwn(await activity(), 'resident'))
  await open()
  assert.equal(await latest(), null)
  assert.equal((await request(act(first, 'run'))).status, 'changed')
  assert.deepEqual(reads, [config.source])
})
