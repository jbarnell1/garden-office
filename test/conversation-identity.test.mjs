import test from 'node:test'
import assert from 'node:assert/strict'
import { digest } from '../observer/events.mjs'
import { filterPrefs } from '../lib/preferences.mjs'
import { append, beginFollowUp, followUpReport, hostEvent, overview } from '../lib/conversation-state.mjs'
import { conversationKey } from '../lib/conversation-history.mjs'
import { applyPresence } from '../public/desk-chat.js'
import { decisionLabel, providerChoices, providerName, waitingConversations } from '../public/desk-choice.js'
import { conversationName, conversationWorker, dress, roster } from '../public/roster.js'
import { dressedLook, faceOf, outfit } from '../public/wardrobe.js'
import { buildOffice } from '../public/work.js'

const now = 1_800_000_000_000
const row = (id, options = {}) => ({
  id: digest('visit', id),
  session: digest('session', id),
  character: digest('character', id),
  tree: null,
  state: 'idle',
  name: 'Robin',
  provider: 'codex',
  at: now,
  ...options,
})
const style = { name: 'Brook', role: 'Garden planner', sprite: 4, knit: 'Sage' }
const people = (rows, prefs, history = [], previous = [], trees = []) =>
  roster(applyPresence(history, rows, trees), prefs, now, previous, (id) =>
    rows.find((r) => r.session === id && r.state !== 'closed'),
  )
const person = (rows, session) => rows.find((p) => p.id === session)

test('the saved cast contains only an opaque thread key and explicit style fields', () => {
  const thread = {
    ...row('memory'),
    prompts: new Map(),
    folder: digest('checkout'),
    hostId: '01234567-abcd-4000-8000-0123456789ab',
    topic: 'Private task',
    messages: [{ type: 'text', text: 'Sensitive contents' }],
  }
  assert.equal(conversationWorker(overview(thread)), undefined)
  const live = overview({ ...thread, confirmed: true })
  const key = conversationWorker(live)
  assert.equal(key, 'chat:' + conversationKey(thread))
  const name = 'A'.repeat(32)
  const cast = {
    [key]: { ...thread, ...style, name },
    ['chat:' + thread.hostId]: style,
    ['chat:' + thread.topic]: style,
  }
  const prefs = JSON.parse(JSON.stringify(filterPrefs({ studio: { cast } })))
  assert.deepEqual(prefs.studio.cast, { [key]: { ...style, name } })
  assert.equal(conversationName(live, prefs.studio.cast), name)
  for (const change of [{ provider: 'claude' }, { folder: digest('replaced') }, { hostId: 'other' }]) {
    const other = overview({ ...thread, ...change, confirmed: true })
    assert.equal(conversationName(other, prefs.studio.cast), thread.name)
  }
})

test('live, resumed and Recent names resolve through the same verified character only', () => {
  const first = row('one')
  const cast = { ['chat:' + first.character]: style }
  const recent = { provider: first.provider, id: first.character, name: first.name }
  const resume = { ...first, id: digest('next visit'), seat: 12 }
  for (const r of [first, resume, recent]) {
    assert.equal(conversationWorker(r), 'chat:' + first.character)
    assert.equal(conversationName(r, cast), style.name)
    assert.equal(conversationName(r, {}), first.name)
  }
  for (const r of [
    { ...first, state: 'closed' },
    { ...first, provider: 'unknown' },
    { ...first, character: 'invalid' },
    { ...first, character: first.character + ':codex1' },
    { ...first, state: 'starting', id: first.character, character: undefined },
  ]) {
    assert.equal(conversationWorker(r), undefined)
    assert.equal(conversationName(r, cast), first.name)
  }
  assert.equal(conversationWorker(undefined), undefined)
})

test('a watched session never shares a name with somebody opened here, and keeps the one it gets', () => {
  const ivy = row('mine', { name: 'Ivy', provider: 'claude' })
  const start = (id, at = now) => ({ id: digest('e', id), session: digest(id), host: 'claude', type: 'read', at })
  const named = (list) => Object.fromEntries(list.map((p) => [p.id, p.name]))
  const alone = people([], {}, [start('a')])
  assert.equal(alone[0].name, 'Ivy')
  const both = people([ivy], {}, [start('a')])
  const { [ivy.session]: mine, [digest('a')]: theirs } = named(both)
  assert.equal(mine, 'Ivy')
  assert.notEqual(theirs, 'Ivy')
  const face = person(both, digest('a')).sprite
  assert.notEqual(face, person(both, ivy.session).sprite)
  // More people arrive, then the conversation closes. Nobody is renamed.
  const crowd = people([ivy], {}, [start('a'), ...[1, 2, 3, 4, 5].map((n) => start('n' + n))], both)
  assert.equal(new Set(crowd.map((p) => p.name)).size, 7)
  assert.equal(person(crowd, digest('a')).name, theirs)
  const later = people([], {}, [start('a')], crowd)
  assert.equal(later[0].name, theirs)
  assert.equal(later[0].sprite, face)
  // A name somebody chose is theirs to repeat.
  const cast = { studio: { cast: { claude1: { name: 'Ivy', sprite: 2 } } } }
  assert.equal(person(people([ivy], cast, [start('a')]), digest('a')).name, 'Ivy')
})

test('Copilot appears only when installed and has a separate verified desk identity', () => {
  assert.deepEqual(providerChoices(['claude']), ['claude', 'codex'])
  assert.deepEqual(providerChoices(['copilot']), ['claude', 'codex', 'copilot'])
  assert.equal(providerName('copilot'), 'Copilot')
  assert.equal(providerName('constructor'), 'Agent')
  const agent = row('acp', { provider: 'copilot' })
  const key = 'chat:' + agent.character
  const cast = { [key]: style, copilot1: { ...style, name: 'Observed' } }
  const host = { host: 'copilot', session: digest('hook'), at: now, type: 'start' }
  const roster = people([agent], { studio: { cast } }, [host])
  assert.equal(person(roster, agent.session).worker, key)
  assert.equal(person(roster, agent.session).name, style.name)
  assert.equal(person(roster, host.session).name, 'Observed')
})

test('waiting conversations cycle by desk, excluding stale, recent, missing and inactive entries', () => {
  const a = row('a', { state: 'waiting', attention: 'approval' })
  const b = row('b', { state: 'waiting', attention: 'question', at: now + 1 })
  const c = row('c', { state: 'waiting', attention: 'approval', at: now + 2 })
  const rows = [
    c,
    a,
    b,
    { ...a, state: 'closed' },
    { ...a, state: 'idle' },
    { ...a, missing: true },
    { ...b, state: undefined },
    { ...b, attention: undefined },
    { ...b, attention: 'unknown' },
  ]
  assert.equal(decisionLabel(a), 'Permission request')
  assert.equal(decisionLabel(b), 'Question')
  assert.deepEqual(waitingConversations(rows), [a, b, c])
  assert.deepEqual(waitingConversations(rows, a.id), [b, c, a])
  assert.deepEqual(waitingConversations(rows, c.id), [a, b, c])
  assert.equal(rows[0], c)
})

test('restarting in reverse order keeps edits with the exact conversation and never consumes a host slot', () => {
  const a = row('a')
  const b = row('b')
  const host = { host: 'codex', session: digest('observer'), at: now, type: 'start' }
  const prefs = {
    custom: { [b.session]: { ...style, name: 'Legacy' } },
    studio: {
      cast: {
        codex1: { name: 'Ordinary', role: 'Editor', sprite: 1, knit: 'Marigold' },
        [conversationWorker(a)]: style,
      },
    },
  }
  const before = JSON.stringify(prefs)
  const first = people([a, b], prefs, [host])
  const resumed = [
    { ...b, id: digest('new B') },
    { ...a, id: digest('new A') },
  ]
  for (const rows of [first, people(resumed, prefs, [host]), people(resumed, prefs, [host], first)]) {
    const saved = person(rows, a.session)
    assert.equal(saved.name, style.name)
    assert.equal(saved.role, style.role)
    assert.equal(saved.knit, style.knit)
    assert.equal(saved.sprite, style.sprite)
    assert.equal(saved.id, a.session)
    assert.equal(saved.history.length, 1)
    assert.equal(person(rows, b.session).name, b.name)
    assert.equal(person(rows, b.session).knit, undefined)
    assert.equal(person(rows, b.session).role, 'Session')
    assert.equal(person(rows, host.session).worker, 'codex1')
    assert.equal(person(rows, host.session).name, 'Ordinary')
  }
  assert.equal(JSON.stringify(prefs), before)
  const cleared = people([a], {}, [], first)[0]
  assert.equal(cleared.name, a.name)
  assert.equal(cleared.knit, undefined)
  assert.equal(cleared.role, 'Session')
})

test('opening placeholders, recycled seats, child sessions and changed checkout bindings cannot inherit a private character', () => {
  const saved = row('private', { provider: 'claude' })
  const cast = { [conversationWorker(saved)]: style, seat2: style, claude1: style }
  const opening = row('opening', {
    provider: 'claude',
    state: 'starting',
    session: saved.character,
    id: saved.character,
    character: undefined,
  })
  const placeholder = people([opening], { studio: { cast } })[0]
  assert.equal(placeholder.worker, undefined)
  assert.equal(placeholder.name, opening.name)
  assert.equal(placeholder.knit, undefined)

  const linked = row('linked', { provider: 'claude', tree: digest('other checkout') })
  cast[linked.tree + ':seat2'] = style
  const trees = [{ id: linked.tree, label: 'Worktree 2' }]
  const seat = {
    host: 'claude',
    worktree: linked.tree,
    linked: true,
    session: linked.session,
    type: 'start',
    seat: 2,
    at: now - 1,
  }
  const rows = people([linked], { studio: { cast } }, [seat], [], trees)
  assert.equal(rows[0].name, linked.name)
  assert.equal(rows[0].worker, conversationWorker(linked))
  assert.equal(rows[0].knit, undefined)

  const prefs = { studio: { cast: { [conversationWorker(saved)]: style } } }
  const base = { host: 'claude', session: saved.session, type: 'start', at: now }
  for (const event of [
    { ...base, host: 'codex' },
    { ...base, linked: true, worktree: linked.tree },
    { ...base, agent: saved.session, parent: 'other' },
  ]) {
    const [p] = roster([event], prefs, now, [], () => saved)
    assert.notEqual(p.name, style.name)
    assert.notEqual(p.role, style.role)
    assert.equal(p.knit, roster([event], {}, now)[0].knit)
  }
  const [p] = roster([base], prefs, now, [], () => ({ ...saved, character: digest('replacement checkout') }))
  assert.equal(p.name, saved.name)
  assert.equal(p.knit, undefined)
})

test('saved workers keep a shared face and independent sweaters in any arrival order', () => {
  const a = row('saved1', { character: 'a'.repeat(24) })
  const b = row('saved2', { character: 'b'.repeat(24) })
  const c = row('saved3', { character: 'c'.repeat(24) })
  const guest = { session: digest('guest'), host: 'claude', at: now, type: 'start' }
  const cast = {
    [conversationWorker(a)]: style,
    [conversationWorker(b)]: { ...style, knit: 'Mulberry' },
    [conversationWorker(c)]: { ...style, sprite: 5, knit: 'Rosehip' },
    claude1: { ...style, knit: 'Marigold' },
  }
  const floor = (rows, previous) => {
    const pins = Object.fromEntries([guest, ...rows].map((r, i) => [i + 1, r.session]))
    const settings = { cast, pins }
    const occupants = people(rows, { studio: settings }, [guest])
    return dress(buildOffice('test', settings, occupants, now), previous)
  }
  const earlier = floor([])
  assert.equal(faceOf(earlier.floors[0].plan.looks[0]), 4)
  const first = floor([a, b, c], earlier)
  for (const office of [first, floor([c, b, a]), floor([b, c, a], first)]) {
    const {
      people,
      plan: { looks },
    } = office.floors[0]
    const look = (r) => looks[people.findIndex((p) => p.id === r.session)]
    assert.equal(look(a), dressedLook(4, 'Sage'))
    assert.equal(look(c), dressedLook(5, 'Rosehip'))
    assert.equal(look(b), dressedLook(4, 'Mulberry'))
    assert.equal(outfit(look(guest)).name, 'Marigold')
    assert.equal(look(guest), dressedLook(4, 'Marigold'))
  }
  assert.equal(floor([b], first).floors[0].plan.looks[1], dressedLook(4, 'Mulberry'))
})

test('only a finished text reply from this visit is eligible for standup', () => {
  const chat = { ...row('desk'), turn: 'old', length: 0, messages: [], prompts: new Map(), resume: true }
  hostEvent(chat, { type: 'history', messages: [{ type: 'text', text: 'Previous visit' }] })
  assert.equal(overview(chat).hasReply, undefined)
  for (const outcome of ['success', 'empty', 'interrupted', 'error', 'no final']) {
    chat.turn = outcome
    chat.state = 'working'
    chat.messages = [{ type: 'user', text: 'Hello' }]
    chat.interrupted = outcome === 'interrupted'
    if (outcome !== 'empty') hostEvent(chat, { type: 'text', text: 'Private' })
    assert.equal(overview(chat).hasReply, undefined)
    hostEvent(chat, {
      type: outcome === 'error' ? 'error' : 'done',
      ...(outcome === 'no final' && { teamText: '' }),
    })
    assert.equal(overview(chat).hasReply, outcome === 'success' ? true : undefined)
    assert.doesNotMatch(JSON.stringify(overview(chat)), /Private/)
  }
})

test('review keeps no substitute reply when interrupted, denied or trimmed', () => {
  const pin = { head: 'a'.repeat(40), digest: 'b'.repeat(24), scope: 'commit' }
  for (const state of ['error', 'interrupted', 'returned']) {
    const chat = {
      state: 'working',
      length: 0,
      messages: [],
      prompts: new Map(),
      member: { visibleText: () => 'Visible part' },
    }
    append(chat, 'user', 'Question')
    beginFollowUp(chat, pin)
    chat.interrupted = state === 'interrupted'
    hostEvent(chat, { type: 'text', text: 'Private reply' })
    hostEvent(chat, state === 'error' ? { type: 'error', reason: 'copilotPolicy' } : { type: 'done' })
    const report = followUpReport(chat, {})
    assert.equal(report.match, undefined)
    assert.equal(report.answer, state === 'returned' ? 'Visible part' : undefined)
    assert.equal(report.state, state === 'returned' ? 'returned' : 'incomplete')
    assert.doesNotMatch(JSON.stringify(report), /Private reply/)
    if (state === 'returned') {
      for (let i = 0; i < 180; i++) append(chat, 'note', 'More history')
      const expired = followUpReport(chat, pin)
      assert.equal(expired.state, 'expired')
      assert.equal(expired.answer, undefined)
      assert.equal(expired.request, undefined)
    }
  }
})

test('handover styling is inherited without making the previous thread a routing target', () => {
  const previous = row('from')
  const current = row('to', {
    provider: 'claude',
    previousCharacter: previous.character,
    previousProvider: previous.provider,
  })
  const cast = { ['chat:' + previous.character]: style }
  const [p] = people([current], { studio: { cast } })
  assert.equal(p.worker, 'chat:' + current.character)
  assert.equal(p.name, style.name)
  assert.equal(p.sprite, style.sprite)
  assert.equal(p.knit, style.knit)
  assert.equal(p.role, style.role)
  cast[p.worker] = { ...style, name: 'Linden' }
  assert.equal(conversationName(current, cast), 'Linden')
  assert.equal(conversationName(previous, cast), style.name)
})

test('an inherited face can coexist with its neighbour without becoming the thread key', () => {
  const original = row('source', { character: 'a'.repeat(24) })
  const rival = row('neighbor', { character: 'b'.repeat(24) })
  const next = row('successor', {
    provider: 'claude',
    character: 'c'.repeat(24),
    previousCharacter: original.character,
  })
  const cast = {
    [conversationWorker(original)]: style,
    [conversationWorker(rival)]: { ...style, knit: 'Mulberry' },
  }
  for (const rows of [
    [next, rival],
    [rival, next],
  ]) {
    const pins = Object.fromEntries(rows.map((r, i) => [i + 1, r.session]))
    const settings = { cast, pins }
    const occupants = people(rows, { studio: settings })
    const office = dress(buildOffice('test', settings, occupants, now))
    const {
      people: workers,
      plan: { looks },
    } = office.floors[0]
    const index = workers.findIndex((p) => p?.id === next.session)
    assert.equal(workers[index].worker, conversationWorker(next))
    assert.equal(looks[index], dressedLook(4, 'Sage'))
    assert.equal(looks[workers.findIndex((p) => p?.id === rival.session)], dressedLook(4, 'Mulberry'))
  }
})
