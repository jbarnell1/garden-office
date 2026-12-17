import assert from 'node:assert/strict'
import test from 'node:test'
import { canPass, handoverNote, passLabel, sameDeskReply } from '../public/continuity.js'
import { conversationLimits } from '../public/contracts-conversation.js'

const request = { type: 'user', text: 'Check the schedule.' }
const answer = { type: 'text', text: 'The hall is free.' }
const source = {
  provider: 'codex',
  id: 'desk',
  session: 'session',
  turn: 'turn',
  state: 'idle',
  hasReply: true,
  tree: null,
  seat: 2,
  character: 'character',
  staged: 0,
  messages: [request, answer],
}
const empty = { id: 'desk', text: '', files: [], answered: new Set() }

test('a handover needs the same completed personal turn, checkout, seat and character', () => {
  assert.ok(sameDeskReply(source, source))
  for (const change of [
    { id: 'new' },
    { turn: 'other' },
    { session: 'other' },
    { tree: 'tree' },
    { provider: 'claude' },
    { character: 'new' },
    { seat: 3 },
    { team: 'owned' },
    { passPending: true },
    { missing: true },
    { hasReply: false },
    { state: 'working' },
    { state: 'waiting' },
    { state: 'closed' },
  ])
    assert.equal(sameDeskReply(source, { ...source, ...change }), false)
})

test('all unsent work including unclaimed files and whitespace drafts prevents passing a desk', () => {
  assert.ok(canPass(source, empty))
  for (const change of [
    { text: ' ' },
    { files: [{}] },
    { pending: 'send' },
    { question: {} },
    { answered: new Set(['pending']) },
  ])
    assert.equal(canPass(source, { ...empty, ...change }), false)
  for (const change of [
    { team: 'group' },
    { prompts: [{}] },
    { staged: 1 },
    { state: 'error' },
    { hasReply: false },
  ])
    assert.equal(canPass({ ...source, ...change }, empty), false)
})

test('only the latest ordinary request and final text appear in a handover draft', () => {
  const note = handoverNote({
    ...source,
    messages: [
      { type: 'user', text: 'Earlier' },
      { type: 'text', text: 'Earlier response' },
      request,
      { type: 'text', text: 'Narration' },
      { type: 'tool', text: 'Details' },
      { type: 'note', text: 'Allowed' },
      answer,
    ],
  })
  assert.equal(note, 'Latest request\nCheck the schedule.\n\nReply from Codex\nThe hall is free.')
})

test('never silently truncate, reshare files or substitute a prior turn for an unsafe exchange', () => {
  for (const messages of [
    [answer],
    [request],
    [request, answer, { type: 'note', text: 'Decision' }],
    [request, answer, { type: 'user', text: 'Note\n📎 file.md' }, answer],
    [request, { type: 'text', text: 'a'.repeat(conversationLimits.handover) }],
    [{ type: 'user', text: 'bad\0text' }, answer],
  ])
    assert.equal(handoverNote({ ...source, messages }), '')
  assert.equal(handoverNote({ ...source, previousProvider: 'claude' }), '')
  assert.equal(handoverNote({ ...source, previousCharacter: 'legacy' }), '')
})

test('a pending pass never advertises a completed submission or enables another pass', () => {
  const desk = { ...source, previousProvider: 'claude', passPending: true }
  assert.equal(passLabel(desk), 'Sending note from Claude Code')
  assert.equal(canPass(desk, empty), false)
  assert.equal(passLabel({ ...desk, passPending: false }), 'Passed from Claude Code')
  assert.equal(passLabel({ ...desk, previousProvider: 'constructor' }), '')
  assert.equal(passLabel(source), '')
})

test('recovery requires the exact failed turn and uses only the completed note', () => {
  const failed = {
    ...source,
    hasReply: false,
    state: 'error',
    checkpoint: 'a'.repeat(24),
    checkpointNote: 'Measured result',
    providerLimit: { kind: 'usage' },
    messages: [request, { type: 'text', text: 'Partial' }],
  }
  assert.ok(canPass(failed, empty))
  assert.match(handoverNote(failed), /Measured result/)
  assert.doesNotMatch(handoverNote(failed), /Partial/)
  for (const change of [
    { id: 'other' },
    { session: 'new' },
    { character: 'other' },
    { turn: 'new' },
    { checkpoint: 'b'.repeat(24) },
    { providerLimit: undefined },
    { state: 'idle' },
    { hasReply: true },
    { missing: true },
  ])
    assert.equal(sameDeskReply(failed, { ...failed, ...change }), false)
  assert.equal(canPass({ ...failed, checkpoint: undefined }, empty), false)
  assert.equal(canPass(failed, { ...empty, text: 'Unsent' }), false)
})
