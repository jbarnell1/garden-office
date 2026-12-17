import test from 'node:test'
import assert from 'node:assert/strict'
import { checkpointDraft, checkpointText, reviewWindow } from '../public/handover-note.js'
import { conversationLimits, validMessage } from '../public/contracts-conversation.js'

test('checkpoint sections are optional, ordered and count against the full note budget', () => {
  const note = '  keep the original\n'
  assert.equal(checkpointText({ note, next: ' ' }), note)
  assert.equal(checkpointText({ note: ' ', goal: '\n' }), '')
  assert.equal(
    checkpointText({ note: '', next: 'stop', questions: 'why?', goal: 'build', evidence: 'green' }),
    'Goal\nbuild\n\nEvidence\ngreen\n\nOpen questions\nwhy?\n\nNext step\nstop',
  )
  const full = checkpointText({ note: 'x'.repeat(conversationLimits.handover - 8), goal: 'a' })
  assert.ok(validMessage(full, conversationLimits.handover))
  assert.ok(!validMessage(full + 'a', conversationLimits.handover))
})

test('only typed fields survive reopening the exact same desk and reply in this visit', () => {
  const desk = {
    id: 'one',
    session: 'thread',
    turn: 'reply',
    character: 'iris',
    seat: 2,
    tree: 'main',
    provider: 'codex',
  }
  const draft = checkpointDraft()
  const values = { note: '', goal: 'build', evidence: '', questions: '', next: 'check' }
  for (const key of Object.keys(desk)) {
    draft.save(desk, { ...values, remember: true, trust: true, confirm: 'old', provider: 'claude' })
    assert.deepEqual(draft.read({ ...desk }), values)
    assert.equal(draft.read({ ...desk, [key]: 'other' }), undefined)
    assert.equal(draft.read(desk), undefined)
  }
  draft.save(desk, values)
  draft.clear()
  assert.equal(draft.read(desk), undefined)
})

test('review time includes network delays and cannot be lengthened by sleep, rollback or malformed duration', () => {
  let wall = 10000
  let steady = 20
  const remaining = reviewWindow(
    () => wall,
    () => steady,
  )
  const duration = conversationLimits.previewMs
  assert.equal(remaining(duration), duration)
  for (const invalid of [-1, 0, 1.5, undefined, null, '20', duration + 1, Infinity])
    assert.equal(remaining(invalid), 0)
  wall += 125
  steady += 100
  assert.equal(remaining(duration), duration - 125)
  assert.equal(remaining(125), 0)
  steady += 1000
  assert.equal(remaining(duration), duration - 1100)
  wall += duration
  assert.equal(remaining(duration), 0)
  wall = 9999
  assert.equal(remaining(duration), 0)
})
