import test from 'node:test'
import assert from 'node:assert/strict'
import { discussionTarget } from '../public/resident-discussion.js'
import { catchUpDraft } from '../public/release-draft.js'
import { conversationDrafts } from '../public/conversation-drafts.js'

test('a matching title never substitutes for a verified saved conversation', () => {
  const card = { name: 'Iris', id: 'a'.repeat(24), provider: 'claude', tree: null, open: 'desk' }
  const live = {
    name: 'Iris',
    character: card.id,
    provider: card.provider,
    tree: null,
    id: 'desk',
    state: 'idle',
  }
  const catalog = { recent: [{ ...card, id: 'b'.repeat(24) }, card], rows: [live] }
  assert.deepEqual(discussionTarget(card.id, catalog), { card, live })
  for (const change of [
    { historyUnavailable: true },
    { recent: [card, card] },
    { recent: [{ ...card, missing: true }] },
    ...[
      { character: 'two' },
      { provider: 'codex' },
      { tree: 'another' },
      { id: 'other' },
      { state: 'closed' },
    ].map((row) => ({ rows: [{ ...live, ...row }] })),
  ])
    assert.equal(discussionTarget(card.id, { ...catalog, ...change }), undefined)
  assert.equal(discussionTarget('b'.repeat(24), catalog), undefined)
  const closed = { ...card, open: undefined }
  assert.deepEqual(discussionTarget(card.id, { recent: [closed], rows: [] }), { card: closed })
})

test('a catch-up uses saved sightings, limits coverage and excludes note text and private metadata', () => {
  const now = new Date(2026, 11, 16, 9).getTime()
  const items = Array.from({ length: 6 }, (_, i) => ({
    tag: 'v' + (6 - i),
    published: 1,
    at: now - i * 86400000,
    unread: i > 2,
    follow: i === 4,
    raw: 'private',
    url: 'https://fake',
  }))
  const watch = { discussion: 'private', config: { source: 'copilot' }, items }
  const week = catchUpDraft(watch, 'week', now)
  assert.match(week.coverage, /3 of 6/)
  assert.equal(week.text.match(/https:/g).length, 3)
  assert.match(week.text, /github.com\/github\/copilot-cli\/releases\/tag\/v6/)
  assert.doesNotMatch(week.text, /private|fake|v3/)
  assert.match(catchUpDraft(watch, 'monday', now).coverage, /3 of 3/)
  assert.match(catchUpDraft(watch, 'new', now).text, /v1$/)
  assert.match(catchUpDraft(watch, 'follow', now).text, /v2$/)
  assert.equal(catchUpDraft(watch, 'yesterday', now), undefined)
  assert.equal(catchUpDraft({ ...watch, items: [] }, 'new', now), undefined)
  assert.equal(catchUpDraft({ ...watch, items: [{ ...items[0], tag: '../fake' }] }, 'week', now), undefined)
})

test('preparing a catch-up cannot erase questions, staged files, pending actions or text', () => {
  const { prepareDraft, use } = conversationDrafts({})
  for (const [i, data] of [
    { question: { key: 'q' } },
    { pending: 'send' },
    { files: [{ id: 1 }] },
    { text: 'mine' },
    { answered: new Set(['q']) },
  ].entries()) {
    const record = use({ id: String(i) })
    Object.assign(record, data)
    const before = structuredClone(record)
    assert.equal(prepareDraft(record.id, 'question'), false)
    assert.deepEqual(record, before)
  }
  assert.equal(prepareDraft('empty', 'check the source'), true)
  assert.equal(use({ id: 'empty' }).text, 'check the source')
})
