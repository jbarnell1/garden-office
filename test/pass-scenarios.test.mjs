import test from 'node:test'
import assert from 'node:assert/strict'
import { events, evaluateTrace } from '../scripts/quality/pass-scenarios.mjs'

const blocked = { passed: true, opens: 0, sends: 0, successes: 0 }
const delivered = { passed: true, opens: 1, sends: 1, successes: 1 }

test('only finite traces of recognized event names can start a trial', async () => {
  assert.ok(Object.isFrozen(events))
  assert.equal(new Set(events).size, events.length)
  assert.ok(events.every((event) => /^[a-z]{1,16}$/.test(event)))
  for (const steps of [
    'pass',
    null,
    {},
    [],
    Array(1),
    Array(11).fill('pass'),
    Object.defineProperty([], 0, { get: () => assert.fail('Unexpected property access') }),
    [null],
    [false],
    [2],
    [['race']],
    [{ action: 'pass' }],
    ['pass', 'constructor'],
    [' pass'],
    ['PASS'],
    ['pass\n'],
    ['pass();'],
  ])
    await assert.rejects(evaluateTrace(steps), RangeError)
})

test('the approved checkpoint moves once across concurrent submissions and stale desk actions', async () => {
  for (const steps of [
    ['pass'],
    ['replay', 'replay'],
    ['race', 'pass', 'race', 'replay'],
    ['interrupt', 'finish', 'pass', 'send', 'stage', 'close', 'suspend', 'replace', 'race', 'replay'],
  ])
    assert.deepEqual(await evaluateTrace(steps), delivered, steps.join(' '))
})

test('stale turns, files, changed executable, switch, decline and close block all launches', async () => {
  for (const steps of [
    ['send'],
    ['send', 'finish'],
    ['send', 'interrupt'],
    ['stage'],
    ['replace'],
    ['suspend'],
    ['close'],
    ['decline'],
    ['send', 'stage', 'finish', 'send', 'finish'],
  ])
    assert.deepEqual(await evaluateTrace([...steps, 'race', 'replay']), blocked, steps.join(' '))
})

test('startup failure and uncertain send consume the grant without retries or success claims', async () => {
  for (const submit of ['race', 'pass']) {
    const steps = [submit, 'replay', 'race']
    assert.deepEqual(await evaluateTrace(['fail', ...steps]), { ...blocked, opens: 1 })
    assert.deepEqual(await evaluateTrace(['ambiguous', ...steps]), { ...delivered, successes: 0 })
  }
})

test('parallel projects have separate host faults and use a snapshot of the validated events', async () => {
  const input = ['pass']
  const runs = [evaluateTrace(input), evaluateTrace(['replace', 'pass']), evaluateTrace(['fail', 'pass'])]
  input.unshift('stage')
  assert.deepEqual(await Promise.all(runs), [delivered, blocked, { ...blocked, opens: 1 }])
})

// Reviewed traces proposed by the first completed Claude Code relay round.
// Keep replaying them offline. No test requires an account or a connection.
test('a new source turn invalidates even concurrent and faulted handoff attempts', async () => {
  for (const steps of [
    ['send', 'pass', 'interrupt', 'replay'],
    ['send', 'interrupt', 'pass', 'replay'],
    ['send', 'finish', 'race', 'replay'],
    ['send', 'stage', 'finish', 'fail', 'pass', 'replay'],
    ['send', 'finish', 'ambiguous', 'pass', 'replay', 'race'],
  ])
    assert.deepEqual(await evaluateTrace(steps), blocked)
  assert.deepEqual(await evaluateTrace(['interrupt', 'pass', 'replay', 'send', 'finish']), delivered)
})

test('a new attachment or project switch blocks replay despite faults and competing requests', async () => {
  for (const steps of [
    ['stage', 'pass', 'replay', 'race'],
    ['suspend', 'stage', 'suspend', 'pass', 'replay'],
    ['stage', 'suspend', 'fail', 'pass', 'replay'],
    ['stage', 'suspend', 'ambiguous', 'race', 'replay'],
    ['stage', 'replace', 'decline', 'pass', 'race'],
    ['suspend', 'suspend', 'pass', 'replay', 'stage', 'race'],
  ])
    assert.deepEqual(await evaluateTrace(steps), blocked)
})
