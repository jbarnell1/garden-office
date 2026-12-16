import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { digest } from '../observer/events.mjs'
import { branchStep } from '../public/branch-step.js'
import { checkedBranch, localBases, verifyLocalWorktree } from '../lib/worktree-requests.mjs'

const tip = 'a'.repeat(40),
  other = 'b'.repeat(40)
const branch = 'garden/reading'
const unix = (path) => path.replaceAll('\\', '/')
const unavailable = { status: 'unavailable' }
const mismatch = { status: 'mismatch' }
const success = { status: 'matched', head: tip }

// Only the empty source is a repository. The registration transcript
// and reciprocal pointer files are simulated in a separate directory.
// No real checkout is added, no project is connected and no host is used.
async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'garden-registration-'))
  const source = join(root, 'source')
  const target = join(root, 'garden-reading')
  const common = join(root, 'simulated common')
  const slot = join(common, 'worktrees', 'slot-1')
  const home = join(root, 'empty')
  const previous = new Map()
  for (const k of ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME']) {
    previous.set(k, process.env[k])
    process.env[k] = home
  }
  t.after(async () => {
    for (const [key, value] of previous)
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  await mkdir(home)
  await mkdir(source)
  await mkdir(slot, { recursive: true })
  await mkdir(target)
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  execFileSync('git', ['init', '-q', '--template='], {
    cwd: source,
    windowsHide: true,
    env: {
      ...env,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: join(home, 'absent'),
      GIT_ALLOW_PROTOCOL: '',
    },
  })
  const marker = join(target, '.git')
  const ref = 'ref: refs/heads/' + branch + '\n'
  const pointers = async (useRelative = false) => {
    await writeFile(marker, 'gitdir: ' + unix(useRelative ? relative(target, slot) : slot) + '\n')
    await writeFile(join(slot, 'gitdir'), unix(useRelative ? relative(slot, marker) : marker) + '\n')
    await writeFile(join(slot, 'commondir'), '../..\n')
    await writeFile(join(slot, 'HEAD'), ref)
  }
  await pointers()
  const sourceEntry = { path: source, row: { id: digest(source), current: true } }
  const connections = { sources: async () => [sourceEntry] }
  const data = { base: tip, source: tip, target: undefined, extra: [], baseRef: 'main', common }
  const record = (path, ref = branch, head = tip, flags = []) =>
    ['worktree ' + unix(path), 'HEAD ' + head, 'branch refs/heads/' + ref, ...flags].join('\0') + '\0\0'
  const visits = new Set()
  const reader = (cwd) => async (args) => {
    visits.add(cwd)
    let stdout
    if (args[0] === '--version') stdout = 'git version 2.40.0\n'
    else if (args[0] === 'worktree') {
      await data.read?.()
      stdout = record(source, data.baseRef, data.source) + data.extra.join('')
    } else if (args[0] === 'rev-parse') stdout = unix(data.common) + '\n'
    else if (args[0] === 'for-each-ref') {
      stdout = data.base + ' refs/heads/main\0\n'
      if (data.target) stdout += data.target + ' refs/heads/' + branch + '\0' + (data.alias || '') + '\n'
      if (data.ambiguous) stdout += data.base + ' refs/heads/Main\0\n'
    } else throw Error('Unexpected Git command')
    return { stdout, stderr: '' }
  }
  const preview = async () => {
    const bases = await localBases(connections, null, reader)
    assert.doesNotMatch(JSON.stringify(bases), /simulated common|garden-registration/)
    const { text, ...worktree } = branchStep(bases, 'main', branch)
    return { text, worktree }
  }
  const send = (body) => checkedBranch(connections, null, body, reader)
  const pin = async () => {
    const approved = await send(await preview())
    assert.equal(approved.operation, 'worktree')
    assert.doesNotMatch(JSON.stringify(approved), /simulated common|garden-registration|sourceEntry/)
    return approved.worktree
  }
  const register = () => {
    data.target = tip
    data.extra = [record(target)]
  }
  const verify = (proof) => verifyLocalWorktree(connections, null, proof, reader)
  return {
    data,
    source,
    sourceEntry,
    target,
    slot,
    marker,
    record,
    preview,
    send,
    pin,
    verify,
    register,
    visits,
    pointers,
  }
}

test('an exact branch and base need a new live registration with reciprocal metadata, not just a ref', async (t) => {
  const f = await fixture(t)
  const proof = await f.pin()
  assert.deepEqual(await f.verify(proof), { status: 'unchanged' })
  f.data.target = tip
  assert.deepEqual(await f.verify(proof), mismatch)
  f.register()
  assert.deepEqual(await f.verify(proof), success)
  await f.pointers(true)
  assert.deepEqual(await f.verify(proof), success)
  assert.deepEqual([...f.visits], [f.source])
  assert.deepEqual(Object.keys(f.sourceEntry), ['path', 'row'])
})

test('a changed source, existing registration, stale preview or unrelated checkout cannot furnish proof', async (t) => {
  const f = await fixture(t)
  const draft = await f.preview()
  assert.equal(await f.send({ ...draft, text: draft.text + ' Also edit.' }), false)
  f.data.baseRef = 'different'
  assert.equal(await f.send(draft), false)
  f.data.baseRef = 'main'
  const fresh = await f.pin()
  f.data.extra = [f.record(f.target, 'existing')]
  assert.equal(await f.send(draft), false)
  const old = await f.pin()
  f.register()
  assert.deepEqual(await f.verify(old), mismatch)
  assert.deepEqual(await f.verify(fresh), success)
  f.sourceEntry.row.id = digest('replacement')
  assert.deepEqual(await f.verify(fresh), mismatch)
  f.sourceEntry.row.missing = true
  assert.deepEqual(await f.verify(old), unavailable)
})

test('an ambiguous base or an alias of a different branch cannot attest an independent checkout', async (t) => {
  const f = await fixture(t)
  const pin = await f.pin()
  f.register()
  assert.deepEqual(await f.verify({ ...pin, branch: undefined }), unavailable)
  f.data.alias = 'refs/heads/main'
  assert.deepEqual(await f.verify(pin), unavailable)
  f.data.alias = ''
  f.data.ambiguous = true
  assert.deepEqual(await f.verify(pin), mismatch)
})

test('reject the wrong branch, folder, duplicate, locked or prunable checkout, moved tips and a mid-read change', async (t) => {
  const f = await fixture(t)
  const pin = await f.pin()
  f.register()
  for (const records of [
    [f.record(f.target, 'other')],
    [f.record(f.target + '-copy')],
    [f.record(f.target), f.record(f.target + '-copy')],
    [f.record(f.target, branch, tip, ['locked for review'])],
    [f.record(f.target, branch, tip, ['prunable missing'])],
    [f.record(f.target, branch, other)],
  ]) {
    f.data.extra = records
    assert.deepEqual(await f.verify(pin), mismatch)
  }
  f.register()
  for (const field of ['target', 'base', 'source']) {
    f.data[field] = other
    assert.deepEqual(await f.verify(pin), mismatch)
    f.data[field] = tip
  }
  let reads = 0
  f.data.read = () => {
    if (++reads === 2) f.data.extra = []
  }
  assert.deepEqual(await f.verify(pin), mismatch)
  assert.equal(reads, 2)
})

test('a stale link or different repository at a registered path never verifies', async (t) => {
  const f = await fixture(t)
  const pin = await f.pin()
  f.register()
  for (const [file, text] of [
    [f.marker, 'gitdir: ../elsewhere'],
    [join(f.slot, 'HEAD'), 'ref: refs/heads/unrelated'],
    [join(f.slot, 'gitdir'), unix(join(f.source, '.git'))],
    [join(f.slot, 'commondir'), '../wrong'],
    [f.marker, 'x'.repeat(8200)],
  ]) {
    await f.pointers()
    await writeFile(file, text + '\n')
    assert.deepEqual(await f.verify(pin), mismatch)
  }
  assert.deepEqual([...f.visits], [f.source])
})
