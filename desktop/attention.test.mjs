import assert from 'node:assert/strict'
import test from 'node:test'
import { watchRequests } from './attention.mjs'

const item = (e, p) => ({ id: e.repeat(24), personId: p.repeat(24) })
const a = item('a', 'b')
const b = item('c', 'd')

function fixture() {
  const opened = [],
    notices = [],
    dismissed = []
  let at = 100000,
    allow = true
  const watcher = watchRequests({
    changed: () => {},
    open: (row) => opened.push(row),
    canNotify: () => allow,
    now: () => at,
    notify: (click) => {
      notices.push(click)
      return () => dismissed.push(click)
    },
  })
  return { watcher, opened, notices, dismissed, allow: (v) => (allow = v), advance: (n) => (at += n) }
}

test('only fresh transitions can alert, with one route for duplicate requests from a person', () => {
  const { watcher, notices, opened, dismissed, allow, advance } = fixture()
  watcher.update([a], false)
  watcher.update([item('e', 'b'), a], false)
  assert.equal(watcher.count, 1)
  assert.equal(notices.length, 0)
  allow(false)
  watcher.update([a, b], false)
  allow(true)
  watcher.update([a, b], false)
  watcher.update([], false)
  watcher.update([a], true)
  watcher.update([a], false)
  assert.equal(notices.length, 0)
  watcher.update([a, b], false)
  assert.equal(notices.length, 1)
  notices[0]()
  notices[0]()
  assert.deepEqual(opened, [b])
  assert.deepEqual(dismissed, notices)
  watcher.update([], false)
  watcher.update([a], false)
  assert.equal(notices.length, 1)
  advance(15000)
  watcher.update([b, a], false)
  assert.equal(notices.length, 2)
  watcher.update([item('f', 'd')], false)
  notices[1]()
  assert.deepEqual(opened, [b])
  assert.deepEqual(dismissed, notices)
  watcher.reset()
})

test('reconnect establishes a fresh baseline and a suspended viewer cannot launch an expired visit', () => {
  const { watcher, notices, opened, advance } = fixture()
  watcher.update([], false)
  watcher.update([a], false)
  advance(90001)
  notices[0]()
  assert.equal(watcher.first(), false)
  watcher.update([b], false)
  watcher.reset()
  watcher.update([a], false)
  notices[0]()
  assert.equal(notices.length, 1)
  assert.deepEqual(opened, [])
  assert.ok(watcher.first())
  assert.deepEqual(opened, [a])
  advance(-1)
  assert.equal(watcher.first(), false)
  watcher.reset()
})

test('missing or malformed signals drop every route and revoke any notification', () => {
  for (const [rows, muted] of [
    [null, true],
    [[a], 'false'],
    [[{ ...a, name: 'sensitive' }], false],
    [[{ ...a, personId: 'raw session' }], false],
    [[{ ...a, id: 'https://example.com' }], false],
    [[a, null], false],
    [Array(601).fill(a), false],
  ]) {
    const { watcher, notices, opened, dismissed } = fixture()
    watcher.update([], false)
    watcher.update([a], false)
    assert.equal(watcher.update(rows, muted), false)
    assert.equal(watcher.count, 0)
    assert.equal(watcher.connected, false)
    assert.deepEqual(dismissed, notices)
    notices[0]()
    assert.equal(watcher.first(), false)
    assert.deepEqual(opened, [])
  }
})
