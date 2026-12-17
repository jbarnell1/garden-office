import assert from 'node:assert/strict'
import test from 'node:test'
import { ambientSchedule, observedAction } from '../public/ambient-action.js'
import { observe } from '../public/core.js'
import { applyPresence, presenceFor } from '../public/contracts-presence.js'
import { hostEvent, overview } from '../lib/conversation-state.mjs'

const now = 1700000000000
const event = {
  session: 'a'.repeat(24),
  host: 'claude',
  type: 'read',
  at: now - 1000,
  note: 'private',
  text: 'private',
  args: 'private',
  title: 'private',
}
const expected = (short, full) => ({ short, full, at: event.at })

test('only allowlisted, current observed categories and waiting requests become asides', () => {
  const check = (changes) => observedAction(observe([{ ...event, ...changes }], now)[0], null, now)
  assert.deepEqual(check({}), expected('Reading…', 'Reading or searching for information'))
  assert.deepEqual(
    check({ type: 'waiting', request: 'permission' }),
    expected('Approval…', 'Waiting for your approval'),
  )
  assert.deepEqual(
    check({ type: 'waiting', request: 'question' }),
    expected('Question…', 'Waiting for your answer'),
  )
  for (const type of ['test', 'write', 'plan', 'github', 'teams']) {
    const cue = check({ type })
    assert.match(cue.short, /…$/)
    assert.doesNotMatch(cue.full, /private/)
  }
  for (const change of [
    { type: 'idle' },
    { type: 'waiting' },
    { type: 'working' },
    { type: 'stale' },
    { type: 'turn' },
    { branchChanged: true },
    { task: 'complete' },
    { at: now + 1 },
    { at: now - 61000 },
    { type: 'waiting', request: 'permission', at: now - 300001 },
  ])
    assert.equal(check(change), undefined)
})

test('a current personal chat can report a generic activity, never a title, arguments or partial response', () => {
  const chat = {
    id: 'b'.repeat(24),
    provider: 'claude',
    state: 'working',
    session: event.session,
    at: event.at,
    tree: null,
    messages: [{ type: 'user', text: 'private query' }],
    prompts: new Map(),
    length: 0,
  }
  function read(kind, short) {
    const row = overview(chat)
    assert.equal(row.action, kind)
    assert.doesNotMatch(JSON.stringify(row), /private/)
    const person = observe(applyPresence([], [row], []), now)[0]
    person.presence = presenceFor(person, row)
    assert.equal(observedAction(person, row, now)?.short, short)
    assert.equal(observedAction(person, undefined, now), undefined)
    for (const stale of [
      { id: 'c'.repeat(24) },
      { provider: 'codex' },
      { tree: 'other' },
      { session: 'other' },
      { state: 'closed' },
      { at: now },
    ])
      assert.equal(observedAction(person, { ...row, ...stale }, now), undefined)
  }
  read(undefined, undefined)
  hostEvent(chat, { type: 'tool', text: 'Read' })
  read('read', 'Reading…')
  hostEvent(chat, { type: 'tool', text: 'Edit' })
  read('write', 'Editing…')
  hostEvent(chat, { type: 'tool', text: 'Read private.txt' })
  read('tool', 'Using a tool…')
  hostEvent(chat, { type: 'tool', text: 'private tool arguments' })
  read('tool', 'Using a tool…')
  hostEvent(chat, { type: 'text', text: 'private response' })
  read('reply', 'Writing…')
  chat.interrupted = true
  read(undefined, undefined)
  chat.interrupted = false
  hostEvent(chat, { type: 'question', key: 'private prompt', title: 'private question' })
  chat.at = event.at
  read(undefined, 'Question…')
  hostEvent(chat, { type: 'done' })
  read(undefined, undefined)
})

test('one cue at a time, immediate retraction, sparse rotation and no replay of a live event', () => {
  const select = ambientSchedule()
  const live = { id: 'a', at: now, short: 'Reading…' }
  const sample = { id: 'b', short: 'Checking…' }
  const room = [live, sample]
  assert.equal(select('one', room, now), undefined)
  assert.equal(select('one', room, now + 3000), live)
  assert.equal(select('one', room, now + 8500, 'a'), live)
  assert.equal(select('one', room, now + 9000, 'b'), undefined)
  assert.equal(select('one', room, now + 34000), undefined)
  assert.equal(select('one', room, now + 35000), sample)
  assert.equal(select('one', [live], now + 35100), undefined)
  assert.equal(select('one', [live], now + 70000), undefined)
  assert.equal(select('one', room, now + 71000, 'a'), undefined)
  assert.equal(select('one', room, now + 72000), sample)
  assert.equal(select(undefined, room, now + 72500), undefined)
  assert.equal(select('two', room, now + 73000), undefined)
  assert.equal(select('two', room, now + 77000), undefined)
})
