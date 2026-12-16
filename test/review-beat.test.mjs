import assert from 'node:assert/strict'
import test from 'node:test'
import { reviewChanges, addReviewBeat } from '../public/review-beat.js'
import { createTour, standupMarkup } from '../public/standup.js'

const target = { tree: 'opaque', number: 42, demo: false, scope: 'private-id', repo: 'private/project' }
const time = { awaySince: 200, returnedAt: 300200 }
const trees = [{ id: 'opaque', label: 'Worktree 1' }]
const result = (at, checks, overrides) => ({
  target,
  mode: 'following',
  result: { status: 'matched', at, checks, review: 'REVIEW_REQUIRED', ...overrides },
})
const first = result(100, { passed: 6, pending: 1 })
const next = result(300240, { passed: 7 })

test('a private comparison survives a pause but reports only a new verified result', () => {
  const observe = reviewChanges()
  assert.equal(observe(first), undefined)
  for (const mode of ['paused', 'reading', 'retry']) assert.equal(observe({ target, mode }), undefined)
  const beat = observe(next)
  assert.match(beat.text, /6 to 7/)
  assert.doesNotMatch(JSON.stringify(beat), /private|approved/i)
  assert.equal(observe(result(361000, { passed: 7 })), beat)
  assert.equal(observe(result(421000, { passed: 7 }, { partial: true })), undefined)
  assert.equal(observe(result(481000, { passed: 7, skipped: 1 })), undefined)
  assert.match(observe(result(541000, { failed: 1 })).text, /attention/)
  assert.match(
    observe(result(601000, { failed: 1 }, { review: 'CHANGES_REQUESTED' })).text,
    /changes requested/,
  )
  assert.equal(observe({ mode: 'stopped', reason: 'changed' }), undefined)
  assert.equal(observe(next), undefined)
  assert.equal(observe(), undefined)
  assert.equal(observe(first), undefined)
})

test('a checked PR can fill one slot after a long absence, without attributing it to a worker', () => {
  const observe = reviewChanges()
  observe(first)
  const beat = observe(next)
  const watch = { ...next, beat }
  const pair = [{ name: 'Maya' }, { name: 'Theo' }]
  const story = { moments: [...pair] }
  addReviewBeat(story, watch, time, new Set(), trees)
  const { moments } = story
  assert.equal(story.invited, true)
  assert.deepEqual(moments.slice(0, 2), pair)
  assert.equal(moments.length, 3)
  assert.equal(moments[2].personId, undefined)
  assert.equal(moments[2].ids, undefined)
  const tour = createTour(moments, { story: true })
  tour.index = 2
  const html = standupMarkup(tour, { canOpenReview: true, now: 301000 })
  assert.match(html, /6 to 7/)
  assert.match(html, /Review desk/)
  assert.ok(!html.includes('private') && !html.includes('opaque'))
  assert.doesNotMatch(standupMarkup(tour, { canOpenReview: false, now: 301000 }), /Review desk/)
  for (const [arrival, seen, sources] of [
    [{}, new Set(), trees],
    [{ ...time, awaySince: 300 }, new Set(), trees],
    [{ ...time, returnedAt: 400000 }, new Set(), trees],
    [time, new Set([beat.id]), trees],
    [time, new Set(), []],
    [time, new Set(), [{ ...trees[0], missing: true }]],
  ]) {
    const quiet = { moments: [] }
    addReviewBeat(quiet, watch, arrival, seen, sources)
    assert.deepEqual(quiet, { moments: [] })
  }
  const full = { moments: [...pair, { name: 'Ben' }] }
  addReviewBeat(full, watch, time, new Set(), trees)
  assert.equal(full.moments.length, 3)
  assert.equal(full.moments[2].name, 'Ben')
})
