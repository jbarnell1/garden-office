import test from 'node:test'
import assert from 'node:assert/strict'
import {
  conversationDrafts,
  fileProblem,
  messageOk,
  messageLimit,
  hasUnclaimedFiles,
} from '../public/conversation-drafts.js'
import { decisions, contextReading, permissionText } from '../public/conversation.js'
import { textParts, messageRows, nearBottom } from '../public/conversation-text.js'

const session = { id: 'garden', name: 'Maya', provider: 'claude' }
const question = { key: 'k1', type: 'question', title: 'Private question', detail: 'Private details' }
const approval = { key: 'k2', type: 'approval', options: ['allow', 'deny'] }
const file = (name, size = 500, type = 'text/plain') => ({ name, size, type })
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

test('only plain text and complete or still-streaming code blocks enter the transcript', () => {
  const ticks = String.fromCharCode(96).repeat(3)
  assert.deepEqual(textParts(''), [])
  const plain = '<img src="https://example.org"> [link](file:///data) **plain**'
  assert.deepEqual(textParts(plain), [{ text: plain }])
  const text = 'A real newline\r\n' + ticks + 'js\r\nconst literal = "<script>"\r\n'
  assert.deepEqual(textParts(text), [
    { text: 'A real newline' },
    { code: true, language: 'js', text: 'const literal = "<script>"\r\n' },
  ])
  assert.deepEqual(textParts(text + ticks + '\r\nDone.'), [
    { text: 'A real newline' },
    { code: true, language: 'js', text: 'const literal = "<script>"' },
    { text: 'Done.' },
  ])
  assert.deepEqual(textParts('~~~~text\n~~~\n~~~~'), [{ code: true, language: 'text', text: '~~~' }])
  assert.equal(textParts(ticks + 'text\n<tag>\n' + ticks)[0].text, '<tag>')
  const many = (ticks + '\nX\n' + ticks + '\n').repeat(5000)
  assert.deepEqual(textParts(many), [{ text: many }])
})

test('adjacent tool steps fold into independent groups without swallowing errors, notes or literal user content', () => {
  const turns = [
    { type: 'user', text: 'Plans?' },
    { type: 'tool', text: 'Read notes', private: 'ignored' },
    { type: 'tool', text: 'Check paths' },
    { type: 'text', text: 'Two options.' },
    { type: 'tool', text: 'Run checks' },
    { type: 'note', text: 'Earlier history omitted.' },
    { type: 'error', text: 'Turn interrupted.' },
    null,
    { type: 'other', text: 'ignored' },
    { type: 'user', text: [] },
  ]
  const display = messageRows(turns)
  assert.deepEqual(display, [
    turns[0],
    { type: 'tool', tools: ['Read notes', 'Check paths'] },
    turns[3],
    { type: 'tool', tools: ['Run checks'] },
    turns[5],
    turns[6],
  ])
  turns[3].text += ' New chunk'
  assert.equal(display[2].text, 'Two options.')
  assert.equal(nearBottom({ scrollTop: 3, scrollHeight: 800, clientHeight: 320 }), false)
  assert.equal(nearBottom({ scrollTop: 460, scrollHeight: 800, clientHeight: 320 }), true)
})

test('permission buttons are a bounded set with decline first, never a saved or global approval', () => {
  assert.deepEqual(decisions(approval), ['deny', 'allow'])
  assert.deepEqual(decisions({ type: 'approval' }), [])
  assert.deepEqual(decisions({ ...approval, options: ['deny', 'always', 'allowSession', 'deny'] }), ['deny'])
  assert.deepEqual(decisions({ ...approval, options: null }), [])
  assert.deepEqual(decisions(question), [])
  assert.deepEqual(decisions(), [])
})

test('permission text makes invisible control characters readable without changing tabs, newlines or accented text', () => {
  assert.equal(permissionText('Read\tCafé\nשלום'), 'Read\tCafé\nשלום')
  assert.equal(permissionText('x\u202ey\u2066\u001b\r\u200b'), 'x⟦U+202E⟧y⟦U+2066⟧⟦U+001B⟧⟦U+000D⟧⟦U+200B⟧')
})

test('context remaining is bounded and only appears when a valid meter is supplied', () => {
  for (const invalid of [
    null,
    {},
    { tokens: 2, limit: 0 },
    { tokens: -1, limit: 10 },
    { tokens: 1.2, limit: 4 },
  ])
    assert.equal(contextReading(invalid), undefined)
  assert.equal(contextReading({ tokens: 0, limit: 100 }).label, '100% context left')
  assert.equal(contextReading({ tokens: 54, limit: 200 }).label, '73% context left')
  assert.equal(contextReading({ tokens: 201, limit: 200 }).label, '0% context left')
})

test('drafts stay per session, do not retain previous messages or prompt content and are erased selectively', () => {
  const store = conversationDrafts({ refresh() {} })
  const first = store.use({
    ...session,
    messages: [{ type: 'text', text: 'Private history' }],
    prompts: [question],
  })
  first.text = 'Current draft'
  first.question = { key: question.key, text: 'Typed answer' }
  assert.doesNotMatch(JSON.stringify(first), /Private/)
  const second = store.use({ ...session, id: 'another' })
  second.text = 'Another draft'
  assert.equal(store.use({ ...session, prompts: [question] }).question.text, 'Typed answer')
  assert.equal(store.use(session).question, undefined)
  assert.equal(store.use(session).text, 'Current draft')
  store.clear(session.id)
  assert.equal(first.text, '')
  assert.equal(store.use(session).text, '')
  assert.equal(second.text, 'Another draft')
  store.clear()
  assert.equal(second.text, '')
})

test('no duplicate dispatch, no automatic response, no stale error over a replacement request', async () => {
  const store = conversationDrafts({ refresh() {} })
  const record = store.use({ ...session, prompts: [question, approval] })
  const first = deferred()
  const calls = []
  const sent = store.run(
    record,
    'respond',
    () => {
      calls.push('first')
      return first.promise
    },
    null,
    question.key,
  )
  await store.run(record, 'respond', () => calls.push('double tap'), null, question.key)
  assert.deepEqual(calls, ['first'])
  assert.equal(record.pending, 'respond')
  store.use({ ...session, prompts: [approval] })
  assert.ok(!record.pending)
  const next = deferred()
  const waiting = store.run(
    record,
    'respond',
    () => {
      calls.push('second')
      return next.promise
    },
    null,
    approval.key,
  )
  first.reject(Error('Withdrawn'))
  await sent
  assert.equal(record.pending, 'respond')
  assert.ok(!record.error)
  next.resolve()
  await waiting
  assert.deepEqual([...record.answered], [approval.key])
  assert.deepEqual(calls, ['first', 'second'])
  store.use(session)
  assert.equal(record.answered.size, 0)
})

test('a failure preserves the draft and never retries. A completed send after close cannot modify a replacement draft', async () => {
  const store = conversationDrafts({ refresh() {} })
  const record = store.use(session)
  record.text = 'Only on explicit send'
  let calls = 0
  await store.run(
    record,
    'send',
    async () => {
      calls++
      throw Error('Not connected')
    },
    () => {
      record.text = ''
    },
  )
  assert.equal(calls, 1)
  assert.equal(record.text, 'Only on explicit send')
  assert.equal(record.error, 'Not connected')
  const delayed = deferred()
  const sent = store.run(
    record,
    'send',
    () => delayed.promise,
    () => {
      store.use(session).text = ''
    },
  )
  store.clear(session.id)
  const next = store.use(session)
  next.text = 'After reopening'
  delayed.resolve()
  await sent
  assert.equal(next.text, 'After reopening')
  assert.equal(next.error, undefined)
})

test('message and file limits match the UTF-16 and byte budgets, including empty and unsupported inputs', () => {
  assert.equal(messageOk('🌿'.repeat(messageLimit / 2)), true)
  assert.equal(messageOk('🌿'.repeat(messageLimit / 2) + '!'), false)
  for (const invalid of [' \n', '\u0000', '\ud800', null]) assert.equal(messageOk(invalid), false)
  assert.equal(fileProblem(file('notes.md', 128 * 1024)), undefined)
  assert.match(fileProblem(file('notes.md', 128 * 1024 + 1)), /128 KiB/)
  for (const type of ['png', 'jpeg', 'gif', 'webp']) {
    assert.equal(fileProblem(file('image', 3 * 1024 * 1024, 'image/' + type)), undefined)
    assert.match(fileProblem(file('image', 3 * 1024 * 1024 + 1, 'image/' + type)), /3 MiB/)
  }
  assert.ok(fileProblem(file('empty', 0)))
  assert.ok(fileProblem(file('drawing.svg', 500, 'image/svg+xml')))
})

test('staged files retain order, enforce the four-file limit across batches and support explicit removal', async () => {
  const calls = []
  const pending = deferred()
  const store = conversationDrafts({
    refresh() {},
    async attach(id, file) {
      calls.push([id, file.name])
      if (file.name === 'one') await pending.promise
      return { id: 'ref-' + file.name, name: file.name }
    },
    async detach(id, ref) {
      calls.push([id, ref])
    },
  })
  const record = store.use(session)
  const uploading = store.stage(record, [file('one'), file('two')])
  await store.stage(record, [file('three'), file('four')])
  await store.stage(record, [file('extra')])
  assert.equal(calls.length, 4)
  assert.equal(record.files[0].busy, true)
  pending.resolve()
  await uploading
  assert.deepEqual(
    record.files.map((f) => f.id),
    ['ref-one', 'ref-two', 'ref-three', 'ref-four'],
  )
  assert.equal(
    record.files.some((f) => 'size' in f || 'type' in f),
    false,
  )
  await store.removeFile(record, record.files[1])
  assert.deepEqual(calls.at(-1), [session.id, 'ref-two'])
  assert.deepEqual(
    record.files.map((f) => f.name),
    ['one', 'three', 'four'],
  )
  store.clear()
  assert.deepEqual(record.files, [])
})

test('a closed draft cannot receive a late upload or delete files from another session', async () => {
  const pending = deferred()
  const calls = []
  const store = conversationDrafts({
    refresh() {},
    attach: () => pending.promise,
    detach: (id, ref) => {
      calls.push([id, ref])
      throw Error('disconnected')
    },
  })
  const record = store.use(session)
  const uploading = store.stage(record, [file('one')])
  store.clear()
  pending.resolve({ id: 'old', name: 'one' })
  await uploading
  const next = store.use({ ...session, id: 'another' })
  await store.removeFile(next, { id: 'old' })
  assert.deepEqual(next.files, [])
  assert.deepEqual(record.files, [])
  assert.deepEqual(calls, [[session.id, 'old']])
})

test('only offer recovery for other staged files, after pending uploads and sends have settled', async () => {
  const calls = []
  const store = conversationDrafts({
    refresh() {},
    attach: async () => ({ id: 'ref' }),
    detach: (id, ref) => calls.push([id, ref]),
  })
  const record = store.use(session)
  for (const invalid of [null, undefined, 0, -1, '2', 1.5])
    assert.equal(hasUnclaimedFiles(record, invalid), false)
  assert.equal(hasUnclaimedFiles(record, 2), true)
  const uploaded = store.stage(record, [file('a.txt')])
  assert.equal(hasUnclaimedFiles(record, 2), false)
  await uploaded
  assert.equal(hasUnclaimedFiles(record, 1), false)
  assert.equal(hasUnclaimedFiles(record, 2), true)
  const sent = store.run(record, 'send', async () => {})
  assert.equal(hasUnclaimedFiles(record, 2), false)
  await sent
  assert.deepEqual(calls, [])
  store.clear()
  assert.deepEqual(calls, [[session.id, 'ref']])
})

test('clearing during a send cannot withdraw the attachment from that in-flight request', async () => {
  const calls = []
  const store = conversationDrafts({
    refresh() {},
    attach: async () => ({ id: 'ref' }),
    detach: (id, ref) => calls.push([id, ref]),
  })
  const record = store.use(session)
  await store.stage(record, [file('a.txt')])
  const sent = store.run(record, 'send', async () => {})
  store.clear()
  await sent
  assert.deepEqual(calls, [])
})

test('handover hints use the exact window fraction and never infer a weekly balance', () => {
  for (const [tokens, limit, low] of [
    [84, 100, false],
    [85, 100, true],
    [846, 1000, false],
    [100, 100, true],
    [101, 100, false],
    [0, 100, false],
  ]) {
    const reading = contextReading({ tokens, limit })
    assert.equal(reading.low, low)
    assert.doesNotMatch(reading.label, /week|quota|plan/i)
  }
  assert.equal(contextReading({ tokens: 9999, limit: 10000 }).label, '<1% context left')
  assert.equal(contextReading({ remainingWeekly: 1 }), undefined)
})

test('unsent text is noted after a pause, once, and never after it was sent', async () => {
  const notes = []
  let works = true
  const store = conversationDrafts({
    refresh() {},
    jot: async (...args) => {
      notes.push(args)
      if (!works) throw Error('offline')
    },
  })
  const record = store.use({ id: 'a', typed: 'From last time' })
  assert.equal(record.text, 'From last time')
  store.note(record, 't1')
  store.flush()
  assert.deepEqual(notes, [], 'nothing changed')
  record.text = 'Half a'
  store.note(record, 't1')
  record.text = 'Half a thought'
  store.note(record, 't1')
  store.flush()
  store.flush()
  assert.deepEqual(notes, [['a', 't1', 'Half a thought']])
  // A failed one is tried again with the next status update.
  works = false
  record.text = 'More'
  store.note(record, 't1')
  store.flush()
  await new Promise((done) => setTimeout(done))
  works = true
  store.note(record, 't2')
  store.flush()
  assert.deepEqual(notes.slice(1), [['a', 't1', 'More'], ['a', 't2', 'More']])
  record.text = 'Sending'
  store.note(record, 't2')
  record.pending = 'send'
  store.flush()
  assert.equal(notes.length, 3)
})
