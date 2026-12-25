import test from 'node:test'
import assert from 'node:assert/strict'
import { helperEvidence, familyRole } from '../public/helpers.js'
import { profile, relatedDesks } from '../public/profile.js'
import { peekLinks } from '../public/peek.js'

const now = 1700000000000
const p = { id: 'parent', name: 'Ivy', at: now, host: 'codex', type: 'plan', worktree: 'w' }
const child = { ...p, id: 'helper', name: '<Hazel>', parent: p.id, teammate: true, type: 'read' }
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

test('a lead can find the waiting teammate first and return from the correct floor', () => {
  const html = profile({ ...input, portraits: { 2: 'https://invalid', 3: 'data:image/png;base64,YWJj' } })
  assert.match(html, /2 teammates/)
  assert.match(html, /1 needs you/)
  assert.ok(html.indexOf('data-peer="second"') < html.indexOf('data-peer="helper"'))
  assert.match(html, /Approval requested/)
  assert.match(html, /Floor 02 · Desk 03/)
  assert.doesNotMatch(html, /<Hazel>|https:/)
  assert.match(html, /data:image\/png/)
  assert.match(profile({ ...input, p: second, level: 1 }), /Lead · Ivy/)
  assert.equal(peekLinks(relatedDesks(input), office, false)[0].state, 'Approval requested')
  assert.doesNotMatch(profile({ ...input, disconnected: true }), /data-peer|teammates|Approval requested/)
})

test('helpers are counted without a face or a desk, and finished ones lead only to their own evidence', () => {
  const crew = { count: 15, doing: [['read', 12], ['test', 3]] }
  const running = profile({ ...input, office: { floors: [{ ...office.floors[0], people: [p] }] }, p: { ...p, crew } })
  assert.match(running, /15 helpers<\/b><small>12 reading · 3 testing/)
  assert.doesNotMatch(running, /data-peer|data-helper-log/)
  const asking = { ...p, type: 'waiting', own: p, crew: { ...crew, asking: { count: 1, request: 'permission' } } }
  assert.match(profile({ ...input, p: asking }), /Helper needs approval/)
  assert.doesNotMatch(profile({ ...input, p: { ...p, crew }, disconnected: true }), /helpers/)

  const sessions = Array.from({ length: 5 }, (_, i) => ({
    ...child, teammate: undefined, at: now - i * 60000, id: 'old' + i, type: 'end', seat: 3,
  }))
  const html = profile({ ...input, sessions })
  assert.equal(html.match(/data-helper-log/g).length, 1)
  assert.match(html, /5 helpers finished/)
  assert.doesNotMatch(profile({ ...input, sessions, disconnected: true }), /data-helper-log/)
  const signal = { host: 'codex', worktree: 'w', session: p.id, agent: 'old1', id: 'yes' }
  const events = [
    signal,
    ...[{ agent: undefined }, { host: 'claude' }, { session: 'replacement' }, { worktree: 'next' }].map(
      (changes) => ({ ...signal, id: 'other', ...changes }),
    ),
  ]
  assert.deepEqual(helperEvidence(events, p), ['yes'])
  assert.deepEqual(helperEvidence(events, undefined), [])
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
