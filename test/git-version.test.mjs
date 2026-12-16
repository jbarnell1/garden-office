import test from 'node:test'
import assert from 'node:assert/strict'
import { supportsWorktrees, worktreeSupport } from '../lib/git.mjs'
import { worktrees } from '../lib/worktrees.mjs'
import { digest } from '../observer/events.mjs'
import { worktreeMarkup } from '../public/worktree-picker.js'

test('only use versions supporting NUL-delimited worktree records', () => {
  for (const value of ['2.34.1', '2.35.9', '1.99', 'unknown', '2.3'])
    assert.equal(supportsWorktrees('git version ' + value), false)
  for (const value of ['2.36.0', '2.39.3 (Apple Git-145)', '2.56.0.windows.1', '3.0.0'])
    assert.ok(supportsWorktrees('git version ' + value))
  assert.match(worktreeMarkup({ trees: [], unsupportedGit: true }), /Git 2\.36/)
  const revoke = worktreeMarkup({ trees: [{ id: 'a', selected: true, missing: true }], unsupportedGit: true })
  assert.match(revoke, /Uncheck to remove/)
  assert.match(revoke, /Git 2\.36/)
})

test('an old Git cannot silently report zero worktrees', async (t) => {
  const root = process.cwd()
  const compatible = await worktreeSupport(root)
  if (process.env.GARDEN_TEST_OLD_GIT)
    assert.equal(compatible, false, 'This CI job must have Git before 2.36')
  if (compatible) return t.skip('Requires Git before 2.36, exercised on Ubuntu 22.04')
  const scope = worktrees(root, digest('old-git-fixture'))
  const model = await scope.picker()
  assert.equal(model.unsupportedGit, true)
  assert.match(worktreeMarkup(model), /Git 2\.36/)
  await assert.rejects(scope.picker({ tickets: true, ids: [] }), /Git 2\.36/)
})
