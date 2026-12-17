import assert from 'node:assert/strict'
import { realpath } from 'node:fs/promises'
import test from 'node:test'
import { conversations } from '../lib/conversations.mjs'
import { checkedText } from '../lib/conversation-state.mjs'
import { stageFile } from '../lib/conversation-files.mjs'
import { teamPlan } from '../lib/team.mjs'
import { conversationProblem, providers } from '../public/contracts-conversation.js'
import { messageOk, fileProblem } from '../public/conversation-drafts.js'
import { providerChoices } from '../public/desk-choice.js'
import { planProblem } from '../public/team-planner.js'

// Use the real preview boundary and fake discovery. Neither a provider
// process nor a saved conversation is needed to validate these fixtures.
test('the conversation form and server agree before discovery, including model suffixes', async (t) => {
  const path = await realpath('.')
  const calls = []
  const app = conversations({ sources: async () => [{ path }] }, 'a'.repeat(24), {
    history: { list: async () => [], flush: async () => {} },
    find: async (provider) => {
      calls.push(provider)
      return { file: provider, stamp: 'test' }
    },
  })
  t.after(() => app.close())
  const { installed } = await app.request({ action: 'catalog' })
  assert.deepEqual(installed, ['claude', 'codex', 'copilot'])
  assert.deepEqual(providerChoices(installed), installed)
  assert.deepEqual(installed, providers)
  const base = { action: 'preview', seat: 1, provider: 'codex', name: 'Félix', remember: false, tree: null }
  for (const fields of [
    {},
    { seat: 50, name: '光'.repeat(32), topic: 'a'.repeat(72), model: 'a'.repeat(80) },
    { provider: 'claude', model: 'claude-sonnet-4-6[1m]' },
    { provider: 'copilot', topic: 'Review 1 📚', model: 'a'.repeat(80) + '[1m]' },
  ]) {
    const data = { ...base, ...fields }
    assert.equal(conversationProblem(data), undefined)
    assert.equal((await app.request(data)).status, 'preview')
  }
  calls.length = 0
  for (const fields of [
    { name: 'a'.repeat(33) },
    { name: '-first' },
    { topic: 'x'.repeat(73) },
    { topic: 'sneaky\u202e' },
    { topic: null },
    { provider: 'constructor' },
    { provider: ['claude'] },
    { provider: 'claude', model: 'other' },
    { model: 'x'.repeat(81) },
    { model: '[1m]' },
    { model: '--flag' },
    { remember: 1 },
    { seat: 0 },
    { seat: 51 },
    { seat: '2' },
  ]) {
    const data = { ...base, ...fields }
    assert.ok(conversationProblem(data))
    await assert.rejects(app.request(data), RangeError)
  }
  assert.deepEqual(calls, [])
  // A valid draft still cannot inject a private path or executable.
  await assert.rejects(app.request({ ...base, binary: 'other' }), RangeError)
})

test('the team planner and server agree on assignment bounds and ambiguous rosters', () => {
  const ctx = { trees: [], occupied: new Map() }
  const catalog = { installed: [...providers, 'unknown'], rows: [] }
  const member = (i) => ({
    name: 'Mate ' + i,
    seat: i + 1,
    provider: providers[i % providers.length],
    tree: null,
    role: 'Review',
  })
  const many = Array.from({ length: 12 }, (_, i) => member(i))
  const base = { goal: 'Check the list.', context: '', members: [member(0)], turns: 1, minutes: 1 }
  for (const data of [
    base,
    { ...base, members: many, minutes: 480, turns: 13 },
    { ...base, members: many, goal: 'x'.repeat(3000), context: 'y'.repeat(3000), turns: 100 },
    { ...base, members: [{ ...member(0), role: 'x'.repeat(100), name: 'A'.repeat(32), seat: 50 }] },
  ]) {
    assert.equal(planProblem(data, ctx, catalog), undefined)
    assert.deepEqual(teamPlan(data), data)
  }
  const invalidMembers = [
    { name: 'Space ' },
    { name: 'MATE 0' },
    { name: 'a'.repeat(33) },
    { seat: 1 },
    { seat: 51 },
    { seat: 2.5 },
    { provider: 'unknown' },
    { role: 'x'.repeat(101) },
    { role: 'a\nb' },
    { role: 'a\u200bb' },
    { role: ' ' },
  ]
  for (const change of [
    { members: [] },
    { members: [...many, member(12)], turns: 14 },
    { members: many, turns: 12 },
    { turns: 101 },
    { turns: 1.5 },
    { minutes: 481 },
    { minutes: 0 },
    { minutes: '1' },
    { goal: 'x'.repeat(3001) },
    { goal: 'a\u0001b' },
    { context: ' ' },
    { context: 'a\ud800' },
    { context: 'x'.repeat(3001) },
    { members: [null] },
    ...invalidMembers.map((edit) => ({ members: [member(0), { ...member(1), ...edit }], turns: 3 })),
  ]) {
    const data = { ...base, ...change }
    assert.ok(planProblem(data, ctx, catalog))
    assert.throws(() => teamPlan(data), RangeError)
  }
  assert.throws(() => teamPlan({ ...base, members: [{ ...member(0), executable: 'unsafe' }] }), RangeError)
})

test('draft and server boundaries agree without trusting browser file types', () => {
  for (const text of ['a', '📚'.repeat(8000)]) {
    assert.equal(messageOk(text), true)
    assert.equal(checkedText(text), text)
  }
  for (const text of [' ', 'a'.repeat(16001), 'x\0', '\ud800', 7]) {
    assert.equal(messageOk(text), false)
    assert.throws(() => checkedText(text), RangeError)
  }
  const name = 'draft.txt'
  const stage = (size) => stageFile(new Map(), { name, data: Buffer.alloc(size, 65).toString('base64') })
  assert.equal(fileProblem({ name, size: 131072 }), undefined)
  assert.equal(stage(131072).name, name)
  assert.ok(fileProblem({ name, size: 131073 }))
  assert.throws(() => stage(131073), RangeError)
  assert.equal(fileProblem({ name: 'pretend.png', type: 'image/png', size: 131073 }), undefined)
  assert.throws(
    () =>
      stageFile(new Map(), {
        name: 'pretend.png',
        data: Buffer.alloc(131073, 65).toString('base64'),
      }),
    RangeError,
  )
})
