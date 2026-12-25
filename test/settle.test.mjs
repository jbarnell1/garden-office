import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../public/roster.js'
import { unansweredAt } from '../public/settle.js'

const now = Date.UTC(2026, 11, 15, 14, 30)
const minutes = (n) => now - n * 60000
const waiting = (id, session, ago, extra) => ({ id, session, host: 'claude', type: 'waiting', request: 'permission', at: minutes(ago), ...extra })
const at = (events, id) => {
  const people = roster(events, {}, now)
  return unansweredAt(people.find((p) => p.id === id), people, events, now)
}

test('a desk offers its own old requests and its helpers’, never a new one', () => {
  const helper = (id, agent, ago) => waiting(id, 'aa', ago, { agent, parent: 'aa' })
  const lead = { id: 'e0', session: 'aa', host: 'claude', type: 'start', at: minutes(40) }
  assert.deepEqual(at([lead, waiting('e1', 'aa', 20)], 'aa'), ['e1'])
  assert.deepEqual(at([lead, waiting('e1', 'aa', 2)], 'aa'), [])
  assert.deepEqual(at([lead, helper('e2', 'b1', 9), helper('e3', 'b2', 1)], 'aa'), ['e2'])
  assert.deepEqual(at([lead, waiting('e4', 'cc', 20)], 'aa'), [])
  assert.deepEqual(at([lead, waiting('e1', 'aa', 20, { handled: true })], 'aa'), [])
})

test('the office’s own conversations are answered, not marked', () => {
  const events = [waiting('e1', 'aa', 20)]
  const [p] = roster(events, {}, now)
  assert.deepEqual(unansweredAt({ ...p, invited: true }, [p], events, now), [])
  // A status with no line in the log has nothing to mark.
  assert.deepEqual(unansweredAt(p, [p], [], now), [])
})
