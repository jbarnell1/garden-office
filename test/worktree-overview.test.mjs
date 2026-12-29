import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { countStatus, readChanges } from '../lib/changes.mjs'
import { readWorktreeOverview } from '../lib/worktree-overview.mjs'
import { gitRequirement, worktreeSupport } from '../lib/git.mjs'
import { worktrees } from '../lib/worktrees.mjs'
import { digest } from '../observer/events.mjs'
import { deskOccupants, overviewCards, visitOccupant } from '../public/worktree-overview.js'
import { createDemo } from '../scripts/pages-api.mjs'

const source = (i) => ({ path: 'sensitive-' + i, row: { id: digest('fixture', i) }, since: 1 })
const selection = (rows) => ({ sources: async () => rows })
const stub = (rows, read) => readWorktreeOverview(selection(rows), {}, undefined, read)
const none = countStatus('')

test('one path changed by three worktrees counts once per checkout and once in every pair', async () => {
  const rows = [source(1), source(2), source(3), source(4)]
  const input = [
    'M  hidden\0 M other\0?? private\0',
    'UU hidden\0D  other\0?? private\0',
    'AM hidden\0?? private\0',
    '?? private\0',
  ]
  const result = await stub(rows, (path, tracked) =>
    countStatus(input[rows.findIndex((row) => row.path === path)], tracked),
  )
  assert.deepEqual(
    result.rows.map((r) => r.shared),
    [2, 2, 1, 0],
  )
  assert.deepEqual(result.rows[0].matches, [
    { tree: rows[1].row.id, count: 2 },
    { tree: rows[2].row.id, count: 1 },
  ])
  assert.equal(result.rows[1].counts.conflicts, 1)
  assert.deepEqual(result.rows[3].matches, [])
  assert.doesNotMatch(JSON.stringify(result), /sensitive|hidden|other|private/)
  assert.deepEqual(
    overviewCards(result.rows, []).map((card) => card.index),
    [1, 0, 2, 3],
  )
})

test('byte-distinct paths and untracked files stay separate, including names with line breaks', async () => {
  const rows = [source(1), source(2)]
  const result = await stub(rows, (path, tracked) =>
    countStatus(' M dir/\nfile\0 M name' + (path === rows[0].path ? '\x80' : '\x81') + '\0?? new\0', tracked),
  )
  assert.deepEqual(
    result.rows.map((r) => r.shared),
    [1, 1],
  )
})

test('invalid options and arbitrary checkout IDs cannot direct a read', async () => {
  const connections = {
    sources() {
      throw Error('unexpected read')
    },
  }
  for (const body of [
    null,
    undefined,
    [],
    false,
    '',
    1,
    { tree: null },
    { path: '../other' },
    { refresh: true },
  ])
    await assert.rejects(readWorktreeOverview(connections, body), RangeError)
  for (const sources of [
    [],
    [source(1), source(1)],
    [{ path: 'root', row: { id: 'raw branch' } }],
    Array.from({ length: 51 }, (_, i) => source(i)),
  ])
    await assert.rejects(
      stub(sources, () => assert.fail()),
      RangeError,
    )
  const result = await stub([{ path: 'root' }], () => none)
  assert.deepEqual(result.rows, [{ tree: null, status: 'ready', counts: none, shared: 0, matches: [] }])
})

test('missing and partial scans cannot claim an overlap or impersonate a clean checkout', async () => {
  const rows = [source(1), source(2), source(3)]
  rows[2].row.missing = true
  const called = []
  const result = await stub(rows, (path, tracked) => {
    called.push(path)
    tracked.add('secret')
    if (path === rows[1].path) throw Error('private stderr ' + path)
    return { ...none, unstaged: 1 }
  })
  assert.deepEqual(
    called,
    rows.slice(0, 2).map((r) => r.path),
  )
  assert.deepEqual(
    result.rows.map((r) => r.status),
    ['ready', 'unavailable', 'missing'],
  )
  assert.equal(result.rows[0].shared, 0)
  assert.equal(result.rows[1].counts, undefined)
  assert.doesNotMatch(JSON.stringify(result), /secret|private|sensitive/)
})

test('drop changed rows before comparison and refuse a reordered selection', async () => {
  const before = [source(1), source(2), source(3), source(4)]
  const read = (after) => {
    const sourceLists = [before, after]
    return readWorktreeOverview({ sources: async () => sourceLists.shift() }, {}, undefined, (_, tracked) =>
      countStatus(' M hidden\0', tracked),
    )
  }
  const result = await read([
    source(1),
    { ...source(2), since: 2 },
    { ...source(3), path: 'other' },
    { ...source(4), path: undefined },
  ])
  assert.deepEqual(
    result.rows.map((r) => r.status),
    ['ready', 'changed', 'changed', 'missing'],
  )
  assert.equal(result.rows[0].shared, 0)
  assert.ok(result.rows.slice(1).every((r) => !r.counts && !r.matches))
  await assert.rejects(read([...before].reverse()), /changed/)
  await assert.rejects(read(before.slice(1)), /changed/)
})

test('at most two status scans run at once and cancellation stops queued work', async () => {
  const rows = Array.from({ length: 50 }, (_, i) => source(i))
  let running = 0,
    peak = 0,
    calls = 0
  const scan = async () => {
    calls++
    peak = Math.max(peak, ++running)
    await new Promise((resolve) => setImmediate(resolve))
    running--
    return none
  }
  const result = await stub(rows, scan)
  assert.equal(result.rows.length, 50)
  assert.equal(peak, 2)
  calls = 0
  const job = new AbortController()
  const pending = readWorktreeOverview(selection(rows), {}, job.signal, scan)
  setImmediate(() => job.abort())
  await assert.rejects(pending, /cancelled/)
  assert.equal(calls, 2)
  assert.equal(running, 0)
})

test('only visible parent desks appear and user-controlled names are escaped', async () => {
  const rows = [source(1), source(2), source(3)]
  const { rows: result } = await stub(rows, () => none)
  const person = { name: '<Ivy>', worktree: result[0].tree, ticket: 'APP-1' }
  const cards = overviewCards(result, [
    person,
    { ...person, name: 'private helper', parent: 'leader' },
    { ...person, name: 'former', type: 'end' },
    { ...person, name: 'other', worktree: 'unknown' },
    { ...person, name: 'Ana', ticket: 'APP-9' },
    { ...person, name: 'Mae', worktree: result[1].tree },
  ])
  assert.equal(cards[0].people.length, 2)
  assert.match(cards[0].markup, /Visit &#60;Ivy&#62;/)
  assert.match(cards[0].markup, /data-tree-visit="0"/)
  assert.doesNotMatch(cards[0].markup, /data-visit=/)
  assert.doesNotMatch(cards[0].markup, /<Ivy>|private helper|former|other|APP-1|APP-9/)
  assert.match(cards[1].markup, /APP-1/)
  assert.match(cards[2].markup, /No workers at a desk/)
  assert.match(cards[2].markup, /data-changes/)
})

test('morning demo keeps Changes and the worktree overview consistent', async () => {
  const morning = await createDemo(undefined, true, true)
  const options = { method: 'POST', body: '{}' }
  const path = 'api/worktree-overview'
  assert.equal((await morning(path)).status, 404)
  assert.equal((await morning(path, { ...options, body: '{"path":"other"}' })).status, 400)
  assert.equal((await (await createDemo())(path, options)).status, 404)
  const { rows } = await (await morning(path, options)).json()
  assert.equal(rows.length, 3)
  for (const row of rows) {
    for (const other of rows) {
      if (other.tree === row.tree) continue
      const changes = await (
        await morning('api/changes', {
          method: 'POST',
          body: JSON.stringify({ tree: row.tree, compare: other.tree }),
        })
      ).json()
      assert.deepEqual(changes.counts, row.counts)
      assert.equal(changes.overlap, row.matches.find((m) => m.tree === other.tree)?.count || 0)
    }
  }
  assert.deepEqual(
    rows.map((r) => r.shared),
    [2, 2, 0],
  )
})

test('worktree visits disambiguate names with assigned desks and recheck the occupant', async () => {
  const { rows } = await stub([source(1), source(2)], () => none)
  const worktree = rows[0].tree
  const occupant = {
    name: 'Ivy',
    worktree,
    seat: 1,
    ticket: 'APP-1',
    host: 'codex',
    type: 'waiting',
    model: 'private model',
    history: ['private task'],
  }
  const occupied = new Map([
    [9, { ...occupant, id: 'chat-9' }],
    [4, { ...occupant, id: 'chat-4', host: 'claude', type: 'write' }],
    [1, { ...occupant, id: 'chat-1', worktree: rows[1].tree }],
    [3, { ...occupant, id: 'helper', parent: 'chat-4' }],
    [6, { ...occupant, id: 'resident', presence: { kind: 'resident' } }],
    [7, { ...occupant, id: 'ended', type: 'end' }],
    [8, { ...occupant, id: 'stale', type: 'stale' }],
    [10, { ...occupant, id: 'old pin', type: 'idle', at: 1 }],
  ])
  const people = deskOccupants(occupied, 13 * 3600000)
  assert.deepEqual(
    people.map((p) => p.desk),
    [1, 4, 9],
  )
  const [card, other] = overviewCards(rows, people)
  assert.match(card.markup, /2 desks/)
  assert.match(card.markup, /Desk 4 · Claude Code · Editing/)
  assert.match(card.markup, /Desk 9 · Codex · Needs you/)
  assert.match(card.search, /desk 9 · codex · needs you/)
  assert.doesNotMatch(card.markup, /Desk 1|chat-|private/)
  assert.doesNotMatch(JSON.stringify(card), /private/)
  assert.match(other.markup, /Desk 1 · Ivy/)
  const target = card.people[1]
  assert.equal(visitOccupant(occupied, worktree, target).id, 'chat-9')
  for (const patch of [
    { id: 'replacement' },
    { ticket: 'APP-2' },
    { host: 'claude' },
    { worktree: rows[1].tree },
    { type: 'end' },
  ]) {
    const next = new Map(occupied).set(9, { ...occupied.get(9), ...patch })
    assert.equal(visitOccupant(next, worktree, target), undefined)
  }
  occupied.set(2, occupied.get(9))
  occupied.delete(9)
  assert.equal(visitOccupant(occupied, worktree, target), undefined)
})

test('disposable Git checkouts exclude unselected worktrees, retain the index and handle a moved checkout', async (t) => {
  if (!(await worktreeSupport(process.cwd()))) return t.skip(gitRequirement)
  const base = await realpath(tmpdir())
  const dir = await mkdtemp(join(base, 'garden-trees-'))
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(dir, 'home')
  t.after(async () => {
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    assert.equal(dirname(dir), base)
    await rm(dir, { recursive: true, force: true })
  })
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(dir, 'absent'),
    GIT_AUTHOR_NAME: 'fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  })
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, windowsHide: true, stdio: 'pipe' })
  const root = join(dir, 'private-root'),
    sibling = join(dir, 'private-side'),
    other = join(dir, 'private-extra')
  await mkdir(root)
  git(root, 'init', '-q', '-b', 'development')
  await writeFile(join(root, 'internal.txt'), 'first')
  git(root, 'add', 'internal.txt')
  git(root, 'commit', '-qm', 'fixture')
  git(root, 'worktree', 'add', '-qb', 'feature/APP-2-confidential', sibling)
  git(root, 'worktree', 'add', '-qb', 'invisible', other)
  await writeFile(join(root, 'internal.txt'), 'second')
  await writeFile(join(root, 'untracked.txt'), 'new')
  await writeFile(join(sibling, 'internal.txt'), 'third')
  git(sibling, 'add', 'internal.txt')
  await writeFile(join(other, 'internal.txt'), 'fourth')
  const connected = worktrees(root, digest(root))
  const candidates = await connected.picker()
  const ids = [candidates.trees.find((t) => t.folder === 'private-side').id]
  await connected.picker({ ids, tickets: true })
  const index = join(root, '.git', 'index')
  const original = await readFile(index)
  const modified = (await stat(index)).mtimeMs
  const result = await readWorktreeOverview(connected, {})
  assert.deepEqual(
    result.rows.map((row) => row.shared),
    [1, 1],
  )
  assert.deepEqual(result.rows[0].counts, { ...none, unstaged: 1, untracked: 1 })
  assert.deepEqual(result.rows[1].counts, { ...none, staged: 1 })
  assert.doesNotMatch(JSON.stringify(result), /internal|private|APP-2|confidential|invisible|\.txt/)
  assert.deepEqual(await readFile(index), original)
  assert.equal((await stat(index)).mtimeMs, modified)
  assert.deepEqual(await readdir(process.env.GARDEN_OFFICE_HOME), ['worktrees'])
  const compare = await readChanges(connected, { tree: result.rows[0].tree, compare: ids[0] })
  assert.equal(compare.overlap, 1)
  await rename(sibling, join(dir, 'moved'))
  const changed = await readWorktreeOverview(connected, {})
  assert.equal(changed.rows[1].status, 'missing')
  assert.equal(changed.rows[0].shared, 0)
})
