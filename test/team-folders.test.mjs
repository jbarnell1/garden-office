import test from 'node:test'
import assert from 'node:assert/strict'
import { assignFolders, folderAdvice, folderPanel, withTeamFolder } from '../public/team-folders.js'
import { planProblem, reviewTeam, suggestTeam } from '../public/team-planner.js'

function fixture(n = 4) {
  const trees = Array.from({ length: n }, (_, i) => ({
    id: i.toString(16).padStart(24, '0'),
    current: i === 0,
    label: i ? 'Worktree ' + i : 'Current',
  }))
  const members = ['Lead', 'UI builder', 'API builder', 'Planner', 'Independent reviewer'].map((role, i) => ({
    seat: i + 1,
    name: ['Fran', 'Noor', 'Ava', 'Tom', 'Sasha'][i],
    role,
    provider: i % 2 ? 'codex' : 'claude',
    tree: null,
  }))
  const hosts = { installed: ['codex', 'claude'], rows: [] }
  const ctx = { git: true, trees, occupied: new Map(), workers: [] }
  const snapshot = {
    at: 100000,
    rows: trees.map(({ id }, i) => ({
      status: 'ready',
      head: 'a'.repeat(40),
      branch: i ? 'feature/desk-' + i : 'main',
      tree: id,
      shared: 0,
      counts: { staged: 0, unstaged: 0, both: 0, conflicts: 0, untracked: 0 },
    })),
  }
  const read = (chosen, now = 100001) => folderAdvice(members, ctx, hosts, snapshot, chosen, now)
  return { ctx, trees, members, hosts, snapshot, read }
}

test('linked folders require an explicit desk selection and never become automatic worktree picks', () => {
  const { ctx, hosts, trees, members, read } = fixture()
  const id = 'b'.repeat(24)
  hosts.workspaces = [{ id, label: 'Api', path: '/samples/api', missing: false }]
  hosts.rows.push({ tree: id, seat: 15, name: 'Ivy', state: 'idle' })
  const goal = 'Check the interface and request an independent review'
  const draft = suggestTeam({ goal, size: 3 }, null, ctx, hosts)
  assert.ok(draft.members.every((m) => m.tree === null && !m.workspace))
  assert.ok(read().offers.every(({ tree }) => tree.id !== id))
  const data = { goal, context: '', minutes: 10, turns: 12, members }
  members[1] = { ...members[1], tree: id }
  assert.match(planProblem(data, ctx, hosts), /folder/)
  members[1] = withTeamFolder(
    { ...members[1], autoTree: true, autoHead: 'e'.repeat(40), autoBranch: 'draft' },
    id,
    hosts,
  )
  assert.equal(members[1].workspace, true)
  assert.equal(members[1].autoTree, undefined)
  assert.equal(planProblem(data, ctx, hosts), undefined)
  assert.ok(read().offers.every(({ seat }) => seat !== 2))
  assert.ok(read().warnings.includes('Api · another session here'))
  hosts.workspaces[0].missing = true
  assert.match(planProblem(data, ctx, hosts), /folder/)
  members[1] = withTeamFolder(members[1], trees[1].id, hosts)
  assert.equal(members[1].workspace, undefined)
  assert.equal(planProblem(data, ctx, hosts), undefined)
})

test('recommendations reserve each clean checkout once without mutating the roster', () => {
  const { ctx, trees, members, read } = fixture()
  members[0].role = 'UI builder'
  members.at(-1).role = 'Core developer'
  assert.match(folderPanel(members, ctx), /type="button" data-check-trees/)
  assert.deepEqual(read().offers, [
    { seat: 2, tree: trees[1] },
    { seat: 3, tree: trees[2] },
  ])
  assert.ok(members.every((m) => m.tree === null))
  members[3].tree = trees[1].id
  assert.deepEqual(read().offers, [
    { seat: 2, tree: trees[2] },
    { seat: 3, tree: trees[3] },
  ])
  members[1].tree = trees[2].id
  assert.deepEqual(read().offers, [{ seat: 3, tree: trees[3] }])
  members[1].name = 'Sky'
  members[1].tree = null
  assert.deepEqual(read(new Set([2])).offers, [{ seat: 3, tree: trees[2] }])
  members[2].role = 'Researcher'
  assert.deepEqual(read(new Set([2])).offers, [])
})

test('a parallel writer gets one complete branch and revision proof while manual choices stay manual', () => {
  const { ctx, hosts, members, snapshot, trees } = fixture()
  const choose = (manual = new Set()) => assignFolders(members, ctx, hosts, snapshot, manual, 100001).picks
  assert.match(folderPanel(members, ctx), /data-auto-trees checked/)
  assert.deepEqual([...choose().keys()], [2, 3])
  assert.deepEqual(choose().get(2), {
    tree: trees[1].id,
    autoTree: true,
    autoHead: 'a'.repeat(40),
    autoBranch: 'feature/desk-1',
  })
  members[1].tree = trees[2].id
  members[1].name = 'New name'
  assert.deepEqual([...choose(new Set([2])).keys()], [3])
  assert.equal(choose(new Set([2])).get(3).tree, trees[1].id)
  assert.equal(choose(new Set([2, 3])).size, 0)
  members[1].tree = null
  assert.deepEqual([...choose(new Set([2])).keys()], [3])
  for (const row of snapshot.rows) row.head = 'f'.repeat(64)
  assert.equal(choose().get(2).autoHead, 'f'.repeat(64))
  const places = members.map(() => ({ folder: '/root', binary: '/app' }))
  const people = members.map((m) => ({ ...m, ...choose().get(m.seat) }))
  const review = reviewTeam({ members: people, goal: 'Write docs', turns: 8, minutes: 10 }, places)
  assert.match(review, /Auto · feature\/desk-1 · f{12}/)
})

test('only same-commit writer branches may be chosen automatically', () => {
  for (const change of [
    (rows) => delete rows[0].head,
    (rows) => delete rows[0].branch,
    (rows) => (rows[0].status = 'changed'),
    (rows) => delete rows[1].head,
    (rows) => (rows[1].head = 'b'.repeat(40)),
    (rows) => (rows[0].head = rows[1].head = '0'.repeat(40)),
    (rows) => (rows[0].head = rows[1].head = 'ab'),
    (rows) => (rows[0].branch = rows[1].branch),
    ...[
      undefined,
      '',
      'main',
      'MASTER',
      'HEAD',
      '../unsafe',
      'a/.b',
      'a//b',
      'a.lock',
      'a\n',
      'a'.repeat(161),
    ].map((value) => (rows) => (rows[1].branch = value)),
  ]) {
    const { read, snapshot } = fixture(2)
    change(snapshot.rows)
    assert.equal(read().offers.length, 0, String(change))
  }
})

test('busy worktrees include observed helpers and waiting, idle or unseated host sessions', () => {
  const { ctx, trees, hosts, read } = fixture(6)
  ctx.workers.push(
    { worktree: trees[1].id, type: 'working', parent: 'lead' },
    { worktree: trees[2].id, type: 'waiting' },
    { worktree: trees[4].id, type: 'end' },
  )
  hosts.rows.push({ tree: trees[3].id, state: 'idle' }, { tree: trees[4].id, state: 'closed' })
  const original = read()
  assert.deepEqual(original.offers, [
    { seat: 2, tree: trees[4] },
    { seat: 3, tree: trees[5] },
  ])
  ctx.workers.push({ worktree: trees[4].id, type: 'working' })
  assert.ok(!read().offers.some((o) => o.tree.id === original.offers[0].tree.id))
  hosts.rows.push({ tree: trees[5].id, state: 'waiting' })
  assert.deepEqual(read().offers, [])
  ctx.workers.push({ worktree: trees[0].id, type: 'waiting' })
  assert.deepEqual(read().warnings, ['Current · another session here'])
})

test('only a fresh, exact, complete and unoccupied Git result can make an offer', () => {
  for (const change of [
    ({ ctx }) => (ctx.available = false),
    ({ ctx }) => delete ctx.workers,
    ({ ctx }) => ctx.workers.push({ linked: true, type: 'working' }),
    ({ hosts }) => hosts.rows.push({ state: 'waiting' }),
    ({ trees }) => (trees[0].missing = true),
    ({ trees }) => (trees[1].missing = true),
    ({ snapshot }) => snapshot.rows.reverse(),
    ({ snapshot }) => snapshot.rows.pop(),
    ({ snapshot }) => (snapshot.rows[1].shared = 1),
    ({ snapshot }) => delete snapshot.rows[1].counts.conflicts,
    ({ snapshot }) => (snapshot.at = 0),
    ({ snapshot }) => (snapshot.at = 999999),
    ...['missing', 'changed', 'unavailable'].map(
      (status) =>
        ({ snapshot }) =>
          (snapshot.rows[1].status = status),
    ),
    ...['staged', 'both', 'unstaged', 'conflicts', 'untracked'].map(
      (k) =>
        ({ snapshot }) =>
          (snapshot.rows[1].counts[k] = 1),
    ),
  ]) {
    const f = fixture(2)
    change(f)
    assert.deepEqual(f.read().offers, [], String(change))
  }
  const { read } = fixture(2)
  assert.equal(read().offers.length, 1)
  assert.equal(read(undefined, 160001).offers.length, 0)
})

test('manual sharing remains valid, names collisions across providers and surfaces risks before consent', () => {
  const { ctx, trees, members, hosts, snapshot, read } = fixture()
  members[1].tree = members[2].tree = trees[1].id
  snapshot.rows[1].counts.conflicts = 1
  snapshot.rows[0].counts.untracked = 2
  const data = { goal: 'Fix the form', members, minutes: 30, turns: 12 }
  assert.equal(planProblem(data, ctx, hosts), undefined)
  const { offers, warnings } = read()
  assert.deepEqual(offers, [])
  assert.deepEqual(warnings, ['Current · local changes', 'Worktree 1 · unresolved conflicts'])
  const places = members.map((m) => ({ folder: m.tree ? '/second' : '/first', binary: '/bin/' + m.provider }))
  const review = reviewTeam(data, places, [...warnings, '<unsafe>'])
  assert.match(review, /Noor and Ava share a folder/)
  assert.match(review, /Fran, Tom, and Sasha share a folder/)
  assert.match(review, /unresolved conflicts/)
  assert.match(review, /does not merge/)
  assert.match(review, /data-start disabled/)
  assert.doesNotMatch(review, /<unsafe>| checked/)
  trees[1].missing = true
  assert.match(planProblem(data, ctx, hosts), /unavailable/)
})

test('ordinary non-Git, one-folder and non-writing teams retain manual planning and no scan control', () => {
  const { ctx, members, hosts } = fixture()
  for (const project of [
    { ...ctx, git: false },
    { ...ctx, trees: [] },
    { ...ctx, trees: ctx.trees.slice(0, 1) },
  ]) {
    const request = { goal: 'Build an API and UI', size: 4 }
    const team = suggestTeam(request, null, project, hosts)
    assert.equal(folderPanel(team.members, project), '')
    assert.ok(team.members.every((m) => m.tree === null))
    assert.equal(planProblem({ ...request, ...team }, project, hosts), undefined)
  }
  assert.equal(folderPanel([members[0], members[3], members[4]], ctx), '')
})
