import test from 'node:test'
import assert from 'node:assert/strict'
import {
  commitNote,
  worktreeNote,
  followUp,
  patchLines,
  patchText,
  reviewDraft,
  reviewStatus,
  reviewedExchange,
} from '../public/change-review.js'

const patch = {
  status: 'ok',
  tree: null,
  head: 'a'.repeat(40),
  digest: 'b'.repeat(24),
  branch: 'test/branch',
  staged:
    'diff --git a/walk b/walk\nindex aa..bb 100644\n--- a/walk\n+++ b/walk\n@@ -3,2 +3,3 @@ guide\n context\n-old\n+new\n+note\n',
  unstaged: 'diff --git a/readme b/readme\n--- a/readme\n+++ b/readme\n@@ -0,0 +1 @@\n+Hello\n',
}
const changed = { ...patch, digest: 'c'.repeat(24) }

test('copy only the visible exchange and its reviewed revision with a snapshot warning', () => {
  const report = {
    ...patch,
    state: 'returned',
    scope: 'edits',
    match: false,
    request: 'Check the calendar.\r\n  Keep indentation.\n',
    answer: 'One failure\u202e <b>literal</b>',
    topic: 'Private topic',
    id: 'Private desk ID',
  }
  const copy = reviewedExchange(report)
  assert.ok(copy.startsWith('Reviewed tracked edits against HEAD ' + report.head + '\n'))
  assert.match(copy, /checkout has changed/)
  assert.match(copy, /self-reported/)
  assert.ok(copy.includes('Check the calendar.\n  Keep indentation.\n'))
  assert.ok(copy.endsWith('One failure⟦U+202E⟧ <b>literal</b>'))
  assert.doesNotMatch(copy, /Private|diff --git|test\/branch|\u202e/)
  const sha256 = 'f'.repeat(64)
  const unknown = reviewedExchange({ ...report, head: sha256, scope: 'commit', match: undefined })
  assert.ok(unknown.startsWith('Reviewed commit ' + sha256 + '\n'))
  assert.match(unknown, /could not compare/)
  assert.doesNotMatch(unknown, /still matches/)
  assert.match(reviewedExchange({ ...report, match: true }), /still matches/)
  assert.match(reviewedExchange({ ...report, match: 'true' }), /could not compare/)
  for (const change of [
    { state: 'pending' },
    { state: 'expired' },
    { state: 'incomplete' },
    { head: '0'.repeat(40) },
    { head: 'main' },
    { scope: 'other' },
    { answer: '  ' },
    { request: undefined },
  ])
    assert.equal(reviewedExchange({ ...report, ...change }), undefined)
})

test('local commit proof must match the displayed HEAD, independently of working tree edits', () => {
  const { head } = patch
  const commit = { status: 'matched', head }
  assert.equal(commitNote(patch), '')
  for (const review of [
    { ...patch, commit },
    { status: 'empty', head, commit },
    { status: 'conflicts', head, commit },
  ]) {
    const note = commitNote(review)
    assert.match(note, /matches the requested content, branch and parent/)
    assert.doesNotMatch(note, /clean|push|publish|author|worker/i)
  }
  assert.match(commitNote({ ...patch, head: 'b'.repeat(40), commit }), /Refresh/)
  for (const review of [
    { status: 'empty', commit },
    { ...patch, status: 'changed', commit },
    { ...patch, commit: { status: 'matched' } },
    { ...patch, commit: { status: 'unavailable' } },
    { ...patch, commit: { status: 'other', head } },
    ...['main', '0'.repeat(40), null].map((head) => ({
      ...patch,
      status: 'empty',
      head,
      commit: { ...commit, head },
    })),
  ])
    assert.match(commitNote(review), /Couldn’t verify/)
  assert.match(commitNote({ ...patch, commit: { status: 'unchanged' } }), /HEAD is unchanged/)
  assert.match(commitNote({ ...patch, commit: { status: 'mismatch', head } }), /differs/)
})

test('show file headers separately and count only unified hunk changes', () => {
  const { rows, added, removed } = patchLines(patch.staged)
  assert.equal(added, 2)
  assert.equal(removed, 1)
  assert.deepEqual(
    rows.slice(0, 5).map((r) => r.kind),
    ['file', 'meta', 'meta', 'meta', 'hunk'],
  )
  assert.deepEqual(rows.slice(5), [
    { kind: 'context', text: ' context', before: 3, after: 3 },
    { kind: 'remove', text: '-old', before: 4 },
    { kind: 'add', text: '+new', after: 4 },
    { kind: 'add', text: '+note', after: 5 },
  ])
  assert.deepEqual(patchLines(''), { rows: [], added: 0, removed: 0 })
})

test('line numbers reset for additions, removals and a new file, including header-like code and EOF notices', () => {
  const data =
    '@@ -9 +9,0 @@\n--- data\n\\ No newline at end of file\n@@ -40,0 +41,2 @@\n+++ data\n+line\n' +
    patch.unstaged
  const { rows, added, removed } = patchLines(data)
  assert.equal(added, 3)
  assert.equal(removed, 1)
  assert.deepEqual(
    rows.filter((r) => r.kind === 'add').map((r) => r.after),
    [41, 42, 1],
  )
  assert.equal(rows[1].before, 9)
  assert.equal(rows[2].kind, 'meta')
})

test('literal patch content is data and invisible controls are visible in both previews and editable text', () => {
  const staged = '@@ -0,0 +1 @@\r\n+<img src=x>\u202e\u001b\u0000\r\n'
  const line = patchLines(staged).rows[1].text
  assert.equal(line, '+<img src=x>⟦U+202E⟧⟦U+001B⟧⟦U+0000⟧')
  assert.ok(patchText({ ...patch, staged }).includes(line))
})

test('only a bounded, identified, tracked snapshot can enable follow-up', () => {
  assert.equal(reviewStatus(patch), 'ok')
  assert.equal(reviewStatus({ ...patch, head: '1'.repeat(64), staged: '' }), 'ok')
  for (const invalid of [
    {},
    null,
    { ...patch, head: 'main' },
    { ...patch, digest: undefined },
    { ...patch, tree: 'folder' },
    { ...patch, staged: undefined },
    { ...patch, staged: '', unstaged: '' },
    { ...patch, unstaged: 'x'.repeat(12001) },
  ]) {
    assert.equal(reviewStatus(invalid), 'unavailable')
    assert.throws(() => patchText(invalid))
  }
  const draft = reviewDraft()
  for (const status of ['empty', 'conflicts', 'tooLarge', 'unsupported', 'unavailable', 'changed']) {
    draft.accept(patch, '')
    assert.equal(draft.accept({ ...patch, status }, 'Keep me.'), status)
    assert.equal(draft.submission('Keep me.'), undefined)
    assert.equal(draft.preset('tests', 'Keep me.'), 'Keep me.')
    assert.equal(draft.togglePatch('Keep me.'), 'Keep me.')
  }
})

test('presets use a full HEAD, require specific revision text and never publish or include the patch by default', () => {
  const draft = reviewDraft()
  draft.accept(patch, '')
  for (const kind of ['tests', 'delivery', 'revision']) {
    const text = draft.preset(kind, '')
    assert.equal(text, followUp(kind, patch.head))
    assert.ok(text.includes(patch.head))
    assert.match(text, /Do not commit, push or publish/)
    assert.doesNotMatch(text, /diff --git|test\/branch|readme|\+new/)
    if (kind === 'revision') {
      assert.equal(draft.submission(text), undefined)
      assert.equal(draft.submission(text.replace(/\[.*?\]/, '')), undefined)
      const edited = text.replace(/\[.*?\]/, 'Keep existing reservations intact.')
      assert.equal(draft.preset('tests', edited), edited)
      assert.deepEqual(draft.submission(edited), { expected: patch.digest, text: edited })
    } else assert.deepEqual(draft.submission(text), { expected: patch.digest, text })
  }
})

test('only explicit patch insertion can add a diff, edited text is authoritative and UTF-16 limits are enforced', () => {
  const draft = reviewDraft()
  draft.accept(patch, '')
  assert.equal(draft.submission(draft.togglePatch('')), undefined)
  const body = 'Check this.\n'
  assert.deepEqual(draft.submission(body), { expected: patch.digest, text: body })
  const inserted = draft.togglePatch(body)
  assert.ok(inserted.includes(patch.staged) && inserted.includes(patch.unstaged))
  const revised = inserted.replace('+note', '+redacted')
  assert.equal(draft.inspect(revised).edited, true)
  assert.equal(draft.togglePatch(revised), revised)
  assert.deepEqual(draft.submission(revised), { expected: patch.digest, text: revised })
  assert.equal(draft.togglePatch(inserted), body)
  const max = '🌿'.repeat(8000)
  assert.equal(draft.inspect(max).canSend, true)
  for (const bad of ['', '  ', 'bad\u202e', max + 'x', draft.togglePatch(max)])
    assert.equal(draft.submission(bad), undefined)
})

test('the same revision preserves send eligibility, but changed content needs explicit review and a fresh patch', () => {
  const draft = reviewDraft()
  const body = 'Please check.'
  draft.accept(patch, '')
  const full = draft.togglePatch(body)
  draft.accept(patch, full)
  assert.equal(draft.inspect(full).needsCheck, false)
  draft.accept(changed, full)
  assert.equal(draft.inspect(full).needsCheck, true)
  assert.equal(draft.submission(body), undefined)
  draft.confirm(true)
  assert.equal(draft.submission(full), undefined)
  assert.equal(draft.togglePatch(full), body)
  draft.confirm(false)
  assert.equal(draft.submission(body), undefined)
  draft.confirm(true)
  assert.deepEqual(draft.submission(body), { expected: changed.digest, text: body })
  draft.submitted()
  assert.equal(draft.submission(body), undefined)
})

test('old generated HEAD references and a different checkout remain blocked even after acknowledgement', () => {
  const draft = reviewDraft()
  draft.accept(patch, '')
  const old = draft.preset('delivery', '')
  const next = { ...changed, head: 'd'.repeat(40) }
  draft.accept(next, old)
  draft.confirm(true)
  assert.equal(draft.submission(old), undefined)
  const current = draft.preset('delivery', old)
  assert.ok(current.includes(next.head))
  assert.equal(draft.submission(current).text, current)
  assert.equal(draft.accept({ ...next, tree: 'd'.repeat(24) }, current), 'changed')
  draft.confirm(true)
  assert.equal(draft.submission(current), undefined)
})

test('a desk distinguishes a worktree request from a verified local checkout', () => {
  const proof = { branch: 'garden/window-seat', head: 'c'.repeat(40), status: 'matched' }
  assert.equal(worktreeNote(), '')
  assert.match(worktreeNote(proof), /Verified garden\/window-seat at c{12}/)
  assert.match(worktreeNote({ ...proof, status: 'unchanged' }), /No new worktree/)
  assert.match(worktreeNote({ ...proof, status: 'mismatch' }), /differs/)
  for (const override of [
    { head: undefined },
    { head: '0'.repeat(40) },
    { branch: 'main' },
    { branch: 'garden/<img>' },
    { status: 'other' },
  ]) {
    assert.match(worktreeNote({ ...proof, ...override }), /Couldn’t verify/)
  }
})

test('a clean commit can be tested without a patch, but an old draft cannot switch scope', () => {
  const clean = {
    status: 'empty',
    tree: null,
    head: patch.head,
    digest: 'd'.repeat(24),
    counts: { staged: 0, unstaged: 0, both: 0, untracked: 0, conflicts: 0 },
  }
  for (const change of [
    { digest: undefined },
    { counts: { ...clean.counts, untracked: 1 } },
    { head: '0'.repeat(40) },
    { tree: 'no' },
    { staged: 'unexpected' },
  ]) {
    const draft = reviewDraft()
    draft.accept({ ...clean, ...change }, '')
    assert.equal(draft.submission('Test'), undefined)
  }
  const draft = reviewDraft()
  draft.accept(clean, '')
  const tests = draft.preset('tests', '')
  assert.match(tests, /Test this commit/)
  assert.ok(tests.includes(patch.head))
  assert.equal(draft.togglePatch(tests), tests)
  assert.deepEqual(draft.submission(tests), { text: tests, expected: clean.digest })
  draft.accept(patch, tests)
  draft.confirm(true)
  assert.equal(draft.submission(tests), undefined)
  const next = draft.preset('tests', tests)
  assert.equal(draft.submission(next).expected, patch.digest)
  const attached = draft.togglePatch(next)
  draft.accept(clean, attached)
  draft.confirm(true)
  assert.equal(draft.submission(attached), undefined)
  assert.equal(draft.togglePatch(attached), next)
  assert.equal(draft.submission(next), undefined)
})
