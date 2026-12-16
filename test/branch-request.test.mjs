import test from 'node:test'
import assert from 'node:assert/strict'
import { branchBases, branchStep } from '../public/branch-step.js'

const main = { ref: 'main', head: '1'.repeat(40) }
const next = { ref: 'release/2.1', head: 'b'.repeat(40) }
const data = { status: 'ok', digest: 'c'.repeat(24), bases: [main, next] }
const branch = 'garden/reading-room'
const preview = (changes = {}) => branchStep({ ...data, ...changes }, main.ref, branch)

test('one reviewed, provider-mediated worktree request binds the selected local commit and folder', () => {
  const result = branchStep(data, next.ref, branch)
  assert.deepEqual(result, { expected: data.digest, base: next.ref, branch, text: result.text })
  for (const word of [
    'one local Git worktree',
    'required approvals',
    'refs/heads/' + next.ref,
    next.head,
    'that exact commit',
    branch,
    'garden-reading-room',
    'required by policy',
    'beside the current checkout if permitted',
    'branch or destination already exists',
    'policy conflicts',
    'Never force, replace or delete',
    'current checkout untouched',
    'Do not start work, commit, push or publish',
    'then stop',
  ]) {
    assert.ok(result.text.includes(word), word)
  }
  assert.doesNotMatch(result.text, /git worktree add|https?:|main|[1]{40}/)
  assert.deepEqual(branchStep({ ...data, bases: [next, main] }, next.ref, branch), result)
  assert.notEqual(preview().text, result.text)
  assert.notEqual(branchStep(data, next.ref, 'garden/another-name').text, result.text)
  assert.notEqual(
    branchStep({ ...data, bases: [{ ...next, head: 'e'.repeat(40) }] }, next.ref, branch).text,
    result.text,
  )
  const large = preview({ bases: [{ ...main, head: 'a'.repeat(64) }] })
  assert.ok(large.text.includes('a'.repeat(64)))
})

test('only an exact branch present in a checked local snapshot can be selected', () => {
  assert.deepEqual(branchBases(data), data.bases)
  for (const base of [
    undefined,
    '',
    'MAIN',
    ' main',
    'main ',
    'refs/heads/main',
    'origin/main',
    {},
    'release',
  ])
    assert.equal(branchStep(data, base, branch), undefined)
  for (const change of [
    { status: 'unavailable' },
    { status: 'changed' },
    { digest: [] },
    { digest: 'a'.repeat(25) },
    { digest: 'z'.repeat(24) },
    { bases: undefined },
    { bases: [] },
    { bases: {} },
    { bases: [null] },
    { bases: [main, main] },
    { bases: [main, { ...next, ref: 'Main' }] },
    { bases: [main, { ...next, head: 'e'.repeat(64) }] },
  ]) {
    assert.deepEqual(branchBases({ ...data, ...change }), [])
    assert.equal(preview(change), undefined)
  }
  assert.equal(branchStep(null, main.ref, branch), undefined)
  for (const head of [null, 42, '0'.repeat(40), 'f'.repeat(39), 'g'.repeat(40), 'a'.repeat(41)]) {
    assert.equal(preview({ bases: [{ ...main, head }] }), undefined)
  }
})

test('malformed, unsafe, or ambiguous base names stay out of the request', () => {
  for (const ref of [
    '',
    '-flag',
    '.file',
    'work..item',
    'work.lock',
    'a///b',
    'a/.b',
    'x.',
    'x/',
    'HEAD',
    'main;exit',
    'x"',
    'demo\nhelp',
    'main\u202e',
    '<img>',
    'A'.repeat(161),
    {},
    null,
  ]) {
    const snapshot = { ...data, bases: [{ ...main, ref }] }
    assert.deepEqual(branchBases(snapshot), [])
    assert.equal(branchStep(snapshot, ref, branch), undefined)
  }
})

test('short names are literal, portable, and bounded without trimming or truncation', () => {
  for (const name of ['x', '404', 'example-1', 'a'.repeat(40)]) {
    assert.ok(branchStep(data, main.ref, 'garden/' + name).text.includes('"garden-' + name + '"'))
  }
  for (const value of [
    undefined,
    1,
    {},
    'main',
    'garden',
    'Garden/room',
    'garden-room',
    'room',
    'garden2/room',
  ]) {
    assert.equal(branchStep(data, main.ref, value), undefined)
  }
  for (const suffix of [
    '',
    '-room',
    'room-',
    'two--words',
    'room 1',
    'x\ny',
    'room_1',
    'Room',
    '..',
    '../room',
    'x/y',
    'x\\y',
    'x;help',
    '<img>',
    'name.lock',
    'a\u202eb',
    'a'.repeat(41),
    'con',
    'aux',
    'prn',
    'nul',
    'com1',
    'lpt9',
  ]) {
    assert.equal(branchStep(data, main.ref, 'garden/' + suffix), undefined, suffix)
  }
})

test('rejects existing branches and directory conflicts even on a case-insensitive filesystem', () => {
  for (const ref of ['garden', 'GARDEN', branch, branch.toUpperCase(), branch + '/nested']) {
    assert.equal(preview({ bases: [main, { ...next, ref }] }), undefined)
  }
  assert.ok(preview({ bases: [main, { ...next, ref: branch + '-2' }] }))
})
