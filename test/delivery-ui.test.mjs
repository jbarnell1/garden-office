import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryStep as canonical } from '../public/delivery-request.js'
import { deliveryStep, deliveryPayload } from '../public/delivery.js'

const commit = {
  status: 'ok',
  kind: 'commit',
  head: 'a'.repeat(40),
  branch: 'feature/reading-room',
  digest: 'b'.repeat(24),
  indexDigest: 'c'.repeat(64),
  patch:
    'diff --git a/shelf.js b/shelf.js\n--- a/shelf.js\n+++ b/shelf.js\n@@ -1 +1 @@\n-old\n+private content',
}
function publish(operation) {
  const { indexDigest, ...details } = commit
  return {
    ...details,
    kind: 'publish',
    operation,
    repo: 'Garden/Office',
    base: 'main',
    parent: 'd'.repeat(40),
    treeId: 'e'.repeat(40),
  }
}
const target = 'Garden/Office:feature/reading-room'

test('preview and server share a single canonical request and never send patch contents', () => {
  assert.equal(deliveryStep, canonical)
  const step = deliveryStep(commit)
  assert.equal(step.operation, 'commit')
  assert.equal(step.target, '')
  for (const text of [
    commit.head,
    commit.indexDigest,
    commit.branch,
    'git ls-files --stage -z',
    'SHA-256',
    'raw bytes',
    'Commit the current index once',
    'locally',
    'Do not edit files, stage, amend, push or publish',
    'required approvals',
  ])
    assert.ok(step.text.includes(text), text)
  assert.doesNotMatch(step.text, /diff --git|shelf.js|private content|github\.com/)
  assert.equal(deliveryPayload(step, false, ''), undefined)
  assert.deepEqual(deliveryPayload(step, true, ''), { expected: commit.digest, text: step.text })
  assert.equal(deliveryPayload(step, true, target), undefined)
})

test('an origin push is one exact branch, one commit, and explicitly requires fresh remote checks', () => {
  const snapshot = publish('push')
  const step = deliveryStep(snapshot)
  assert.equal(step.target, target)
  assert.equal(step.operation, 'push')
  for (const text of [
    target,
    snapshot.head,
    snapshot.treeId,
    snapshot.parent,
    'exactly one parent',
    'clean checkout',
    'live remote refs',
    'default branch "main"',
    'absent or at that same parent',
    'push exactly this HEAD',
    'same branch on origin',
    'No force',
    'github.com/Garden/Office',
  ])
    assert.ok(step.text.includes(text), text)
  assert.doesNotMatch(step.text, /open one draft|private content|git push/)
  assert.equal(deliveryStep({ ...snapshot, remote: snapshot.parent }).text, step.text)
  assert.equal(deliveryStep({ ...snapshot, remote: snapshot.head }), undefined)
})

test('draft PR requires an existing remote HEAD and the checked parent, with no push or automatic merge', () => {
  const snapshot = publish('pr')
  const step = deliveryStep({ ...snapshot, remote: snapshot.head })
  assert.equal(step.operation, 'pr')
  for (const text of [
    target,
    snapshot.head,
    snapshot.treeId,
    snapshot.parent,
    'live remote refs',
    'default branch "main"',
    'already points to that exact HEAD',
    'open one draft pull request',
    'into "main"',
    'Stop if a pull request already exists',
    'Do not push, merge or mark it ready',
  ])
    assert.ok(step.text.includes(text), text)
  assert.doesNotMatch(step.text, /push exactly this HEAD|private content|git push/)
  assert.equal(deliveryStep({ ...snapshot, remote: snapshot.parent }), undefined)
})

test('publishing requires deliberate confirmation and exact case-sensitive typed repository and branch', () => {
  for (const kind of ['pr', 'push']) {
    const step = deliveryStep(publish(kind))
    for (const input of [
      undefined,
      '',
      'Garden/Office',
      target.toLowerCase(),
      target + ' ',
      target + '-other',
      ' ' + target,
    ])
      assert.equal(deliveryPayload(step, true, input), undefined)
    for (const checked of [undefined, false, 1, 'yes'])
      assert.equal(deliveryPayload(step, checked, target), undefined)
    assert.deepEqual(deliveryPayload(step, true, target), { expected: step.expected, text: step.text })
  }
})

test('missing, ineligible and unsupported local snapshots never yield an actionable request', () => {
  assert.equal(deliveryStep(), undefined)
  assert.equal(deliveryPayload(undefined, true, ''), undefined)
  for (const status of ['dirty', 'destination', 'changed', 'unsupported', 'tooLarge', 'unavailable', 'error'])
    assert.equal(deliveryStep({ ...commit, status }), undefined)
  for (const edit of [
    { kind: 'other' },
    { operation: 'push' },
    { digest: '' },
    { head: 'fake' },
    { head: '0'.repeat(40) },
    { indexDigest: undefined },
    { indexDigest: 'a'.repeat(40) },
    { patch: '' },
    { patch: 'x'.repeat(12001) },
    { patch: '\u202e' },
    { patch: '\u001b' },
    { branch: 'main' },
    { branch: 'MASTER' },
    { branch: 'HEAD' },
    { branch: 'a..b' },
    { branch: 'x.lock' },
    { branch: 'a/b/' },
    { branch: '--branch' },
    { branch: 'a//b' },
    { branch: 'feat\ncommit' },
    { branch: 'a;echo' },
    { branch: '<img>' },
    { branch: 'a\u202eb' },
  ])
    assert.equal(deliveryStep({ ...commit, ...edit }), undefined)
})

test('malformed GitHub destinations, ambiguous commits and unsupported operations fail closed', () => {
  const snapshot = publish('push')
  for (const edit of [
    { operation: 'merge' },
    { operation: undefined },
    { base: snapshot.branch },
    { base: 'main;echo' },
    { base: undefined },
    { parent: snapshot.head },
    { parent: undefined },
    { parent: 'f'.repeat(64) },
    { treeId: 'x' },
    { treeId: undefined },
    { repo: 'other.example/Garden/Office' },
    { repo: 'Garden/Office\npush' },
    { repo: 'Garden/..' },
    { repo: 'Garden/<img>' },
    { repo: '-user/project' },
    { repo: 'Garden/Office:main' },
    { repo: 'Garden/Office?branch=main' },
  ])
    assert.equal(deliveryStep({ ...snapshot, ...edit }), undefined)
})
