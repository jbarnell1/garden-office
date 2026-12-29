import assert from 'node:assert/strict'
import test from 'node:test'
import { deskCommands, recognized, reportedCommands, slash, suggestions } from '../public/contracts-commands.js'
import { bareModel, modelName, newerModel, sameFamily } from '../public/contracts-models.js'
import { validClaudeModel } from '../public/contracts-conversation.js'

const names = (list) => list.map((c) => c.name)

test('reported commands are bounded plain text with usable names', () => {
  const list = reportedCommands([
    { name: 'compact', description: 'Free\u001b[31m up\n\ncontext\u202e', argumentHint: '<what to keep>', aliases: ['squash', '--bad'] },
    { name: 'team:deploy', input: { hint: 'where' } },
    { name: 'compact', description: 'Again' },
    { name: '__internal' },
    { name: 'workflow-launch-exec' },
    { name: 'old', description: '(removed) Gone' },
    { name: 'has space' },
    { name: '/slash' },
    null,
    'text',
  ])
  assert.deepEqual(names(list), ['compact', 'team:deploy'])
  assert.deepEqual(list[0].aliases, ['squash'])
  assert.equal(list[0].hint, '<what to keep>')
  assert.doesNotMatch(list[0].about, /[\p{Cc}\p{Cf}]/u)
  assert.equal(list[1].hint, 'where')
  assert.deepEqual(reportedCommands({ name: 'compact' }), [])
  assert.equal(reportedCommands(Array.from({ length: 600 }, (_, i) => ({ name: 'c' + i }))).length, 256)
  assert.ok(reportedCommands([{ name: 'a', description: 'x'.repeat(5000) }])[0].about.length <= 160)
})

test('each agent has its own commands and the office keeps the few that change its desk', () => {
  const claude = deskCommands('claude', reportedCommands([{ name: 'clear', aliases: ['new'] }, { name: 'usage' }, { name: 'rename', description: 'Native' }, { name: 'reset' }]))
  assert.deepEqual(names(claude), ['clear', 'usage', 'rename', 'model'])
  assert.match(claude[0].about, /Recent/)
  assert.equal(claude[2].about, 'Native')
  assert.deepEqual(names(deskCommands('codex')), ['model', 'clear', 'rename', 'compact', 'review'])
  assert.deepEqual(names(deskCommands('copilot')), ['model', 'clear', 'rename'])
  assert.ok(!names(deskCommands('copilot')).includes('compact'))
  assert.deepEqual(deskCommands('somebody'), [])
})

test('only a slash at the very start followed by a whole word is a command', () => {
  assert.deepEqual(slash('/rename Pond  map '), { name: 'rename', args: 'Pond  map', end: 7 })
  assert.deepEqual(slash('/compact\nkeep the map'), { name: 'compact', args: 'keep the map', end: 8 })
  for (const text of ['/usr/bin is missing', ' /compact', 'Use /compact', '/', '//', '/ compact', '/a@b', undefined])
    assert.equal(slash(text), undefined)
  const list = deskCommands('codex')
  assert.equal(recognized(list, '/new Pond').command.name, 'clear')
  assert.equal(recognized(list, '/compac'), undefined)
  assert.equal(recognized(list, '/compact').command.name, 'compact')
})

test('suggestions follow what is typed and stop once the command is written', () => {
  const list = reportedCommands([{ name: 'review' }, { name: 'rename' }, { name: 'clear', aliases: ['reset'] }, { name: 'team:release' }, { name: 'preview' }])
  assert.deepEqual(names(suggestions(list, '/')), names(list))
  assert.deepEqual(names(suggestions(list, '/re')), ['review', 'rename', 'clear', 'team:release', 'preview'])
  assert.deepEqual(names(suggestions(list, '/REN')), ['rename'])
  assert.equal(suggestions(list, '/review')[0].name, 'review')
  assert.deepEqual(suggestions(list, '/zz'), [])
  for (const text of ['/review ', 'review', '/re\n', '']) assert.deepEqual(suggestions(list, text), [])
})

test('models are compared by family and version, never by name alone', () => {
  assert.ok(newerModel('claude-opus-5-6', 'claude-opus-5-5'))
  assert.ok(newerModel('claude-opus-5-10', 'claude-opus-5-9'))
  assert.ok(newerModel('claude-opus-6', 'claude-opus-5-5'))
  assert.ok(newerModel('gpt-5.4-codex', 'gpt-5.3-codex'))
  assert.ok(!newerModel('claude-opus-5-5', 'claude-opus-5-5[1m]'))
  assert.ok(!newerModel('claude-opus-5-5-20261001', 'claude-opus-5-5'))
  assert.ok(!newerModel('claude-sonnet-5-6', 'claude-opus-5-5'))
  assert.ok(!newerModel('gpt-5.4', 'gpt-5.3-codex'))
  assert.ok(!newerModel('opus', 'claude-opus-5-5'))
  assert.ok(sameFamily('gpt-5.4', 'gpt-5.3'))
  assert.equal(bareModel('claude-fable-5-2[1m]'), 'claude-fable-5-2')
  assert.equal(modelName('claude-opus-5-6'), 'Opus 5.6')
  assert.equal(modelName('claude-haiku-4-5-20251001'), 'Haiku 4.5')
  assert.equal(modelName('fable[1m]'), 'Fable · 1M context')
  assert.equal(modelName('gpt-5.3-codex'), 'GPT-5.3 Codex')
  assert.equal(modelName('made-up'), 'made-up')
  // Claude lists its long-context choice by family name.
  assert.ok(validClaudeModel('fable[1m]'))
  assert.ok(!validClaudeModel('fable[2m]'))
})
