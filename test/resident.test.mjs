import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, realpath, rm, stat, symlink, access } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setImmediate } from 'node:timers/promises'
import { digest, isOpaque } from '../observer/events.mjs'
import { resident } from '../lib/resident.mjs'
import { residentStore } from '../lib/resident-store.mjs'
import { releaseWatch } from '../lib/release-watch.mjs'

const config = { source: 'claude', interval: 1, budget: 8, quiet: true, keep: 5 }
const local = (hour, day = 15) => new Date(2026, 3, day, hour).getTime()
const release = (n) => ({ tag: 'v1.0.' + n, published: local(0, 13) + n })
const status = async (desk) => (await desk.request({ action: 'status' })).watch
const act = (desk, watch, action, extra) =>
  desk.request({ action, id: watch.id, version: watch.version, ...extra })
const start = (desk, overrides) => desk.request({ action: 'start', config: { ...config, ...overrides } })
const settle = async (desk) => {
  for (let n = 0; n < 20; n++) {
    await setImmediate()
    const watch = await status(desk)
    if (watch?.state !== 'checking') return watch
  }
  assert.fail('A check stayed pending')
}

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-resident-'))
  const before = process.env.GARDEN_OFFICE_HOME
  const home = (process.env.GARDEN_OFFICE_HOME = join(root, 'home'))
  const project = digest('Private project')
  const file = join(home, 'residents', project, 'watch.json')
  const desks = []
  const reads = []
  const f = { root, home, project, file, at: local(9), reads, result: release(1) }
  f.open = async (id = project) => {
    const desk = await resident(id, {
      now: () => f.at,
      async read(...args) {
        const [source, signal, topics] = args
        assert.equal(args.length, topics === true ? 3 : 2)
        assert.ok(signal instanceof AbortSignal)
        reads.push({ source, signal, topics })
        return typeof f.result === 'function' ? f.result() : f.result
      },
    })
    desks.push(desk)
    return desk
  }
  f.desk = await f.open()
  t.after(async () => {
    await Promise.all(desks.map((d) => d.close()))
    if (before === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = before
    await rm(root, { recursive: true, force: true })
  })
  return f
}

test('no activation, storage or network before a strict watch is approved', async (t) => {
  const { desk, home, open, reads } = await fixture(t)
  await assert.rejects(open('../project'), RangeError)
  assert.deepEqual(await desk.tick(), { status: 'ok', watch: null })
  assert.equal(await status(desk), null)
  for (const input of [
    null,
    {},
    [],
    { action: 'finish' },
    { action: 'tick' },
    { action: 'status', name: 'Iris' },
    { action: 'run' },
    { action: 'start', config, url: 'other' },
  ]) {
    assert.equal((await desk.request(input)).status, 'invalid')
  }
  for (const bad of [
    { source: 'https://host.example/' },
    { interval: 2 },
    { interval: '1' },
    { budget: 13 },
    { budget: 0 },
    { budget: 1.5 },
    { quiet: 1 },
    { topics: 'true' },
    { topics: 1 },
    { topics: null },
    { topics: ['tools'] },
    { topics: true, notes: true },
    { quietDesk: 1 },
    { quietDesk: 'true' },
    { quietDesk: null },
    { quietDesk: true, topics: true, post: true },
    { keep: 3 },
    { token: 'secret' },
  ]) {
    assert.equal((await start(desk, bad)).status, 'invalid')
  }
  await assert.rejects(access(home), { code: 'ENOENT' })
  assert.equal(reads.length, 0)
  const { watch } = await start(desk)
  assert.equal(watch.state, 'waiting')
  assert.equal(watch.used, 0)
  assert.ok(isOpaque(watch.id) && isOpaque(watch.version))
  assert.equal((await start(desk)).status, 'changed')
  assert.equal((await act(desk, watch, 'run', { push: true })).status, 'invalid')
  assert.equal((await act(desk, watch, 'run', { id: digest('different') })).status, 'changed')
  assert.equal(reads.length, 0)
})

test('two servers reserve once, skip duplicates, keep only bounded release metadata and survive restart', async (t) => {
  const f = await fixture(t)
  const { desk, file, reads } = f
  const second = await f.open()
  let resolve
  f.result = () =>
    new Promise((r) => {
      resolve = r
    })
  const { watch: first } = await start(desk, { source: 'codex', keep: 1 })
  const [{ watch: checking }] = await Promise.all([desk.tick(), second.tick(), desk.tick()])
  assert.equal(checking.state, 'checking')
  assert.equal((await act(second, checking, 'run')).status, 'busy')
  assert.equal((await act(second, first, 'pause')).status, 'changed')
  assert.equal(reads.length, 1)
  assert.equal(reads[0].source, 'codex')
  assert.equal(checking.used, 1)
  assert.equal(checking.lastAttempt, f.at)
  assert.equal(checking.lastSuccess, undefined)
  resolve({ ...release(1), body: 'Private text', url: 'https://invalid.example/', token: 'credential' })
  const done = await settle(second)
  assert.equal(done.lastSuccess, f.at)
  assert.deepEqual(done.items, [{ ...release(1), at: f.at, unread: true }])
  assert.equal((await act(desk, done, 'seen', { tag: 'other' })).status, 'changed')
  const seen = (await act(desk, done, 'seen', { tag: release(1).tag })).watch
  assert.equal(seen.items[0].unread, false)
  assert.notEqual(seen.version, done.version)
  const source = await readFile(file, 'utf8')
  assert.doesNotMatch(source, /Private|credential|https|\.example|url|body|token/)
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o077, 0)
  await desk.close()
  await second.close()
  const reopened = await f.open()
  assert.deepEqual(await status(reopened), seen)
  assert.equal(await status(await f.open(digest('other project'))), null)
  await reopened.tick()
  assert.equal(reads.length, 1)
  for (const [hour, n, expected, unread] of [
    [10, 1, 1, false],
    [11, 2, 2, true],
    [12, 1, 2, true],
  ]) {
    f.at = local(hour)
    f.result = release(n)
    await reopened.tick()
    const current = await settle(reopened)
    assert.deepEqual(
      current.items.map((i) => i.tag),
      [release(expected).tag],
    )
    assert.equal(current.items[0].unread, unread)
    assert.equal(current.lastSuccess, f.at)
  }
})

test('opting in enriches only an exact release on the next check, and opting out erases every topic', async (t) => {
  const f = await fixture(t)
  const { desk, reads, file } = f
  f.result = { ...release(1), topics: ['tools'], body: 'Untrusted text' }
  await start(desk)
  await desk.tick()
  const first = await settle(desk)
  assert.deepEqual(first.items, [{ ...release(1), at: f.at, unread: true }])
  const { watch: seen } = await act(desk, first, 'seen', { tag: release(1).tag })
  const { watch: enabled } = await act(desk, seen, 'revise', { config: { ...config, topics: true } })
  assert.equal(enabled.next, first.next)
  assert.deepEqual(enabled.items, seen.items)
  assert.equal(reads.length, 1)
  f.at = local(10)
  await desk.tick()
  const enriched = await settle(desk)
  assert.deepEqual(enriched.items, [{ ...seen.items[0], topics: ['tools'] }])
  f.result = { ...release(1), published: release(2).published, topics: ['approvals'] }
  await act(desk, enriched, 'run')
  assert.deepEqual((await settle(desk)).items, enriched.items)
  f.result = { ...release(2), topics: [], body: 'Untrusted text' }
  f.at = local(11)
  await desk.tick()
  const latest = await settle(desk)
  assert.deepEqual(latest.items, [{ ...release(2), at: f.at, unread: true, topics: [] }, ...enriched.items])
  assert.doesNotMatch(await readFile(file, 'utf8'), /Untrusted|body/)
  const other = await f.open()
  assert.deepEqual(await status(other), latest)
  const { watch: disabled } = await act(other, latest, 'revise', { config: { ...config, topics: false } })
  assert.equal((await act(desk, latest, 'revise', { config: enabled.config })).status, 'changed')
  assert.deepEqual(disabled.items, [{ ...release(2), at: f.at, unread: true }, ...seen.items])
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).watch.items, disabled.items)
  f.at = local(12)
  await desk.tick()
  assert.deepEqual((await settle(desk)).items, disabled.items)
  assert.deepEqual(
    reads.map((r) => r.topics),
    [undefined, true, true, true, undefined],
  )
})

test('unknown, repeated or excessive IDs cannot enter findings or authorize checks from storage', async (t) => {
  const f = await fixture(t)
  const { desk, file } = f
  await start(desk, { topics: true })
  f.result = { ...release(1), topics: ['approvals', 'context', 'tools'] }
  await desk.tick()
  const first = await settle(desk)
  assert.deepEqual(first.items[0].topics, f.result.topics)
  const bad = ['tools', ['untrusted text'], ['tools', 'tools'], ['tools', 'review', 'context', 'approvals']]
  for (const topics of bad) {
    f.result = { ...release(2), topics }
    await act(desk, await status(desk), 'run')
    const failed = await settle(desk)
    assert.equal(failed.failed, true)
    assert.deepEqual(failed.items, first.items)
  }
  const original = JSON.parse(await readFile(file, 'utf8'))
  for (const [enabled, topics] of [...bad.map((ids) => [true, ids]), [false, ['tools']]]) {
    const data = structuredClone(original)
    data.watch.config.topics = enabled
    data.watch.items[0].topics = topics
    await writeFile(file, JSON.stringify(data))
    assert.deepEqual(await desk.tick(), { status: 'unavailable', watch: null })
  }
  assert.equal(f.reads.length, 5)
})

test('quiet hours, manual override, local midnight and missed intervals charge one attempt each', async (t) => {
  const f = await fixture(t)
  const { desk, reads } = f
  f.at = local(22)
  const { watch } = await start(desk, { budget: 1 })
  assert.equal(watch.next, local(8, 16))
  await desk.tick()
  assert.equal(reads.length, 0)
  await act(desk, watch, 'run')
  const limited = await settle(desk)
  assert.equal(limited.state, 'limited')
  assert.equal(limited.next, local(8, 16))
  assert.equal((await act(desk, limited, 'run')).status, 'limited')
  assert.equal((await act(desk, limited, 'retire')).watch, null)
  assert.doesNotMatch(await readFile(f.file, 'utf8'), /claude|v1\.0\.1|items|config/)
  const restarted = await f.open()
  const { watch: next } = await start(restarted, { budget: 1 })
  assert.notEqual(next.id, watch.id)
  assert.equal(next.used, 1)
  assert.equal(next.state, 'limited')
  f.at = local(0, 16)
  assert.equal((await status(desk)).used, 0)
  await desk.tick()
  assert.equal(reads.length, 1)
  f.at = local(8, 16)
  assert.equal((await status(desk)).next, f.at)
  await desk.tick()
  assert.equal((await settle(desk)).used, 1)
  f.at = local(14, 17)
  assert.equal((await status(desk)).state, 'overdue')
  await Promise.all([desk.tick(), restarted.tick()])
  assert.equal((await settle(desk)).used, 1)
  assert.equal(reads.length, 3)
})

test('failed and malformed reads preserve success and never expose upstream text', async (t) => {
  const f = await fixture(t)
  const { desk } = f
  await start(desk, { source: 'copilot', interval: 6 })
  await desk.tick()
  const first = await settle(desk)
  assert.equal(first.next, local(15))
  for (const [hour, result] of [
    [
      15,
      () => {
        throw Error('private diagnostic')
      },
    ],
    [21, { tag: '../bad', published: 1 }],
  ]) {
    f.at = local(hour)
    f.result = result
    await desk.tick()
    const state = await settle(desk)
    assert.equal(state.state, 'offline')
    assert.equal(state.lastSuccess, first.lastSuccess)
    assert.equal(state.lastAttempt, f.at)
    assert.deepEqual(state.items, first.items)
    assert.doesNotMatch(await readFile(f.file, 'utf8'), /diagnostic|\/bad/)
  }
  assert.equal((await status(desk)).next, local(8, 16))
  assert.equal(f.reads.length, 3)
})

test('opting out after pausing cancels a pending match and discards its late IDs', async (t) => {
  const f = await fixture(t)
  const { desk } = f
  const other = await f.open()
  let finish
  f.result = new Promise((resolve) => {
    finish = resolve
  })
  await start(desk, { topics: true })
  const { watch: checking } = await desk.tick()
  assert.equal((await act(other, checking, 'revise', { config })).status, 'busy')
  const { watch: paused } = await act(other, checking, 'pause')
  const { watch: disabled } = await act(other, paused, 'revise', { config })
  assert.equal(f.reads[0].signal.aborted, true)
  finish({ ...release(1), topics: ['delegation'] })
  await setImmediate()
  assert.deepEqual(await status(desk), disabled)
  assert.deepEqual(disabled.items, [])
  assert.equal(disabled.used, 1)
  assert.doesNotMatch(await readFile(f.file, 'utf8'), /topics|delegation/)
})

test('pause, retirement and shutdown cancel in-flight reads and discard late results', async (t) => {
  const f = await fixture(t)
  const { desk } = f
  const other = await f.open()
  let finish
  f.result = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  await start(desk)
  const { watch: first } = await desk.tick()
  const { watch: paused } = await act(other, first, 'pause')
  assert.equal(paused.state, 'paused')
  assert.equal(paused.next, undefined)
  assert.equal(f.reads[0].signal.aborted, true)
  finish(release(1))
  f.at = local(13)
  assert.equal((await act(desk, paused, 'run')).status, 'changed')
  await desk.tick()
  assert.equal(f.reads.length, 1)
  assert.deepEqual(await status(desk), paused)
  await act(desk, paused, 'resume')
  const { watch: second } = await desk.tick()
  assert.equal(second.used, 2)
  await act(other, second, 'retire')
  assert.equal(f.reads[1].signal.aborted, true)
  finish(release(2))
  assert.equal(await status(desk), null)
  await start(other)
  await other.tick()
  await desk.close()
  assert.equal(f.reads[2].signal.aborted, false)
  await other.close()
  assert.equal(f.reads[2].signal.aborted, true)
  finish(release(3))
  const reopened = await f.open()
  const restored = await status(reopened)
  assert.equal(restored.state, 'offline')
  assert.equal(restored.used, 3)
  assert.equal(restored.lastSuccess, undefined)
  assert.deepEqual(restored.items, [])
  assert.equal((await other.tick()).status, 'unavailable')
})

test('a bookmark needs an explicit boolean and an exact retained tag on a fresh watch', async (t) => {
  const f = await fixture(t)
  const { desk, reads } = f
  f.result = { ...release(1), follow: true }
  await start(desk, { quietDesk: true, keep: 1 })
  await desk.tick()
  const watch = await settle(desk)
  const { tag } = release(1)
  assert.deepEqual(watch.items, [{ ...release(1), at: f.at, unread: true }])
  for (const body of [
    { tag },
    { tag, follow: 1 },
    { tag, follow: 'false' },
    { tag: '../bad', follow: true },
    { tag: [tag], follow: true },
    { tag, follow: true, unread: false },
  ])
    assert.equal((await act(desk, watch, 'follow', body)).status, 'invalid')
  assert.equal((await act(desk, watch, 'seen', { tag, follow: true })).status, 'invalid')
  const mark = (w, follow) => act(desk, w, 'follow', { tag, follow })
  assert.equal((await mark(watch, false)).status, 'changed')
  assert.deepEqual(await status(desk), watch)
  const { watch: saved } = await mark(watch, true)
  assert.equal((await mark(watch, false)).status, 'changed')
  assert.equal((await mark(saved, true)).status, 'changed')
  assert.equal(reads.length, 1)
  f.at = local(10)
  f.result = release(2)
  await desk.tick()
  const latest = await settle(desk)
  assert.deepEqual(latest.items, [{ ...release(2), at: f.at, unread: true }])
  assert.equal((await mark(latest, true)).status, 'changed')
  assert.deepEqual(await status(desk), latest)
  assert.equal(reads.length, 2)
})

test('marking releases during a check preserves unrelated flags and the pending attempt', async (t) => {
  const f = await fixture(t)
  const { desk } = f
  await start(desk, { keep: 5 })
  for (let n = 1; n <= 5; n++) {
    f.result = release(n)
    await act(desk, await status(desk), 'run')
    await settle(desk)
  }
  let finish
  f.result = () =>
    new Promise((r) => {
      finish = r
    })
  const { watch } = await act(desk, await status(desk), 'run')
  const { watch: seen } = await act(desk, watch, 'seen', { tag: release(4).tag })
  assert.equal(seen.state, 'checking')
  assert.equal((await act(desk, watch, 'seen', { tag: release(3).tag })).status, 'changed')
  const { watch: saved } = await act(desk, seen, 'follow', { tag: release(3).tag, follow: true })
  assert.equal(saved.state, 'checking')
  finish(release(6))
  const result = await settle(desk)
  assert.deepEqual(
    result.items.map((i) => i.tag),
    [6, 5, 4, 3, 2].map((n) => release(n).tag),
  )
  assert.deepEqual(
    result.items.map((i) => i.unread),
    [true, true, false, true, true],
  )
  assert.deepEqual(
    result.items.filter((i) => i.follow).map((i) => i.tag),
    [release(3).tag],
  )
  const { watch: reduced } = await act(desk, result, 'revise', { config: { ...config, keep: 1 } })
  assert.deepEqual(reduced.items, [result.items[0]])
})

test('revising a watch preserves the desk, daily debit, outcomes and retained read state', async (t) => {
  const f = await fixture(t)
  const { desk, reads } = f
  await start(desk)
  for (const n of [1, 2]) {
    f.at = local(8 + n)
    f.result = release(n)
    await desk.tick()
    await settle(desk)
  }
  await act(desk, await status(desk), 'seen', { tag: release(2).tag })
  f.at = local(11)
  f.result = undefined
  await desk.tick()
  const before = await settle(desk)
  assert.equal(before.items.length, 2)
  assert.equal(before.failed, true)
  f.at = local(13)
  const config = { ...before.config, interval: 6, keep: 1, quiet: false }
  const { status: result, watch } = await act(desk, before, 'revise', { config })
  assert.equal(result, 'ok')
  assert.equal(watch.id, before.id)
  assert.notEqual(watch.version, before.version)
  assert.deepEqual(watch.config, config)
  assert.equal(watch.used, 3)
  assert.equal(watch.lastSuccess, local(10))
  assert.equal(watch.lastAttempt, local(11))
  assert.equal(watch.failed, true)
  assert.equal(watch.next, local(19))
  assert.deepEqual(watch.items, [{ ...release(2), at: local(10), unread: false }])
  assert.equal((await act(desk, before, 'revise', { config })).status, 'changed')
  assert.deepEqual(await status(await f.open()), watch)
  await desk.tick()
  f.at = local(14)
  const { watch: limited } = await act(desk, watch, 'revise', { config: { ...config, keep: 5, budget: 2 } })
  assert.equal(limited.state, 'limited')
  assert.equal(limited.used, 3)
  assert.deepEqual(limited.items, watch.items)
  assert.equal((await act(desk, limited, 'run')).status, 'limited')
  const { watch: restored } = await act(desk, limited, 'revise', { config })
  assert.equal(restored.next, local(19))
  assert.equal(restored.used, 3)
  const { watch: paused } = await act(desk, restored, 'pause')
  const { watch: edited } = await act(desk, paused, 'revise', { config: { ...config, interval: 1 } })
  assert.equal(edited.state, 'paused')
  assert.equal(edited.next, undefined)
  f.at = local(20)
  await desk.tick()
  assert.equal(reads.length, 3)
})

test('revision rejects source changes, stale settings, invalid input and ongoing checks', async (t) => {
  const f = await fixture(t)
  const { desk } = f
  const { watch } = await start(desk)
  for (const data of [
    {},
    { config: { ...config, source: 'codex' } },
    { config: { ...config, keep: 20 } },
    { config: { ...config, budget: 0 } },
    { config: { ...config, interval: 3 } },
    { config: { ...config, quiet: 1 } },
    { config, used: 0 },
    { config: { ...config, body: 'private' } },
  ])
    assert.equal((await act(desk, watch, 'revise', data)).status, 'invalid')
  assert.deepEqual(await status(desk), watch)
  let finish
  f.result = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  const { watch: pending } = await desk.tick()
  const update = { config: { ...config, interval: 12 } }
  assert.equal((await act(desk, pending, 'revise', update)).status, 'busy')
  assert.deepEqual(await status(desk), pending)
  finish(release(1))
  const current = await settle(desk)
  assert.equal((await act(desk, pending, 'revise', update)).status, 'changed')
  const other = await f.open()
  const pair = await Promise.all([
    act(desk, current, 'revise', update),
    act(other, current, 'revise', { config }),
  ])
  assert.deepEqual(pair.map((r) => r.status).sort(), ['changed', 'ok'])
  assert.equal(f.reads.length, 1)
})

test('the final failed check remains visible even while the daily limit is reached', async (t) => {
  const f = await fixture(t)
  await start(f.desk, { budget: 2 })
  await f.desk.tick()
  const first = await settle(f.desk)
  assert.equal(first.failed, undefined)
  f.at = local(10)
  f.result = undefined
  await f.desk.tick()
  const blocked = await settle(f.desk)
  assert.equal(blocked.state, 'limited')
  assert.equal(blocked.failed, true)
  assert.equal(blocked.lastSuccess, first.lastSuccess)
  assert.equal(blocked.lastAttempt, local(10))
  const next = await f.open()
  assert.deepEqual(await status(next), blocked)
  f.at = local(10, 16)
  f.result = release(1)
  await next.tick()
  const latest = await settle(f.desk)
  assert.equal(latest.failed, undefined)
  assert.equal(latest.lastSuccess, f.at)
  assert.equal(latest.items.length, 1)
})

test('orphaned reservations keep the debit and cannot overwrite a later manual retry', async (t) => {
  const f = await fixture(t)
  const { desk } = f
  await start(desk)
  let finish
  f.result = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  await desk.tick()
  const next = await f.open()
  f.at += 6 * 60000
  const stale = (await next.tick()).watch
  assert.equal(stale.state, 'offline')
  assert.equal(stale.failed, true)
  assert.equal(stale.used, 1)
  assert.equal(f.reads.length, 1)
  f.result = release(5)
  await act(next, stale, 'run')
  assert.equal(f.reads[0].signal.aborted, true)
  finish(release(9))
  const retried = await settle(desk)
  assert.equal(retried.state, 'waiting')
  assert.equal(retried.used, 2)
  assert.deepEqual(retried.items, [{ ...release(5), at: f.at, unread: true }])
  assert.equal(retried.failed, undefined)
})

test('switching projects while verifying a discussion leaves the original watch unchanged', async (t) => {
  const f = await fixture(t)
  const folder = join(f.root, 'project')
  await mkdir(folder)
  const epoch = new AbortController()
  const visit = { signal: epoch.signal }
  const discussion = digest('saved')
  let checks = 0
  const desk = await releaseWatch(
    folder,
    visit,
    async () => release(1),
    async (id) => {
      assert.equal(id, discussion)
      checks++
      epoch.abort()
      visit.signal = new AbortController().signal
      return true
    },
  )
  try {
    await start(desk, { quiet: false })
    const watch = await settle(desk)
    const result = await act(desk, watch, 'discussion', { discussion })
    assert.equal(checks, 1)
    assert.deepEqual(result, { status: 'unavailable', watch: null })
    assert.deepEqual(await status(desk), watch)
  } finally {
    await desk.close()
  }
})

test('a dropped project visit aborts a read and discards even a successful late response', async (t) => {
  const f = await fixture(t)
  const folder = join(f.root, 'project')
  await mkdir(folder)
  const epoch = new AbortController()
  const visit = { signal: epoch.signal }
  let started
  const reading = new Promise((resolve) => {
    started = resolve
  })
  const desk = await releaseWatch(
    folder,
    visit,
    async (source, signal) =>
      new Promise((finish) => {
        started({ signal, finish, source })
      }),
  )
  try {
    assert.equal((await start(desk, { quiet: false })).watch.state, 'checking')
    const { signal, finish, source } = await reading
    assert.equal(source, 'claude')
    epoch.abort()
    assert.equal(signal.aborted, true)
    assert.equal((await desk.request({ action: 'status' })).status, 'unavailable')
    visit.signal = new AbortController().signal
    finish(release(3))
    const next = await settle(desk)
    assert.equal(next.failed, true)
    assert.equal(next.lastSuccess, undefined)
    assert.deepEqual(next.items, [])
    assert.equal(next.used, 1)
  } finally {
    await desk.close()
  }
})

test('malformed or redirected settings never authorize a check or overwrite an unrelated file', async (t) => {
  const f = await fixture(t)
  const { desk, root, home, file } = f
  await start(desk)
  const data = JSON.parse(await readFile(file, 'utf8'))
  data.watch.config.url = 'https://invalid.example/'
  const bad = JSON.stringify(data)
  await writeFile(file, bad)
  assert.deepEqual(await desk.tick(), { status: 'unavailable', watch: null })
  assert.equal((await start(desk)).status, 'unavailable')
  assert.equal(await readFile(file, 'utf8'), bad)
  await rm(join(home, 'residents'), { recursive: true })
  const elsewhere = join(root, 'elsewhere')
  await mkdir(elsewhere)
  try {
    await symlink(elsewhere, join(home, 'residents'), process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) throw error
    t.diagnostic('Link creation is disabled on this filesystem. Only malformed settings exercised.')
    return
  }
  assert.equal((await start(desk)).status, 'unavailable')
  assert.equal((await desk.tick()).status, 'unavailable')
  await assert.rejects(access(join(elsewhere, f.project)), { code: 'ENOENT' })
  assert.equal(f.reads.length, 0)
})

test('restart preserves corrupted or foreign evidence without restoring authority', async (t) => {
  const { desk, file, reads, open } = await fixture(t)
  const { watch } = await start(desk)
  const original = await readFile(file, 'utf8')
  const data = JSON.parse(original)
  for (const damaged of [
    original.slice(0, -1),
    '',
    'null',
    JSON.stringify({ ...data, project: digest('different') }),
    JSON.stringify({ ...data, used: -1 }),
    JSON.stringify({ ...data, watch: { ...data.watch, items: [{ ...release(1), unread: true }] } }),
    ...[false, 1, 'true'].map((follow) =>
      JSON.stringify({
        ...data,
        watch: { ...data.watch, items: [{ ...release(1), at: local(9), unread: true, follow }] },
      }),
    ),
    JSON.stringify({ ...data, watch: { ...data.watch, pending: digest('pending') } }),
    JSON.stringify({ ...data, watch: { ...data.watch, discussion: 'private title' } }),
    JSON.stringify({ ...data, watch: { ...data.watch, discussion: { id: digest('saved') } } }),
    JSON.stringify({ ...data, watch: { ...data.watch, extra: 'unknown' } }),
  ]) {
    await writeFile(file, damaged)
    const reopened = await open()
    assert.deepEqual(await reopened.tick(), { status: 'unavailable', watch: null })
    assert.equal((await start(reopened)).status, 'unavailable')
    await reopened.close()
    assert.equal(await readFile(file, 'utf8'), damaged)
  }
  assert.equal(reads.length, 0)
  await writeFile(file, original)
  assert.deepEqual(await status(await open()), watch)
})

test('a competing store lock prevents the debit and never launches a read until a fresh retry', async (t) => {
  const { desk, file, reads, open } = await fixture(t)
  const { watch } = await start(desk)
  const lock = join(file, '..', '.garden-office.lock')
  const original = await readFile(file, 'utf8')
  await writeFile(lock, 'other writer', { flag: 'wx' })
  const other = await open()
  for (const request of [desk.tick(), act(other, watch, 'run')]) {
    assert.deepEqual(await request, { status: 'busy', watch: null })
  }
  assert.equal(reads.length, 0)
  assert.equal(await readFile(lock, 'utf8'), 'other writer')
  assert.equal(await readFile(file, 'utf8'), original)
  await rm(lock)
  await Promise.all([desk.tick(), other.tick()])
  assert.equal((await settle(other)).used, 1)
  assert.equal(reads.length, 1)
})

test('a failed transaction never overwrites newer bytes and cannot keep a writer after return', async (t) => {
  const { desk, project, file, reads } = await fixture(t)
  const { watch } = await start(desk)
  const store = residentStore(project)
  let latest
  await assert.rejects(
    store.transaction(async (data, save) => {
      const remote = structuredClone(data)
      remote.watch.paused = true
      remote.watch.version = digest('newer')
      latest = JSON.stringify(remote)
      await writeFile(file, latest)
      await save(data)
    }),
    /Settings changed/,
  )
  assert.equal(await readFile(file, 'utf8'), latest)
  assert.equal((await act(desk, watch, 'run')).status, 'changed')
  const detached = await store.transaction(async (data, save) => () => save(data))
  await assert.rejects(detached(), RangeError)
  await assert.rejects(
    store.transaction((data, save) => save({ ...data, project: digest('wrong') })),
    RangeError,
  )
  assert.equal((await desk.tick()).watch.state, 'paused')
  assert.equal(reads.length, 0)
  assert.equal(await readFile(file, 'utf8'), latest)
})

test('a write failure after dispatch preserves the reservation across restart without replaying the read', async (t) => {
  const f = await fixture(t)
  const { desk, reads, file } = f
  let finish
  f.result = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  await start(desk)
  await desk.tick()
  const lock = join(file, '..', '.garden-office.lock')
  await writeFile(lock, 'held', { flag: 'wx' })
  finish(release(1))
  // Drain the completion queued by the read while writes remain blocked.
  await setImmediate()
  const after = await status(desk)
  assert.equal(after.used, 1)
  assert.equal(after.state, 'checking')
  assert.deepEqual(after.items, [])
  await desk.close()
  await rm(lock)
  const next = await f.open()
  const restored = (await next.tick()).watch
  assert.deepEqual(restored, after)
  f.at += 6 * 60000
  assert.equal((await next.tick()).watch.failed, true)
  assert.equal(reads.length, 1)
})
