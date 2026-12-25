import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectorQuestion } from '../lib/connector-questions.mjs'
import { prompts } from '../lib/conversation-codex-requests.mjs'
import { promptQueue } from '../lib/conversation-claude-prompts.mjs'
import { hostEvent } from '../lib/conversation-state.mjs'
import { readAnswer, validRule } from '../public/contracts-answers.js'

const form = (properties, rest) => ({
  server: 'nursery',
  message: 'Where to?',
  schema: { type: 'object', properties, ...rest },
})
const problem = (rule, text, choices) => readAnswer(rule, text, choices).problem

test('an answer is checked against what the connector asked for', () => {
  const whole = { kind: 'number', whole: true, min: 1, max: 40 }
  assert.deepEqual(readAnswer(whole, ' 12 '), { value: 12 })
  for (const text of ['', ' ', 'twelve', '1.5', '0', '41', 'Infinity', '0x10', '1e999', null, 12])
    assert.ok(problem(whole, text), String(text))
  assert.ok(problem({ kind: 'text', format: 'date' }, '2026-02-30'))
  assert.deepEqual(readAnswer({ kind: 'text', format: 'date' }, '2028-02-29'), { value: '2028-02-29' })
  assert.equal(problem({ kind: 'text', format: 'date-time' }, '2026-12-28T09:30:00Z'), undefined)
  assert.ok(problem({ kind: 'text', format: 'date-time' }, '2026-12-28 09:30'))
  assert.ok(problem({ kind: 'text', format: 'email' }, 'fern at example'))
  assert.ok(problem({ kind: 'text', min: 3 }, '🌱🌱'))
  assert.equal(problem({ kind: 'text', max: 2 }, '🌱🌱'), undefined)
  assert.ok(problem({ kind: 'choice' }, 'Mapl', ['Maple']))
  const labels = ['Stakes', 'Stakes, long', 'Mulch']
  assert.deepEqual(readAnswer({ kind: 'choices' }, 'Mulch, Stakes, long', labels), { value: [1, 2] })
  assert.ok(problem({ kind: 'choices' }, 'Mulch, Mulch', labels))
  assert.ok(problem({ kind: 'choices' }, 'Mulch, sand', labels))
  assert.equal(problem({ kind: 'choices', max: 1 }, 'Mulch, Stakes', labels), 'Choose up to 1 choice.')
  for (const rule of [
    null,
    { kind: 'file' },
    { kind: 'text', format: 'x' },
    { kind: 'number', min: 4, max: 1 },
    { kind: 'text', secret: 1 },
  ])
    assert.equal(validRule(rule), false)
})

test('every kind of field becomes one step and returns the connector’s own values', () => {
  const asked = connectorQuestion(
    form(
      {
        old: { type: 'string', enum: ['a', 'b'], enumNames: ['Ash', 'Beech'], default: 'b' },
        twins: {
          type: 'string',
          oneOf: [
            { const: 1 + '', title: 'Same' },
            { const: '2', title: 'Same' },
          ],
        },
        many: {
          type: 'array',
          items: {
            anyOf: [
              { const: 'x', title: 'X-ray' },
              { const: 'y', title: 'Yew' },
            ],
          },
          default: ['x'],
        },
        ok: { type: 'boolean', title: 'Go?', default: false },
        ['__proto__x']: { type: 'number', minimum: 0.5 },
        code: { type: 'string', pattern: '^[A-Z]+$', format: 'hostname' },
      },
      { required: ['old'] },
    ),
  )
  assert.deepEqual(
    asked.steps.map((s) => s.initial),
    ['Beech', undefined, 'X-ray', 'No', undefined, undefined],
  )
  assert.deepEqual(asked.steps[1].choices, ['Same (1)', 'Same (2)'])
  assert.deepEqual(asked.steps[5].rule, { kind: 'text' })
  assert.deepEqual(
    asked.steps.map((s) => !!s.optional),
    [false, true, true, true, true, true],
  )
  assert.deepEqual(asked.content(['Ash', 'Same (2)', 'X-ray, Yew', 'No', '0.5', undefined]), {
    old: 'a',
    twins: '2',
    many: ['x', 'y'],
    ok: false,
    __proto__x: 0.5,
  })
  assert.throws(() => asked.content([]), RangeError)
  assert.throws(() => asked.content(['Oak']), RangeError)
})

test('a question that cannot be shown whole is never half shown', () => {
  const text = { type: 'string' }
  for (const asked of [
    form({ a: { type: 'object' } }),
    form({ a: { type: 'string', enum: [] } }),
    form({ a: { type: 'string', enum: [1, 2] } }),
    form({ a: { type: 'string', title: 'bad \u202e' } }),
    form({ a: { type: 'number', minimum: 3, maximum: 1 } }),
    form({ a: text }, { required: ['b'] }),
    form(Object.fromEntries(Array.from({ length: 13 }, (_, i) => ['f' + i, text]))),
    { ...form({}), message: '' },
    { ...form({}), server: 'x'.repeat(201) },
    { server: 'a', message: 'b' },
    { server: 'a', message: 'b', mode: 'url', url: 'javascript:alert(1)' },
    { server: 'a', message: 'b', mode: 'url', url: 'https://name:key@example.org/' },
  ])
    assert.equal(connectorQuestion(asked), undefined)
  const page = connectorQuestion({ server: 'a', message: 'b', mode: 'url', url: 'https://example.org/x' })
  assert.equal(page.steps[0].link, 'https://example.org/x')
})

test('Claude Code gets one answer to a connector, and only for the current step', async () => {
  const writes = [],
    events = []
  const queue = promptQueue(
    (e) => events.push(e),
    async (w) => writes.push(w.response),
  )
  const request = {
    subtype: 'elicitation',
    mcp_server_name: 'nursery',
    message: 'Where to?',
    requested_schema: {
      type: 'object',
      properties: { b: { type: 'string' }, a: { type: 'integer' } },
      required: ['a'],
    },
    property_order: ['a', 'b'],
  }
  queue.ask('one', request, true)
  const first = events.at(-1)
  assert.equal(first.title, 'a')
  assert.throws(() => queue.respond(first.key, { decision: 'skip' }), RangeError)
  assert.throws(() => queue.respond(first.key, { decision: 'allow' }), RangeError)
  queue.respond(first.key, { answer: '4' })
  assert.throws(() => queue.respond(first.key, { answer: '5' }), RangeError)
  await queue.respond(events.at(-1).key, { decision: 'skip' })
  assert.deepEqual(writes, [
    { subtype: 'success', request_id: 'one', response: { action: 'accept', content: { a: 4 } } },
  ])
  queue.ask('two', request, true)
  await queue.respond(events.at(-1).key, { decision: 'deny' })
  assert.deepEqual(writes.at(-1).response, { action: 'decline' })
  queue.ask('three', request, true)
  queue.cancel('three')
  assert.deepEqual(events.at(-1).type, 'resolved')
  // Outside a turn, or when it can't be shown, the desk says it declined.
  queue.ask('four', request, false)
  assert.deepEqual([events.at(-1).type, writes.at(-1).response.action], ['note', 'decline'])
  queue.ask('five', { ...request, requested_schema: { type: 'array' } }, true)
  assert.deepEqual([events.at(-1).type, writes.at(-1).response.action], ['note', 'decline'])
})

test('Codex can ask before using a connector tool, once, with every input in view', async () => {
  const writes = [],
    events = []
  const queue = prompts(
    (w) => writes.push(w),
    (e) => events.push(e),
  )
  const ask = (params, id = writes.length + 1) =>
    queue.receive(
      {
        id,
        method: 'mcpServer/elicitation/request',
        params: {
          threadId: 't',
          turnId: null,
          serverName: 'nursery',
          mode: 'form',
          message: 'Allow it?',
          requestedSchema: { type: 'object', properties: {} },
          ...params,
        },
      },
      true,
    )
  const answer = (value) => queue.respond(events.at(-1).key, value)
  const tool = {
    codex_approval_kind: 'mcp_tool_call',
    tool_name: 'order',
    tool_params: { trees: 12 },
    persist: ['session', 'always'],
  }
  ask({ _meta: tool })
  assert.equal(events.at(-1).scope, undefined)
  assert.match(events.at(-1).detail, /order[^]*"trees": 12/)
  await answer({ decision: 'allow' })
  // No word about remembering it, for this session or for good.
  assert.deepEqual(writes.at(-1).result, { action: 'accept', content: {} })
  ask({ _meta: tool })
  await assert.rejects(answer({ decision: 'skip' }))
  await answer({ decision: 'deny' })
  assert.equal(writes.at(-1).result.action, 'decline')
  for (const params of [
    { _meta: { codex_approval_kind: 'tool_suggestion' } },
    { _meta: { ...tool, tool_params: { hidden: 'x\u202ey' } } },
    { _meta: { ...tool, tool_name: undefined } },
    { _meta: tool, requestedSchema: { type: 'object', properties: { a: { type: 'string' } } } },
  ]) {
    ask(params)
    assert.deepEqual([events.at(-1).type, writes.at(-1).result.action], ['note', 'decline'])
  }
  ask({ requestedSchema: { type: 'object', properties: { a: { type: 'boolean' }, b: { type: 'string' } } } })
  assert.equal(events.at(-1).source, 'nursery')
  await answer({ answer: 'Yes' })
  await answer({ decision: 'skip' })
  assert.deepEqual(writes.at(-1).result, { action: 'accept', content: { a: true } })
  ask({ mode: 'url', url: 'https://example.org/in' })
  await answer({ decision: 'allow' })
  assert.deepEqual(writes.at(-1).result, { action: 'accept', content: null })
})

test('the desk passes on only the fields it knows, and checks them again', () => {
  const chat = () => ({ prompts: new Map(), messages: [], length: 0 })
  const good = {
    type: 'question',
    key: 'k',
    title: 'Trees',
    source: 'nursery',
    rule: { kind: 'number' },
    optional: true,
    initial: '3',
    step: 7,
    total: 9,
    secret: 'no',
  }
  const one = chat()
  hostEvent(one, good)
  const [{ data }] = one.prompts.values()
  assert.deepEqual(
    { ...data, key: 'k' },
    {
      type: 'question',
      key: 'k',
      title: 'Trees',
      detail: '',
      source: 'nursery',
      rule: { kind: 'number' },
      initial: '3',
      optional: true,
      step: 7,
      total: 9,
    },
  )
  for (const bad of [{ rule: { kind: 'file' } }, { source: 'x'.repeat(201) }, { initial: '' }])
    assert.throws(() => hostEvent(chat(), { ...good, ...bad }))
  assert.throws(() =>
    hostEvent(chat(), { type: 'approval', key: 'k', title: 'Open', options: ['deny'], link: 'file:///etc' }),
  )
})
