import test from 'node:test'
import assert from 'node:assert/strict'
import {
  shortcut,
  conversationShortcut,
  shortcutGuide,
  waitingDesk,
  nearbyDesk,
  matchesAction,
  captionTarget,
} from '../public/shortcuts.js'

test('conversation chords open navigation only, without taking other fields or shortcuts', () => {
  const chord = { ctrlKey: true, shiftKey: true, key: 'Y' }
  assert.equal(conversationShortcut(chord), 'conversations')
  assert.equal(conversationShortcut({ ...chord, key: 'O' }), 'invite')
  assert.equal(conversationShortcut({ metaKey: true, shiftKey: true, key: 'o' }), 'invite')
  assert.equal(conversationShortcut({ metaKey: true, shiftKey: true, key: 'Y' }), 'conversations')
  for (const change of [
    { ctrlKey: false },
    { shiftKey: false },
    { metaKey: true },
    { altKey: true },
    { key: 'J' },
    { key: 'Enter' },
    { keyCode: 229 },
    { isComposing: true },
    { repeat: true },
    { defaultPrevented: true },
    { target: { isContentEditable: true } },
  ])
    assert.equal(conversationShortcut({ ...chord, ...change }), undefined)
  const target = { matches: () => true }
  assert.equal(conversationShortcut({ ...chord, target }), undefined)
  assert.equal(conversationShortcut({ ...chord, target }, {}), undefined)
  assert.equal(conversationShortcut({ ...chord, target }, target), 'conversations')
})

test('request navigation never captures text editing, composition or a repeating key', () => {
  const chord = { ctrlKey: true, shiftKey: true, key: ' ' }
  const field = { matches: () => true }
  assert.equal(conversationShortcut(chord), 'focusDecision')
  assert.equal(conversationShortcut({ key: ' ', metaKey: true, shiftKey: true }), 'focusDecision')
  assert.equal(conversationShortcut({ ...chord, target: field }, field), undefined)
  for (const change of [
    { repeat: true },
    { isComposing: true },
    { keyCode: 229 },
    { defaultPrevented: true },
    { target: field },
    { target: { isContentEditable: true } },
    { shiftKey: false },
    { ctrlKey: false },
    { metaKey: true },
    { altKey: true },
    { key: 'Enter' },
  ])
    assert.equal(conversationShortcut({ ...chord, ...change }), undefined)
  assert.equal(shortcut(chord), undefined)
  assert.equal(shortcut({ key: ' ' }), undefined)
})

test('only live projects offer the conversation forms in the guide', () => {
  const config = { keys: false, available: () => true }
  assert.doesNotMatch(shortcutGuide(config), /data-command="invite"|data-command="conversations"/)
  const live = { ...config, conversations: true }
  assert.match(shortcutGuide({ ...live, desktop: true }), /Ctrl\+Shift\+P/)
  assert.doesNotMatch(shortcutGuide({ ...live, desktop: false }), /data-command="findOffice"/)
  assert.match(shortcutGuide(live), /Ctrl\+Shift\+Y/)
  assert.match(shortcutGuide(live), /Ctrl\+Shift\+O/)
  assert.match(shortcutGuide({ ...live, mac: true }), /⌘⇧Y/)
  assert.match(shortcutGuide({ ...live, mac: true }), /⌘⇧O/)
  assert.match(shortcutGuide(live), /Ctrl\+Shift\+Space/)
  assert.match(shortcutGuide({ ...live, mac: true }), /⌘⇧Space/)
  assert.match(shortcutGuide({ ...live, available: () => false }), /data-command="focusDecision" disabled/)
  assert.doesNotMatch(shortcutGuide({ ...live, tour: {} }), /data-command="focusDecision"/)
  assert.ok(matchesAction('focusDecision', 'Focus current request', 'review permission'))
  assert.doesNotMatch(shortcutGuide({ ...live, tour: {} }), /data-command="invite"/)
  assert.ok(matchesAction('conversations', 'Conversations', 'switch agent'))
  assert.ok(matchesAction('invite', 'New conversation', 'start chat'))
})

test('a standup moves one caption at a time without taking the last action or changing desks', () => {
  const tour = { rows: [{}, {}, {}], index: 0 }
  assert.equal(shortcut({ key: 'j' }, tour), 'nextCaption')
  assert.equal(shortcut({ key: 'K' }, tour), 'prevCaption')
  assert.equal(shortcut({ key: 'p' }, tour), 'pauseTour')
  assert.equal(shortcut({ key: 'p' }), 'board')
  assert.equal(shortcut({ key: 'j', target: { isContentEditable: true } }, tour), undefined)
  assert.equal(shortcut({ key: 'k', ctrlKey: true }, tour), undefined)
  assert.equal(shortcut({ key: 'n' }, tour), 'attention')
  assert.equal(shortcut({ key: 'm' }, tour), 'mute')
  assert.equal(captionTarget(tour, 'prevCaption'), undefined)
  assert.equal(captionTarget(tour, 'nextCaption'), 1)
  tour.index = 2
  assert.equal(captionTarget(tour, 'prevCaption'), 1)
  assert.equal(captionTarget(tour, 'nextCaption'), undefined)
  const guide = shortcutGuide({ keys: true, tour, available: (id) => captionTarget(tour, id) !== undefined })
  assert.match(guide, /data-command="nextCaption" disabled/)
  assert.match(guide, /Previous caption/)
  assert.doesNotMatch(guide, /occupied desk/)
})

test('local commands do not consume edits or other keyboard actions', () => {
  assert.equal(shortcut({ key: '?', shiftKey: true }), 'guide')
  assert.equal(shortcut({ key: 'K' }), 'prevDesk')
  assert.equal(shortcut({ key: 'k', metaKey: true }), undefined)
  assert.equal(shortcut({ key: 'j' }), 'nextDesk')
  assert.equal(shortcut({ key: 'g' }), 'gather')
  assert.equal(shortcut({ key: 'w' }), 'worktreeOverview')
  assert.equal(shortcut({ key: 'h' }), 'signals')
  assert.equal(shortcut({ key: 'r' }), 'records')
  assert.equal(shortcut({ key: 'p' }), 'board')
  assert.equal(shortcut({ key: 'c' }), 'windowSeat')
  assert.equal(shortcut({ key: 's' }), 'seat')
  assert.equal(shortcut({ key: 's' }, { rows: [] }), undefined)
  assert.equal(shortcut({ key: 'c' }, { rows: [] }), undefined)
  assert.equal(shortcut({ key: 'm' }), 'mute')
  assert.ok(matchesAction('windowSeat', 'Visit the window seat', 'Marmalade cat'))
  assert.ok(matchesAction('records', 'Visit the turntable', 'music'))
  assert.ok(matchesAction('mute', 'Mute music and landscape', 'silence'))
  assert.equal(shortcut({ key: 'N' }), 'attention')
  assert.equal(shortcut({ key: '[' }), 'prevFloor')
  assert.equal(shortcut({ key: ']' }), 'nextFloor')
  for (const key of ['?', 'n', 'j', 'k', 'g', 'h', 'w', 'b', 'l', 'r', 'c', 'p', 'm', '0', '[', ']', 'z']) {
    for (const prop of ['altKey', 'defaultPrevented', 'isComposing', 'repeat', 'metaKey', 'ctrlKey'])
      assert.equal(shortcut({ key, [prop]: true }), undefined)
    for (const tag of ['select', 'input', 'textarea', 'combobox', 'textbox', 'slider'])
      assert.equal(shortcut({ key, target: { matches: (value) => value.includes(tag) } }), undefined)
    assert.equal(shortcut({ key, target: { isContentEditable: true } }), undefined)
  }
})

test('J and K wrap by physical desk order and leave a single selection alone', () => {
  const floors = [
    { people: [null, { id: 'ivy' }, { id: 'may' }] },
    { people: [null, null] },
    { people: [{ id: 'theo' }, null] },
  ]
  assert.equal(nearbyDesk(floors, 0, null, 1), 'ivy')
  assert.equal(nearbyDesk(floors, 0, null, -1), 'may')
  assert.equal(nearbyDesk(floors, 1, 'gone', 1), 'theo')
  assert.equal(nearbyDesk(floors, 1, null, -1), 'may')
  assert.equal(nearbyDesk(floors, 2, 'theo', 1), 'ivy')
  assert.equal(nearbyDesk(floors, 0, 'ivy', -1), 'theo')
  assert.equal(nearbyDesk(floors.slice(1), 1, 'theo', -1), undefined)
  assert.equal(nearbyDesk([], 0, null, 1), undefined)
})

test('action search uses plain words and discoverable alternatives', () => {
  assert.ok(matchesAction('worktreeOverview', 'Worktrees and Git status', '   Shared  git '))
  assert.ok(matchesAction('light', 'Light and landscape', 'Weather'))
  assert.equal(matchesAction('building', 'Building', '*'), false)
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
