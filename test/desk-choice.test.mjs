import assert from 'node:assert/strict'
import test from 'node:test'
import { conversationChooser } from '../public/desk-choice.js'
import { folderConversations, linkedConversations } from '../public/desk-resume.js'
import { intakeTopic } from '../public/contracts-conversation.js'

const card = {
  id: 'a'.repeat(24),
  name: 'Rue',
  topic: 'Check <release>',
  provider: 'codex',
  seat: 2,
  tree: null,
  at: 1800000000000,
}
const other = { ...card, id: 'b'.repeat(24) }
const catalog = { installed: ['codex'], rows: [], recent: [other, card] }
const preview = {
  status: 'preview',
  confirm: 'c'.repeat(24),
  provider: card.provider,
  folder: 'Folder',
  binary: 'Fixture',
}
const result = { status: 'ok', id: 'd'.repeat(24) }
const draft = 'My edits stay in this window.'

// Model one replaceable dialog. Hold responses independently of AbortSignal
// to exercise a browser receiving a response after navigation.
function fixture(handlers = {}) {
  const context = {
    available: true,
    trees: [],
    folder: 'Folder',
    occupied: new Map(),
    name: (row) => row.name,
  }
  const requests = [],
    opened = []
  let root,
    controls,
    markup,
    returns = 0
  const modal = Object.assign(new EventTarget(), {
    open: false,
    close() {
      this.open = false
      this.dispatchEvent(new Event('close'))
    },
    querySelector: () => root,
  })
  const get = (key) => controls[key]
  const { launch } = conversationChooser({
    context: () => context,
    modal,
    sheet(title, content) {
      if (root) root.isConnected = false
      modal.open = true
      markup = content
      root = { isConnected: true, querySelector: get }
      controls = {
        '[data-options]': { querySelector: get, removeAttribute() {} },
        '[data-back-draft]': {},
        '[data-tool-names]': { form: {} },
        '[data-tool-results]': {},
        '[data-tool-check]': {},
        '[data-preview]': {},
        '[data-preferences]': {},
        '[data-fresh]': { hidden: false },
        '[data-chat-options]': { querySelector: get },
        '[data-mode-hint]': {},
        '[data-custom]': {},
        '[role=status]': {},
        '[data-trust]': {},
        '[data-open]': { disabled: true },
        '[data-back]': {},
        form: {
          querySelector: get,
          addEventListener() {},
          requestSubmit() {
            this.onsubmit({ preventDefault() {} })
          },
          elements: {
            provider: { value: 'codex' },
            tree: { value: '' },
            remember: { checked: true },
            nickname: { value: 'New name' },
            topic: { value: 'New topic' },
            model: { value: '' },
            mode: { value: '' },
            preset: { value: '' },
          },
        },
      }
    },
    async call(body, signal) {
      requests.push(body)
      const action = handlers[body.action]
      return action ? action(signal) : { catalog, preview, open: result }[body.action]
    },
    opened: (...args) => opened.push(args),
  })
  return {
    requests,
    opened,
    modal,
    context,
    get,
    get markup() {
      return markup
    },
    get returns() {
      return returns
    },
    launch: (params) => launch({ card, draft, backToDraft: () => returns++, ...params }),
    submit: () => get('form').onsubmit({ preventDefault() {} }),
    check: () => get('[data-tool-names]').form.onsubmit({ preventDefault() {} }),
    trust() {
      const checkbox = get('[data-trust]')
      checkbox.checked = true
      checkbox.onchange()
    },
  }
}

test('checking work tools is optional and stays separate from a new or resumed conversation', async () => {
  for (const choice of [undefined, card]) {
    const ui = fixture({ tools: () => ({ visible: [false, true] }) })
    await ui.launch({ card: choice })
    assert.match(ui.get('[data-options]').innerHTML, /<details data-tools>/)
    const field = ui.get('[data-tool-names]')
    const result = ui.get('[data-tool-results]')
    field.value = 'sample --argument'
    await ui.check()
    assert.equal(ui.requests.length, 1)
    assert.match(result.textContent, /distinct command names/)
    field.value = 'sample, second-cli'
    await ui.check()
    assert.deepEqual(ui.requests[1], { action: 'tools', names: ['sample', 'second-cli'] })
    assert.match(result.innerHTML, /sample.*Not found.*second-cli.*Visible/)
    await ui.submit()
    assert.equal(ui.requests[2].action, 'preview')
    assert.doesNotMatch(JSON.stringify(ui.requests[2]), /sample|second-cli/)
  }
})

test('a delayed visibility check never labels edited text or a different sheet', async () => {
  for (const exit of ['edit', 'leave']) {
    let finish
    const ui = fixture({
      tools: () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    })
    await ui.launch()
    const field = ui.get('[data-tool-names]')
    const result = ui.get('[data-tool-results]')
    field.value = 'first'
    const checking = ui.check()
    if (exit === 'leave') await ui.submit()
    else {
      field.value = 'second'
      field.oninput()
    }
    finish({ visible: [true] })
    await checking
    assert.equal(result.innerHTML, undefined)
  }
})

test('a stale, missing or already open card never falls back to a namesake or fresh thread', async () => {
  for (const change of [
    { recent: [other] },
    { recent: [card, card] },
    { installed: [] },
    { historyUnavailable: true },
    { rows: Array(24).fill({ state: 'idle' }) },
    ...[
      { open: 'other' },
      { missing: true },
      { provider: 'claude' },
      { previousProvider: 'claude' },
      { previousCharacter: other.id },
      { tree: other.id },
      { at: card.at + 1 },
    ].map((edit) => ({ recent: [other, { ...card, ...edit }] })),
  ]) {
    const ui = fixture({ catalog: () => ({ ...catalog, ...change }) })
    await ui.launch()
    assert.ok(ui.get('[data-options]').textContent)
    assert.equal(ui.get('form').onsubmit, undefined)
    ui.get('[data-back-draft]').onclick()
    assert.equal(ui.returns, 1)
    assert.deepEqual(ui.requests, [{ action: 'catalog' }])
  }
})

test('trust review identifies the original saved task and only opens a draft after confirmation', async () => {
  const ui = fixture()
  await ui.launch()
  await ui.submit()
  assert.equal(ui.requests[1].resume, card.id)
  assert.match(ui.markup, /New name/)
  assert.match(ui.markup, /Saved thread · Rue · Check &#60;release&#62;/)
  assert.match(ui.markup, /Only Send/)
  assert.doesNotMatch(ui.markup, /<release>/)
  await ui.get('[data-open]').onclick()
  assert.equal(ui.requests.length, 2)
  ui.trust()
  await ui.get('[data-open]').onclick()
  assert.deepEqual(ui.opened, [[result.id, draft, false]])
  assert.deepEqual(ui.requests[2], { action: 'open', confirm: preview.confirm, trusted: true })
  assert.equal(JSON.stringify(ui.requests).includes(draft), false)
})

test('the plus picker offers live and saved desks in just the selected provider and folder', () => {
  const live = { ...other, state: 'idle', at: card.at + 10 }
  const rows = [live, { ...live, state: 'closed' }, { ...live, tree: other.id }]
  const recent = [
    card,
    { ...card, missing: true },
    { ...other, open: live.id },
    { ...card, provider: 'claude' },
  ]
  assert.deepEqual(folderConversations({ rows, recent }, 'codex', null), [live, card])
})

test('a delayed preview cannot overwrite edits to the current desk settings', async () => {
  let respond
  const ui = fixture({
    preview: () =>
      new Promise((resolve) => {
        respond = resolve
      }),
  })
  await ui.launch()
  const pending = ui.submit()
  const form = ui.get('form')
  form.elements.topic.value = 'A different goal'
  form.oninput()
  respond(preview)
  await pending
  assert.equal(ui.get('form'), form)
  assert.equal(ui.get('[data-preview]').disabled, false)
  assert.equal(ui.get('[data-open]').onclick, undefined)
})

test('intake with or without a draft goes directly to trust review and Back still edits setup', async () => {
  for (const text of [undefined, draft]) {
    const ui = fixture()
    await ui.launch({ card: undefined, draft: text, suggestedName: 'Maya', suggestedTopic: intakeTopic })
    assert.deepEqual(
      ui.requests.map((r) => r.action),
      ['catalog', 'preview'],
    )
    assert.equal(ui.get('[data-open]').disabled, true)
    assert.equal(JSON.stringify(ui.requests).includes(draft), false)
    await ui.get('[data-back]').onclick()
    assert.deepEqual(
      ui.requests.map((r) => r.action),
      ['catalog', 'preview', 'catalog'],
    )
    assert.match(ui.get('[data-options]').innerHTML, /details data-preferences open/)
    ui.get('form').elements.nickname.value = 'Maya'
    ui.get('form').elements.topic.value = intakeTopic
    await ui.submit()
    ui.trust()
    await ui.get('[data-open]').onclick()
    assert.deepEqual(ui.opened, [[result.id, text, true]])
  }
})

test('Back from review preserves the edited draft route for both new and saved threads', async () => {
  for (const choice of [card, undefined]) {
    const ui = fixture()
    await ui.launch({ card: choice })
    await ui.submit()
    const old = ui.get('[data-open]')
    ui.trust()
    await ui.get('[data-back]').onclick()
    assert.match(ui.markup, /Back to draft/)
    ui.get('[data-back-draft]').onclick()
    await old.onclick()
    assert.equal(ui.returns, 1)
    assert.deepEqual(
      ui.requests.map((r) => r.action),
      ['catalog', 'preview', 'catalog'],
    )
  }
})

test('a changed provider or folder cannot be previewed against a saved card', async () => {
  for (const [key, value] of [
    ['provider', 'claude'],
    ['tree', other.id],
  ]) {
    const ui = fixture()
    await ui.launch()
    ui.get('form').elements[key].value = value
    await ui.submit()
    assert.equal(ui.requests.length, 1)
  }
  const ui = fixture({ preview: () => ({ ...preview, provider: 'claude' }) })
  await ui.launch()
  await ui.submit()
  assert.match(ui.get('[role=status]').textContent, /verify/)
  assert.equal(ui.get('[data-open]').onclick, undefined)
})

test('Back to draft cancels a pending lookup or preview, even if a late response succeeds', async () => {
  for (const action of ['catalog', 'preview']) {
    let finish, signal
    const ui = fixture({
      [action]: (s) => {
        signal = s
        return new Promise((resolve) => {
          finish = resolve
        })
      },
    })
    const launch = ui.launch()
    if (action === 'preview') await launch
    const pending = action === 'preview' ? ui.submit() : launch
    const back = ui.get('[data-back-draft]')
    back.onclick()
    back.onclick()
    assert.equal(ui.returns, 1)
    assert.equal(signal.aborted, true)
    finish(action === 'preview' ? preview : catalog)
    await pending
    assert.equal(ui.get('[data-open]').onclick, undefined)
    if (action === 'catalog') assert.equal(ui.get('form').onsubmit, undefined)
  }
})

test('a queued close from a previous dialog cannot cancel a newly opened form', async () => {
  const ui = fixture()
  const opening = ui.launch()
  ui.modal.dispatchEvent(new Event('close'))
  await opening
  assert.equal(typeof ui.get('form').onsubmit, 'function')
  ui.modal.close()
  ui.modal.open = true
  await ui.submit()
  assert.deepEqual(ui.requests, [{ action: 'catalog' }])
})

test('a late open cannot redirect a replacement dialog or deliver a draft after disconnect', async () => {
  for (const exit of ['close', 'disconnect', 'replace']) {
    let finish, signal
    const ui = fixture({
      open: (s) => {
        signal = s
        return new Promise((resolve) => {
          finish = resolve
        })
      },
    })
    await ui.launch()
    await ui.submit()
    ui.trust()
    const pending = ui.get('[data-open]').onclick()
    if (exit === 'disconnect') ui.context.available = false
    else {
      if (exit === 'close') {
        ui.modal.close()
        ui.modal.open = true
      } else await ui.launch()
      assert.equal(signal.aborted, true)
    }
    finish(result)
    await pending
    assert.deepEqual(ui.opened, [])
    assert.equal(ui.modal.open, true)
  }
})

test('a changed origin in a resume preview cannot reach the trust step', async () => {
  const ui = fixture({ preview: () => ({ ...preview, previousProvider: 'claude' }) })
  await ui.launch()
  await ui.submit()
  assert.doesNotMatch(ui.markup, /data-trust/)
  assert.equal(ui.requests.length, 2)
  assert.deepEqual(ui.opened, [])
})

test('the plus picker groups only available linked folders without crossing provider boundaries', () => {
  const folders = [
    { id: null, label: 'Project' },
    { id: 'web', label: 'Web' },
    { id: 'ops', label: 'Ops', missing: true },
  ]
  const open = { ...card, id: 'active', state: 'idle', tree: 'web' }
  const other = { ...card, tree: 'web', elsewhere: true }
  const catalog = {
    rows: [open, { ...open, provider: 'claude' }],
    recent: [card, other, { ...other, tree: 'ops' }, { ...other, tree: 'external' }],
  }
  assert.deepEqual(linkedConversations(catalog, 'codex', null, folders), [
    { ...folders[1], rows: [open, other] },
  ])
  assert.deepEqual(linkedConversations(catalog, 'codex', 'web', folders), [{ ...folders[0], rows: [card] }])
})
