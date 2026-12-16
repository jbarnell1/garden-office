import test from 'node:test'
import assert from 'node:assert/strict'
import { helperEvidence, familyRole } from '../public/helpers.js'
import { profile, relatedDesks } from '../public/profile.js'
import { peekLinks } from '../public/peek.js'

const now = 1700000000000
const p = { id: 'parent', name: 'Ivy', at: now, host: 'codex', type: 'plan', worktree: 'w' }
const child = { ...p, id: 'helper', name: '<Hazel>', parent: p.id, type: 'read' }
const second = {
  ...child,
  id: 'second',
  name: 'Sky',
  type: 'waiting',
  history: [{ type: 'waiting', request: 'permission', at: now }],
}
const office = {
  floors: [
    { base: 0, people: [p, child], plan: { looks: [1, 2] } },
    { base: 2, people: [second], plan: { looks: [3] } },
  ],
}
const input = { local: true, p, office, level: 0, index: 0, now }

test('a parent can find the waiting helper first and return from the correct floor', () => {
  const html = profile({ ...input, portraits: { 2: 'https://invalid', 3: 'data:image/png;base64,YWJj' } })
  assert.match(html, /2 helpers/)
  assert.match(html, /1 needs you/)
  assert.ok(html.indexOf('data-peer="second"') < html.indexOf('data-peer="helper"'))
  assert.match(html, /Approval requested/)
  assert.match(html, /Floor 02 · Desk 03/)
  assert.doesNotMatch(html, /<Hazel>|https:/)
  assert.match(html, /data:image\/png/)
  assert.match(profile({ ...input, p: second, level: 1 }), /Parent · Ivy/)
  assert.equal(peekLinks(relatedDesks(input), office, false)[0].state, 'Approval requested')
  assert.doesNotMatch(profile({ ...input, disconnected: true }), /data-peer|helpers|Approval requested/)
})

test('the last three ended helpers lead only to their own evidence, even with a reused seat', () => {
  const sessions = Array.from({ length: 5 }, (_, i) => ({
    ...child,
    at: now - i * 60000,
    id: 'old' + i,
    type: 'end',
    seat: 3,
  }))
  const html = profile({ ...input, sessions })
  assert.equal(html.match(/data-helper-log=/g).length, 3)
  assert.doesNotMatch(html, /data-peer="old|old[34]/)
  const signal = { host: 'codex', worktree: 'w', session: p.id, agent: 'old1', id: 'yes' }
  const events = [
    signal,
    ...[{ agent: 'old2' }, { host: 'claude' }, { session: 'replacement' }, { worktree: 'next' }].map(
      (changes) => ({ ...signal, id: 'other', ...changes }),
    ),
  ]
  assert.deepEqual(helperEvidence(events, p, 'old1'), ['yes'])
  assert.deepEqual(helperEvidence(events, undefined, 'old1'), [])
  assert.doesNotMatch(profile({ ...input, sessions, disconnected: true }), /data-helper-log/)
})

test('helper links respect the observed host, checkout and identity across changes', () => {
  for (const changes of [{ host: 'claude' }, { worktree: 'two' }, { id: p.id }, { parent: 'elsewhere' }]) {
    assert.equal(familyRole(p, { ...child, ...changes }), undefined)
  }
  const rows = relatedDesks(input)
  const replaced = {
    floors: [
      { base: 0, people: [p, null] },
      { base: 2, people: [{ ...second, id: 'other' }] },
    ],
  }
  assert.deepEqual(peekLinks(rows, replaced, false), [])
})
