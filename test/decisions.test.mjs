import test from 'node:test'
import assert from 'node:assert/strict'
import { boardSeats } from '../public/board.js'
import { roster } from '../public/roster.js'
import { buildOffice, recap, transitions } from '../public/work.js'
import { openDecisions, staleDecisions } from '../public/decisions.js'
import { answerDecision, deskDecision, noteList } from '../public/desk-notes.js'
import { returnStory, copyBriefing } from '../public/return-story.js'
import { invitation, briefingMarkup } from '../public/briefing.js'
import { createTour, nextMoment, standupMarkup } from '../public/standup.js'

const now = 1_800_000_000_000
const signal = (session, seat, age = 2000) => ({
  id: session + age,
  host: 'codex',
  session,
  seat,
  type: 'start',
  at: now - age,
})
const base = [signal('first', 1), signal('reporter', 8)]
const ask = {
  id: 'request',
  kind: 'request',
  seat: 8,
  to: 'owner',
  text: 'Private <script>lamp</script>',
  at: now - 900,
}
const reply = {
  id: 'answer',
  kind: 'reply',
  seat: 'owner',
  to: 8,
  replyTo: 'request',
  text: 'Private answer',
  at: now - 500,
}
const two = { ...ask, id: 'second', at: now - 600 }
function room(notes, events = base) {
  const sessions = roster(events, {}, now)
  const office = buildOffice('garden', { pins: { 1: 'first', 5: 'reporter' } }, sessions, now)
  const board = boardSeats(sessions, events)
  const rows = recap(office, notes, false, board)
  const story = returnStory({ office, sessions, events, notes, now, awaySince: now - 3600_000 })
  const briefing = briefingMarkup(story, {
    office,
    now,
    returnable: new Map([['reporter', 'privateTerminal']]),
  })
  return { office, board, rows, story, sessions, briefing }
}

test('owner decisions close only by request ID, direction, chronology and board', () => {
  assert.deepEqual(openDecisions([ask, two, reply]), [two])
  assert.deepEqual(openDecisions([{ ...reply, at: ask.at }, ask]), [])
  assert.deepEqual(openDecisions([{ ...ask, branchChanged: true }]), [])
  for (const change of [
    { worktree: 'other' },
    { kind: 'status' },
    { seat: 1 },
    { to: 3 },
    { replyTo: 'another' },
    { branchChanged: true },
    { at: ask.at - 1 },
  ]) {
    assert.deepEqual(openDecisions([ask, { ...reply, ...change }]), [ask])
  }
})

test('a standup visits the actual questioner before routine notes, with no new approval or agent-to-agent scene', () => {
  const notes = [
    ask,
    two,
    { id: 'report', at: now - 100, kind: 'status', seat: 8, text: 'Newer routine note' },
  ]
  const { story, sessions, board, rows, briefing } = room(notes)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].kind, 'decision')
  assert.equal(rows[0].id, ask.id)
  assert.equal(rows[0].seat, 5)
  assert.equal(rows[0].personId, 'reporter')
  assert.equal(rows[0].level, 1)
  assert.equal(story.decisions.length, 2)
  assert.equal(story.moments[0].kind, 'decision')
  assert.equal(story.moments.filter((row) => row.kind === 'decision').length, 1)
  assert.deepEqual(story.needs, [])
  assert.deepEqual(transitions(sessions, sessions, [ask, reply], [], now), [])
  assert.match(invitation(story, false, false).heading, /2 desk questions/)
  assert.doesNotMatch(briefing, /Private|data-return|data-preview|approval/)
  assert.match(briefing, /data-visit="reporter"/)
  assert.match(briefing, /data-decision="request"/)
  assert.doesNotMatch(copyBriefing(story.decisions, story, now), /Private/)
  const reporter = sessions.find((p) => p.id === 'reporter')
  assert.match(deskDecision(reporter, notes, board, true), /data-decision="request"/)
  assert.equal(deskDecision(reporter, notes, board, false), '')
  const tour = createTour(rows)
  nextMoment(tour, (id) => (id === 'reporter' ? { level: 1, index: 0 } : undefined), 0, true)
  assert.equal(tour.level, 1)
  assert.equal(tour.speaker, 0)
  const markup = standupMarkup(tour, { reviewed: { ids: [] }, now, motion: true, canVisit: true })
  assert.match(markup, /Question for you/)
  assert.match(markup, /data-decision="request"/)
  assert.doesNotMatch(markup, /<script>|reviewMoment|approval/)
  assert.equal(staleDecisions(tour, notes, board), false)
  assert.equal(staleDecisions(tour, [...notes, reply], board), true)
  assert.equal(staleDecisions(tour, [], board), true)
})

test('answered questions stay in the inbox and never become a worker quote, reminder, or staged visit', () => {
  const notes = [ask, reply]
  const { story, rows } = room(notes)
  assert.deepEqual(story.moments, [])
  assert.deepEqual(story.decisions, [])
  assert.equal(invitation(story, false, false).visible, false)
  assert.doesNotMatch(JSON.stringify(rows), /Private/)
  const settings = { writableBoard: () => true, clockText: () => '' }
  const history = noteList(notes, settings)
  assert.match(history, /Owner → Seat 8/)
  assert.match(history, /Private answer/)
  assert.doesNotMatch(history, /data-reply|data-decision|<script>/)
  assert.match(noteList([ask], settings), /data-decision="request"/)
  assert.doesNotMatch(noteList([ask], { ...settings, scope: { seat: 8 } }), /data-decision/)
  assert.doesNotMatch(noteList([ask], { ...settings, hosted: true }), /data-decision/)
  assert.doesNotMatch(noteList([{ ...ask, linked: true }], settings), /data-decision/)
})

test('a seat collision never assigns a human decision to a worker and an old branch has no current request', () => {
  const { story, rows, briefing, board } = room([ask], [...base, signal('second', 8)])
  assert.equal(story.decisions[0].personId, undefined)
  assert.doesNotMatch(briefing, /data-visit|data-return/)
  assert.deepEqual(story.moments, [])
  assert.doesNotMatch(JSON.stringify(rows), /Private/)
  assert.ok(staleDecisions(createTour(room([ask]).rows), [ask], board))
  const moved = room([ask], [...base, signal('second', 8, 100)])
  assert.deepEqual(moved.story.decisions, [])
  assert.deepEqual(room([{ ...ask, branchChanged: true }]).story.decisions, [])
  const linked = room([{ ...ask, linked: true }])
  assert.doesNotMatch(linked.briefing, /data-decision/)
  assert.match(linked.briefing, /Open this checkout/)
})

test('an open reply draft cannot follow a board switch, a concurrent answer or revoked write access', async (t) => {
  const old = globalThis.document
  t.after(() => {
    if (old === undefined) delete globalThis.document
    else globalThis.document = old
  })
  const field = { focus() {}, value: 'Keep this local.' }
  const button = { disabled: false }
  const status = {}
  const form = {
    isConnected: true,
    elements: { namedItem: () => field },
    querySelector: (selector) => (selector === 'button' ? button : status),
  }
  globalThis.document = { getElementById: () => form }
  let notes = [ask],
    writable = true
  const requests = []
  const sheet = (_title, markup) => assert.doesNotMatch(markup, /<script>|Keep this local/)
  const request = (...args) => {
    requests.push(args)
    return { ok: false }
  }
  answerDecision(ask.id, { notes: () => notes, canWrite: () => writable, sheet, request })
  const submit = () => form.onsubmit({ preventDefault() {} })
  for (const change of [
    [],
    [ask, reply],
    [{ ...ask, worktree: 'new' }],
    [{ ...ask, text: 'replaced' }],
    [{ ...ask, seat: 2 }],
  ]) {
    notes = change
    await submit()
    assert.match(status.textContent, /no longer/)
  }
  notes = [ask]
  writable = false
  await submit()
  assert.deepEqual(requests, [])
  writable = true
  await submit()
  assert.equal(requests.length, 1)
  const [url, options] = requests[0]
  assert.equal(url, 'api/updates')
  assert.deepEqual(JSON.parse(options.body), {
    enabled: true,
    seat: 'owner',
    to: 8,
    kind: 'reply',
    replyTo: 'request',
    text: field.value,
  })
})
