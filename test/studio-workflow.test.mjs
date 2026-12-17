import assert from 'node:assert/strict'
import test from 'node:test'
import { ticketTeam } from '../public/planning.js'
import { filterPrefs } from '../lib/preferences.mjs'
import { buildOffice, exchange, recap, transitions } from '../public/work.js'
import { roster } from '../public/roster.js'
import { returnStory } from '../public/return-story.js'
import { briefingMarkup, invitation } from '../public/briefing.js'
import { sameRecovery } from '../public/contracts-turn.js'
import { sameDecision, sameReply } from '../public/desk-choice.js'
import { createTour, liveStandup, nextMoment, standupMarkup } from '../public/standup.js'
import { minimumAbsence, returnWindow } from '../public/arrival.js'
import { chimeFor } from '../public/chimes.js'
import { peekFacts, usageText } from '../public/peek.js'
import { worktreeMarkup } from '../public/worktree-picker.js'
import { visibleEvidence } from '../public/history-search.js'
import { journal } from '../public/journal.js'
import { createDemo } from '../scripts/pages-api.mjs'

const now = Date.now()
const id = (n) => String(n).padStart(24, '0')
const who = (i, seat, worktree = 'alpha') => ({
  id: id(i),
  session: id(i),
  at: now - 100,
  host: 'claude',
  seat,
  worktree,
  type: 'start',
})
const data = [who(1, 1), who(2, 2), who(3, 1, 'beta'), who(4, 2, 'beta')]
const people = roster(data, {}, now)
const note = {
  id: 'report',
  worktree: 'beta',
  seat: 1,
  to: 2,
  kind: 'request',
  text: 'Please review',
  at: now - 50,
}

test('worktree-local notes follow the session across desk changes, with no fallback on a collision', () => {
  const office = buildOffice('garden', { pins: { 1: id(1), 2: id(2) } }, people, now)
  const [event] = transitions([], people, [note], [], now)
  const visit = exchange(office, event, now)
  assert.equal(visit.from, id(3))
  assert.equal(visit.to, id(4))
  const notes = recap(office, [note], false).filter((r) => r.text === note.text)
  assert.deepEqual(
    notes.map((r) => r.personId),
    [id(3)],
  )
  assert.equal(exchange(office, { ...event, worktree: 'missing' }, now), undefined)
  const ambiguous = buildOffice('garden', {}, roster([...data, who(5, 1, 'beta')], {}, now), now)
  assert.equal(exchange(ambiguous, event, now), undefined)
})

test('the review chair accepts explicit assignments and stays open to automatic arrivals only after release', () => {
  const plan = ticketTeam(3)
  assert.equal(plan.count, 5)
  assert.deepEqual(
    plan.roles.map((r) => r.room),
    ['planning', 'studio', 'studio', 'studio', 'review'],
  )
  const prefs = filterPrefs({ studio: { roles: plan.roles.map((r) => r.room), reviewSeat: 5 } }).studio
  const team = Array.from({ length: 6 }, (_, n) => who(n + 1))
  const full = buildOffice('garden', prefs, team, now)
  assert.equal(full.occupied.has(5), false)
  assert.equal(full.occupied.size, 6)
  const review = who(8, 5)
  const seated = buildOffice('garden', full.settings, [...team, review], now)
  assert.equal(seated.occupied.get(5).id, review.id)
  assert.equal(
    buildOffice('garden', seated.settings, [...team, { ...review, type: 'end' }], now).occupied.has(5),
    false,
  )
  assert.equal(buildOffice('garden', { ...prefs, pins: { 5: id(4) } }, team, now).occupied.get(5).id, id(4))
  assert.equal(filterPrefs({ studio: { roles: ['studio'], reviewSeat: 1 } }).studio.reviewSeat, undefined)
  assert.throws(() => ticketTeam(0))
  assert.throws(() => ticketTeam(49))
})

test('the return interval is measured at arrival, separate from later foreground time', () => {
  assert.equal(returnWindow(now - 5000, now).awaySince, undefined)
  assert.equal(returnWindow(now - 14 * 3600000, now).morning, true)
  const start = now - minimumAbsence
  const visited = returnWindow(start, now)
  assert.equal(visited.morning, false)
  assert.equal(returnStory({ ...visited, notes: [note], now: now + 500 }).invited, true)
  assert.equal(returnStory({ ...visited, notes: [{ ...note, at: now + 1 }], now: now + 500 }).invited, false)
  const later = returnStory({
    ...returnWindow(now - 100, now),
    reviewed: { at: now + 100 },
    notes: [note],
    now: now + 400000,
  })
  assert.equal(later.invited, false)
  assert.equal(later.partial, false)
})

test('a quick project switch keeps the return cue quiet even with older reviews', () => {
  const context = { notes: [note], now, reviewed: { at: now - 3600000, ids: [] } }
  assert.ok(returnStory(context).invited)
  const recent = returnWindow(now - minimumAbsence + 1, now)
  assert.equal(returnStory({ ...context, ...recent }).invited, false)
  assert.equal(returnStory({ ...context, ...returnWindow(now - minimumAbsence, now) }).invited, true)
  assert.deepEqual(returnWindow(now + 1, now), returnWindow(undefined, now))
})

test('tour remains frozen across live events and uses identity for framing, with fixed camera in reduced motion', () => {
  const rows = [
    { ids: ['aaa'], text: '<untrusted>', name: 'Desk 1', personId: 'one' },
    { name: 'Desk 2', text: 'Known desk', personId: 'two' },
  ]
  const tour = createTour(rows, { story: true, motion: false })
  rows[0].text = 'new'
  rows[0].ids.push('extra')
  assert.equal(tour.paused, true)
  assert.ok(nextMoment(tour, () => ({ level: 1, index: 2 }), 0, false))
  assert.equal(tour.level, 0)
  assert.equal(tour.speaker, -1)
  assert.deepEqual(tour.rows[0].ids, ['aaa'])
  const markup = standupMarkup(tour, { reviewed: { ids: [] }, motion: false, now })
  assert.doesNotMatch(markup, /<untrusted>|pauseTour|data-visit/)
  assert.match(markup, /&#60;untrusted&#62;/)
  assert.ok(nextMoment(tour, () => undefined, 0, true))
  assert.equal(tour.speaker, -1)
  assert.equal(
    nextMoment(tour, () => undefined, 0, true),
    false,
  )
})

test('morning walkthrough demonstrates a distinct live request, uncertain signal, reports and a two-part story', async () => {
  const demo = await createDemo(null, true, true)
  const read = async () => await (await demo('api/activity')).json()
  const snapshot = await read()
  const now = Date.now()
  const sessions = roster(snapshot.events, {}, now)
  const office = buildOffice('demo', {}, sessions, now)
  const story = returnStory({ ...snapshot, office, sessions, now })
  assert.ok(story.invited && story.partial)
  assert.deepEqual(
    [story.needs, story.ready, story.blocked, story.check].map((g) => g.length),
    [1, 1, 1, 1],
  )
  assert.deepEqual(
    story.moments.map((m) => m.kind),
    ['request', 'reply'],
  )
  const card = invitation(story, false, true)
  assert.match(card.heading, /Finn needs approval · GARDEN-12/)
  const html = briefingMarkup(story, { office, now, canTour: true, returnable: new Set() })
  assert.doesNotMatch(html, /Waiting for access/)
  assert.match(html, /Standup · 2 updates/)
  const p = office.occupied.get(1)
  assert.match(
    peekFacts({ office, p, local: true, metrics: snapshot.metrics[p.id] }, now).usage,
    /Context left 72%/,
  )
  const book = journal({ ...snapshot, office, sessions })
  assert.deepEqual(
    visibleEvidence(book, new Set([p.id])),
    snapshot.events.filter((e) => e.session === p.id).map((e) => e.id),
  )
  for (const m of story.moments) await demo('api/review', { body: JSON.stringify(m.ids) })
  assert.deepEqual(
    (await read()).reviewed.ids,
    story.moments.flatMap((m) => m.ids),
  )
  await demo('api/advance?from=-1')
  assert.equal((await read()).simulation.index, 0)
})

test('desk sounds are optional, avoid repeats, respect overnight quiet hours and prioritize requests', () => {
  const config = { requests: true, stops: true, quietStart: '18:00', quietEnd: '08:00' }
  for (const [hour, expected] of [
    [7, undefined],
    [8, 'request'],
    [12, 'request'],
    [18, undefined],
    [23, undefined],
  ]) {
    const date = new Date(2026, 11, 15, hour)
    const before = [who(1), who(2)].map((p) => ({ ...p, at: +date - 100 }))
    const after = before.map((p, i) => ({ ...p, at: +date, type: i ? 'waiting' : 'idle' }))
    assert.equal(chimeFor(before, after, config, date), expected)
    assert.equal(chimeFor(after, after, config, date), undefined)
    assert.equal(chimeFor(before, after, {}, date), undefined)
    assert.equal(chimeFor(before, after, { stops: true }, date), 'stop')
  }
})

test('a quota reset drops just the shared window and a stale snapshot drops both numbers', () => {
  const sample = { at: now, contextLeft: 50, used: 95, windowHours: 5, resetsAt: now + 100 }
  assert.match(usageText(sample, now), /Resets/)
  assert.equal(usageText(sample, now + 100), 'Context left 50%')
  assert.equal(usageText(sample, now + 301000), undefined)
})
test('unknown checkouts cannot inject markup and an unavailable Git repo still allows revocation', () => {
  const trees = [{ id: 'test', label: 'Missing', folder: '<script>', selected: true, missing: true }]
  const html = worktreeMarkup({ git: false, tickets: true, trees })
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, /name="tree" checked/)
  assert.match(worktreeMarkup({ git: false, tickets: true, trees: [] }), /name="tickets" checked/)
})

test('a standup pauses at a live request without copying its payload or accepting a replacement', () => {
  const rows = [
    { personId: 'one', name: 'Piper', text: 'Another update' },
    { personId: 'two', name: 'Maya', text: 'Private note' },
  ]
  const ticket = {
    id: 'desk-2',
    session: 'two',
    at: now,
    turn: 'same-turn',
    attention: 'approval',
    attentionId: 'first',
    state: 'waiting',
    topic: 'Private topic',
    prompts: [{ key: 'Private key' }],
  }
  const cards = liveStandup(rows, [ticket])
  assert.equal(cards.length, 2)
  assert.equal(cards[0].personId, 'two')
  assert.equal(cards[1].personId, 'one')
  assert.doesNotMatch(JSON.stringify(cards), /Private/)
  assert.ok(sameDecision(cards[0].request, ticket))
  for (const change of [
    { state: 'idle' },
    { attentionId: 'second' },
    { session: 'different' },
    { attention: 'question' },
    { turn: 'new' },
  ])
    assert.equal(sameDecision(cards[0].request, { ...ticket, ...change }), false)
  const tour = createTour(cards)
  assert.ok(nextMoment(tour, () => ({ level: 2, index: 0 }), 0, true))
  assert.equal(tour.level, 2)
  assert.ok(tour.paused)
  const markup = () => standupMarkup(tour, { canVisit: true, motion: true, now })
  assert.match(markup(), /data-act="openDecision"/)
  assert.doesNotMatch(markup(), /Private|first|same-turn|data-visit/)
  tour.rows[0].withdrawn = true
  assert.doesNotMatch(markup(), /openDecision|permission before/)
})

test('standup links only the same finished reply, without copying the conversation', () => {
  const source = { personId: 'one', name: 'Piper', text: 'At the desk' }
  const row = {
    id: 'desk-1',
    session: 'one',
    turn: 'opaque',
    state: 'idle',
    hasReply: true,
    topic: 'Private topic',
    messages: [{ text: 'Private text' }],
  }
  const cards = liveStandup([source], [], [row])
  assert.doesNotMatch(JSON.stringify(cards), /Private/)
  assert.equal(cards[0].text, source.text)
  const [idle] = liveStandup([{ ...source, idle: true }], [], [{ ...row, at: now }])
  assert.match(idle.text, /reply at my desk/)
  assert.equal(idle.at, now)
  assert.ok(sameReply(cards[0].reply, row))
  for (const change of [
    { state: 'working' },
    { id: 'other' },
    { session: 'other' },
    { turn: 'second' },
    { hasReply: false },
    { missing: true },
  ]) {
    assert.equal(sameReply(cards[0].reply, { ...row, ...change }), false)
  }
  const tour = createTour(cards)
  nextMoment(tour, () => undefined, 0, false)
  const markup = () => standupMarkup(tour, { canVisit: true, motion: false, now })
  assert.match(markup(), /Read reply/)
  const [reviewed] = liveStandup([source], [], [{ ...row, reviewedReply: true, head: 'Private' }])
  tour.rows[0] = reviewed
  assert.match(markup(), /Review reply/)
  assert.doesNotMatch(JSON.stringify(reviewed), /Private/)
  assert.doesNotMatch(markup(), /Private|opaque|data-visit/)
  tour.rows[0].withdrawn = true
  assert.match(markup(), /conversation moved on/)
  assert.doesNotMatch(markup(), /openReply|data-visit/)
  const [decision] = liveStandup([{ ...source, kind: 'decision' }], [], [row])
  assert.equal(decision.reply, undefined)
})

test('standup can return to a stopped desk without exposing or authorizing a checkpoint', () => {
  const row = {
    id: 'a',
    session: 'one',
    turn: 't',
    state: 'error',
    providerLimit: { kind: 'rate' },
    checkpoint: 'd'.repeat(24),
    checkpointNote: 'private request',
    topic: 'private task',
  }
  const seats = [{ personId: 'one', name: 'Iris', text: 'private task' }]
  const cards = liveStandup(seats, [], [], [row])
  assert.equal(cards.length, 1)
  assert.doesNotMatch(JSON.stringify(cards), /private/)
  const tour = createTour(cards)
  nextMoment(tour, () => undefined, 0, false)
  const show = () => standupMarkup(tour, { canVisit: true, motion: false, now })
  assert.match(show(), /openCheckpoint/)
  assert.match(show(), /Rate limit/)
  assert.doesNotMatch(show(), /data-visit|private|dddddddd/)
  const ref = cards[0].recovery
  assert.ok(sameRecovery(ref, row))
  for (const patch of [
    { session: 'other' },
    { id: 'new' },
    { turn: 'new' },
    { state: 'idle' },
    { passPending: true },
    { providerLimit: undefined },
    { checkpoint: 'e'.repeat(24) },
  ])
    assert.equal(sameRecovery(ref, { ...row, ...patch }), false)
  tour.rows[0].withdrawn = true
  assert.doesNotMatch(show(), /openCheckpoint|data-visit|stopped mid-task/)
  assert.match(show(), /moved on/)
})
