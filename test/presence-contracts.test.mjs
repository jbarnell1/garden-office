import assert from 'node:assert/strict'
import test from 'node:test'
import { applyPresence, presenceFor, projectWorker, residentPresence } from '../public/contracts-presence.js'
import { sameDecision, sameReply } from '../public/contracts-turn.js'

const p = { id: 'signal', host: 'codex', name: 'Iris', seat: 1 }
const desk = {
  id: 'visit',
  session: p.id,
  provider: p.host,
  character: 'a'.repeat(24),
  tree: null,
  state: 'waiting',
  turn: 'turn',
  attention: 'approval',
  attentionId: 'attention',
  at: 19,
}

test('identity survives a move but cannot confer control across a visit or checkout', () => {
  const presence = presenceFor(p, desk)
  assert.deepEqual(presence, {
    kind: 'conversation',
    person: p.id,
    visit: desk.id,
    character: desk.character,
  })
  const moved = { ...desk, name: 'June', seat: 4 }
  assert.deepEqual(presenceFor({ ...p, seat: 4 }, moved), presence)
  assert.ok(sameDecision(desk, moved))
  for (const fields of [{ turn: '' }, { id: 'new' }, { session: 'another' }]) {
    assert.equal(sameDecision(desk, { ...moved, ...fields }), false)
    assert.equal(sameReply(desk, { ...moved, ...fields, state: 'idle', hasReply: true }), false)
  }
  for (const change of [
    { provider: 'copilot' },
    { state: 'closed' },
    { state: 'invented' },
    { tree: 'linked' },
    { session: 'other' },
  ])
    assert.equal(presenceFor(p, { ...desk, ...change }).kind, 'observed')
  const resident = { ...p, presence: residentPresence('watch') }
  assert.equal(projectWorker(resident), false)
  assert.throws(() => presenceFor(resident, desk))
  assert.equal(residentPresence('watch').person, residentPresence('new watch').person)
})

test('only the allowlisted visual event reaches the rendering stream', () => {
  const [event] = applyPresence(
    [],
    [{ ...desk, prompts: ['private'], text: 'secret', token: 'credential' }],
    [],
  )
  assert.deepEqual(event, {
    id: 'visit',
    session: p.id,
    at: 19,
    host: p.host,
    type: 'waiting',
    request: 'permission',
  })
  assert.deepEqual(applyPresence([], [{ ...desk, state: 'constructor' }], []), [])
  const work = { ...desk, state: 'working', at: 1 }
  const recent = { session: p.id, at: 4, type: 'plan' }
  assert.deepEqual(applyPresence([recent], [work], []), [recent])
})

test('a linked desk keeps the main desk visible without granting other rows a worktree', () => {
  const linked = { ...desk, id: 'desk2', session: 'api', tree: 'b'.repeat(24), workspace: 'service' }
  const unrelated = { ...linked, id: 'desk3', session: 'orphan', workspace: undefined }
  const events = applyPresence([], [desk, linked, unrelated], [])
  assert.deepEqual(
    events.map((row) => row.session),
    ['signal', 'api'],
  )
  assert.equal(events[0].worktree, undefined)
  assert.equal(events[1].worktreeLabel, 'service')
  assert.equal(events[1].linked, true)
  assert.equal(events[1].ticket, undefined)
  assert.deepEqual(applyPresence([], [{ ...linked, tree: '/arbitrary/path' }], []), [])
  const lost = applyPresence([], [desk, linked], [{ id: 'root', current: true, missing: true }])
  assert.deepEqual(
    lost.map((row) => row.session),
    ['api'],
  )
})
