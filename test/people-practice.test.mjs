import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceExample, retrospective } from '../public/people-practice.js'

const status = { action: 'status' }

test('example feedback is opt-in, applies once to the returned assignment and never stores a default name', () => {
  const send = practiceExample()
  const snapshot = send(status)
  const { team, member, id } = snapshot.eligible[0]
  const rate = {
    action: 'rate',
    team,
    member,
    rating: 'useful',
    rememberName: false,
    version: snapshot.version,
  }
  assert.notEqual(send({ ...rate, team: 'other' }).status, 'ok')
  assert.notEqual(send({ ...rate, member: 5 }).status, 'ok')
  const rated = send(rate)
  assert.equal(rated.eligible[0].rating, 'useful')
  assert.equal(rated.week.useful, snapshot.week.useful + 1)
  assert.equal(rated.profiles.find((p) => p.id === id).name, undefined)
  assert.equal(send(rate).status, 'changed')
  assert.notEqual(send({ ...rate, version: rated.version }).status, 'ok')
  assert.notEqual(send({ action: 'set', id, preference: 'preferred', version: rated.version }).status, 'ok')
  assert.deepEqual(send(status), rated)
  assert.deepEqual(practiceExample()(status), snapshot)
})

test('example suggestions never change staffing without a choice, and clearing history resets past comparisons', () => {
  const send = practiceExample()
  const initial = send(status)
  const { id, preference } = initial.suggestion
  const find = (data) => data.profiles.find((p) => p.id === id)
  assert.equal(find(initial).preference, 'normal')
  assert.equal(preference, 'preferred')
  const set = (next) => send({ action: 'set', version: send(status).version, id, preference: next })
  for (const choice of ['preferred', 'on-call', 'retired']) {
    const data = set(choice)
    assert.equal(find(data).preference, choice)
    assert.equal(data.suggestion, undefined)
  }
  assert.deepEqual(set('normal').suggestion, initial.suggestion)
  const cleared = send({ action: 'clear', version: send(status).version })
  assert.equal(cleared.comparison, undefined)
  assert.equal(cleared.suggestion, undefined)
  assert.deepEqual(cleared.profiles, [])
  assert.deepEqual(cleared.week, { useful: 0, rework: 0, duplicate: 0 })
  const { team, member, name } = cleared.eligible[0]
  const rated = send({
    action: 'rate',
    team,
    member,
    version: cleared.version,
    rating: 'duplicate',
    rememberName: true,
  })
  assert.equal(rated.profiles[0].name, name)
  assert.equal(rated.week.duplicate, 1)
  assert.equal(rated.suggestion, undefined)
})

test('retrospective needs both baselines and presents user feedback without causal claims', () => {
  const { comparison } = practiceExample()(status)
  assert.match(retrospective(), /Too few/)
  for (const key of ['solo', 'team']) {
    assert.match(retrospective({ ...comparison, [key]: { total: 2, useful: 2 } }), /Too few/)
  }
  const text = retrospective(comparison)
  assert.match(text, /2 of 3 solo/)
  assert.match(text, /3 of 3 team/)
  assert.match(text, /can’t tell us whether/)
})
