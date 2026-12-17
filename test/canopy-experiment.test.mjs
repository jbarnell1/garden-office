import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewSample, runSample } from '../public/canopy-experiment.js'
import { exampleWatch, sampleNote } from '../public/release-example.js'

test('each proposal has a fixed budget, independent copies and repeatable observations', () => {
  const { items } = exampleWatch()
  assert.deepEqual(
    items.map((i) => i.tag),
    ['1.4', '1.3'],
  )
  for (const { tag } of items) {
    const result = runSample(tag)
    assert.equal(result.baseline.length, 2)
    assert.equal(result.trial.length, 2)
    const before = structuredClone(result)
    result.trial[0].bookings.length = 0
    result.trial[0].offers.push('Extra')
    assert.deepEqual(result.trial[1], before.trial[1])
    assert.deepEqual(result.baseline, before.baseline)
    assert.deepEqual(runSample(tag), before)
  }
  assert.throws(() => runSample('../other'), RangeError)
})

test('the handoff gains one booking without replacing a nap or permitting overlap', () => {
  const result = runSample('1.4')
  assert.deepEqual(
    result.baseline.map((day) => day.bookings.length),
    [1, 1],
  )
  assert.deepEqual(
    result.trial.map((day) => day.bookings.length),
    [1, 2],
  )
  const before = structuredClone(result)
  assert.equal(reviewSample('1.4', result).accepted, true)
  assert.deepEqual(result, before)
  for (const tamper of [
    (r) => r.trial[1].bookings[1].start--,
    (r) => r.trial[1].bookings[0].end--,
    (r) => r.trial[0].bookings.push({ guest: 'Maya', start: 599, end: 630 }),
    (r) => r.trial[1].bookings.pop(),
    (r) => r.baseline[0].bookings.pop(),
    (r) => r.trial[0].offers.push('Maya'),
  ]) {
    const altered = structuredClone(result)
    tamper(altered)
    assert.equal(reviewSample('1.4', { ...altered, accepted: true }).accepted, false)
  }
})

test('review observes the duplicate and would accept a corrected trace for the same release', () => {
  const result = runSample('1.3')
  assert.deepEqual(
    result.baseline.map((day) => day.offers.length),
    [1, 1],
  )
  assert.deepEqual(
    result.trial.map((day) => day.offers.length),
    [1, 2],
  )
  const verdict = reviewSample('1.3', result)
  assert.equal(verdict.accepted, false)
  assert.match(verdict.evidence, /2 trial offers/)
  result.trial[1].offers.pop()
  assert.equal(reviewSample('1.3', result).accepted, true)
  result.trial[1].offers[0] = 'Theo'
  assert.equal(reviewSample('1.3', result).accepted, false)
})

test('missing, extra, wrong-version or unknown evidence never passes review', () => {
  const result = runSample('1.4')
  for (const sample of [
    undefined,
    {},
    { ...result, tag: '1.3' },
    { ...result, baseline: [] },
    { ...result, trial: [...result.trial, result.trial[0]] },
    { ...result, trial: new Array(2) },
  ])
    assert.equal(reviewSample('1.4', sample).accepted, false)
  assert.equal(reviewSample('other', { ...result, tag: 'other' }).accepted, false)
})

test('the sample checkpoint contains only the measured comparison and one read-only check', () => {
  const result = runSample('1.4')
  const before = structuredClone(result)
  assert.equal(
    sampleNote({ ...result, approval: 'private', history: 'old' }),
    [
      'Canopy 1.4 · Current → Trial',
      '9:59 · Blocked → Blocked',
      '10:00 · Blocked → Booked',
      'Check for overlap. Read both copies once. No new bookings or offers.',
    ].join('\n'),
  )
  assert.deepEqual(result, before)
  const repeat = runSample('1.3')
  assert.match(sampleNote(repeat), /Repeat · 1 offer → 2 offers/)
  repeat.trial[1].offers.pop()
  assert.match(sampleNote(repeat), /Repeat · 1 offer → 1 offer/)
  assert.equal(reviewSample('1.3', repeat).accepted, true)
})
