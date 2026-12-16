import test from 'node:test'
import assert from 'node:assert/strict'
import { removedTrees, departureRows, cleanupRequest } from '../public/worktree-picker.js'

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

const cleanup = {
  branch: 'garden/feature-603',
  head: 'e'.repeat(40),
  baseHead: 'a'.repeat(40),
  path: '/Users/team/projects/Review',
  basePath: '/Users/team/projects/Calendar',
}
const idle = {
  tree: kept.id,
  status: 'ok',
  sessions: 0,
  cleanupAvailable: true,
  counts: { staged: 0, unstaged: 0, both: 0, conflicts: 0, untracked: 0 },
}

test('the park list offers an optional check only for clean, idle linked checkouts, without path or branch details', async (t) => {
  let row = { ...idle, cleanup }
  const fetch = offline(t, async () => Response.json({ rows: [row] }))
  const render = () => departureRows([kept])
  const html = await render()
  assert.match(html, /Review cleanup request/)
  assert.doesNotMatch(html, /garden\/feature|\/Users\/team|eeeeeeee/)
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body), { ids: [kept.id] })
  for (const unavailable of [
    { cleanupAvailable: false },
    { cleanupAvailable: 1 },
    { status: 'unavailable' },
    { sessions: 1 },
    { sessions: null },
    { counts: {} },
    ...Object.keys(idle.counts).map((k) => ({ counts: { ...idle.counts, [k]: 1 } })),
  ]) {
    row = { ...idle, ...unavailable }
    assert.doesNotMatch(await render(), /data-cleanup/)
  }
})

test('cleanup is a separate single-checkout request with literal evidence and a fresh human confirmation', async (t) => {
  const row = { ...idle, cleanup }
  const fetch = offline(t, async () => Response.json({ rows: [row] }))
  const signal = new AbortController().signal
  const text = await cleanupRequest(kept, signal)
  const [url, init] = fetch.mock.calls[0].arguments
  assert.equal(url, 'api/worktree-departure')
  assert.equal(init.headers['X-Garden'], 'worktree-departure')
  assert.equal(init.signal, signal)
  assert.deepEqual(JSON.parse(init.body), { ids: [kept.id], cleanup: true })
  const meta = JSON.parse(text.split('\n\n')[1])
  assert.deepEqual(meta, {
    currentFolder: cleanup.basePath,
    currentHEAD: cleanup.baseHead,
    linkedFolder: cleanup.path,
    linkedBranch: cleanup.branch,
    linkedHEAD: cleanup.head,
  })
  for (const part of [
    'same repository',
    'merged into the current HEAD',
    'untracked or ignored files',
    'active workers',
    'explicit confirmation',
    'repeat all checks',
    'Never force',
    'delete branches',
    'remove ignored files',
  ])
    assert.ok(text.includes(part), part)
  assert.doesNotMatch(text, /git worktree|--force|rm -|Remove-Item|git branch/i)
  row.cleanup = { ...cleanup, basePath: 'C:\\Projects\\Base Folder', path: 'C:\\Projects\\Review' }
  const windows = await cleanupRequest(kept)
  assert.equal(JSON.parse(windows.split('\n\n')[1]).linkedFolder, row.cleanup.path)
})

test('missing evidence, changed selection or unsafe identifiers never produce a cleanup request', async (t) => {
  let rows = []
  const fetch = offline(t, async () => Response.json({ rows }))
  for (const target of [added, current, missing, { ...kept, id: 'arbitrary-path' }])
    assert.equal(await cleanupRequest(target), undefined)
  assert.equal(fetch.mock.callCount(), 0)
  const candidate = { ...idle, cleanup }
  for (const bad of [
    [],
    [candidate, candidate],
    [idle],
    [{ ...candidate, tree: first.id }],
    [{ ...candidate, sessions: 1 }],
    [{ ...candidate, counts: { ...idle.counts, untracked: 1 } }],
    ...[
      { head: '123' },
      { baseHead: '0'.repeat(40) },
      { baseHead: 'f'.repeat(64) },
      { branch: 'HEAD' },
      { branch: 'main' },
      { branch: '../other' },
      { branch: 'bad\nbranch' },
      { path: 'relative/Review' },
      { path: '/var/../Review' },
      { path: '/var/.git/Review' },
      { path: '/var/$HOME/Review' },
      { path: '/var/Actual' },
      { basePath: cleanup.path },
      { basePath: cleanup.path + '/nested' },
      { basePath: 'C:\\Projects\\Review', path: 'c:/projects/Review' },
      { basePath: '/var/\u202eevil' },
      { basePath: '/var/"wrong"' },
    ].map((edit) => [{ ...candidate, cleanup: { ...cleanup, ...edit } }]),
  ]) {
    rows = bad
    assert.equal(await cleanupRequest(kept), undefined, JSON.stringify(rows))
  }
})
