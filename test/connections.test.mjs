import test from 'node:test'
import assert from 'node:assert/strict'
import { signalHealth } from '../public/connections.js'

test('the connection guide distinguishes a quiet host, missing history and an unavailable feed', () => {
  const now = Date.now()
  assert.equal(signalHealth(null, 'claude', now).status, 'offline')
  assert.equal(signalHealth([], 'claude', now).status, 'empty')
  const events = [{ host: 'codex', at: now - 5 * 3600_000 }]
  assert.equal(signalHealth(events, 'claude', now).status, 'empty')
  const quiet = signalHealth(events, 'codex', now, now)
  assert.equal(quiet.status, 'quiet')
  assert.equal(quiet.label, '5 h ago')
  assert.equal(quiet.fresh, false)
})

test('only signals newer than opening the guide and from the selected host confirm delivery', () => {
  const now = Date.now()
  const events = [
    { host: 'claude', at: now - 30000 },
    { host: 'claude', at: now },
    { host: 'codex', at: now + 100 },
  ]
  const previous = signalHealth(events, 'claude', now, now + 100)
  assert.equal(previous.status, 'recent')
  assert.equal(previous.fresh, false)
  assert.equal(previous.latest, events[1])
  assert.equal(signalHealth(events, 'codex', now, now + 100).fresh, true)
  assert.equal(signalHealth(events, 'claude', now - 1, now + 100).fresh, true)
})
