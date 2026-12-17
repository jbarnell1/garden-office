import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { resident } from '../lib/resident.mjs'
import { readRelease } from '../lib/release-reader.mjs'
import { digest } from '../observer/events.mjs'
import { releaseOffice } from '../public/release-office.js'
import { catchUpDraft } from '../public/release-draft.js'
import { buildOffice, recap } from '../public/work.js'

// Local wall time throughout, including the midnight budget and 08:00 wake.
const local = (hour, minute = 0, day = 16) => new Date(2026, 11, day, hour, minute).getTime()
const morning = local(8, 0, 17)
const config = { source: 'codex', interval: 1, budget: 7, quiet: true, topics: true, keep: 5 }
const releases = [
  { tag: 'v1.0.0', published: local(7, 45), body: 'Tools for worktrees' },
  { tag: 'v1.1.0', published: local(11, 10), body: 'Changes to approvals' },
  { tag: 'v1.2.0', published: local(14, 40), body: 'Agent teams' },
]

test('Iris works a simulated 8–5 day and keeps one notebook through the following morning', async (t) => {
  const home = await mkdtemp(join(await realpath(tmpdir()), 'iris-day-'))
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = home
  const project = digest('office')
  const discussion = digest('private saved thread')
  const requests = []
  let now = local(7, 59)
  // Only the clock, GitHub response and explicit Recent lookup are simulated.
  async function get(url) {
    requests.push({ url, at: now })
    if (now === local(10)) return new Response(null, { status: 503 })
    const release = releases.findLast((r) => r.published <= now)
    return Response.json({
      tag_name: release.tag,
      published_at: new Date(release.published).toISOString(),
      draft: false,
      prerelease: false,
      body: release.body,
    })
  }
  const open = () =>
    resident(project, {
      now: () => now,
      read: (source, signal, topics) => readRelease(source, signal, get, topics),
      canDiscuss: (id) => id === discussion,
    })
  let desk, peer
  async function close() {
    await Promise.all([desk?.close(), peer?.close()])
  }
  t.after(async () => {
    try {
      await close()
    } finally {
      if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
      else process.env.GARDEN_OFFICE_HOME = previous
      await rm(home, { recursive: true, force: true, maxRetries: 3 })
    }
  })
  const status = async () => (await desk.request({ action: 'status' })).watch
  async function restart() {
    const before = desk && (await status())
    await close()
    desk = await open()
    peer = await open()
    if (before) assert.deepEqual(await status(), before)
  }
  async function change(action, extra) {
    const { id, version } = await status()
    const result = await desk.request({ action, id, version, ...extra })
    assert.equal(result.status, 'ok', action)
    return result.watch
  }
  // Exercise each awake minute between events. Both instances race on the
  // important ticks, just as two project windows can wake together.
  async function advance(to) {
    const count = requests.length
    for (now += 60000; now < to; now += 60000) {
      const tick = await desk.tick()
      assert.equal(tick.status, 'ok')
      assert.equal(requests.length, count, 'Unexpected dispatch at ' + new Date(now))
    }
    assert.equal(now, to)
  }
  const iris = releaseOffice({})
  async function poll(used, state, announcement) {
    for (const result of await Promise.all([desk.tick(), peer.tick(), desk.tick()]))
      assert.equal(result.status, 'ok')
    let watch
    for (let n = 0; n < 20; n++) {
      await setImmediate()
      watch = await status()
      if (watch.state !== 'checking') break
    }
    assert.equal(watch.used, used)
    assert.equal(watch.state, state)
    assert.equal(watch.discussion, discussion)
    iris.sync(watch, iris.revision)
    const office = buildOffice('workday', {}, [iris.person()], now)
    assert.deepEqual(
      recap(office, [], false).map((row) => row.release),
      announcement ? [announcement] : [],
    )
    return watch
  }

  await restart()
  assert.equal((await desk.request({ action: 'start', config })).status, 'ok')
  await change('discussion', { discussion })
  assert.equal((await poll(0, 'waiting')).next, local(8))
  await advance(local(8))
  await poll(1, 'waiting', 'v1.0.0')
  const seen = await change('seen', { tag: 'v1.0.0' })
  await advance(local(9))
  assert.deepEqual((await poll(2, 'waiting')).items, seen.items)
  await advance(local(10))
  const failed = await poll(3, 'offline')
  assert.equal(failed.failed, true)
  assert.equal(failed.lastSuccess, local(9))
  assert.equal(failed.lastAttempt, local(10))
  assert.deepEqual(failed.items, seen.items)
  await advance(local(10, 15))
  await restart()
  now = local(12, 35) // Asleep for two scheduled checks.
  const overdue = await status()
  assert.equal(overdue.state, 'overdue')
  assert.equal(overdue.next, local(11))
  assert.equal(overdue.failed, true)
  const awake = await poll(4, 'waiting', 'v1.1.0')
  assert.equal(awake.failed, undefined)
  assert.equal(awake.next, local(13, 35))
  await change('follow', { tag: 'v1.1.0', follow: true })
  await change('seen', { tag: 'v1.1.0' })
  await advance(local(12, 50))
  await change('pause')
  await advance(local(14))
  assert.equal((await poll(4, 'paused')).next, undefined)
  await change('resume')
  await poll(5, 'waiting')
  await advance(local(15))
  await poll(6, 'waiting', 'v1.2.0')
  await restart()
  const notebook = await change('seen', { tag: 'v1.2.0' })
  await advance(local(16))
  assert.equal((await poll(7, 'limited')).next, morning)
  await advance(local(17))
  const limited = await poll(7, 'limited')
  assert.equal(
    (await desk.request({ action: 'run', id: limited.id, version: limited.version })).status,
    'limited',
  )
  assert.deepEqual(limited.items, notebook.items)

  now = local(23, 59)
  await poll(7, 'limited')
  now = local(0, 0, 17)
  assert.equal((await poll(0, 'waiting')).next, morning)
  await restart()
  now = local(7, 59, 17)
  await poll(0, 'waiting')
  now = morning
  const tomorrow = await poll(1, 'waiting')
  assert.deepEqual(tomorrow.items, notebook.items)
  assert.deepEqual(
    tomorrow.items.map((item) => [item.tag, item.at, item.topics]),
    [
      ['v1.2.0', local(15), ['delegation']],
      ['v1.1.0', local(12, 35), ['approvals']],
      ['v1.0.0', local(8), ['worktrees']],
    ],
  )
  assert.equal(catchUpDraft(tomorrow, 'new', now), undefined)
  const draft = catchUpDraft(tomorrow, 'follow', now)
  assert.deepEqual(draft.text.match(/https:\/\/\S+/g), [
    'https://github.com/openai/codex/releases/tag/v1.1.0',
  ])
  assert.deepEqual(
    requests,
    [local(8), local(9), local(10), local(12, 35), local(14), local(15), local(16), morning].map((at) => ({
      at,
      url: 'https://api.github.com/repos/openai/codex/releases/latest',
    })),
  )
})
