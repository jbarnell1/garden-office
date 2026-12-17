import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { projectDuty } from '../lib/project-duty.mjs'
import { dutyReader } from '../lib/project-duty-git.mjs'
import { projectDutyFixture as fixture } from '../scripts/quality/project-duty-fixture.mjs'

const hour = 3600000

test('opt-in only, strict inputs and private project state', async (t) => {
  const { home, root, request, start, file } = await fixture(t)
  assert.throws(() => projectDuty(root, '../wrong'), RangeError)
  for (const action of ['tick', 'status']) {
    assert.deepEqual(await request({ action }), { status: 'ok', duty: null })
  }
  for (const input of [
    null,
    {},
    { action: 'start', focus: 'tests', hours: '1' },
    { action: 'start', focus: 'docs', hours: 4, root },
    { action: 'start', focus: 'other', hours: 1 },
    { action: 'check' },
    { action: 'tick', version: digest(1) },
  ])
    assert.equal((await request(input)).status, 'invalid')
  await assert.rejects(access(home))
  const { duty } = await start()
  assert.ok(isOpaque(duty.version))
  assert.equal((await start()).status, 'changed')
  const record = JSON.parse(await readFile(file, 'utf8'))
  for (const raw of [
    '{',
    JSON.stringify({ ...record, project: digest('other') }),
    JSON.stringify({ ...record, used: -1 }),
    JSON.stringify({ ...record, duty: { ...record.duty, root } }),
  ]) {
    await writeFile(file, raw)
    assert.equal((await start()).status, 'unavailable')
    assert.equal(await readFile(file, 'utf8'), raw)
  }
})

test('scheduled check sees committed paths only, verifies freshness and self-resolves after follow-up docs', async (t) => {
  const { act, open, initial, start, commit, file, clock, root } = await fixture(t)
  const first = (await start('docs', 4)).duty
  assert.equal(first.baseline, initial)
  assert.equal(first.lastCheck, null)
  assert.equal(first.nextCheck, clock.at + 4 * hour)
  const to = await commit('private.js', 'private.test.js')
  await writeFile(join(root, 'private.md'), 'uncommitted')
  assert.deepEqual((await act('tick')).duty, first)
  clock.at += 8 * hour
  const duty = (await open()({ action: 'tick' })).duty
  assert.deepEqual(duty.finding, { from: initial, to, files: 2, code: 1, docs: 0, tests: 1 })
  assert.equal(duty.nextCheck, clock.at + 4 * hour)
  assert.equal(duty.remaining, 7)
  assert.deepEqual((await act('verify', duty)).duty, duty)
  assert.doesNotMatch((await readFile(file, 'utf8')) + JSON.stringify(duty), /private|original|seed|repo/)
  const head = await commit('notes.md')
  assert.deepEqual(await act('tick'), { status: 'idle' })
  const stale = (await act('status')).duty
  assert.equal(stale.finding, undefined)
  assert.equal(stale.issue, 'changed')
  for (const action of ['verify', 'dismiss']) assert.equal((await act(action, duty)).status, 'changed')
  const cleared = (await act('check', duty)).duty
  assert.equal(cleared.baseline, head)
  assert.equal(cleared.finding, undefined)
  assert.equal(cleared.issue, undefined)
})

test('version, suspension, pause, dismissal and retirement prevent stale work', async (t) => {
  const { act, open, start, commit, clock, request } = await fixture(t)
  const first = (await start('architecture')).duty
  await commit('one.js', 'two.js')
  clock.at += hour
  assert.equal((await request({ action: 'tick' }, AbortSignal.abort())).status, 'unavailable')
  assert.deepEqual((await act('status')).duty, first)
  const concurrent = await Promise.all([
    act('check', first),
    open()({ action: 'check', version: first.version }),
  ])
  assert.deepEqual(concurrent.map((v) => v.status).sort(), ['changed', 'ok'])
  const second = (await act('status')).duty
  assert.equal(second.finding.code, 2)
  const paused = (await act('pause', second)).duty
  clock.at += hour
  assert.equal(paused.finding, undefined)
  assert.deepEqual((await act('tick')).duty, paused)
  assert.equal((await act('check', paused)).status, 'changed')
  const resumed = (await act('resume', paused)).duty
  assert.equal(resumed.finding.to, second.finding.to)
  const dismissed = (await act('dismiss', resumed)).duty
  assert.equal(dismissed.baseline, second.finding.to)
  assert.equal(dismissed.finding, undefined)
  assert.equal((await act('verify', resumed)).status, 'changed')
  assert.deepEqual(await act('retire', dismissed), { status: 'ok', duty: null })
  assert.equal((await start('tests')).duty.remaining, 7)
  assert.equal((await act('retire', dismissed)).status, 'changed')
})

test('branch or folder replacement hides evidence even with identical HEAD', async (t) => {
  const { start, commit, git, act, root } = await fixture(t)
  const first = (await start('tests')).duty
  await commit('secret.py', 'notes.md')
  const second = (await act('check', first)).duty
  assert.equal(second.finding.docs, 1)
  const hidden = async () => {
    assert.deepEqual(await act('tick'), { status: 'idle' })
    const seen = (await act('status')).duty
    assert.equal(seen.finding, undefined)
    assert.equal(seen.issue, 'unavailable')
    assert.equal((await act('verify', second)).status, 'unavailable')
  }
  git('switch', '-qc', 'other')
  await hidden()
  git('switch', '-q', 'original')
  assert.deepEqual((await act('verify', second)).duty, second)
  await rename(root, root + '-old')
  await mkdir(root)
  await rename(join(root + '-old', '.git'), join(root, '.git'))
  await hidden()
  assert.equal((await act('retire', second)).status, 'ok')
})

test('suspending a visit or retiring during a comparison cannot publish a late finding', async (t) => {
  const { start, commit, act, clock, open, root, home } = await fixture(t)
  await start('tests')
  await commit('change.js')
  clock.at += hour
  // A fast Git subprocess can finish between a status read and retirement.
  // Hold a real comparison result just before the publication transaction.
  async function comparing(signal) {
    let arrive, release
    const ready = new Promise((resolve) => { arrive = resolve })
    const hold = new Promise((resolve) => { release = resolve })
    const duty = projectDuty(root, digest(root), {
      home,
      now: () => clock.at,
      createReader(path, abort) {
        const reader = dutyReader(path, abort)
        return {
          ...reader,
          async compare(reservation) {
            const result = await reader.compare(reservation)
            arrive(result)
            await hold
            return result
          },
        }
      },
    })
    const pending = duty.request({ action: 'tick' }, signal)
    const outcome = await Promise.race([ready, pending])
    assert.ok(outcome.finding)
    return { pending, release }
  }
  const controller = new AbortController()
  const first = await comparing(controller.signal)
  const reserved = (await act('status')).duty
  assert.equal(reserved.remaining, 7)
  controller.abort()
  first.release()
  assert.equal((await first.pending).status, 'unavailable')
  const after = (await open()({ action: 'tick' })).duty
  assert.equal(after.finding, undefined)
  assert.equal(after.remaining, 7)
  assert.equal(after.issue, 'unavailable')
  clock.at += hour
  const later = await comparing()
  const pending = (await act('status')).duty
  assert.equal(pending.remaining, 6)
  assert.equal((await act('retire', pending)).status, 'ok')
  later.release()
  assert.equal((await later.pending).status, 'changed')
  assert.equal((await act('status')).duty, null)
})

test('a promisor remote prevents history inspection rather than fetching missing objects', async (t) => {
  const { start, git, act, commit } = await fixture(t)
  const first = (await start()).duty
  await commit('change.js')
  git('config', 'remote.fixture.promisor', 'true')
  const second = (await act('check', first)).duty
  assert.equal(second.baseline, first.baseline)
  assert.equal(second.issue, 'unavailable')
  assert.equal(second.finding, undefined)
})

test('manual and scheduled checks share a durable eight-check budget across restart and retirement', async (t) => {
  const { act, start, clock, open } = await fixture(t)
  let duty = (await start()).duty
  for (let i = 1; i <= 8; i++) {
    duty = (await act('check', duty)).duty
    assert.equal(duty.remaining, 8 - i)
  }
  assert.equal(duty.nextCheck, clock.at + 24 * hour)
  assert.equal((await act('check', duty)).status, 'limited')
  await act('retire', duty)
  duty = (await start('docs', 1)).duty
  clock.at += 23 * hour
  assert.deepEqual((await open()({ action: 'tick' })).duty, duty)
  clock.at += hour
  assert.equal((await act('tick')).duty.remaining, 7)
})
