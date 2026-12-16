import test from 'node:test'
import assert from 'node:assert/strict'
import { connectionHint, hookCheck } from '../public/hook-check.js'
import { signalHealth } from '../public/connections.js'

test('registration guides the next step without claiming that a live signal arrived', () => {
  const hooks = { expected: 10, found: 10, pending: 0, disabled: 0 }
  const hint = (change) => connectionHint({ hooks: { ...hooks, ...change } })
  assert.match(connectionHint({ loading: true }), /Connect Claude Code/)
  assert.match(connectionHint(undefined, 'Ctrl+Shift+K'), /recent Codex chats, press Ctrl\+Shift\+K/)
  assert.doesNotMatch(connectionHint(undefined), /Shift|⌘/)
  assert.match(hint({ found: 4 }), /compare/)
  for (const field of ['disabled', 'pending', 'repeated'])
    assert.match(hint({ [field]: 1 }), /Codex Settings/)
  assert.match(hint({}), /Start a turn/)
  assert.doesNotMatch(hookCheck(hooks).detail, /verified|received|connected/i)
})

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
