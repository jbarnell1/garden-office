import test from 'node:test'
import assert from 'node:assert/strict'
import { removedTrees, departureRows } from '../public/worktree-picker.js'

const trees = [
  { id: '0'.repeat(24), current: true, selected: true, label: 'Current' },
  { id: '1'.repeat(24), selected: true, label: 'Worktree 1', folder: 'Long <script> name' },
  { id: '2'.repeat(24), selected: true, label: 'Worktree 2', missing: true },
  { id: '3'.repeat(24), selected: false, label: 'Worktree 3', folder: 'Another' },
  { id: '4'.repeat(24), selected: true, label: 'Worktree 4', folder: 'Review' },
]
const [current, first, missing, added, kept] = trees
const counts = { staged: 2, unstaged: 1, both: 1, conflicts: 1, untracked: 2 }
const ready = { tree: first.id, status: 'ok', sessions: 1, counts, ahead: 3 }

function offline(t, handler) {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  return (globalThis.fetch = t.mock.fn(handler))
}

test('unchanged selections, additions and ticket-only edits never trigger a disconnect check', async (t) => {
  const fetch = offline(t, () => {
    throw Error('Unexpected request')
  })
  const previous = trees.filter((row) => row.selected && !row.current).map((row) => row.id)
  for (const ids of [previous, [added.id, ...previous]]) {
    const removed = removedTrees(trees, ids)
    assert.deepEqual(removed, [])
    assert.equal(await departureRows(removed), '')
  }
  assert.equal(fetch.mock.callCount(), 0)
  assert.ok(!removedTrees(trees, []).includes(current))
})

test('mixed saves inspect only the previously selected removals, match results by opaque id and never save', async (t) => {
  const ids = [kept.id, added.id]
  const removed = removedTrees(trees, ids)
  assert.deepEqual(removed, [first, missing])
  const signal = new AbortController().signal
  const fetch = offline(t, async () =>
    Response.json({
      rows: [
        { tree: missing.id, sessions: 2, status: 'unavailable', counts, ahead: 10 },
        { ...ready, folder: 'ignore', branch: 'private branch' },
        { tree: added.id, status: 'ok', counts, sessions: 99, ahead: 100 },
      ],
    }),
  )
  const text = await departureRows(removed, signal)
  assert.equal(fetch.mock.callCount(), 1)
  const [url, init] = fetch.mock.calls[0].arguments
  assert.equal(url, 'api/worktree-departure')
  assert.equal(init.method, 'POST')
  assert.equal(init.headers['X-Garden'], 'worktree-departure')
  assert.equal(init.headers['Content-Type'], 'application/json')
  assert.equal(init.signal, signal)
  assert.deepEqual(JSON.parse(init.body), { ids: [first.id, missing.id] })
  assert.match(
    text,
    /Worktree 1.*1 open chat · 4 tracked changes · 1 conflict · 2 untracked files · 3 commits ahead/,
  )
  assert.match(text, /Worktree 2.*2 open chats · Local changes and commits unverified/)
  assert.doesNotMatch(text, /<script>|ignore|private branch|Worktree 3|10 commits ahead|99 open/)
  assert.deepEqual(ids, [kept.id, added.id])
  assert.ok(first.selected && missing.selected)
})

test('an absent upstream does not imply published commits and malformed counts never imply a clean folder', async (t) => {
  const rows = [{ ...ready, ahead: undefined }]
  offline(t, async () => Response.json({ rows }))
  const render = () => departureRows([first])
  assert.match(await render(), /Upstream comparison unavailable/)
  rows[0] = { ...ready, sessions: -1, counts: { ...counts, untracked: null } }
  assert.match(await render(), /Open chats unknown · Local changes and commits unverified/)
  rows[0] = {
    ...ready,
    sessions: 0,
    counts: { staged: 0, unstaged: 0, both: 0, conflicts: 0, untracked: 0 },
    ahead: 0,
  }
  assert.match(await render(), /0 open chats · No changes reported · 0 commits ahead/)
})

test('an unavailable, aborted, incomplete or ambiguous inspection still returns every folder for review', async (t) => {
  let reply
  offline(t, () => reply())
  for (const result of [
    () => {
      throw Error('private failure')
    },
    () => new Response('', { status: 503 }),
    () => new Response('bad JSON'),
    () => Response.json({ rows: [ready, ready] }),
    () => Response.json({ rows: [] }),
  ]) {
    reply = result
    const html = await departureRows([first, missing], AbortSignal.abort())
    assert.equal(html.match(/Open chats unknown/g)?.length, 2)
    assert.match(html, /Worktree 1/)
    assert.match(html, /Worktree 2/)
    assert.doesNotMatch(html, /private failure|No changes|0 open/)
  }
})
