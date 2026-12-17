import assert from 'node:assert/strict'
import test from 'node:test'
import { firstUpdate } from '../public/maya-local.js'
import { suggestTeam } from '../public/team-planner.js'
import { shortcut } from '../public/shortcuts.js'
import { headquarters } from '../public/headquarters-model.js'

test('Maya offers one decision, distinguishes dependencies and keeps focus on provider permissions', () => {
  const q = { name: 'June', state: 'waiting', attention: 'question' }
  const a = { name: 'Ivy', state: 'waiting', attention: 'approval' }
  const update = {
    waiting: [q, a],
    team: { members: [{ name: 'Finn', state: 'idle', waitingFor: ['Theo'] }] },
    duty: { focus: 'tests', finding: {} },
    replies: [{ name: 'Rae', at: 1 }],
  }
  assert.equal(firstUpdate(update).row, a)
  update.waiting.pop()
  assert.equal(firstUpdate(update).row, q)
  q.missing = true
  assert.match(firstUpdate(update).text, /Finn.*Waiting for Theo/)
  update.team.members[0].state = 'working'
  assert.equal(firstUpdate(update).kind, 'rowan')
  delete update.duty
  assert.equal(firstUpdate(update).row, update.replies[0])
  assert.equal(firstUpdate({}), undefined)
  assert.equal(shortcut({ key: 'q' }), 'hq')
  assert.equal(shortcut({ key: 'q', target: { matches: () => true } }), undefined)
})

test('staffing preferences fill matching roles once without creating work, overriding names or installing providers', () => {
  const plan = (profiles, installed = ['codex', 'claude'], occupied = new Map()) =>
    suggestTeam(
      { goal: 'In parallel, audit keyboard navigation and inspect the API.', size: 'auto' },
      null,
      { trees: [], folder: 'demo', occupied },
      { installed, rows: [] },
      profiles,
    )
  const profiles = [
    { name: 'Ivy', role: 'Lead', preference: 'retired', provider: 'codex', id: 'a' },
    { name: 'Theo', role: 'API builder', preference: 'on-call', provider: 'codex', id: 'b' },
    { name: 'Mae', role: 'API builder', preference: 'preferred', provider: 'claude', id: 'c' },
    { name: 'Lou', role: 'Architect', preference: 'preferred', provider: 'claude', id: 'd' },
  ]
  const team = plan(profiles)
  assert.equal(team.members.length, 3)
  assert.equal(team.members[1].name, 'Mae')
  assert.equal(team.members[1].provider, 'claude')
  assert.ok(team.members.every((m) => !['Ivy', 'Lou', 'Theo'].includes(m.name)))
  assert.ok(plan(profiles, ['codex']).members.every((m) => m.name !== 'Mae'))
  assert.ok(plan(profiles, undefined, new Map([[1, { name: 'mae' }]])).members.every((m) => m.name !== 'Mae'))
  assert.equal(plan([]).members[0].name, 'Ivy')
})
test('headquarters stamps use finite, positively sized architectural elements', () => {
  const solid = (tone, x, y, z, w, h, d, ...rot) => {
    assert.ok([tone, x, y, z, w, h, d, ...rot].every(Number.isFinite))
    assert.ok(w > 0 && h > 0 && d > 0)
  }
  headquarters({
    box: solid,
    part: (_, ...args) => solid(...args),
    lamp: (...args) => solid(0, ...args),
    trough: (...args) => assert.ok(args.every(Number.isFinite)),
  })
})
