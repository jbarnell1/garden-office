import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { conversations } from '../lib/conversations.mjs'
import { readChanges } from '../lib/changes.mjs'
import { patchText } from '../public/change-review.js'
import { deliveryStep } from '../public/delivery-request.js'

const file = 'calendar.mjs'
const proposed = 'export const overlaps = (a, b) => a.start <= b.end && b.start <= a.end\n'
const corrected = 'export const overlaps = (a, b) => a.start < b.end && b.start < a.end\n'
const boundary = [
  "import test from 'node:test'",
  "import assert from 'node:assert/strict'",
  "import { overlaps } from './calendar.mjs'",
  "test('adjacent meetings share no time', () => {",
  '  const a = { start: 9, end: 10 }, b = { start: 10, end: 11 }',
  '  assert.equal(overlaps(a, b), false)',
  '  assert.equal(overlaps(b, a), false)',
  '})',
  "test('overlapping meetings still conflict', () => {",
  '  assert.equal(overlaps({ start: 9, end: 11 }, { start: 10, end: 12 }), true)',
  '})',
].join('\n')

// Only Git and the test runner are real. Neither fixture shares a Git directory,
// account, remote, hooks, external worktree or office state with the developer.
async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'office-revision-'))
  const home = join(root, 'home')
  const saved = new Map()
  for (const key of ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME', 'GARDEN_OFFICE_HOME']) {
    saved.set(key, process.env[key])
    process.env[key] = home
  }
  let chats
  t.after(async () => {
    await chats?.close()
    for (const [key, value] of saved)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  await mkdir(home)
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT|NODE)_/i.test(k)))
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(home, 'absent'),
    GIT_ALLOW_PROTOCOL: '',
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  })
  const sources = []
  const hosts = new Map()
  chats = conversations({ sources: async () => sources }, digest(root), {
    find: async (provider) => ({ file: provider, stamp: 'fixture' }),
    async open(provider, { cwd, emit, signal }) {
      const host = {
        provider,
        signal,
        sent: [],
        closed: false,
        async send(text, images) {
          host.sent.push({ text, images })
        },
        finish(text) {
          emit({ type: 'text', text })
          emit({ type: 'done' })
        },
        async interrupt() {
          host.interrupted = true
          emit({ type: 'done' })
        },
        async close() {
          host.closed = true
        },
      }
      hosts.set(cwd, host)
      emit({ type: 'ready', hostId: randomUUID() })
      return host
    },
  })
  async function desk(name, provider, current) {
    const path = join(root, name)
    await mkdir(path)
    const options = { cwd: path, env, windowsHide: true, encoding: 'utf8', stdio: 'pipe', timeout: 10000 }
    const git = (...args) =>
      execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], options).trimEnd()
    const write = (text) => writeFile(join(path, file), text)
    git('init', '-q', '--template=')
    git('symbolic-ref', 'HEAD', 'refs/heads/calendar/' + name)
    git('config', 'core.autocrlf', 'false')
    await write('export const overlaps = () => false\n')
    await writeFile(join(path, 'boundary.test.mjs'), boundary)
    git('add', file, 'boundary.test.mjs')
    git('commit', '-qm', 'Calendar baseline')
    git('branch', 'baseline')
    git('branch', '--set-upstream-to=baseline')
    const key = digest(path)
    sources.push({ path, row: { id: key, current } })
    const preview = await chats.request({
      action: 'preview',
      provider,
      name,
      seat: sources.length,
      tree: current ? null : key,
      remember: false,
    })
    assert.equal(preview.folder, path)
    const opened = await chats.request({ action: 'open', confirm: preview.confirm, trusted: true })
    assert.equal(opened.status, 'ok')
    const ask = (action, data = {}) => chats.request({ action, id: opened.id, ...data })
    const status = async () => (await ask('status')).view
    const send = async (text, extra = {}) =>
      (await ask('send', { turn: (await status()).turn, text, ...extra })).status
    const host = hosts.get(path)
    assert.equal(host.provider, provider)
    function runTests(expected) {
      const result = spawnSync(
        process.execPath,
        ['--test', '--test-reporter=tap', 'boundary.test.mjs'],
        options,
      )
      if (result.error) throw result.error
      assert.equal(result.status, expected, result.stdout + result.stderr)
      assert.match(result.stdout, expected ? /not ok 1 - adjacent meetings/ : /^ok 1 - adjacent meetings/m)
      assert.match(result.stdout, /^ok 2 - overlapping meetings/m)
    }
    return { key, host, git, path, ask, status, send, write, runTests }
  }
  const builder = await desk('Noor', 'codex', true)
  const reviewer = await desk('Rae', 'claude', false)
  const comparison = () =>
    readChanges({ sources: async () => sources }, { tree: builder.key, compare: reviewer.key })
  return { builder, reviewer, comparison }
}

test('two desks reproduce an overlap, fix and request one local commit, then leave interrupted work intact', async (t) => {
  const { builder, reviewer, comparison } = await fixture(t)
  assert.equal(await builder.send('Implement the meeting conflict rule.'), 'ok')
  await builder.write(proposed)
  builder.host.finish('Ready for independent review.')
  const first = await builder.ask('review')
  assert.equal(first.review.status, 'ok')
  assert.equal(first.review.tree, null)
  assert.ok(first.review.unstaged.includes('+' + proposed))
  assert.equal((await comparison()).overlap, 0)

  // The user deliberately supplies the visible patch. Only fixed fixture
  // source runs in the reviewer checkout, never arbitrary message text.
  assert.equal(await reviewer.send('Test this change in your folder.' + patchText(first.review)), 'ok')
  assert.ok(reviewer.host.sent[0].text.includes('+' + proposed))
  await reviewer.write(proposed)
  await writeFile(join(reviewer.path, 'draft.txt'), 'Private scratch')
  const before = await comparison()
  assert.equal(before.overlap, 1)
  assert.doesNotMatch(JSON.stringify(before), /calendar|draft/)
  reviewer.runTests(1)
  reviewer.host.finish('Adjacent meetings failed. Both endpoint comparisons must be strict.')
  const verdict = (await reviewer.status()).messages.at(-1).text
  assert.match(verdict, /Adjacent meetings failed/)
  const second = await reviewer.ask('review')
  assert.equal(second.review.tree, reviewer.key)
  assert.equal(second.review.counts.untracked, 1)
  assert.doesNotMatch(JSON.stringify(second.review), /Private scratch|draft.txt/)
  assert.equal(await builder.send(verdict, { expected: second.review.digest }), 'staleReview')
  assert.equal(builder.host.sent.length, 1)
  assert.equal(
    await builder.send(verdict + ' Fix, test and stage only the correction.', {
      expected: first.review.digest,
      turn: first.turn,
    }),
    'ok',
  )
  await builder.write(corrected)
  builder.runTests(0)
  builder.git('add', file)
  builder.host.finish('Both tests passed. The correction is staged.')

  const { review, turn } = await builder.ask('delivery')
  const step = deliveryStep(review)
  assert.equal(step?.operation, 'commit')
  assert.equal(review.head, builder.git('rev-parse', 'HEAD'))
  assert.ok(review.patch.includes('+' + corrected))
  assert.equal((await reviewer.ask('delivery')).review.status, 'dirty')
  const authorization = { turn, delivery: step.expected }
  assert.equal(await builder.send(step.text + ' Also push.', authorization), 'staleReview')
  assert.equal(builder.host.sent.length, 2)
  assert.equal((await builder.ask('review')).review.commit, undefined)
  assert.equal(await builder.send(step.text, authorization), 'ok')
  assert.deepEqual(builder.host.sent.at(-1), { text: step.text, images: [] })
  assert.doesNotMatch(step.text, /export const|Private scratch/)
  assert.equal(builder.git('rev-parse', 'HEAD'), review.head)

  assert.equal((await builder.ask('review')).review.commit.status, 'unchanged')
  // Simulate the provider fulfilling precisely the approved local request.
  builder.git('commit', '-qm', 'Allow back-to-back meetings')
  builder.host.finish('Committed locally.')
  const after = (await builder.ask('review')).review
  assert.equal(after.status, 'empty')
  assert.deepEqual(after.commit, { status: 'matched', head: builder.git('rev-parse', 'HEAD') })
  assert.equal((await reviewer.ask('review')).review.commit, undefined)
  assert.equal(builder.host.sent.length, 3)
  assert.equal(builder.git('rev-parse', 'HEAD^'), review.head)
  assert.equal(builder.git('show', 'HEAD:' + file), corrected.trim())
  assert.equal(builder.git('remote'), '')
  assert.equal((await builder.ask('departure')).review.ahead, 1)
  assert.equal((await comparison()).overlap, 0)
  assert.equal((await builder.ask('close')).status, 'ok')

  assert.equal(await reviewer.send('Investigate a longer meeting case.'), 'ok')
  const busy = await reviewer.status()
  assert.equal(busy.state, 'working')
  assert.equal((await reviewer.ask('interrupt', { turn: busy.turn })).status, 'ok')
  assert.equal(reviewer.host.interrupted, true)
  const leaving = (await reviewer.ask('departure')).review
  assert.equal(leaving.counts.unstaged, 1)
  assert.equal(leaving.counts.untracked, 1)
  assert.equal((await reviewer.ask('close')).status, 'ok')
  assert.ok(reviewer.host.closed && reviewer.host.signal.aborted)
  assert.equal(reviewer.git('rev-parse', 'HEAD'), reviewer.git('rev-parse', 'baseline'))
  assert.equal(await readFile(join(reviewer.path, file), 'utf8'), proposed)
  assert.equal(await readFile(join(reviewer.path, 'draft.txt'), 'utf8'), 'Private scratch')
})
