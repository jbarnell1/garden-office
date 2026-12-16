import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { gitRequirement, worktreeSupport } from '../lib/git.mjs'
import { startServer } from '../server.mjs'
import { readPull } from '../lib/github.mjs'
import { countStatus } from '../lib/changes.mjs'
import { changeSummary } from '../public/changes.js'
import { ticketKey, worktrees } from '../lib/worktrees.mjs'
import { officeEvents, readActivity } from '../lib/activity.mjs'
import { digest, isOpaque } from '../observer/events.mjs'
import { hookConfig, recordHook, readEvents } from '../observer/index.mjs'
import { publishUpdate, readUpdates } from '../observer/status.mjs'
import { projectShelf, identifyFolder } from '../desktop/projects.mjs'
import { readOfficeCounts } from '../desktop/campus.mjs'

test('only a single, delimited and bounded uppercase ticket key leaves a branch', () => {
  assert.equal(ticketKey('feature/GARDEN-12-button'), 'GARDEN-12')
  assert.equal(ticketKey('release/GARDEN-12_GARDEN-12'), 'GARDEN-12')
  for (const branch of [
    'main',
    'garden-12',
    'prefixTEAM-2',
    'TEAM-12b',
    'TEAM-1234567890',
    'EXCESSIVELYLONG-5',
    'TEAM-123-ME-1',
    '',
  ])
    assert.equal(ticketKey(branch), undefined)
})

test('a noisy worktree preserves a quiet request and the end of a helper’s parent', () => {
  const wait = { session: 'quiet', type: 'waiting' }
  const child = { session: 'parent', agent: 'helper', type: 'waiting' }
  const end = { session: 'parent', type: 'end' }
  const burst = Array.from({ length: 600 }, (_, i) => ({ session: 'busy', type: 'read', i }))
  const events = officeEvents([wait, child, end, ...burst])
  assert.equal(events.length, 600)
  assert.deepEqual(events.slice(0, 3), [wait, child, end])
  assert.deepEqual(events.slice(-2), burst.slice(-2))
  assert.deepEqual(officeEvents([wait, end, child], 1), [end])
})

// Disposable synthetic repo. No checkouts, worktree registrations, host
// settings or Git configuration from the user's project participate here.
const linked = await worktreeSupport(process.cwd())
function linkedTest(name, fn) {
  test(name, { skip: !linked && gitRequirement }, fn)
}
async function fixture(t) {
  const base = await realpath(tmpdir())
  const dir = await mkdtemp(join(base, 'garden-worktrees-'))
  const root = join(dir, 'main project')
  const sibling = join(dir, 'linked folder')
  const home = join(dir, 'private home')
  const previous = { ...process.env }
  const vars = {
    GARDEN_OFFICE_HOME: home,
    GARDEN_SEAT: '2',
    GARDEN_RETURN: 'tmux:42424',
    TMUX: '/private/socket,101,0',
    TMUX_PANE: '%42',
  }
  Object.assign(process.env, vars)
  let app
  t.after(async () => {
    await app?.close()
    for (const key in vars) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
    assert.equal(dirname(dir), base)
    await rm(dir, { recursive: true, force: true })
  })
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(dir, 'absent'),
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_AUTHOR_NAME: 'hidden',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'hidden',
  })
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, windowsHide: true })
  await mkdir(root)
  git(root, 'init', '-q', '-b', 'feature/ROOT-21-confidential')
  git(root, 'commit', '-qm', 'hidden', '--allow-empty')
  git(root, 'worktree', 'add', '-qb', 'fix/APP-42-confidential', sibling)
  async function open(projectPath = root) {
    await app?.close()
    app = await startServer({ projectPath })
  }
  await open()
  const get = (path) => fetch(app.url + 'api/' + path)
  const read = async (path) => {
    const response = await get(path)
    assert.equal(response.status, 200)
    return response.json()
  }
  const post = (action, body, extra = {}) =>
    fetch(app.url + 'api/' + action, {
      method: 'POST',
      headers: { origin: new URL(app.url).origin, 'x-garden': action, ...extra },
      body: JSON.stringify(body),
    })
  const hookId = (config) => config.hooks.SessionStart[0].hooks[0].args.at(-1)
  const emit = async (cwd, extra = {}) => {
    const id = hookId(await hookConfig(cwd, 'claude'))
    await recordHook(id, 'claude', {
      cwd,
      session_id: 'same raw session',
      hook_event_name: 'SessionStart',
      ticket: 'SPOOF-7',
      ...extra,
    })
    return id
  }
  const note = (project, text) => publishUpdate(project, { kind: 'status', seat: 2, text }, { enabled: true })
  return { root, sibling, home, dir, git, open, get, read, post, emit, note, hookId }
}

linkedTest('native campus remembers opened checkouts privately and respects later withdrawal', async (t) => {
  const { root, sibling, dir, read, post, emit } = await fixture(t)
  const linked = (await read('worktrees')).trees.find((tree) => !tree.current)
  assert.equal((await post('worktrees', { ids: [linked.id], tickets: false })).status, 200)
  for (const path of [root, sibling]) await emit(path, { hook_event_name: 'PermissionRequest' })
  const app = await startServer({ projectPath: root, native: true })
  const shelf = projectShelf()
  shelf.visit(await identifyFolder(root))
  try {
    assert.equal(app.loadedCheckouts(), undefined)
    const feed = await (await fetch(app.url + 'api/activity')).json()
    assert.doesNotMatch(JSON.stringify(feed), /gitDir|\.git|linked folder|main project|confidential/)
    assert.equal(feed.worktrees.length, 2)
    shelf.view(
      feed.worktrees.map((tree) => tree.id),
      app.loadedCheckouts(),
    )
  } finally {
    await app.close()
  }
  const other = join(dir, 'other')
  await mkdir(other)
  shelf.visit(await identifyFolder(other))
  const [opened] = await shelf.glance(readOfficeCounts)
  assert.equal(opened.counts?.waiting, 2)
  assert.equal(opened.counts.incomplete, undefined)
  assert.doesNotMatch(JSON.stringify(opened), /session|seat|project|folder|ticket|gitDir|worktree/)
  assert.equal((await post('worktrees', { ids: [], tickets: false })).status, 200)
  const [revoked] = await shelf.glance(async (path) => {
    assert.equal(path, root)
    return readOfficeCounts(path)
  })
  assert.equal(revoked.counts.waiting, 1)
  assert.equal(revoked.counts.incomplete, true)
})

linkedTest('PR checks require a local preview and the connected origin and commit throughout the request', async (t) => {
  const { root, git, get, post } = await fixture(t)
  assert.equal((await get('pull')).status, 403)
  assert.equal((await post('pull', { tree: null }, { 'x-garden': 'changes' })).status, 403)
  assert.equal((await post('pull', { tree: null, number: 21 })).status, 400)
  assert.equal((await post('pull', { tree: null, url: 'https://wrong.invalid' })).status, 400)
  const preview = async () => (await post('pull', { tree: null })).json()
  assert.deepEqual(await preview(), { status: 'unsupported' })
  git(root, 'remote', 'add', 'origin', 'git@github.com:canopy/calendar.git')
  const { scope, repo } = await preview()
  assert.equal(repo, 'canopy/calendar')
  assert.ok(isOpaque(scope))
  const body = { tree: null, scope, number: 21 }
  const connections = { sources: () => [{ path: root }] }
  const commit = git(root, 'rev-parse', 'HEAD').toString().trim()
  let calls = 0
  const query = async (slug, number) => {
    calls++
    return {
      url: 'https://github.com/' + slug + '/pull/' + number,
      number,
      headRefOid: commit,
      reviewDecision: 'APPROVED',
      state: 'OPEN',
      statusCheckRollup: [{ __typename: 'StatusContext', state: 'SUCCESS', description: 'private' }],
    }
  }
  const checked = await readPull(connections, body, query)
  assert.equal(checked.status, 'matched')
  assert.deepEqual(checked.checks, { passed: 1 })
  assert.doesNotMatch(JSON.stringify(checked), /calendar|private|github|confidential/)
  const cancelled = new AbortController()
  const interrupted = await readPull(
    connections,
    body,
    async (slug, number, signal) => {
      assert.equal(signal, cancelled.signal)
      cancelled.abort()
      return {
        number,
        url: 'https://github.com/' + slug + '/pull/' + number,
        headRefOid: commit,
        state: 'OPEN',
      }
    },
    cancelled.signal,
  )
  assert.deepEqual(interrupted, { status: 'cancelled' })
  assert.deepEqual(await readPull(connections, body, query, cancelled.signal), interrupted)
  for (const [code, status] of [
    [4, 'unauthenticated'],
    ['ENOENT', 'missing'],
    [1, 'unavailable'],
  ]) {
    const failed = await readPull(connections, body, async () => {
      throw Object.assign(Error('private CLI output'), { code })
    })
    assert.deepEqual(failed, { status })
  }
  await assert.rejects(readPull(connections, { ...body, number: '--help' }, query), RangeError)
  const denied = await readPull(connections, { ...body, tree: digest('unlinked') }, query)
  assert.deepEqual(denied, { status: 'unsupported' })
  const raced = await readPull(connections, body, async (...args) => {
    git(root, 'commit', '-qm', 'another change', '--allow-empty')
    return query(...args)
  })
  assert.deepEqual(raced, { status: 'changed' })
  assert.deepEqual(await readPull(connections, body, query), raced)
  const current = { ...body, scope: (await preview()).scope }
  assert.equal((await readPull(connections, current, query)).status, 'different')
  git(root, 'remote', 'set-url', 'origin', 'https://github.com/other/repo')
  assert.deepEqual(await readPull(connections, current, query), raced)
  assert.equal(calls, 3)
  git(root, 'remote', 'set-url', 'origin', 'https://secret@github.com/canopy/calendar')
  assert.deepEqual(await preview(), { status: 'unsupported' })
})

linkedTest('only approved checkouts share the studio, with distinct workers, boards and target ownership', async (t) => {
  const { root, sibling, home, dir, git, open, get, read, post, emit, note, hookId } = await fixture(t)
  const hidden = join(dir, 'another checkout')
  git(root, 'worktree', 'add', '-qb', 'private/OTHER-23', hidden)
  await emit(root)
  const linkedKey = await emit(sibling)
  const tap = fileURLToPath(new URL('../observer/usage.mjs', import.meta.url))
  execFileSync(process.execPath, [tap, '--enable', '--project', sibling], {
    windowsHide: true,
    input: JSON.stringify({
      session_id: 'same raw session',
      cwd: sibling,
      context_window: { remaining_percentage: 37 },
    }),
  })
  await emit(sibling, { session_id: 'second worker' })
  await emit(sibling, { hook_event_name: 'SubagentStart', agent_id: 'same child' })
  await emit(hidden)
  await note(root, 'Original')
  await note(sibling, 'Selected')
  await note(hidden, 'Other board')
  const before = await read('activity')
  assert.equal(before.events.length, 1)
  assert.equal(before.notes.length, 1)
  assert.equal(before.worktrees, undefined)
  assert.equal(before.metrics, undefined)
  assert.equal(before.events[0].ticket, undefined)
  const picker = await read('worktrees')
  assert.equal(picker.git, true)
  assert.equal(picker.tickets, false)
  assert.equal(picker.trees.length, 3)
  assert.doesNotMatch(JSON.stringify(picker), /garden-worktrees-|confidential|OTHER-23|APP-42/)
  const { id } = picker.trees.find((row) => row.folder === basename(sibling))
  assert.ok(isOpaque(id))
  const preview = 'hooks?host=claude&tree=' + id
  assert.equal((await get(preview)).status, 400)
  const config = { ids: [id], tickets: false }
  assert.equal((await post('worktrees', config, { origin: 'https://other.invalid' })).status, 403)
  assert.equal((await post('worktrees', config, { 'x-garden': '' })).status, 403)
  for (const body of [
    null,
    { ...config, path: sibling },
    { ids: [id] },
    { ...config, ids: [id, id] },
    { ...config, ids: [digest('unknown')] },
    { ...config, ids: [sibling] },
    { ...config, tickets: 1 },
  ]) {
    assert.equal((await post('worktrees', body)).status, 400)
  }
  assert.equal((await post('worktrees', 'x'.repeat(2050))).status, 413)
  assert.equal((await post('worktrees', config)).status, 200)
  assert.equal(hookId(await read(preview)), linkedKey)
  const selected = await read('activity')
  assert.equal(selected.worktrees.length, 2)
  assert.equal(selected.events.length, 4)
  assert.equal(new Set(selected.events.map((event) => event.session)).size, 3)
  const group = selected.events.filter((e) => e.worktree === id)
  assert.equal(group.length, 3)
  assert.ok(group.every((e) => e.linked))
  assert.equal(selected.events.find((e) => e.worktree !== id).linked, undefined)
  assert.deepEqual(Object.keys(selected.metrics), [group[0].session])
  assert.equal(selected.metrics[group[0].session].contextLeft, 37)
  assert.equal(group.find((e) => e.agent).parent, group[0].session)
  assert.equal(selected.notes.find((n) => n.text === 'Selected').worktree, id)
  assert.equal(selected.notes.length, 2)
  assert.doesNotMatch(
    JSON.stringify(selected),
    /Other board|linked folder|confidential|APP-42|returnTarget|SPOOF-7/,
  )
  const project = await read('project')
  const targets = await readActivity(worktrees(root, project.id), { targets: true })
  assert.ok(targets.events.some((e) => e.worktree === id && isOpaque(e.returnTarget)))
  assert.equal((await read('events')).length, 1)
  assert.equal((await read('updates')).length, 1)
  const ids = [...selected.events, ...selected.notes].map((e) => e.id)
  assert.equal((await post('review', ids)).status, 200)
  await open()
  assert.deepEqual(new Set((await read('activity')).reviewed.ids), new Set(ids))
  const files = await readdir(join(home, 'worktrees'))
  assert.equal(files.length, 1)
  assert.deepEqual(JSON.parse(await readFile(join(home, 'worktrees', files[0]), 'utf8')), config)
  assert.equal((await post('clear', {})).status, 200)
  assert.equal((await readEvents(root)).length, 0)
  assert.equal((await readEvents(sibling)).length, 3)
  assert.equal((await readUpdates(sibling)).length, 1)
  assert.equal((await post('worktrees', { ids: [], tickets: false })).status, 200)
  assert.equal((await get(preview)).status, 400)
  assert.deepEqual((await read('activity')).events, [])
  assert.equal((await read('activity')).metrics, undefined)
})

linkedTest('branch changes drop ticket associations until new work is observed, including while closed', async (t) => {
  const { root, sibling, git, open, read, post, emit, note } = await fixture(t)
  const { id } = (await read('worktrees')).trees.find((row) => !row.current)
  const config = { tickets: true, ids: [id] }
  assert.equal((await post('worktrees', config)).status, 200)
  await emit(root)
  await emit(sibling)
  await note(sibling, 'A report')
  const before = await read('activity')
  assert.equal(before.events.find((e) => e.worktree !== id).ticket, 'ROOT-21')
  assert.equal(before.events.find((e) => e.worktree === id).ticket, 'APP-42')
  assert.equal(before.notes[0].ticket, 'APP-42')
  assert.doesNotMatch(JSON.stringify(before), /confidential|linked folder|SPOOF-7/)
  git(sibling, 'switch', '-qc', 'next/APP-55')
  await open()
  const after = await read('activity')
  assert.equal(after.notes[0].ticket, undefined)
  assert.equal(after.notes[0].branchChanged, true)
  assert.equal(after.events.find((e) => e.worktree === id).branchChanged, true)
  await emit(sibling, { hook_event_name: 'PreToolUse', tool_name: 'Edit' })
  assert.equal((await read('activity')).events.at(-1).ticket, 'APP-55')
  git(sibling, 'switch', '-q', '--detach')
  await emit(sibling, { hook_event_name: 'Stop' })
  assert.equal((await read('activity')).events.at(-1).ticket, undefined)
  assert.equal((await post('worktrees', { tickets: false, ids: [id] })).status, 200)
  assert.doesNotMatch(JSON.stringify(await read('activity')), /APP-|ROOT-/)
})

linkedTest('a linked checkout can opt into ticket keys without granting access to the main checkout', async (t) => {
  const { root, sibling, open, post, emit, read } = await fixture(t)
  await emit(root)
  await emit(sibling)
  await open(sibling)
  assert.equal((await post('worktrees', { ids: [], tickets: true })).status, 200)
  const only = await read('activity')
  assert.equal(only.events.length, 1)
  assert.equal(only.events[0].ticket, 'APP-42')
  assert.equal(only.worktrees[0].current, true)
  const main = (await read('worktrees')).trees.find((row) => !row.current)
  assert.equal(main.folder, basename(root))
  assert.equal((await post('worktrees', { ids: [main.id], tickets: true })).status, 200)
  assert.equal((await read('activity')).events.find((e) => e.worktree === main.id).ticket, 'ROOT-21')
  await open(root)
  const separate = await read('activity')
  assert.equal(separate.events.length, 1)
  assert.equal(separate.events[0].ticket, undefined)
  assert.equal(separate.worktrees, undefined)
})

linkedTest('missing selections can be revoked, and nested project viewers cannot expand their scope', async (t) => {
  const { root, sibling, dir, git, read, open, post, emit } = await fixture(t)
  await emit(sibling)
  const { id } = (await read('worktrees')).trees.find((row) => !row.current)
  assert.equal((await post('worktrees', { ids: [id], tickets: false })).status, 200)
  git(root, 'worktree', 'move', sibling, join(dir, 'moved checkout'))
  const activity = await read('activity')
  assert.equal(activity.events.length, 0)
  assert.equal(activity.worktrees.find((t) => t.id === id).missing, true)
  const missing = (await read('worktrees')).trees.find((t) => t.id === id)
  assert.equal(missing.selected, true)
  assert.equal(missing.missing, true)
  assert.equal((await post('worktrees', { ids: [], tickets: false })).status, 200)
  assert.equal(
    (await read('worktrees')).trees.some((t) => t.id === id),
    false,
  )
  const child = join(root, 'child')
  await mkdir(child)
  await open(child)
  assert.equal((await read('worktrees')).git, false)
  assert.equal((await post('worktrees', { ids: [id], tickets: true })).status, 400)
  assert.equal((await read('project')).git, undefined)
  assert.notEqual((await post('changes', { tree: null })).status, 200)
})

test('Git status counts each path once including an unmerged index and unusual path bytes', () => {
  const paths = new Set()
  const counts = countStatus(
    ' M file with spaces\0MM line\nbreak\0?? new\0UU conflict\0T  type\0A  \xff\0A  \xfe\0',
    paths,
  )
  assert.deepEqual(counts, { staged: 3, unstaged: 1, both: 1, untracked: 1, conflicts: 1 })
  assert.equal(paths.size, 6)
  assert.ok(!paths.has('new'))
  for (const malformed of [' M partial', 'R  unexpected\0old\0', '?? \0', 'UU?bad\0'])
    assert.throws(() => countStatus(malformed))
  const html = changeSummary({ counts, at: Date.now(), overlap: 1 }, '<private>')
  assert.match(html, /7 paths changed/)
  assert.match(html, /1 path in common/)
  assert.doesNotMatch(html, /<private>|file with spaces/)
  assert.match(changeSummary({ counts: countStatus(''), at: Date.now() }), /No changes reported/)
})

linkedTest('on-demand Git counts stay project-scoped and comparisons omit untracked files and all names', async (t) => {
  const { root, sibling, read, git, get, post } = await fixture(t)
  const tree = (await read('worktrees')).trees
  const a = tree.find((t) => t.current).id
  const b = tree.find((t) => !t.current).id
  assert.equal((await read('project')).git, true)
  assert.equal((await get('changes')).status, 403)
  assert.equal((await get('worktree-overview')).status, 403)
  assert.equal((await post('worktree-overview', {}, { 'x-garden': 'changes' })).status, 403)
  assert.equal((await post('worktree-overview', { tree: 'extra' })).status, 400)
  assert.equal((await post('changes', { tree: null }, { 'x-garden': 'other' })).status, 403)
  for (const body of [
    { tree: b },
    { tree: '../checkout' },
    { tree: null, compare: b },
    { tree: null, path: 'checkout' },
    { tree: a, compare: a },
    {},
  ])
    assert.equal((await post('changes', body)).status, 400)
  const initial = await post('changes', { tree: null })
  assert.equal(initial.status, 200)
  assert.deepEqual((await initial.json()).counts, countStatus(''))
  for (const cwd of [root, sibling]) {
    await writeFile(join(cwd, 'shared confidential.txt'), 'first\n')
    git(cwd, 'add', '--', 'shared confidential.txt')
    await writeFile(join(cwd, 'shared confidential.txt'), 'second version\n')
    await writeFile(join(cwd, 'new confidential.txt'), 'local draft\n')
  }
  await writeFile(join(sibling, 'other.txt'), 'test\n')
  git(sibling, 'add', '--', 'other.txt')
  await post('worktrees', { ids: [b], tickets: true })
  for (const [target, compare] of [
    [a, b],
    [b, a],
  ]) {
    const reply = await post('changes', { tree: target, compare })
    assert.equal(reply.status, 200)
    const result = await reply.json()
    assert.deepEqual(Object.keys(result).sort(), ['at', 'counts', 'overlap'])
    assert.deepEqual(result.counts, {
      staged: target === a ? 0 : 1,
      both: 1,
      unstaged: 0,
      untracked: 1,
      conflicts: 0,
    })
    assert.equal(result.overlap, 1)
    assert.doesNotMatch(JSON.stringify(result), /confidential|private|other\.txt|version|APP-42/)
  }
  const report = await post('worktree-overview', {})
  assert.equal(report.status, 200)
  const summary = await report.json()
  assert.deepEqual(
    summary.rows.map((r) => r.tree),
    [a, b],
  )
  assert.deepEqual(
    summary.rows.map((r) => r.shared),
    [1, 1],
  )
  assert.doesNotMatch(JSON.stringify(summary), /confidential|private|other\.txt|version|APP-42/)
  assert.equal((await post('changes', { tree: null })).status, 400)
  assert.equal((await read('activity')).counts, undefined)
  await post('worktrees', { ids: [], tickets: false })
  assert.equal((await post('changes', { tree: b })).status, 400)
})
