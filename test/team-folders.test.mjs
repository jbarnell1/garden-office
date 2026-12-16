import test from 'node:test'
import assert from 'node:assert/strict'
import { folderAdvice, folderPanel } from '../public/team-folders.js'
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
    rows: trees.map(({ id }) => ({
      status: 'ready',
      tree: id,
      shared: 0,
      counts: { staged: 0, unstaged: 0, both: 0, conflicts: 0, untracked: 0 },
    })),
  }
  const read = (chosen, now = 100001) => folderAdvice(members, ctx, hosts, snapshot, chosen, now)
  return { ctx, trees, members, hosts, snapshot, read }
}

test('a clean checkout is offered once to an implementation desk and never applied by suggestion', () => {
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
