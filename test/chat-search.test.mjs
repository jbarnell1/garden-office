import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatMatches } from '../public/chat-search.js'
import { codexDirectory, chatSeat } from '../public/codex.js'

const now = Date.now()
const thread = {
  session: 's',
  target: 't',
  worktree: 'w',
  worktreeLabel: 'Worktree 2',
  at: now,
  model: 'gpt-5',
  label: 'Morning review',
}
const view = { threads: [thread] }
const worker = {
  id: 's',
  host: 'codex',
  worktree: 'w',
  name: 'Finn',
  ticket: 'GARDEN-28',
  type: 'waiting',
  at: now,
}
const spot = { p: worker, seat: 6 }

test('search accepts accented labels, models and ticket fragments, with distinct numbered addresses', () => {
  const text = 'Café • Finn · gpt-5 · Worktree 12 · GARDEN-28 · Desk 17 · Needs you'
  for (const phrase of ['', ' cafe FINN ', 'worktree 012 needs', 'gpt-5 garden-28', 'desk 17 finn', 'CAFÉ'])
    assert.equal(chatMatches(text, phrase), true, phrase)
  for (const phrase of ['cafe desk 1', 'worktree 1', 'FINN elsewhere', '.*', 'desk 7'])
    assert.equal(chatMatches(text, phrase), false, phrase)
  assert.equal(chatMatches('Chat 24 · Codex', 'chat 2'), false)
})

test('a stale visit cannot follow a reassigned chat, new checkout or replaced worker', () => {
  assert.equal(
    chatSeat(view, thread, () => spot),
    spot,
  )
  assert.equal(
    chatSeat(view, thread, () => undefined),
    undefined,
  )
  for (const p of [{ id: 'other' }, { host: 'claude' }, { worktree: 'new' }, { parent: 's' }])
    assert.equal(
      chatSeat(view, thread, () => ({ p: { ...worker, ...p } })),
      undefined,
    )
  for (const changed of [{ target: 'other' }, { session: 'new' }, { worktree: 'other' }])
    assert.equal(
      chatSeat({ threads: [{ ...thread, ...changed }] }, thread, () => spot),
      undefined,
    )
})

test('only displayed chat fields and confirmed work status reach the directory', () => {
  const listed = {
    threads: [{ ...thread, preview: 'do not render', title: 'hidden title', cwd: 'private path' }],
  }
  const html = codexDirectory(listed, () => spot, false, now)
  assert.match(html, /Morning review/)
  assert.match(html, /GARDEN-28/)
  assert.match(html, /Finn · Needs you/)
  assert.doesNotMatch(html, /do not render|hidden title|private path/)
  const unseated = codexDirectory(listed, () => undefined, false, now)
  assert.doesNotMatch(unseated, /GARDEN-28|Finn|Needs you|data-visit=/)
  assert.doesNotMatch(
    codexDirectory({ threads: [] }, () => {}, false, now),
    /chat-find/,
  )
})

test('an origin label must match the direction of a handover while other words stay flexible', () => {
  const current = 'Linden · Claude Code · Passed from Codex · Desk 5 · Usage limit'
  const prior = 'Linden · Codex · Passed from Claude Code · Desk 5 · Recent'
  assert.equal(chatMatches(current, 'Passed from Codex'), true)
  assert.equal(chatMatches(prior, 'Passed from Codex'), false)
  assert.equal(chatMatches(current, 'Passed from Claude Code'), false)
  assert.equal(chatMatches(prior, 'recent passed from claude'), true)
  assert.equal(chatMatches(current, 'limit desk 5 Linden'), true)
  assert.equal(chatMatches('Copilot · Sending note from Codex', 'sending note from copilot'), false)
})
