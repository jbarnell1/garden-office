import assert from 'node:assert/strict'
import test from 'node:test'
import { hostEvent, overview, recoveryKey, token, view } from '../lib/conversation-state.mjs'

function desk() {
  return {
    state: 'working',
    prompts: new Map(),
    files: new Map(),
    messages: [],
    length: 0,
    usage: { tokens: 96, limit: 100 },
    checkpoint: token(),
    checkpointNote: 'Prior evidence',
  }
}

test('failed desk exposes only typed evidence and keeps prior text out of overview', () => {
  const chat = desk()
  const resetAt = Date.now() + 3600000
  hostEvent(chat, { type: 'error', providerLimit: { kind: 'usage', resetAt, account: 'PRIVATE' } })
  const row = overview(chat)
  assert.deepEqual(row.providerLimit, { kind: 'usage', resetAt })
  assert.equal(row.checkpoint, chat.checkpoint)
  assert.equal(row.hasReply, undefined)
  assert.equal(row.checkpointNote, undefined)
  assert.equal(view(chat).checkpointNote, 'Prior evidence')
  assert.equal(view(chat).usage, undefined)
  for (const state of ['working', 'waiting', 'closed']) {
    chat.state = state
    assert.equal(view(chat).providerLimit, undefined)
    assert.equal(view(chat).checkpointNote, undefined)
  }
})

test('malformed, stale or unrelated evidence never establishes provider exhaustion', () => {
  for (const [state, interrupted, kind] of [
    ['working', false, 'unauthorized'],
    ['working', false, 'context'],
    ['idle', false, 'rate'],
    ['working', true, 'usage'],
  ]) {
    const chat = { ...desk(), state, interrupted }
    hostEvent(chat, { type: 'error', text: 'Usage limit exceeded', providerLimit: { kind } })
    assert.equal(view(chat).providerLimit, undefined)
    assert.equal(recoveryKey(chat), undefined)
  }
  for (const resetAt of [0, Date.now() - 1, 'PRIVATE', Infinity, Number.MAX_SAFE_INTEGER]) {
    const chat = desk()
    hostEvent(chat, { type: 'error', providerLimit: { kind: 'rate', resetAt } })
    assert.deepEqual(view(chat).providerLimit, { kind: 'rate' })
  }
})

test('a confirmed local interruption may recover without presenting a completed reply or account signal', () => {
  const chat = { ...desk(), interrupted: true, checkpointNote: '' }
  hostEvent(chat, { type: 'done' })
  assert.equal(view(chat).checkpointNote, '')
  assert.equal(view(chat).checkpoint, chat.checkpoint)
  assert.equal(view(chat).providerLimit, undefined)
  assert.equal(view(chat).hasReply, undefined)
  chat.checkpoint = 'invalid'
  assert.equal(view(chat).checkpoint, undefined)
  assert.equal(view(chat).checkpointNote, undefined)
})
