import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { analyzeRepo, recommend, sampleSummary } from '../lib/staffing.mjs'

// All fixture writes and Git operations stay inside this disposable directory.
function fixture(t) {
  const base = resolve(tmpdir())
  const dir = mkdtempSync(join(base, 'garden test-'))
  t.after(() => {
    assert.equal(dirname(dir), base)
    rmSync(dir, { recursive: true, force: true })
  })
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(dir, 'missing'),
    GIT_AUTHOR_EMAIL: 'hidden@example.invalid',
    GIT_AUTHOR_NAME: 'hidden',
    GIT_COMMITTER_EMAIL: 'hidden@example.invalid',
    GIT_COMMITTER_NAME: 'hidden',
  })
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, windowsHide: true })
  function commit(date, ...paths) {
    env.GIT_COMMITTER_DATE = env.GIT_AUTHOR_DATE = date
    for (const file of paths) {
      mkdirSync(dirname(join(dir, file)), { recursive: true })
      writeFileSync(join(dir, file), 'hidden contents ' + date)
    }
    git('add', '.')
    git('commit', '-qm', 'hidden message')
  }
  return { dir, git, commit }
}

test('missing path, non-repository and empty history stay usable', async (t) => {
  const { dir, git } = fixture(t)
  for (const path of [undefined, '', dir, join(dir, 'missing')]) {
    const history = await analyzeRepo(path)
    assert.equal(history.status, 'unavailable')
    assert.equal(recommend(history).count, 1)
  }
  git('init', '-q')
  assert.deepEqual(await analyzeRepo(dir), { status: 'empty', commits: 0, days: 0, areas: [] })
})

test('summarizes only the requested subtree and exposes no names, email, messages or content', async (t) => {
  const { dir, git, commit } = fixture(t)
  git('init', '-q')
  commit('2026-01-01T23:00:00Z', 'app/ui/hidden.tsx', 'app/ui/hidden bar.tsx', 'app/ui/hidden.test.tsx')
  commit('2026-01-03T01:00:00Z', 'app/ui/hidden.tsx', 'app/dist/hidden.js')
  commit('2026-01-05T10:00:00Z', 'other/hidden.sql')
  const history = await analyzeRepo(join(dir, 'app'))
  assert.deepEqual(history, {
    status: 'ok',
    commits: 2,
    days: 3,
    areas: [
      { name: 'Interface', commits: 2, solo: 1 },
      { name: 'Tests', commits: 1, solo: 0 },
    ],
  })
  assert.doesNotMatch(JSON.stringify(recommend(history, 10)), /hidden/)
  assert.equal(recommend(history).count, 1)
  assert.deepEqual(
    (await analyzeRepo(dir)).areas.find((a) => a.name === 'Data'),
    { name: 'Data', commits: 1, solo: 1 },
  )
})

test('only repeated independent commits justify automatic specialist seats', () => {
  const coupled = {
    commits: 15,
    areas: [
      { name: 'Core', commits: 14, solo: 1 },
      { name: 'Tests', commits: 13, solo: 0 },
    ],
  }
  assert.equal(recommend(coupled).count, 2)
  const auto = recommend(sampleSummary)
  assert.equal(auto.count, 5)
  assert.deepEqual(
    auto.roles.map((role) => role.title),
    ['Project lead', 'Reviewer', 'API builder', 'Test engineer', 'Technical writer'],
  )
})

test('exact plans keep unique named roles and a stable independent recommendation', () => {
  const source = structuredClone(sampleSummary)
  for (const n of [1, 2, 3, 5, 10, 25, 50]) {
    const { roles, suggested, count } = recommend(sampleSummary, n)
    assert.equal(count, n)
    assert.equal(suggested, 5)
    assert.equal(roles.length, n)
    assert.equal(new Set(roles.map((role) => role.title)).size, n)
    for (const { reason, room, voice } of roles) {
      assert.match(room, /^(front|studio|review|planning|github|teams)$/)
      assert.ok(reason && voice && voice.length < 100)
    }
  }
  const lineup = (n) => recommend(sampleSummary, n).roles.map((role) => role.title)
  assert.deepEqual(lineup(10).slice(0, 5), lineup(5))
  assert.equal(new Set(recommend(sampleSummary, 10).roles.map((role) => role.room)).size, 6)
  assert.deepEqual(source, sampleSummary)
  for (const n of [0, 51, null, Infinity, NaN, 2.5, '3']) {
    assert.throws(() => recommend(sampleSummary, n), RangeError)
  }
})
