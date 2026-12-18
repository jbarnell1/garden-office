import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { workspaceFolders } from '../lib/workspace-folders.mjs'
import { readChanges, summarizeChanges } from '../lib/staffing.mjs'
import { workflowHistory } from '../lib/workflow-history.mjs'
import { historyNote } from '../public/contracts-history.js'
import { startServer } from '../server.mjs'

async function fixture(t) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-workflow-'))
  const previous = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(base, 'private')
  const root = join(base, 'parent')
  await mkdir(root)
  t.after(async () => {
    if (previous === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = previous
    await rm(base, { recursive: true, force: true, maxRetries: 5 })
  })
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(base, 'unused'),
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_AUTHOR_NAME: 'Example',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Example',
  })
  async function repository(name, ...paths) {
    const cwd = join(root, name)
    await mkdir(cwd, { recursive: true })
    const git = (...args) => execFileSync('git', args, { cwd, env, windowsHide: true })
    git('init', '-q')
    for (const [i, files] of paths.entries()) {
      const date = '2026-02-0' + (i + 1) + 'T12:00:00Z'
      env.GIT_AUTHOR_DATE = env.GIT_COMMITTER_DATE = date
      for (const file of files) {
        await mkdir(dirname(join(cwd, file)), { recursive: true })
        await writeFile(join(cwd, file), 'private content ' + date)
      }
      git('add', '.')
      git('commit', '-qm', 'private message')
    }
    return cwd
  }
  return { root, repository }
}

test('a parent office considers selected child repos only, dropping cached history on unlink or replacement', async (t) => {
  const { root, repository } = await fixture(t)
  const web = await repository('secret-web', ['ui/secret.tsx'], ['ui/private.tsx', 'tests/example.ts'])
  const api = await repository('secret-api', ['ui/secret.tsx'], ['api/private.ts'])
  await repository('never-selected', ['docs/private.md'])
  const app = await startServer({ projectPath: root, native: true })
  try {
    const plan = async (params = '') => (await fetch(app.url + 'api/plan' + params)).json()
    const empty = await plan()
    assert.equal(empty.summary.status, 'unavailable')
    assert.equal(empty.count, 1)
    assert.equal(empty.summary.repositories, undefined)
    const first = await app.workspaces.connect(web)
    assert.equal((await plan()).summary.commits, 2)
    const other = await app.workspaces.connect(api, true)
    const data = await plan()
    assert.deepEqual(data.summary.repositories, { linked: 2, included: 2, skipped: 0, root: false })
    assert.match(historyNote(data.summary), /2 of 2 linked folders/)
    assert.equal(data.summary.commits, 3)
    assert.equal(data.summary.days, 2)
    assert.deepEqual(data.summary.areas, [
      { name: 'Interface', commits: 2, solo: 1 },
      { name: 'Services', commits: 1, solo: 1 },
      { name: 'Tests', commits: 1, solo: 0 },
    ])
    assert.doesNotMatch(JSON.stringify(data), /secret|private|example\.invalid|never-selected|[0-9a-f]{40}/)
    assert.equal((await plan('?sample=1')).summary.repositories, undefined)
    await app.workspaces.disconnect(first.id, () => true)
    assert.equal((await plan()).summary.commits, 2)
    await rename(api, api + '-old')
    await repository('secret-api', ['docs/private.md'])
    const stale = await plan()
    assert.equal(stale.summary.status, 'unavailable')
    assert.equal(stale.summary.repositories.skipped, 1)
    assert.match(stale.reason, /linked repository/)
    await app.workspaces.disconnect(other.id, () => true)
    assert.equal((await plan()).summary.repositories, undefined)
  } finally {
    await app.close()
  }
})

test('an arbitrary linked subfolder cannot borrow parent history, and an in-flight unlink discards its sample', async (t) => {
  const { root, repository } = await fixture(t)
  const repo = await repository('chosen', ['api/a.ts'])
  const links = workspaceFolders({ root, project: digest(root) })
  await links.connect(join(repo, 'api'))
  const target = await links.connect(repo)
  const sampled = []
  const history = workflowHistory(root, links, async (path) => {
    sampled.push(path)
    const data = await readChanges(path)
    if (path === repo) await links.disconnect(target.id)
    return data
  })
  const data = await history()
  assert.equal(data.commits, 0)
  assert.deepEqual(sampled.sort(), [root, repo].sort())
  assert.equal((await history()).repositories.skipped, 1)
})

test('shared changes count once, pairing stays within a commit and the combined sample stops at 120', () => {
  const create = (id, area) => ({ id: String(id), at: id * 86400, touched: new Set([area]) })
  const web = Array.from({ length: 120 }, (_, i) => create(i, 'Interface'))
  const api = Array.from({ length: 60 }, (_, i) => create(120 + i, 'Services'))
  const data = summarizeChanges([{ changes: web }, { changes: api }, { changes: api }])
  assert.equal(data.commits, 120)
  assert.equal(data.days, 120)
  assert.equal(data.pairing, undefined)
  assert.deepEqual(
    data.areas.map(({ solo }) => solo),
    [60, 60],
  )
  const tied = [{ changes: web }, { changes: [create(0, 'Services'), { ...create(999, 'Tests'), at: 0 }] }]
  assert.deepEqual(summarizeChanges(tied), summarizeChanges([...tied].reverse()))
  assert.equal(web[0].touched.size, 1)
})

test('refresh joins an active scan and combines root and linked work without merging distinct commits', async (t) => {
  const { root, repository } = await fixture(t)
  await repository('.', ['src/lib.js'])
  const related = await repository('related', ['ui/main.tsx'])
  const links = workspaceFolders({ root, project: digest(root) })
  await links.connect(related, true)
  let reads = 0
  const history = workflowHistory(root, links, async (path) => {
    ++reads
    return readChanges(path)
  })
  const [first, second] = await Promise.all([history(), history(true)])
  assert.deepEqual(first, second)
  assert.equal(reads, 2)
  assert.equal(first.repositories.root, true)
  assert.equal(first.commits, 2)
  assert.equal(first.pairing, undefined)
  assert.match(historyNote(first), /this project and one linked folder/)
})
test('linked areas overlap across a repeated pair of folders only on distinct UTC days', () => {
  const sample = (area, days) => ({
    changes: days.map((day, i) => ({
      id: area + day + '-' + i,
      at: day * 86400 + i,
      touched: new Set([area]),
    })),
  })
  const api = sample('Services', [1, 2, 2])
  const web = sample('Interface', [1, 2, 2])
  const evidence = summarizeChanges([api, web])
  assert.deepEqual(evidence.overlap, { areas: ['Interface', 'Services'], days: 2 })
  assert.deepEqual(evidence, summarizeChanges([web, api]))
  assert.equal(evidence.pairing, undefined)
  assert.equal(summarizeChanges([api, web, web]).overlap, undefined)
  assert.equal(summarizeChanges([api, sample('Interface', [2, 2])]).overlap, undefined)
  assert.equal(summarizeChanges([api, sample('Interface', [1]), sample('Interface', [2])]).overlap, undefined)
})
