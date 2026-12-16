import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { projectKey } from '../observer/project.mjs'
import { recordHook } from '../observer/index.mjs'
import { writerSnapshot, writerAvailable, cleanupReview } from '../lib/writer-checkout.mjs'
import { readWorktreeOverview } from '../lib/worktree-overview.mjs'
import { leavingWorktrees } from '../lib/worktree-requests.mjs'

// Two disposable repositories, no worktree registration or shared objects.
// A separate Git directory supplies a realistic linked .git file. Identical
// content, timestamps and authors reproduce the same baseline in both repos.
async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-writer-'))
  const home = join(root, 'private state')
  const previous = new Map()
  for (const key of [
    'HOME',
    'USERPROFILE',
    'XDG_CONFIG_HOME',
    'GARDEN_OFFICE_HOME',
    'GARDEN_RETURN',
    'GARDEN_SEAT',
  ]) {
    previous.set(key, process.env[key])
    if (key === 'GARDEN_RETURN' || key === 'GARDEN_SEAT') delete process.env[key]
    else process.env[key] = home
  }
  t.after(async () => {
    for (const [key, value] of previous)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  await mkdir(home)
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(home, 'absent'),
    GIT_ALLOW_PROTOCOL: '',
  })
  for (const role of ['AUTHOR', 'COMMITTER']) {
    env['GIT_' + role + '_EMAIL'] = 'writer@example.invalid'
    env['GIT_' + role + '_NAME'] = 'Fixture'
    env['GIT_' + role + '_DATE'] = '2024-01-01T12:00:00+00:00'
  }
  async function init(current) {
    const path = join(root, current ? 'base' : 'private linked')
    await mkdir(path)
    const gitDir = current ? join(path, '.git') : join(root, 'simulated metadata')
    const git = (...args) =>
      execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
        cwd: path,
        env,
        stdio: 'pipe',
        windowsHide: true,
        encoding: 'utf8',
      }).trimEnd()
    const write = (file, text) => writeFile(join(path, file), text)
    git('init', '-q', '--template=', ...(current ? [] : ['--separate-git-dir=' + gitDir]))
    git('config', 'core.autocrlf', 'false')
    const branch = current ? 'main' : 'garden/example'
    git('symbolic-ref', 'HEAD', 'refs/heads/' + branch)
    await write('private-calendar.txt', 'Booked\n')
    await write('.gitignore', 'ignored.notes\n')
    git('add', '--all')
    git('commit', '-qm', 'Private baseline')
    const id = digest(path)
    return {
      path,
      gitDir,
      git,
      write,
      id,
      branch,
      head: git('rev-parse', 'HEAD'),
      source: { path, gitDir, row: { id, current } },
    }
  }
  const base = await init(true)
  const writer = await init(false)
  assert.equal(base.head, writer.head)
  const connections = { sources: async () => [base.source, writer.source] }
  const plan = () => readWorktreeOverview(connections, { planning: true })
  const snapshot = () => writerSnapshot(connections, writer.id)
  const cleanup = () => cleanupReview(connections, writer.id)
  const leaving = (count = () => 0, inspect = true) =>
    leavingWorktrees(connections, { count }, { ids: [writer.id], ...(inspect && { cleanup: true }) })
  return { base, writer, connections, plan, snapshot, cleanup, leaving }
}

test('a deliberate planning scan alone includes eligible branch and HEAD, never paths or names', async (t) => {
  const { base, writer, connections, plan } = await fixture(t)
  const before = await readFile(join(writer.gitDir, 'index'))
  const ordinary = await readWorktreeOverview(connections, {})
  for (const row of ordinary.rows) {
    assert.equal(row.status, 'ready')
    assert.ok(!('head' in row) && !('branch' in row))
  }
  const result = await plan()
  assert.deepEqual(
    result.rows.map((r) => [r.tree, r.head, r.branch]),
    [
      [base.id, base.head, base.branch],
      [writer.id, writer.head, writer.branch],
    ],
  )
  assert.doesNotMatch(
    JSON.stringify(result),
    /private linked|private-calendar|Private baseline|example\.invalid/,
  )
  assert.deepEqual(await readFile(join(writer.gitDir, 'index')), before)
  const member = { tree: writer.id, autoTree: true, autoHead: writer.head, autoBranch: writer.branch }
  assert.equal(await writerAvailable(connections, { tree: writer.id }), false)
  assert.equal(await writerAvailable(connections, { ...member, autoTree: false }), false)
  assert.equal(await writerAvailable(connections, member), true)
  writer.git('branch', '-m', 'different')
  assert.equal(await writerAvailable(connections, member), false)
})

test('dirty linked folders still contribute anonymous overlap counts but cannot be proposed or cleaned', async (t) => {
  const { base, writer, plan, cleanup, leaving } = await fixture(t)
  await base.write('private-calendar.txt', 'Current draft\n')
  await writer.write('private-calendar.txt', 'Linked draft\n')
  await writer.write('scratch', 'Untracked note\n')
  const { rows } = await plan()
  assert.equal(rows[1].counts.unstaged, 1)
  assert.equal(rows[1].counts.untracked, 1)
  assert.equal(rows[1].shared, 1)
  assert.deepEqual(rows[1].matches, [{ tree: base.id, count: 1 }])
  assert.equal(rows[1].head, undefined)
  assert.equal(rows[1].branch, undefined)
  assert.doesNotMatch(JSON.stringify(rows), /private-calendar|scratch|draft/)
  assert.equal(await cleanup(), undefined)
  assert.equal((await leaving()).rows[0].cleanup, undefined)
  assert.equal(await readFile(join(writer.path, 'scratch'), 'utf8'), 'Untracked note\n')
})

test('cleanup review is separate, limited to a single selected idle folder and withheld when a chat starts', async (t) => {
  const { base, writer, connections, leaving } = await fixture(t)
  const before = await readFile(join(writer.gitDir, 'index'))
  const ordinary = await leaving(undefined, false)
  assert.equal(ordinary.rows[0].cleanupAvailable, true)
  assert.doesNotMatch(JSON.stringify(ordinary), /private linked|garden\/example|basePath|baseHead/)
  assert.equal(await cleanupReview(connections, null), undefined)
  assert.equal(await cleanupReview(connections, base.id), undefined)
  const verified = await leaving()
  assert.deepEqual(verified.rows[0].cleanup, {
    path: writer.path,
    basePath: base.path,
    head: writer.head,
    baseHead: base.head,
    branch: writer.branch,
  })
  let count = 0
  const started = await leaving(() => count++)
  assert.equal(started.rows[0].sessions, 1)
  assert.equal(started.rows[0].cleanup, undefined)
  assert.equal((await leaving(() => 1)).rows[0].cleanup, undefined)
  assert.equal(writer.git('rev-parse', 'HEAD'), writer.head)
  assert.deepEqual(await readFile(join(writer.gitDir, 'index')), before)
  for (const ids of [[base.id], [digest('unknown')], [writer.id, base.id], [writer.id, writer.id]]) {
    await assert.rejects(
      leavingWorktrees(connections, { count: () => 0 }, { ids, cleanup: true }),
      RangeError,
    )
  }
})

test('unmerged local work remains protected until the exact commit is an ancestor of the current HEAD', async (t) => {
  const { base, writer, cleanup, connections } = await fixture(t)
  const next = (repo) => repo.git('commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', 'Proposed edit')
  const branchTip = next(writer)
  assert.equal(next(base), branchTip)
  writer.git('update-ref', 'HEAD', branchTip)
  assert.equal(await cleanup(), undefined)
  const baseTip = base.git('commit-tree', 'HEAD^{tree}', '-p', branchTip, '-m', 'Integrated')
  base.git('update-ref', 'HEAD', baseTip)
  const proof = await cleanup()
  assert.equal(proof.head, branchTip)
  assert.equal(proof.baseHead, baseTip)
  assert.equal(
    await writerAvailable(connections, {
      tree: writer.id,
      autoTree: true,
      autoHead: branchTip,
      autoBranch: writer.branch,
    }),
    false,
  )
})

test('ignored files, masked tracked paths and Git operation locks exclude a cleanup request', async (t) => {
  const { writer, cleanup, snapshot } = await fixture(t)
  await writer.write('ignored.notes', 'Private local settings')
  assert.equal(await cleanup(), undefined)
  assert.equal(await readFile(join(writer.path, 'ignored.notes'), 'utf8'), 'Private local settings')
  await unlink(join(writer.path, 'ignored.notes'))
  writer.git('update-index', '--assume-unchanged', 'private-calendar.txt')
  await writer.write('private-calendar.txt', 'Invisible local edit\n')
  assert.equal((await snapshot()).head, undefined)
  assert.equal(await cleanup(), undefined)
  await writer.write('private-calendar.txt', 'Booked\n')
  writer.git('update-index', '--no-assume-unchanged', 'private-calendar.txt')
  await writeFile(join(writer.gitDir, 'locked'), 'Keep for review')
  assert.equal((await snapshot()).head, undefined)
  assert.equal(await cleanup(), undefined)
})

test('observed activity, detached HEAD and protected branches withhold writer and cleanup evidence', async (t) => {
  const { writer, cleanup, snapshot } = await fixture(t)
  const key = await projectKey(writer.path)
  const signal = (hook_event_name) =>
    recordHook(key, 'claude', { cwd: writer.path, session_id: 'fixture-only', hook_event_name })
  await signal('SessionStart')
  assert.equal((await snapshot()).head, undefined)
  assert.equal(await cleanup(), undefined)
  await signal('SessionEnd')
  assert.equal((await snapshot()).head, writer.head)
  writer.git('branch', '-m', 'main')
  assert.equal((await snapshot()).head, undefined)
  writer.git('checkout', '--detach', '-q', 'HEAD')
  assert.equal(await cleanup(), undefined)
})
