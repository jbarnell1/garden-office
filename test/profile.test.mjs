import test from 'node:test'
import assert from 'node:assert/strict'
import { profile } from '../public/profile.js'
import { buildOffice } from '../public/work.js'
import { observe } from '../public/core.js'

const now = Date.UTC(2026, 11, 15, 14, 30)
const person = observe(
  [
    { host: 'codex', session: 'abbcc1', type: 'start', at: now - 180000 },
    { host: 'codex', session: 'abbcc1', type: 'read', at: now - 120000 },
    { host: 'codex', session: 'abbcc1', type: 'test', at: now - 90000 },
    { host: 'codex', session: 'abbcc1', type: 'waiting', at: now - 60000 },
  ],
  now,
)[0]
const notes = [
  { seat: 1, at: now - 360000, text: 'Previous occupant' },
  { seat: 4, to: 1, at: now - 50000, text: 'Review the release' },
  { seat: 2, to: 3, at: now - 22000, text: 'Unrelated note' },
  { seat: 1, to: 4, at: now - 15000, text: 'I will check' },
]
const local = {
  p: person,
  level: 0,
  index: 0,
  zone: 'intake',
  local: true,
  updates: notes,
  now,
  office: { floors: [{ base: 0, people: [person] }] },
}

test('fictional profile is independent of local notes, events and commands', () => {
  const office = buildOffice('canopy')
  const p = office.floors[0].people[0]
  const html = profile({ ...local, office, p, local: false, returnGrant: 'opaque-ticket' })
  assert.match(html, /Fictional/)
  assert.match(html, /Sorting planting requests/)
  assert.match(html, /data-peer="2"/)
  assert.doesNotMatch(html, /deskNotes|data-return|Review the release|I will check|ago/)
})

test('a live profile uses observed signals, matching desk notes and a verified return path', () => {
  const html = profile({ ...local, returnGrant: 'opaque-ticket' })
  assert.match(html, /data-return="opaque-ticket"/)
  assert.match(html, /Codex · Model unavailable/)
  assert.match(html, /Needs you/)
  assert.match(html, /1m ago/)
  assert.match(html, /Select tmux pane/)
  assert.match(html, /data-act="dismiss"/)
  assert.match(html, /data-act="deskNotes"/)
  assert.ok(
    html.includes('Review the release') && html.indexOf('I will check') < html.indexOf('Review the release'),
  )
  assert.ok(html.includes('Reading') && html.indexOf('Testing') < html.indexOf('Reading'))
  assert.doesNotMatch(html, /Fictional|Previous occupant|Unrelated note|Session started|abbcc1/)
  assert.doesNotMatch(profile(local), /data-return/)
  const offline = profile({ ...local, returnGrant: 'opaque-ticket', disconnected: true })
  assert.match(offline, /Feed unavailable/)
  assert.doesNotMatch(offline, /data-return/)
})

test('an old request says it may already be settled, and only when nobody can tell', () => {
  const asked = (age, fields) =>
    profile({ ...local, p: { ...person, type: 'waiting', at: now - age }, ...fields })
  assert.doesNotMatch(asked(60000), /No answer seen yet/)
  assert.match(asked(1800000), /No answer seen yet/)
  assert.doesNotMatch(asked(1800000, { disconnected: true }), /No answer seen yet/)
  // It can be turned off by hand only when it came from the local log.
  assert.doesNotMatch(asked(1800000), /data-settle/)
  assert.match(asked(1800000, { settles: true }), /doesn’t answer the request[^]*data-settle/)
  assert.doesNotMatch(asked(60000, { settles: true }), /data-settle/)
})

test('links point only to explicit parent or child IDs across floors', () => {
  const child = { id: 'cc11dd', parent: person.id, name: 'Wren', type: 'working' }
  const neighbor = { id: 'ff11dd', parent: 'other', name: 'Sam' }
  const office = {
    floors: [
      { base: 0, people: [person, neighbor] },
      { base: 2, people: [child] },
    ],
  }
  const html = profile({ ...local, office })
  assert.match(html, /data-peer="cc11dd"/)
  assert.match(html, /Floor 02 · Desk 03/)
  assert.doesNotMatch(html, /ff11dd|Sam/)
  const target = profile({ ...local, p: child, level: 1, office })
  assert.match(target, /data-peer="abbcc1"/)
  assert.match(target, /Parent/)
})

test('escapes display fields, limits portrait data and omits raw event data', () => {
  const text = '<script>alert("hello")</script>'
  const p = {
    ...person,
    name: text,
    model: text,
    role: text,
    history: [{ at: now, type: 'start', prompt: 'hidden value' }],
  }
  const options = {
    ...local,
    p,
    portrait: 'https://untrusted.invalid/image.png',
    updates: [{ seat: 1, text, at: now }],
  }
  const html = profile(options)
  assert.match(html, /&#60;script&#62;/)
  assert.doesNotMatch(html, /<script>|<img|untrusted|hidden value/)
  assert.match(profile({ ...options, portrait: 'data:image/png;base64,YWJjZA==' }), /<img/)
})
