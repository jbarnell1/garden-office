import test from 'node:test'
import assert from 'node:assert/strict'
import { briefingFocus, briefingMarkup } from '../public/briefing.js'

const now = 1_800_000_000_000
const request = (id, personId, parentId = 'lead') => ({
  id,
  personId,
  parentId,
  worktreeLabel: parentId === 'lead' ? 'Worktree 1' : 'Current',
  source: 'Claude Code',
  label: 'Needs approval',
  at: now,
  name: 'Maya',
})
const first = request('q1', 'helper-a')
const second = request('q2', 'helper-b')
const third = request('q3', 'helper-c', 'other')
const office = { capacity: 4, assigned: { 'helper-a': 2, 'helper-b': 6, 'helper-c': 3 } }
const returnable = new Map([
  ['lead', 'shared-grant'],
  ['other', 'another-grant'],
])
function render(needs, options = {}, groups = {}) {
  return briefingMarkup(
    { needs, blocked: [], ready: [], check: [], ...groups },
    { now, office, returnable, ...options },
  )
}

test('a seated request offers an in-office visit alongside its parent terminal', () => {
  const html = render([first, second, third])
  assert.equal(html.match(/data-visit=/g).length, 3)
  assert.equal(html.match(/data-return="shared-grant"/g).length, 2)
  assert.equal(html.match(/data-return="another-grant"/g).length, 1)
  assert.match(html, /aria-label="Visit Maya · Worktree 1 · Desk 6"/)
  assert.match(html, /aria-label="Pane for Maya · Worktree 1 · Desk 2"/)
  assert.match(html, /aria-label="Visit Maya · Current · Desk 3"/)
  assert.match(render([first], { windows: true }), /aria-label="Terminal for Maya · Worktree 1 · Desk 2"/)
  assert.doesNotMatch(html, /<button[^>]*data-visit[^>]*data-return|<button[^>]*data-return[^>]*data-visit/)
  assert.doesNotMatch(render([{ ...first, name: '<svg>"', worktreeLabel: '"><script>' }]), /<svg>|<script>/)
})

test('the extra name link is limited to live, seated requests with a grant', () => {
  const plain = render([first], { returnable: new Map() })
  assert.match(plain, /data-visit="helper-a"/)
  assert.doesNotMatch(plain, /data-return|brief-desk/)
  assert.doesNotMatch(render([first], { offline: true }), /data-return|data-visit/)
  assert.doesNotMatch(render([first], { office: { assigned: {} } }), /data-visit/)
  assert.doesNotMatch(render([], {}, { check: [{ ...first, stale: true }] }), /brief-desk/)
})

// Use the same action datasets that the browser sees on each refresh.
function actions(html) {
  return [...html.matchAll(/<button [^>]*data-(visit|return)="([^"]+)" data-brief-id="([^"]+)"/g)].map(
    ([, key, value, briefId]) => ({ tagName: 'BUTTON', dataset: { [key]: value, briefId } }),
  )
}

test('keyboard focus follows the request through reordering and falls back only to its own desk', () => {
  const before = actions(render([first, second, third]))
  const pane = before.find((el) => el.dataset.briefId === second.id && el.dataset.return)
  assert.ok(pane)
  const after = actions(render([third, first, second]))
  const same = briefingFocus(after, pane)
  assert.deepEqual(same.dataset, { return: 'shared-grant', briefId: 'q2' })
  for (const grants of [new Map(), new Map([['lead', 'replacement']])]) {
    const fallback = briefingFocus(actions(render([first, second], { returnable: grants })), pane)
    assert.deepEqual(fallback.dataset, { visit: 'helper-b', briefId: 'q2' })
    assert.deepEqual(briefingFocus(after, fallback).dataset, fallback.dataset)
  }
  assert.equal(briefingFocus(actions(render([first, third])), pane), undefined)
})
