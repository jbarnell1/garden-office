import test from 'node:test'
import assert from 'node:assert/strict'
import { boardSeats, seatNotes } from '../public/board.js'
import { roster } from '../public/roster.js'
import { buildOffice, recap, exchange, transitions, validLink } from '../public/work.js'
import { returnStory } from '../public/return-story.js'
import { profile } from '../public/profile.js'

const now = 1_800_000_000_000
const signal = (session, seat, age = 2000, type = 'start') => ({
  id: session + age,
  host: 'codex',
  session,
  seat,
  type,
  at: now - age,
})
const note = { id: 'board-entry', seat: 1, to: 2, kind: 'review', text: 'Check the courtyard', at: now - 500 }
const base = [signal('a', 1), signal('b', 2), signal('c', 3)]
function fixture(events, pins = {}, update = note) {
  const sessions = roster(events, {}, now)
  const office = buildOffice('garden', { pins }, sessions, now)
  const board = boardSeats(sessions, events)
  const notes = [update]
  const [scene] = transitions(sessions, sessions, notes, [], now)
  const link = scene && exchange(office, scene, now, board)
  const story = returnStory({ sessions, events, office, notes, now })
  const speakers = recap(office, notes, false, board).filter((row) => row.text === update.text)
  const panel = (id) => {
    const seat = office.assigned[id]
    const p = office.occupied.get(seat)
    return profile({ p, office, board, local: true, level: 0, seat, updates: notes, now })
  }
  return { board, link, story, speakers, panel }
}

test('a pinned worker keeps the same board seat across floors in either direction', () => {
  const { link, speakers, panel, story } = fixture(base, { 1: 'c', 5: 'a', 3: 'b' })
  assert.equal(link.a.seat, 5)
  assert.equal(link.b.seat, 3)
  assert.ok(link.across)
  assert.deepEqual(
    speakers.map((row) => row.personId),
    ['a'],
  )
  assert.equal(story.moments[0].level, 1)
  assert.match(panel('a'), /Board seat 1/)
  assert.match(panel('b'), /From seat 1/)
  assert.doesNotMatch(panel('c'), /Check the courtyard/)
})

test('a board collision has no speaker or visit, and cannot take over a queued handoff', () => {
  const { link } = fixture(base)
  const { board, link: blocked, speakers, panel, story } = fixture([...base, signal('d', 1, 1000)])
  assert.equal(blocked, undefined)
  assert.deepEqual(speakers, [])
  assert.equal(story.moments[0].personId, undefined)
  for (const id of ['a', 'd']) {
    assert.doesNotMatch(panel(id), /Check the courtyard|New note/)
    assert.match(panel(id), /View board/)
  }
  assert.equal(validLink(link, [note], board), false)
  assert.equal(validLink(link, [], fixture(base).board), false)
  assert.equal(validLink(link, [note], fixture(base).board), true)
  assert.equal(validLink({ from: 'a', to: 'b' }, [], board), true)
  assert.equal(fixture([...base, signal('d', 2, 1000)]).link, undefined)
})

test('a branch change never prompts a review walk or replaces the standup activity', () => {
  const stale = { ...note, branchChanged: true }
  const { story, speakers, panel } = fixture(base, {}, stale)
  assert.deepEqual(story.moments, [])
  assert.deepEqual(speakers, [])
  assert.doesNotMatch(panel('a'), /Check the courtyard/)
  assert.deepEqual(transitions([], [], [stale], [], now), [])
  assert.equal(validLink(fixture(base).link, [stale], fixture(base).board), false)
})

test('an overlap at publication stays ambiguous even after a second claimant leaves', () => {
  const mixed = [...base, signal('d', 1, 1000)]
  assert.equal(fixture([...mixed, signal('d', 1, 200, 'end')]).link, undefined)
  assert.equal(fixture([...mixed, signal('d', 1, 800, 'end')]).link.from, 'a')
  assert.equal(fixture([...mixed, signal('d', 4, 800, 'write')]).link.from, 'a')
  assert.equal(fixture([...base, signal('a', 4, 800), signal('a', 1, 50)]).link, undefined)
})

test('the full retained window survives a busy profile, and an automatic seat never steals an explicit address', () => {
  const history = Array.from({ length: 15 }, (_, i) => signal('a', 1, 300 - i, 'read'))
  const { panel, link } = fixture([...base, ...history, signal('d', undefined, 100)], { 1: 'd' })
  assert.equal(link.from, 'a')
  assert.match(panel('a'), /Check the courtyard/)
  assert.doesNotMatch(panel('d'), /Check the courtyard|New note/)
  const unnumbered = fixture([signal('a', undefined), signal('b', 2)])
  assert.equal(unnumbered.link, undefined)
  assert.deepEqual(unnumbered.speakers, [])
})

test('a read-only seat board includes both directions on only the chosen checkout and branch', () => {
  const sent = { ...note, worktree: 'A' }
  const received = { ...sent, seat: 2, to: 1 }
  const updates = [
    sent,
    received,
    note,
    { ...sent, worktree: 'B' },
    { ...sent, branchChanged: true },
    { ...sent, seat: 3 },
  ]
  assert.deepEqual(seatNotes(updates, { worktree: 'A', seat: 1 }), [sent, received])
  assert.deepEqual(seatNotes(updates, { seat: 1 }), [note])
})

test('physical desk routing remains available for the fictional lift ride', () => {
  const office = buildOffice('sample')
  assert.ok(exchange(office, { example: true, seat: 1, target: 5 }).across)
})
