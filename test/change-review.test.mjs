import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { access, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest, isOpaque } from '../observer/events.mjs'
import { departure, reviewChanges } from '../lib/change-review.mjs'
import { conversations } from '../lib/conversations.mjs'
import { checkedDelivery, deliveryReview, matchesDelivery, verifyLocalCommit } from '../lib/delivery.mjs'
import { deliveryStep } from '../public/delivery-request.js'
import { localBases, matchesBranch, leavingWorktrees } from '../lib/worktree-requests.mjs'
import { branchStep } from '../public/branch-step.js'
import { departureNote } from '../public/conversation.js'
import { supportsWorktrees } from '../lib/git.mjs'

async function fixture(t, { empty = false } = {}) {
  const base = await mkdtemp(join(await realpath(tmpdir()), 'garden-review-'))
  const root = join(base, 'repo'),
    home = join(base, 'home')
  const save = new Map()
  for (const key of ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME']) {
    save.set(key, process.env[key])
    process.env[key] = home
  }
  t.after(async () => {
    for (const [key, value] of save)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    await rm(base, { recursive: true, force: true, maxRetries: 3 })
  })
  await mkdir(root)
  await mkdir(home)
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(home, 'absent'),
    GIT_AUTHOR_NAME: 'Synthetic',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  })
  const run = (cwd, ...args) =>
    execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
      cwd,
      env,
      windowsHide: true,
      encoding: 'utf8',
      stdio: 'pipe',
    })
  const git = (...args) => run(root, ...args)
  const write = (name, text) => writeFile(join(root, name), text)
  git('init', '-q', '--template=')
  git('symbolic-ref', 'HEAD', 'refs/heads/review/APP-7')
  git('config', 'core.autocrlf', 'false')
  if (!empty) {
    await write('office.txt', 'Old room\n')
    git('add', 'office.txt')
    git('commit', '-qm', 'Private initial message')
  }
  const sources = [{ path: root, row: { id: digest(root), current: true } }]
  const read = (params = {}) => reviewChanges({ sources: async () => sources }, { tree: null, ...params })
  return { base, root, git, write, read, sources }
}

test('departure counts dirty paths and local commits with no file names or remote access', async (t) => {
  const { sources, git, write } = await fixture(t)
  const inspect = () => departure({ sources: async () => sources }, null)
  assert.match(departureNote(await inspect()), /comparison unavailable/)
  git('branch', 'base')
  git('branch', '--set-upstream-to=base')
  assert.equal((await inspect()).ahead, 0)
  git('commit', '--allow-empty', '-qm', 'local')
  await write('office.txt', 'Changed\n')
  await write('secret', 'Private\n')
  const info = await inspect()
  assert.equal(info.ahead, 1)
  assert.doesNotMatch(JSON.stringify(info), /secret|Private|office.txt/)
  assert.match(departureNote(info), /1 tracked path · 1 untracked · 1 ahead/)
  assert.match(departureNote(null), /verify/)
})

test('a desk rechecks the reviewed patch before one edited follow-up, excluding draft attachments', async (t) => {
  const { root, sources, write } = await fixture(t)
  const sent = []
  let receive
  const app = conversations({ sources: async () => sources }, digest(root), {
    find: async () => ({ file: 'codex', stamp: 'fixture' }),
    open: async (_, { emit }) => {
      receive = emit
      emit({ type: 'ready', hostId: '5cde5140-8924-4ef4-bbce-89d89d4c658b' })
      return { send: async (...args) => sent.push(args), close: async () => {} }
    },
  })
  t.after(() => app.close())
  const plan = await app.request({
    action: 'preview',
    tree: null,
    provider: 'codex',
    name: 'Maya',
    seat: 1,
    remember: false,
  })
  const { id } = await app.request({ action: 'open', confirm: plan.confirm, trusted: true })
  assert.ok(id)
  const ask = (action, body = {}) => app.request({ id, action, ...body })
  await write('office.txt', 'First\n')
  await ask('attach', { name: 'note.txt', data: Buffer.from('not for review').toString('base64') })
  const { review, turn } = await ask('review')
  assert.equal(review.status, 'ok')
  assert.match(review.unstaged, /First/)
  assert.equal((await ask('departure')).review.counts.unstaged, 1)
  await assert.rejects(ask('review', { tree: null }), RangeError)
  const send = (expected) => ask('send', { text: 'Please test.', turn, expected })
  await assert.rejects(send('tampered'), RangeError)
  await write('office.txt', 'Second\n')
  assert.equal((await send(review.digest)).status, 'staleReview')
  assert.equal(sent.length, 0)
  const updated = await ask('review')
  const pair = await Promise.all([send(updated.review.digest), send(updated.review.digest)])
  assert.equal(pair.filter((r) => r.status === 'ok').length, 1)
  assert.deepEqual(sent, [['Please test.', []]])
  assert.equal((await ask('status')).view.staged, 1)
  assert.equal((await send(updated.review.digest)).status, 'changed')
  const report = async () => (await ask('review')).review.followUp
  receive({ type: 'text', text: 'Checking.' })
  assert.equal((await report()).state, 'pending')
  receive({ type: 'tool', text: 'Check calendar' })
  receive({ type: 'text', text: 'Test result' })
  receive({ type: 'done' })
  const original = await report()
  assert.deepEqual(original, {
    head: review.head,
    scope: 'edits',
    state: 'returned',
    match: true,
    request: 'Please test.',
    answer: 'Test result',
  })
  const { rows, view } = await ask('status')
  assert.doesNotMatch(JSON.stringify(rows), /Please test|Test result|followUp/)
  assert.equal(view.reviewedReply, true)
  assert.equal((await ask('send', { turn: view.turn, text: 'Unrelated' })).status, 'ok')
  receive({ type: 'text', text: 'Different reply' })
  receive({ type: 'done' })
  assert.deepEqual(await report(), original)
  assert.equal((await ask('status')).view.reviewedReply, undefined)
  await write('office.txt', 'Third\n')
  assert.deepEqual(await report(), { ...original, match: false })
  await ask('close')
  assert.equal((await ask('review')).status, 'changed')
})

test('a delivery decision binds to one exact index or a single-parent GitHub destination', async (t) => {
  const { sources, git, write } = await fixture(t)
  const connections = { sources: async () => sources }
  const review = () => deliveryReview(connections, null)
  const matches = (step, text = step.text) =>
    matchesDelivery(connections, null, { delivery: step.expected, text })
  await write('office.txt', 'Evening\n')
  assert.equal((await review()).status, 'dirty')
  git('add', 'office.txt')
  const commit = deliveryStep(await review())
  assert.equal(commit?.operation, 'commit')
  assert.equal(await matches(commit, commit.text + ' altered'), false)
  await write('office.txt', 'Night\n')
  git('add', 'office.txt')
  assert.equal(await matches(commit), false)
  git('update-ref', 'refs/remotes/origin/trunk', 'HEAD')
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk')
  git('commit', '-qm', 'Single change')
  git('remote', 'add', 'origin', 'https://github.com/example/office.git')
  const plan = await review()
  assert.equal(plan.status, 'ok')
  assert.equal(plan.operation, 'push')
  assert.match(plan.patch, /\+Night/)
  assert.equal(plan.base, 'trunk')
  const push = deliveryStep(plan)
  assert.equal(push.target, 'example/office:review/APP-7')
  assert.doesNotMatch(push.text, /Night/)
  git('remote', 'set-url', 'origin', 'https://github.com/example/another.git')
  assert.equal(await matches(push), false)
  git('remote', 'set-url', 'origin', 'https://github.com/example/office.git')
  git('update-ref', 'refs/remotes/origin/review/APP-7', 'HEAD')
  assert.equal(await matches(push), false)
  const pr = deliveryStep(await review())
  assert.equal(pr.operation, 'pr')
  assert.equal(await matches(pr), true)
  assert.deepEqual(await checkedDelivery(connections, null, { text: pr.text, delivery: pr.expected }), {
    operation: 'pr',
    commit: undefined,
  })
  git('config', 'remote.origin.pushurl', 'https://github.com/example/other.git')
  assert.equal((await review()).status, 'destination')
  git('config', '--unset', 'remote.origin.pushurl')
  git('update-ref', 'refs/remotes/origin/trunk', 'HEAD')
  assert.equal((await review()).status, 'destination')
})

async function commitRequest(t) {
  const fixtureData = await fixture(t)
  const { root, sources, write, git } = fixtureData
  const connections = { sources: async () => sources }
  await mkdir(join(root, 'garden'))
  await write('garden/🌱 notes.txt', 'Private reviewed content\n')
  await write('garden.txt', 'Earlier in tree order\n')
  git('add', '--all')
  const review = await deliveryReview(connections, null)
  const step = deliveryStep(review)
  assert.equal(step?.operation, 'commit')
  const checked = await checkedDelivery(connections, null, { delivery: step.expected, text: step.text })
  assert.equal(checked.operation, 'commit')
  const { commit } = checked
  assert.deepEqual(Object.keys(commit).sort(), ['branch', 'head', 'identity', 'indexDigest'])
  assert.ok(isOpaque(commit.identity))
  assert.equal(commit.indexDigest, review.indexDigest)
  assert.equal(commit.head, review.head)
  assert.equal(commit.branch, review.branch)
  assert.deepEqual(await verifyLocalCommit(connections, null, { ...commit, indexDigest: undefined }), {
    status: 'unavailable',
  })
  const verify = () => verifyLocalCommit(connections, null, commit)
  return { ...fixtureData, verify, commit }
}

test('verify an exact single local commit even after later working and staged edits', async (t) => {
  const { git, sources, write, verify, commit } = await commitRequest(t)
  assert.deepEqual(await verify(), { status: 'unchanged', head: commit.head })
  git('commit', '-qm', 'Private commit message')
  const head = git('rev-parse', 'HEAD').trim()
  await write('office.txt', 'Next change\n')
  git('add', 'office.txt')
  await write('garden.txt', 'Unstaged\n')
  await write('notes', 'Untracked\n')
  assert.deepEqual(await verify(), { status: 'matched', head })
  git('branch', '-m', 'other')
  assert.deepEqual(await verify(), { status: 'mismatch' })
  git('branch', '-m', commit.branch)
  sources[0].row.id = digest('different checkout')
  assert.deepEqual(await verify(), { status: 'mismatch' })
  sources[0].row.missing = true
  assert.deepEqual(await verify(), { status: 'unavailable' })
})

test('same parent with other contents, or the exact tree with extra parents, cannot match', async (t) => {
  const { git, write, verify, commit } = await commitRequest(t)
  const approvedTree = git('write-tree').trim()
  await write('office.txt', 'Not reviewed\n')
  git('add', 'office.txt')
  git('commit', '-qm', 'Different content')
  assert.deepEqual(await verify(), { status: 'mismatch' })
  const later = git('commit-tree', approvedTree, '-p', 'HEAD', '-m', 'Different parent').trim()
  git('update-ref', 'HEAD', later)
  assert.deepEqual(await verify(), { status: 'mismatch' })
  const merge = git('commit-tree', approvedTree, '-p', commit.head, '-p', 'HEAD', '-m', 'Extra parent').trim()
  git('update-ref', 'HEAD', merge)
  assert.deepEqual(await verify(), { status: 'mismatch' })
})

test('delivery rejects submodule pointers, untracked paths, detached HEAD and main', async (t) => {
  const { sources, git, write } = await fixture(t)
  const review = () => deliveryReview({ sources: async () => sources }, null)
  await write('office.txt', 'Changed\n')
  git('add', 'office.txt')
  git('branch', '-m', 'main')
  assert.equal((await review()).status, 'unsupported')
  git('branch', '-m', 'test')
  git('update-index', '--add', '--cacheinfo', '160000', git('rev-parse', 'HEAD').trim(), 'hidden')
  assert.equal((await review()).status, 'unsupported')
  git('update-index', '--force-remove', 'hidden')
  await write('private.txt', 'secret\n')
  assert.equal((await review()).status, 'dirty')
  git('checkout', '-q', '--detach', 'HEAD')
  assert.equal((await review()).status, 'unsupported')
})

test('only a fresh local base can request an isolated checkout and disconnect never removes work', async (t) => {
  const { sources, git, write, root } = await fixture(t)
  const connections = { sources: async () => sources }
  const tree = digest(root)
  const count = (id) => (id === tree ? 2 : 0)
  const prepare = () => localBases(connections, null)
  const leave = (ids) => leavingWorktrees(connections, { count }, { ids })
  await assert.rejects(leave([tree]), RangeError)
  if (!supportsWorktrees(git('--version'))) return
  const data = await prepare()
  assert.equal(data.status, 'ok')
  const { text, ...worktree } = branchStep(data, 'review/APP-7', 'garden/reading')
  assert.equal(await matchesBranch(connections, null, { text, worktree }), true)
  assert.equal(await matchesBranch(connections, null, { text: text + ' push', worktree }), false)
  git('commit', '--allow-empty', '-qm', 'Base advanced')
  assert.equal(await matchesBranch(connections, null, { text, worktree }), false)
  assert.equal(git('branch', '--list', 'garden/reading'), '')
  sources[0].row.current = false
  await write('scratch.txt', 'Personal\n')
  await write('office.txt', 'Uncommitted\n')
  await assert.rejects(leave([tree, tree]), RangeError)
  await assert.rejects(leave([digest('wrong')]), RangeError)
  const { rows } = await leave([tree])
  assert.equal(rows[0].sessions, 2)
  assert.equal(rows[0].counts.untracked, 1)
  assert.equal(rows[0].counts.unstaged, 1)
  assert.doesNotMatch(JSON.stringify(rows), /scratch|office\.txt|Personal/)
  assert.equal(await readFile(join(root, 'office.txt'), 'utf8'), 'Uncommitted\n')
  sources[0].row.missing = true
  assert.equal((await leave([tree])).rows[0].status, 'unavailable')
})

function declined(result, status) {
  assert.equal(result.status, status)
  for (const field of ['staged', 'unstaged', 'digest']) assert.ok(!Object.hasOwn(result, field))
}

test('tracked preview separates index and working edits, omits untracked data and never updates the index', async (t) => {
  const { root, git, read, write } = await fixture(t)
  const clean = await read()
  assert.equal(clean.status, 'empty')
  assert.ok(isOpaque(clean.digest))
  assert.equal((await read({ expected: clean.digest })).digest, clean.digest)
  await write('office.txt', 'Staged room ☀\n')
  git('add', 'office.txt')
  await write('office.txt', 'Unstaged room <b>literal</b>\n')
  await write('do-not-share.txt', 'private untracked contents')
  const index = join(root, '.git', 'index')
  const bytes = await readFile(index)
  const result = await read()
  assert.equal(result.status, 'ok')
  assert.equal(result.head, git('rev-parse', 'HEAD').trim())
  assert.equal(result.branch, 'review/APP-7')
  assert.equal(result.tree, null)
  assert.ok(isOpaque(result.digest))
  assert.deepEqual(result.counts, { both: 1, staged: 0, unstaged: 0, conflicts: 0, untracked: 1 })
  assert.match(result.staged, /-Old room\n\+Staged room ☀/)
  assert.match(result.unstaged, /-Staged room ☀\n\+Unstaged room <b>literal<\/b>/)
  assert.doesNotMatch(
    JSON.stringify(result),
    /do-not-share|private untracked|Private initial|example.invalid/,
  )
  const checked = await read({ expected: result.digest })
  assert.equal(checked.digest, result.digest)
  assert.equal(checked.staged, result.staged)
  assert.deepEqual(await readFile(index), bytes)
  await assert.rejects(access(index + '.lock'), { code: 'ENOENT' })
  await write('office.txt', 'Changed but status counts are identical\n')
  declined(await read({ expected: result.digest }), 'changed')
})

test('a file with Unix line endings can be reviewed under Git for Windows defaults', async (t) => {
  const { git, write, read } = await fixture(t)
  // Git warns that it will convert these on the next checkout. Nothing is wrong.
  git('config', 'core.autocrlf', 'true')
  await write('office.txt', 'New room\nWith a view\n')
  let review = await read()
  assert.equal(review.status, 'ok')
  assert.match(review.unstaged, /^\+With a view$/m)
  git('add', 'office.txt')
  await write('office.txt', 'New room\nWith a view\nAnd a cat\n')
  review = await read()
  assert.equal(review.status, 'ok')
  assert.match(review.staged, /^\+With a view$/m)
  assert.match(review.unstaged, /^\+And a cat$/m)
})
test('same text on another branch, commit, tree or replaced folder cannot confirm an earlier review', async (t) => {
  const { base, root, read, sources, write, git } = await fixture(t)
  await write('office.txt', 'New room\n')
  const first = await read()
  assert.equal(first.status, 'ok')
  git('branch', '-m', 'unsafe$branch')
  const hidden = await read()
  assert.equal(hidden.status, 'ok')
  assert.equal(hidden.branch, undefined)
  assert.doesNotMatch(JSON.stringify(hidden), /unsafe/)
  declined(await read({ expected: first.digest }), 'changed')
  git('branch', '-m', 'review/APP-7')
  git('commit', '--allow-empty', '-qm', 'no file change')
  declined(await read({ expected: first.digest }), 'changed')
  git('checkout', '-q', '--detach', 'HEAD')
  const detached = await read()
  assert.equal(detached.status, 'ok')
  assert.equal(detached.branch, undefined)
  const other = join(base, 'other')
  git('worktree', 'add', '-q', '-b', 'linked', other)
  await writeFile(join(other, 'office.txt'), 'Linked change\n')
  const tree = digest(other)
  declined(await read({ tree }), 'unavailable')
  sources.push({ path: other, row: { id: tree, current: false } })
  const linked = await read({ tree })
  assert.equal(linked.status, 'ok')
  assert.equal(linked.branch, 'linked')
  assert.match(linked.unstaged, /Linked change/)
  assert.doesNotMatch(linked.unstaged, /New room/)
  declined(await read({ tree, expected: detached.digest }), 'changed')
  sources[1].row.missing = true
  declined(await read({ tree, expected: linked.digest }), 'changed')
  await rename(root, join(base, 'moved'))
  await mkdir(root)
  declined(await read({ expected: detached.digest }), 'changed')
})

test('only exact connected IDs are accepted and removal during review discards the result', async (t) => {
  const { root, write } = await fixture(t)
  let calls = 0
  const connection = { sources: async () => (++calls === 1 ? [{ path: root }] : []) }
  for (const body of [
    undefined,
    {},
    { tree: root },
    { tree: null, path: 'office.txt' },
    { tree: null, ref: 'HEAD' },
    { tree: null, expected: '--output=rogue' },
    { tree: null, expected: null },
  ]) {
    await assert.rejects(reviewChanges(connection, body), RangeError)
  }
  assert.equal(calls, 0)
  await write('office.txt', 'Only for this folder\n')
  declined(await reviewChanges(connection, { tree: null }), 'changed')
  await mkdir(join(root, 'child'))
  declined(
    await reviewChanges({ sources: async () => [{ path: join(root, 'child') }] }, { tree: null }),
    'unavailable',
  )
})

test('missing HEAD and unresolved conflicts do not yield a partial patch', async (t) => {
  const { read, write, git } = await fixture(t, { empty: true })
  await write('office.txt', 'Start\n')
  git('add', 'office.txt')
  declined(await read(), 'unavailable')
  git('commit', '-qm', 'start')
  git('checkout', '-qb', 'side')
  await write('office.txt', 'One\n')
  git('commit', '-qam', 'first')
  git('checkout', '-q', 'review/APP-7')
  await write('office.txt', 'Two\n')
  git('commit', '-qam', 'second')
  assert.throws(() => git('merge', 'side'))
  const result = await read()
  declined(result, 'conflicts')
  assert.equal(result.counts.conflicts, 1)
})

test('binary, malformed, concealed and oversized patches decline without leaking even the valid half', async (t) => {
  const { write, git, read } = await fixture(t)
  await write('office.txt', 'Safe staged change\n')
  git('add', 'office.txt')
  for (const content of [
    Buffer.from([0, 1, 2]),
    Buffer.from([255, 255]),
    'misleading \u202e code',
    '\x1b[31mred',
  ]) {
    await write('office.txt', content)
    declined(await read(), 'unsupported')
  }
  await write('office.txt', 'large'.repeat(3500))
  declined(await read(), 'tooLarge')
})

test('Git drivers, fsmonitor and filters cannot run during review', async (t) => {
  const { root, write, git, read } = await fixture(t)
  const sentinel = 'echo unexpected > unsafe-marker'
  await write('office.txt', 'Ordinary change\n')
  await write('.gitattributes', 'office.txt diff=custom\n')
  git('config', 'diff.external', sentinel)
  git('config', 'diff.custom.command', sentinel)
  git('config', 'diff.custom.textconv', sentinel)
  git('config', 'diff.orderFile', 'nonexistent')
  git('config', 'core.fsmonitor', sentinel)
  const result = await read()
  if (supportsWorktrees(git('--version'))) {
    assert.equal(result.status, 'ok')
    assert.match(result.unstaged, /Ordinary change/)
  } else declined(result, 'unsupported')
  await assert.rejects(access(join(root, 'unsafe-marker')), { code: 'ENOENT' })
  git('config', '--unset', 'core.fsmonitor')
  git('config', 'filter.custom.clean', sentinel)
  git('config', 'filter.custom.process', sentinel)
  await write('.gitattributes', 'office.txt filter=custom\n')
  declined(await read(), 'unsupported')
  await assert.rejects(access(join(root, 'unsafe-marker')), { code: 'ENOENT' })
})

test('oversized file lists and partial clones cannot produce a patch', async (t) => {
  const { write, read, git } = await fixture(t)
  await Promise.all(Array.from({ length: 101 }, (_, i) => write('new-' + i, 'x')))
  git('add', '--all')
  const result = await read()
  declined(result, 'tooLarge')
  assert.equal(result.counts.staged, 101)
  git('config', 'remote.origin.promisor', 'true')
  declined(await read(), 'unsupported')
})

test('a test request at HEAD expires on untracked files, tracked edits, branch switches and commits', async (t) => {
  const { read, write, git } = await fixture(t)
  const { digest: expected } = await read()
  assert.ok(isOpaque(expected))
  const stale = async () => declined(await read({ expected }), 'changed')
  git('branch', 'same-commit')
  git('symbolic-ref', 'HEAD', 'refs/heads/same-commit')
  await stale()
  git('symbolic-ref', 'HEAD', 'refs/heads/review/APP-7')
  await write('office.txt', 'Changed\n')
  await stale()
  await write('office.txt', 'Old room\n')
  assert.equal((await read({ expected })).digest, expected)
  git('commit', '--allow-empty', '-qm', 'new revision')
  await stale()
  const after = await read()
  await write('untracked.txt', 'private\n')
  declined(await read({ expected: after.digest }), 'changed')
  declined(await read(), 'empty')
})
