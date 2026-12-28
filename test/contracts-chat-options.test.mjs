import assert from 'node:assert/strict'
import test from 'node:test'
import { chatModels, chatModes, reportedModels, validChatMode } from '../public/contracts-chat-options.js'
import { providers, validClaudeModel, validModel } from '../public/contracts-conversation.js'

test('reported model menus use only bounded, valid identifiers and preserve the provider order', () => {
  assert.ok(chatModels('claude').some(({ value }) => value === 'fable'))
  assert.deepEqual(
    reportedModels('claude', ['default', 'fable', 'fable', 'sonnet', '--bad', 'foreign', '']),
    ['fable', 'sonnet'],
  )
  assert.deepEqual(reportedModels('codex', ['custom', 'gpt-test', {}, 'bad\nname']), ['gpt-test'])
  assert.deepEqual(reportedModels('constructor', ['a']), [])
  assert.deepEqual(reportedModels('copilot', { model: 'a' }), [])
  assert.equal(
    reportedModels(
      'codex',
      Array.from({ length: 300 }, (_, i) => 'pick-' + i),
    ).length,
    64,
  )
})

test('chat suggestions start with native settings and cannot offer more permissive modes', () => {
  for (const provider of providers) {
    const choices = chatModels(provider)
    assert.equal(choices[0].value, '')
    assert.equal(chatModes(provider)[0].value, '')
    assert.ok(
      choices.every(
        ({ value }) => validModel(value) && (!value || provider !== 'claude' || validClaudeModel(value)),
      ),
    )
    for (const { value } of chatModes(provider)) assert.ok(validChatMode(provider, value))
    for (const value of [null, true, {}, 'acceptEdits', 'bypassPermissions', 'danger-full-access', 'dontAsk', '--yolo'])
      assert.equal(validChatMode(provider, value), false)
  }
  assert.equal(chatModes('claude')[0].label, 'Auto')
  assert.equal(chatModes('codex')[0].label, 'Provider settings')
  assert.equal(validChatMode('codex', 'manual'), false)
  assert.equal(validChatMode('copilot', 'plan'), false)
  assert.equal(validChatMode('claude', 'read-only'), false)
  assert.equal(validChatMode('codex', 'plan'), false)
  assert.equal(validChatMode('constructor', ''), false)
})
