import assert from 'node:assert/strict'
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { conversations } from '../lib/conversations.mjs'
import { projectKey } from '../observer/project.mjs'

// A disposable reservation project and two in-memory provider adapters.
// Neither a prompt nor a provider reply is ever evaluated as a program.
const brief = 'Build a six-slot booking fixture and check the current overlap rule.'
const evidence = 'Saved 21 bookings. Matching only start times misses Marmalade’s 9:15 booking.'
const next = 'Keep all 21 bookings. Change the rule to half-open intervals and verify every pair.'
const bookings = []
for (let start = 0; start < 6; start++)
  for (let end = start + 1; end <= 6; end++) bookings.push({ start, end })

// Evaluate the project's saved configuration against an independent oracle.
// Two intervals clash exactly when both occupy the same discrete time slot.
function mismatches({ rule, intervals }) {
  assert.equal(intervals.length, 21)
  let count = 0
  for (const a of intervals)
    for (const b of intervals) {
      const actual = rule === 'half-open' ? a.start < b.end && b.start < a.end : a.start === b.start
      const expected = [0, 1, 2, 3, 4, 5].some((t) => a.start <= t && t < a.end && b.start <= t && t < b.end)
      if (actual !== expected) count++
    }
  return count
}

async function experiment(t, loseReceipt) {
  const path = await mkdtemp(join(await realpath(tmpdir()), 'garden-bookings-'))
  const file = join(path, 'calendar.json')
  const read = async () => JSON.parse(await readFile(file, 'utf8'))
  const project = await projectKey(path)
  const sources = async () => [{ path, row: { current: true, id: project } }]
  const visits = []
  const app = conversations({ sources }, project, {
    history: {
      async flush() {},
      async list() {
        return []
      },
    },
    async find(provider) {
      return { file: provider, stamp: 'sample' }
    },
    async open(provider, { emit, cwd, resumeId }) {
      const visit = { provider, cwd, resumeId, messages: [] }
      visits.push(visit)
      const hostId =
        provider === 'codex' ? '00000000-0000-4000-8000-000000000001' : '00000000-0000-4000-8000-000000000002'
      emit({ type: 'ready', hostId })
      return {
        async close() {
          visit.closed = true
        },
        async send(text) {
          visit.messages.push(text)
          if (provider === 'codex') {
            if (visit.messages.length === 1) {
              await writeFile(file, JSON.stringify({ rule: 'same-start', intervals: bookings }), {
                flag: 'wx',
              })
              emit({ type: 'text', text: evidence })
              emit({ type: 'done' })
            } else {
              emit({ type: 'text', text: 'Incomplete private thought' })
              emit({ type: 'error', text: 'Example limit', providerLimit: { kind: 'usage' } })
            }
            return
          }
          const saved = await read()
          if (saved.rule !== 'same-start') throw Error('Already changed')
          await writeFile(file, JSON.stringify({ ...saved, rule: 'half-open' }))
          if (loseReceipt) throw Error('Lost acknowledgement after the edit')
          emit({ type: 'text', text: 'I updated the rule.' })
          emit({ type: 'done' })
        },
      }
    },
  })
  t.after(async () => {
    await app.close()
    await rm(path, { recursive: true, force: true, maxRetries: 3 })
  })
  const request = (action, body) => app.request({ action, ...body })
  const view = async (id) => (await request('status', { id })).view
  const desk = { name: 'Iris', topic: 'Window seat', seat: 2, tree: null }
  const plan = await request('preview', { ...desk, provider: 'codex', remember: false })
  const { id } = await request('open', { confirm: plan.confirm, trusted: true })
  const send = async (text) => request('send', { id, text, turn: (await view(id)).turn })
  assert.equal((await send(brief)).status, 'ok')
  const done = await view(id)
  assert.equal(done.hasReply, true)
  const saved = await read()
  assert.deepEqual(saved.intervals, bookings)
  assert.ok(mismatches(saved) > 0)
  assert.equal((await send('Private unfinished request')).status, 'ok')
  const stopped = await view(id)
  assert.equal(stopped.state, 'error')
  assert.equal(stopped.providerLimit.kind, 'usage')
  assert.ok(!stopped.hasReply && stopped.checkpoint)
  assert.ok(stopped.checkpointNote.includes(brief) && stopped.checkpointNote.includes(evidence))
  assert.doesNotMatch(stopped.checkpointNote, /private|unfinished|incomplete/i)
  assert.deepEqual(await read(), saved)

  const text = stopped.checkpointNote + '\n\n' + next
  const body = { id, turn: stopped.turn, text, provider: 'claude', remember: false }
  assert.notEqual((await request('previewPass', body)).status, 'preview')
  const recover = stopped.checkpoint
  const prepare = () => request('previewPass', { ...body, recover })
  const denied = await prepare()
  assert.equal(denied.status, 'preview')
  assert.equal((await request('pass', { confirm: denied.confirm, trusted: false })).status, 'expired')
  assert.equal(visits.length, 1)
  const reviewed = await prepare()
  assert.equal(reviewed.status, 'preview')
  const pass = () => request('pass', { confirm: reviewed.confirm, trusted: true })
  const [arrival, duplicate] = await Promise.all([pass(), pass()])
  assert.equal(duplicate.status, 'expired')
  assert.equal((await pass()).status, 'expired')
  assert.equal(arrival.status, loseReceipt ? 'uncertain' : 'ok')
  assert.equal(visits.length, 2)
  assert.equal(visits[0].closed, true)
  assert.deepEqual(visits[1].messages, [text])
  assert.equal(visits[1].provider, 'claude')
  assert.equal(visits[1].cwd, path)
  assert.equal(visits[1].resumeId, undefined)
  const changed = await read()
  assert.deepEqual(changed.intervals, saved.intervals)
  assert.equal(mismatches(changed), 0)
  if (loseReceipt) {
    const catalog = await request('catalog')
    assert.equal(catalog.passWarnings[0].id, arrival.id)
    assert.equal(visits[1].closed, true)
  } else {
    const iris = await view(arrival.id)
    for (const key of Object.keys(desk)) assert.equal(iris[key], desk[key])
    assert.equal(iris.previousCharacter, done.character)
    assert.equal(iris.previousProvider, 'codex')
    assert.equal(iris.provider, 'claude')
    assert.equal(iris.providerLimit, undefined)
    assert.equal(iris.checkpoint, undefined)
  }
}

test('Iris recovers a completed checkpoint after a limit and fixes all 441 booking pairs', (t) =>
  experiment(t, false))
test('an edit can survive a lost receipt without a second delivery or a false success', (t) =>
  experiment(t, true))
