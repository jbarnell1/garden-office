import assert from 'node:assert/strict'
import test from 'node:test'
import { peekFacts, placePeek } from '../public/peek.js'
import { observe } from '../public/core.js'
import { buildOffice } from '../public/work.js'

const now = Date.UTC(2026, 11, 15, 8, 0)
const event = {
  id: 'request',
  session: 'aa',
  type: 'waiting',
  host: 'codex',
  model: 'gpt-preview',
  request: 'permission',
  at: now - 18000,
  ticket: 'GARDEN-12',
  worktree: 'abc',
  worktreeLabel: 'Worktree 1',
  prompt: 'keep this private',
}
const sessions = observe(
  [
    ...['start', 'read', 'write', 'test'].map((type, i) => ({ ...event, type, at: now - (5 - i) * 60000 })),
    event,
    { ...event, session: 'bb', worktree: 'different' },
    { ...event, session: 'cc', agent: 'dd', parent: 'aa', type: 'read' },
    { ...event, session: 'ee', type: 'end' },
  ],
  now,
)
const office = buildOffice('garden', {}, sessions, now)
const stage = {
  label: 'Reported ready for review',
  personId: 'aa',
  at: now - 60000,
  worktree: 'abc',
  ticket: 'GARDEN-12',
  text: 'keep this private',
}
const input = { p: sessions[0], local: true, office, stage, seat: 1, zone: 'intake' }

test('peek uses a confirmed worktree and stage, keeping a waiting request distinct from notes', () => {
  const card = peekFacts(input, now)
  assert.equal(card.age, '18s ago')
  assert.equal(card.source, 'Codex · gpt-preview')
  assert.equal(card.ticket, 'GARDEN-12')
  assert.equal(card.state, 'Approval requested')
  assert.equal(card.stage, 'Reported ready for review · 1m ago')
  assert.equal(card.team, 'Worktree 1 · 2 agents · 1 helper')
  assert.deepEqual(
    card.timeline.map((row) => row.title),
    ['Approval requested', 'Testing', 'Editing'],
  )
  assert.doesNotMatch(JSON.stringify(card), /keep this private|abc|different/)
  for (const changed of [{ worktree: 'other' }, { personId: 'ee' }, { ticket: 'GARDEN-13' }]) {
    const other = peekFacts({ ...input, stage: { ...stage, ...changed } }, now)
    assert.equal(other.stage, undefined)
  }
})

test('fictional, stale and disconnected previews cannot inherit live urgency or notes', () => {
  const demo = peekFacts({ ...input, local: false }, now)
  assert.equal(demo.state, 'Sorting planting requests')
  assert.equal(demo.source, 'Example · Claude Code · Sonnet')
  assert.doesNotMatch(JSON.stringify(demo), /GARDEN-12|approval|ready for review|ago/i)
  for (const state of [{ disconnected: true }, { p: { ...input.p, type: 'stale' } }]) {
    const card = peekFacts({ ...input, ...state }, now)
    assert.equal(card.urgent, undefined)
    assert.equal(card.stage, undefined)
    assert.equal(card.ticket, undefined)
    assert.equal(card.team, undefined)
  }
})

test('a shared window has its own label and unavailable or stale metrics disappear', () => {
  const metrics = { at: now, contextLeft: 42, used: 61, windowHours: 5 }
  const withMetrics = (overrides) => peekFacts({ ...input, metrics: { ...metrics, ...overrides } }, now)
  assert.equal(withMetrics().usage, 'Context left 42% · Shared 5h limit 61% used')
  assert.equal(withMetrics({ windowHours: 0, contextLeft: 0 }).usage, 'Context left 0%')
  assert.equal(withMetrics({ contextLeft: 132 }).usage, 'Shared 5h limit 61% used')
  assert.equal(withMetrics({ at: now - 360000 }).usage, undefined)
  assert.equal(peekFacts(input, now).usage, undefined)
})

test('a preview stays on screen without covering the name or face, including near the edges', () => {
  for (const [vw, vh] of [
    [320, 568],
    [390, 844],
    [720, 330],
    [1366, 768],
  ]) {
    for (const [x, y] of [
      [10, 18],
      [vw / 2, vh / 2],
      [vw - 10, vh - 18],
    ]) {
      const anchor = { left: x - 40, top: y - 12, right: x + 40, bottom: y + 12, width: 80, height: 24 }
      for (const height of [158, 300]) {
        const { left, top, max } = placePeek(anchor, 298, height, vw, vh, true)
        const bottom = top + Math.min(max ?? vh - 20, height)
        assert.ok(left >= 10 && top >= 10 && left + 298 <= vw - 10 && bottom <= vh - 10)
        assert.ok(
          left >= anchor.right ||
            left + 298 <= anchor.left ||
            bottom <= anchor.top ||
            top >= anchor.bottom + 60,
        )
      }
    }
  }
})

test('a roster preview can move out of the way of the same worker on the right edge', () => {
  const roster = { left: 831, right: 1099, top: 335, bottom: 385, width: 268, height: 50 }
  const label = { left: 575, right: 647, top: 360, bottom: 388, width: 72, height: 28 }
  const { left, top } = placePeek(roster, 298, 225, 1120, 800, false, label)
  assert.ok(left + 298 <= roster.left)
  assert.ok(top + 225 <= label.top || top >= label.bottom + 60)
})
