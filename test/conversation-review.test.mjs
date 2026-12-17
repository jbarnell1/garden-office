import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest } from '../observer/events.mjs'
import { conversations } from '../lib/conversations.mjs'
import { conversationReview, reviewedMessage } from '../lib/conversation-review.mjs'

test('an inspection requested before a project switch cannot bind to the newly active turn', async (t) => {
  const path = await mkdtemp(join(await realpath(tmpdir()), 'review-session-'))
  let switched = false
  let lookups = 0
  const connections = {
    async sources() {
      lookups++
      if (switched) {
        switched = false
        sessions.suspend()
      }
      return [{ path }]
    },
  }
  const sent = []
  const sessions = conversations(connections, digest(path), {
    find: async () => ({ file: 'synthetic', stamp: 'fixture' }),
    open: async (_, { emit }) => {
      emit({ type: 'ready', hostId: randomUUID() })
      return { send: async (text) => sent.push(text), close: async () => {} }
    },
  })
  t.after(async () => {
    await sessions.close()
    await rm(path, { recursive: true, force: true })
  })
  const plan = await sessions.request({
    action: 'preview',
    provider: 'codex',
    name: 'Fern',
    seat: 1,
    remember: false,
    tree: null,
  })
  const { id } = await sessions.request({ action: 'open', confirm: plan.confirm, trusted: true })
  assert.ok(id)
  const ask = (action, extra = {}) => sessions.request({ action, id, ...extra })
  for (const action of ['review', 'departure', 'delivery', 'bases']) {
    const { turn } = (await ask('status')).view
    switched = true
    lookups = 0
    assert.deepEqual(await ask(action), { status: 'changed' })
    assert.equal(lookups, 1)
    assert.notEqual((await ask('status')).view.turn, turn)
    assert.equal((await ask('send', { text: 'Stale', turn, expected: digest(action) })).status, 'changed')
  }
  assert.deepEqual(sent, [])
})

test('an in-flight result is discarded after loss of identity, checkout, provider or request', async () => {
  for (const change of [
    (chat) => chat.job.abort(),
    (_, __, signal) => signal.abort(),
    (chat) => {
      chat.id = digest('other')
    },
    (chat) => {
      chat.turn = digest('other')
    },
    (chat) => {
      chat.provider = 'copilot'
    },
    (chat) => {
      chat.session = digest('other')
    },
    (chat) => {
      chat.hostId = randomUUID()
    },
    (chat) => {
      chat.handle = {}
    },
    (_, source) => {
      source.project = digest('other')
    },
    (_, source) => {
      source.tree = digest('other')
    },
    (_, source) => {
      source.folder = digest('other')
    },
  ]) {
    const source = { project: digest('project'), tree: null, folder: digest('folder') }
    const chat = {
      ...source,
      id: digest('desk'),
      turn: digest('turn'),
      provider: 'codex',
      hostId: randomUUID(),
      session: digest('session'),
      handle: {},
      job: new AbortController(),
    }
    const signal = new AbortController()
    let attempted = false
    const review = conversationReview(
      {
        async sources() {
          attempted = true
          change(chat, source, signal)
          return []
        },
      },
      async () => source,
    )
    assert.deepEqual(await review.inspect(chat, 'review', signal.signal), { status: 'changed' })
    assert.equal(attempted, true)
  }
})

test('reviewed messages retain the exact visible request and reject combined or malformed proofs', () => {
  const original = {
    action: 'send',
    id: digest('desk'),
    turn: digest('turn'),
    text: 'Reviewed request',
    worktree: { expected: digest('approval'), branch: 'garden/calendar', base: 'main' },
  }
  const copy = reviewedMessage(original)
  original.worktree.branch = 'garden/other'
  original.text = 'other'
  assert.equal(copy.worktree.branch, 'garden/calendar')
  assert.equal(copy.text, 'Reviewed request')
  for (const update of [
    { expected: digest('other') },
    { delivery: digest('other') },
    { attachments: [] },
    { action: 'respond' },
    { worktree: { ...original.worktree, hidden: true } },
    { worktree: {} },
    { worktree: { ...original.worktree, expected: 'no' } },
  ])
    assert.throws(() => reviewedMessage({ ...original, ...update }), RangeError)
})
