import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, mkdir, realpath, rename, rm, writeFile, readFile, lstat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { identifyFolder, projectShelf } from '../desktop/projects.mjs'
import { readOfficeCounts } from '../desktop/campus.mjs'
import { recordHook } from '../observer/index.mjs'
import { projectKey } from '../observer/project.mjs'
import { digest, sessionKey } from '../observer/events.mjs'
import { checkoutMarker } from '../lib/worktrees.mjs'
import {
  campusPlan,
  demoCampus,
  activityLabel,
  describeOffice,
  intakeReason,
  officeReading,
} from '../public/campus.js'
import { readPostcard } from '../public/postcards.js'
async function pair(t) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'campus-')))
  const shelf = projectShelf()
  const prior = process.env.GARDEN_OFFICE_HOME
  process.env.GARDEN_OFFICE_HOME = join(home, 'events-home')
  t.after(async () => {
    if (prior === undefined) delete process.env.GARDEN_OFFICE_HOME
    else process.env.GARDEN_OFFICE_HOME = prior
    await rm(home, { recursive: true, force: true })
  })
  const folders = []
  for (const name of ['Lighthouse', 'Cedar']) {
    const path = join(home, name)
    await mkdir(path)
    folders.push(await identifyFolder(path))
  }
  shelf.visit(folders[0])
  return { shelf, folders }
}
test('a campus carries only an approved design and an ephemeral project key', async (t) => {
  const { shelf, folders } = await pair(t)
  assert.equal(shelf.design({ region: 'secret', floors: 12 }), false)
  assert.equal(shelf.design({ region: 'atlantic', floors: 51 }), false)
  assert.equal(shelf.design({ region: 'atlantic', floors: 2, extra: 'private-text' }), true)
  shelf.visit(folders[1])
  assert.equal(shelf.campus()[0].region, undefined)
  assert.equal(describeOffice(shelf.campus()[1]), 'New England · 2 floors')
  assert.doesNotMatch(JSON.stringify(shelf.campus()), /private-text|campus-/)
  assert.equal(shelf.list()[1].region, undefined)
})
test('a one-off check emits counts without session data, return links or log pruning', async (t) => {
  const { shelf, folders } = await pair(t)
  const cwd = folders[0].root
  const project = await projectKey(cwd)
  const input = {
    cwd,
    session_id: 'secret-session',
    hook_event_name: 'PermissionRequest',
    prompt: 'private-text',
  }
  await recordHook(project, 'claude', input)
  await recordHook(project, 'codex', { ...input, hook_event_name: 'PreToolUse', tool_name: 'Read' })
  const expired = join(process.env.GARDEN_OFFICE_HOME, 'events', project, '1000000000000-00000.jsonl')
  await writeFile(expired, 'old')
  shelf.visit(folders[1])
  const [row] = await shelf.glance(readOfficeCounts)
  assert.equal(row.key, shelf.list()[1].key)
  const { at, ...counts } = row.counts
  assert.deepEqual(counts, { waiting: 1, working: 1 })
  assert.equal(activityLabel(row.counts, at), '1 waiting')
  assert.equal(activityLabel(row.counts, at + 60001), undefined)
  assert.equal(await readFile(expired, 'utf8'), 'old')
})
test('a check that outlives a shortcut or directory identity cannot report counts', async (t) => {
  const { shelf, folders } = await pair(t)
  shelf.visit(folders[1])
  const [row] = await shelf.glance(async (path) => {
    await rename(path, path + '-old')
    await mkdir(path)
    return { working: 1 }
  })
  assert.equal(row.counts, undefined)
  shelf.visit(await identifyFolder(folders[0].root))
  assert.deepEqual(
    await shelf.glance(async () => {
      shelf.forget(shelf.list()[1].key)
      return { working: 2 }
    }),
    [],
  )
})

test('retained desks supersede matching hook activity, with one count per session and no private fields', async (t) => {
  const { shelf, folders } = await pair(t)
  const cwd = folders[0].root
  const project = await projectKey(cwd)
  const signals = ['PermissionRequest', 'PreToolUse', 'PermissionRequest']
  const desks = []
  for (const [index, hook_event_name] of signals.entries()) {
    const session_id = 'private-' + index
    await recordHook(project, 'claude', { cwd, session_id, hook_event_name, tool_name: 'Read' })
    desks.push({
      session: sessionKey(project, 'claude', session_id),
      tree: null,
      attention: ['question', 'approval', undefined][index],
      detail: 'private decision',
    })
  }
  shelf.visit(folders[1])
  const [row] = await shelf.glance(readOfficeCounts, () => [...desks, desks[0]])
  assert.deepEqual(row, {
    key: shelf.list()[1].key,
    counts: { at: row.counts.at, working: 0, waiting: 2, approvals: 1, questions: 1 },
  })
  const [partial] = await shelf.glance(
    async () => {
      throw Error('private log path')
    },
    () => desks,
  )
  assert.deepEqual(partial.counts, { ...row.counts, at: partial.counts.at, incomplete: true })
})

test('intake ranks retained permissions before questions and observed waits, preserving ties', () => {
  const at = Date.now()
  const rows = ['observed', 'question', 'approval', 'another', 'invalid'].map((key) => ({ key }))
  const result = [
    {},
    { questions: 1 },
    { approvals: 1 },
    { approvals: 1 },
    { approvals: 1, questions: 1 },
  ].map((fields, index) => ({
    ...rows[index],
    counts: { at, working: 0, waiting: 1, ...fields, detail: 'discard me' },
  }))
  const reading = officeReading(rows, result, at)
  assert.deepEqual([-1, 2, 3, 1, 0].map(reading.next), [2, 3, 1, 0, 2])
  assert.equal(reading.missing, 1)
  assert.equal(reading.waiting, 4)
  assert.equal(intakeReason(reading.counts.get('approval')), 'Review a permission request')
  assert.equal(intakeReason(reading.counts.get('question')), 'Answer a question')
  assert.equal(intakeReason(reading.counts.get('observed')), 'A local session may need you')
  assert.doesNotMatch(JSON.stringify([...reading.counts]), /discard/)
})

test('a campus shortcut moves only among other waiting islands in shelf order', () => {
  const rows = ['active', 'one', 'quiet', 'two'].map((key, i) => ({ key, active: i === 0, name: 'same' }))
  const at = 1800000000000
  const result = ['unknown', 'two', 'quiet', 'one', 'active'].map((key) => ({
    key,
    counts: { at, working: 1, waiting: key === 'quiet' ? 0 : 2, path: 'sensitive' },
  }))
  const reading = officeReading(rows, result, at)
  assert.equal(reading.waiting, 2)
  assert.equal(reading.missing, 0)
  assert.deepEqual([...reading.counts.keys()], ['one', 'quiet', 'two'])
  assert.deepEqual(reading.counts.get('two'), { at, working: 1, waiting: 2 })
  assert.deepEqual([-1, 1, 2, 3].map(reading.next), [1, 3, 3, 1])
  assert.equal(reading.fresh(at - 1), false)
  assert.equal(reading.fresh(at + 59999), true)
  assert.equal(reading.fresh(at + 60000), false)
})

// These are only identity markers for the native scope. No Git command
// or host is needed once an office has already supplied its loaded paths.
async function linkedFixture(t) {
  const { folders } = await pair(t)
  const shelf = projectShelf()
  const home = process.env.GARDEN_OFFICE_HOME
  const settings = join(home, 'worktrees')
  await mkdir(settings, { recursive: true })
  const project = async (name) => {
    const path = join(home, 'projects', name)
    const gitDir = join(path, '.git')
    await mkdir(gitDir, { recursive: true })
    await writeFile(join(gitDir, 'HEAD'), 'head')
    return {
      path: (await identifyFolder(path)).root,
      gitDir,
      marker: checkoutMarker(await lstat(gitDir, { bigint: true })),
    }
  }
  const visit = async (base, ...links) => {
    const folder = await identifyFolder(base.path)
    shelf.visit(folder)
    const salt = digest(folder.root)
    const sources = [base, ...links].map((tree) => ({ ...tree, id: digest(salt, tree.path) }))
    const ids = sources.map((tree) => tree.id)
    const save = (selected) =>
      writeFile(join(settings, salt + '.json'), JSON.stringify({ ids: selected, tickets: false }))
    await save(ids.slice(1))
    shelf.view(ids, sources)
    return { save, ids, sources }
  }
  return { shelf, project, visit, other: folders[1] }
}

test('the active office wins overlaps, followed by roots then the most recent linked office', async (t) => {
  const { shelf, project, visit } = await linkedFixture(t)
  const [a, b, c, nested, shared] = await Promise.all(
    ['one', 'two', 'three', 'one/nested', 'shared'].map(project),
  )
  await visit(a, b, nested, shared)
  await visit(b, shared)
  await visit(c, a, nested)
  const reads = []
  const result = await shelf.glance(async (path) => {
    reads.push(path)
    return { working: 0, waiting: 1 }
  })
  assert.deepEqual(reads, [b.path, shared.path])
  assert.deepEqual(
    result.map(({ counts }) => [counts.waiting, counts.shared]),
    [
      [2, undefined],
      [0, 4],
    ],
  )
  assert.equal(activityLabel(result[1].counts, Date.now()), 'Counted elsewhere')
  assert.equal(officeReading(shelf.campus(), result).overlap, true)
  assert.doesNotMatch(JSON.stringify(result), /path|nested|worktree|\.git|sources/)
  assert.ok(shelf.forget(result[0].key))
  reads.length = 0
  await shelf.glance(async (path) => {
    reads.push(path)
    return { working: 0, waiting: 1 }
  })
  // A shortcut can be forgotten while that checkout is still an
  // independently selected worktree in another, retained office.
  assert.deepEqual(reads.sort(), [b.path, shared.path].sort())
})

test('a shared checkout routes a decision only to its verified home office until the link is removed', async (t) => {
  const { shelf, project, visit, other } = await linkedFixture(t)
  const [home, linked] = await Promise.all(['home', 'linked'].map(project))
  const { ids, save } = await visit(home, linked)
  const cwd = linked.path
  const key = await projectKey(cwd)
  await recordHook(key, 'claude', { cwd, session_id: 'private', hook_event_name: 'PermissionRequest' })
  const decision = { session: sessionKey(key, 'claude', 'private'), tree: ids[1], attention: 'approval' }
  const desks = (folder) => (folder.root === home.path ? [decision] : [])
  shelf.visit(await identifyFolder(cwd))
  shelf.visit(other)
  const [root, owner] = await shelf.glance(readOfficeCounts, desks)
  assert.equal(root.counts.waiting, 0)
  assert.equal(owner.counts.waiting, 1)
  assert.equal(owner.counts.approvals, 1)
  await save([])
  const [observed, disconnected] = await shelf.glance(readOfficeCounts, desks)
  assert.equal(observed.counts.waiting, 1)
  assert.equal(observed.counts.approvals, undefined)
  assert.equal(disconnected.counts.incomplete, true)
  assert.equal(disconnected.counts.waiting, 0)
})

test('a replaced linked directory or missing registration yields a partial count, never a new path', async (t) => {
  const { shelf, project, visit, other } = await linkedFixture(t)
  const [a, b, c] = await Promise.all(['one', 'two', 'three'].map(project))
  const { save, ids } = await visit(a, b, c)
  shelf.visit(other)
  const zero = async () => ({ working: 0, waiting: 0 })
  assert.equal((await shelf.glance(zero))[0].counts.incomplete, undefined)
  await rename(b.path, b.path + ' old')
  await project('two')
  await rm(join(c.gitDir, 'HEAD'))
  await save([...ids.slice(1), digest('new selection')])
  const reads = []
  const result = await shelf.glance(async (path) => {
    reads.push(path)
    return zero()
  })
  assert.deepEqual(reads, [a.path])
  assert.equal(result[0].counts.incomplete, true)
  assert.equal(activityLabel(result[0].counts, Date.now()), 'Check incomplete')
  assert.equal(officeReading(shelf.campus(), result).partial, true)
})

test('late linked readings are discarded after a selection, registration or shelf change', async (t) => {
  const { shelf, project, visit, other } = await linkedFixture(t)
  const [a, b, c] = await Promise.all(['one', 'two', 'three'].map(project))
  const { save, ids } = await visit(a, b, c)
  shelf.visit(other)
  const [row] = await shelf.glance(async (path) => {
    if (path === b.path) await save([ids[2]])
    if (path === c.path) await rename(c.gitDir, c.gitDir + '-old')
    return { waiting: 1, working: 0 }
  })
  assert.equal(row.counts.waiting, 1)
  assert.equal(row.counts.incomplete, true)
  await save([ids[1]])
  const changed = await shelf.glance(async (path) => {
    if (path === b.path) shelf.forget(row.key)
    return { waiting: 1, working: 0 }
  })
  assert.deepEqual(changed, [])
})

test('an unconfirmed scope or a changed marker between load and activation grants no linked reads', async (t) => {
  const { shelf, project, visit, other } = await linkedFixture(t)
  const [a, b] = await Promise.all(['one', 'two'].map(project))
  const { ids, sources } = await visit(a, b)
  shelf.view([ids[0], digest('unverified')], sources)
  shelf.visit(other)
  const paths = []
  const read = async (path) => {
    paths.push(path)
    return { working: 0, waiting: 0 }
  }
  assert.equal((await shelf.glance(read))[0].counts.incomplete, true)
  await rename(b.gitDir, b.gitDir + '-old')
  await project('two')
  shelf.visit(await identifyFolder(a.path))
  shelf.view(ids, sources)
  shelf.visit(other)
  assert.equal((await shelf.glance(read))[0].counts.incomplete, true)
  assert.deepEqual(paths, [a.path, a.path])
})

test('a large linked office keeps at most four reads in flight and counts every checkout once', async (t) => {
  const { shelf, project, visit, other } = await linkedFixture(t)
  const trees = await Promise.all(Array.from({ length: 50 }, (_, index) => project('project' + index)))
  for (const { path: cwd } of trees)
    await recordHook(await projectKey(cwd), 'claude', {
      cwd,
      session_id: 'same',
      hook_event_name: 'PermissionRequest',
    })
  await visit(...trees)
  shelf.visit(other)
  let pending = 0,
    max = 0
  const seen = new Set()
  const [row] = await shelf.glance(async (path) => {
    seen.add(path)
    max = Math.max(max, ++pending)
    const result = await readOfficeCounts(path)
    pending--
    return result
  })
  assert.equal(row.counts.waiting, 50)
  assert.equal(seen.size, 50)
  assert.ok(max <= 4)
})

test('a campus reading expires with its oldest count and skips missing or invalid observations', () => {
  const now = 1800000000000
  const results = [now - 60000, now + 1, NaN, now, now - 59000].map((at, index) => ({
    key: String(index),
    counts: { at, waiting: index === 3 ? -1 : 1, working: 0 },
  }))
  const rows = [{ key: 'here', active: true }, { key: 'unavailable' }, ...results.map(({ key }) => ({ key }))]
  const reading = officeReading(rows, results, now)
  assert.equal(reading.waiting, 1)
  assert.equal(reading.missing, 5)
  assert.equal(reading.fresh(now + 999), true)
  assert.equal(reading.fresh(now + 1000), false)
  assert.equal(officeReading(rows, [], now).next(-1), undefined)
  assert.throws(() => officeReading(rows, undefined, now), /No office counts/)
})
test('responsive islands form one connected campus with separation around every building', () => {
  for (let n = 1; n <= 6; n++)
    for (const aspect of [0.4, 0.75, 1, 1.4, 2.4]) {
      const { sites, links } = campusPlan(n, aspect)
      assert.equal(sites.length, n)
      const seen = new Set([0])
      for (const [a, b] of links) {
        assert.ok(seen.has(a))
        seen.add(b)
      }
      assert.equal(seen.size, n)
      for (const a of sites)
        for (const b of sites) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 25)
    }
  const demo = demoCampus('#morning')
  assert.equal(demo[0].active, true)
  assert.equal(demo.length, 9)
  for (const office of demo.slice(1)) assert.equal(readPostcard(office.key).light.region, office.region)
  assert.throws(() => campusPlan(7, 1))
  assert.throws(() => campusPlan(9, 1, { extra: 2 }))
})
