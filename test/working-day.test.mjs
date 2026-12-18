import test from 'node:test'
import assert from 'node:assert/strict'
import { claimWriter, claimedElsewhere, releaseWriter } from '../lib/conversation-writers.mjs'
import { advice, residentMoment, staffingMoment } from '../public/staffing-advice.js'
import { toggleAnswer } from '../public/answer-options.js'
test('one writer survives a duplicate attempt, including its cleanup', () => {
  const a = { provider: 'claude', id: 'first', hostId: 'thread' }
  const b = { ...a, id: 'second' },
    c = { ...b, provider: 'codex' }
  try {
    assert.ok(claimWriter(a))
    assert.ok(claimWriter(a))
    assert.ok(claimWriter(c))
    assert.equal(claimWriter(b), false)
    releaseWriter(b)
    assert.ok(claimedElsewhere(b.provider, b.hostId, b))
    releaseWriter(a)
    assert.ok(claimWriter(b))
  } finally {
    for (const x of [a, b, c]) releaseWriter(x)
  }
})
test('multi-answer keeps comma labels and additional instructions intact', () => {
  const a = toggleAnswer('later', [], 'Red, white')
  const b = toggleAnswer(a.text, a.selected, 'Blue')
  assert.equal(b.text, 'Red, white, Blue, later')
  assert.deepEqual(toggleAnswer(b.text, b.selected, 'Red, white'), {
    selected: ['Blue'],
    text: 'Blue, later',
  })
})
test('only explicit evidence suggests changing a role and never changes it automatically', () => {
  const profile = Object.freeze({
    name: 'Orla',
    role: 'Reader',
    id: '1',
    preference: 'normal',
    useful: 0,
    duplicate: 0,
    rework: 0,
  })
  assert.equal(advice(profile), undefined)
  assert.equal(advice({ ...profile, useful: 2 }), undefined)
  assert.equal(advice({ ...profile, useful: 3 }).action, 'preferred')
  assert.equal(advice({ ...profile, rework: 3 }).action, 'clarify')
  assert.equal(advice({ ...profile, duplicate: 5 }).action, 'on-call')
  const waiting = Object.freeze({ ...profile, preference: 'on-call', duplicate: 5 })
  assert.equal(advice(waiting).action, 'retired')
  assert.equal(staffingMoment([profile, waiting]).profile, waiting.id)
  assert.equal(advice({ ...waiting, preference: 'retired' }), undefined)
  assert.equal(residentMoment(profile), undefined)
  assert.equal(residentMoment({ ...profile, resident: { tag: '1.2' } }).release, '1.2')
})
