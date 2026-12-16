import test from 'node:test'
import assert from 'node:assert/strict'
import { shortcut, shortcutGuide, waitingDesk } from '../public/shortcuts.js'

test('local commands do not consume edits or other keyboard actions', () => {
  assert.equal(shortcut({ key: '?', shiftKey: true }), 'guide')
  assert.equal(shortcut({ key: 'K' }), undefined)
  assert.equal(shortcut({ key: 'N' }), 'attention')
  assert.equal(shortcut({ key: '[' }), 'prevFloor')
  assert.equal(shortcut({ key: ']' }), 'nextFloor')
  for (const key of ['?', 'n', 'b', 'l', '0', '[', ']', 'z']) {
    for (const prop of ['altKey', 'defaultPrevented', 'isComposing', 'repeat', 'metaKey', 'ctrlKey'])
      assert.equal(shortcut({ key, [prop]: true }), undefined)
    for (const tag of ['select', 'input', 'textarea', 'combobox', 'textbox', 'slider'])
      assert.equal(shortcut({ key, target: { matches: (value) => value.includes(tag) } }), undefined)
    assert.equal(shortcut({ key, target: { isContentEditable: true } }), undefined)
  }
})

test('N follows the sorted live requests by person, skipping stale cues and absent desks', () => {
  const needs = [
    { personId: 'a', level: 0 },
    { personId: 'gone' },
    { personId: 'old', level: 2, stale: true },
    { personId: 'b', level: 3 },
  ]
  assert.equal(waitingDesk(needs), 'a')
  assert.equal(waitingDesk(needs, 'a'), 'b')
  assert.equal(waitingDesk(needs, 'b'), 'a')
  assert.equal(waitingDesk([{ personId: 'gone' }]), undefined)
  assert.equal(waitingDesk([]), undefined)
})
test('the guide reflects which commands work in this view and on this platform', () => {
  const config = { keys: true, available: (id) => id !== 'nextFloor' }
  const html = shortcutGuide(config)
  assert.match(html, /data-command="nextFloor" disabled/)
  assert.doesNotMatch(html, /Companion view/)
  assert.match(html, /Ctrl \+ K/)
  const mac = shortcutGuide({ ...config, mac: true, desktop: true })
  assert.match(mac, /⌘K/)
  assert.match(mac, /⌘⇧M/)
})
