import test from 'node:test'
import assert from 'node:assert/strict'
import { readTrial } from '../public/relay-story.js'
import { measure } from '../scripts/quality/relay-cases.mjs'
import { events } from '../public/contracts-relay.js'

const sample = { at: 1797486368000, prior: 4 }
const blocked = { passed: true, trace: ['stage', 'pass', 'replay', 'race'], opens: 0, sends: 0, successes: 0 }
const report = (rows, extra) => JSON.stringify({ ...sample, rows, ...extra })

test('a report explains the first decisive event and one-shot sends from a real simulated run', async () => {
  const rows = await measure([
    blocked.trace,
    ['pass', 'stage', 'replace', 'replay'],
    ['fail', 'pass', 'send', 'close'],
    ['ambiguous', 'race', 'suspend', 'pass'],
    ['decline', 'finish', 'stage', 'replay'],
    ['send', 'interrupt', 'finish', 'pass'],
  ])
  const { cases } = readTrial(report(rows))
  assert.equal(cases.length, 6)
  assert.ok(cases.every((item) => !item.review && item.steps.every(Boolean)))
  for (const [i, reason] of [
    /file/,
    /changed providers/,
    /failed to start/,
    /acknowledgement/,
    /declined/,
    /stale/,
  ].entries())
    assert.match(cases[i].title, reason)
  assert.equal(cases[3].totals, 'Startup attempts 1 · Sends 1 · Confirmed 0')
  assert.deepEqual(readTrial(report([])).cases, [])
})
test('a forged success cannot conceal inconsistent totals and a reported failure remains visible', () => {
  const { cases } = readTrial(
    report([
      { ...blocked, sends: 2 },
      { ...blocked, trace: ['replace', 'pass', 'replay', 'race'], passed: false },
    ]),
  )
  assert.ok(cases.every((item) => item.review))
  assert.match(cases[0].finding, /disagree/)
  assert.match(cases[1].finding, /failure/)
})
test('the reader rejects paths, claims, unexpected text, invalid counters and oversized files', () => {
  for (const raw of [
    '{',
    ' '.repeat(16385),
    null,
    JSON.stringify([blocked]),
    report([blocked], { path: 'private' }),
    report([blocked], { prior: 61 }),
    report([blocked], { at: 'yesterday' }),
    report([blocked, blocked]),
    report(Array(9).fill(blocked)),
  ])
    assert.throws(() => readTrial(raw))
  for (const patch of [
    { passed: 'yes' },
    { opens: -1 },
    { sends: 1.5 },
    { successes: 21 },
    { provider: 'claude' },
    { trace: ['close', 'pass', 'race', '<script>'] },
    { trace: ['close', 'send', 'send', 'finish'] },
    { trace: ['pass'] },
    { trace: Array(11).fill('race') },
  ])
    assert.throws(() => readTrial(report([{ ...blocked, ...patch }])))
  for (const event of events) {
    const { cases } = readTrial(report([{ ...blocked, trace: [event, 'pass', 'race', 'replay'] }]))
    assert.ok(cases[0].title && cases[0].steps.every((s) => typeof s === 'string' && s))
  }
})

test('trial outcomes accept old reports without guessing a reason and label verified counts as reported', () => {
  const base = { at: sample.at, state: 'unconfirmed', calls: 3, verified: 16 }
  const read = (patch) => readTrial(JSON.stringify({ ...base, ...patch })).summary
  assert.match(read({}).rule, /no reason/)
  assert.match(read({}).totals, /reported as passed 16/)
  assert.match(read({ reason: 'timeout' }).rule, /ran out of time/)
  assert.match(read({ reason: 'response' }).finding, /Never retry/)
  for (const state of ['complete', 'review', 'no new cases', 'stopped', 'unconfirmed']) {
    const summary = read({ state })
    assert.equal(typeof summary.title, 'string')
    assert.equal(summary.review, !['complete', 'no new cases'].includes(state))
  }
  for (const patch of [
    { state: 'complete', reason: 'record' },
    { state: 'stopped', reason: 'format' },
    { state: 'complete', calls: 0, verified: 4 },
    { state: 'complete', calls: 3, verified: 5 },
    { calls: 9 },
    { calls: 1, verified: 13 },
    { calls: 1, verified: -1 },
    { verified: 4.5 },
    { reason: 'constructor' },
    { reason: ['format'] },
    { state: '__proto__' },
    { message: 'private' },
    { reason: '<script>' },
    { rows: [blocked] },
  ])
    assert.throws(() => read(patch))
})
