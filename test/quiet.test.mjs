import test from 'node:test'
import assert from 'node:assert/strict'
import { quietRequest, updateQuietBar } from '../public/quiet.js'
import { shortcut } from '../public/shortcuts.js'
const quietShortcut = (e) => shortcut(e) === 'quiet'

const request = { name: 'Finn', personId: 'f', level: 0, kind: 'permission', detail: 'sensitive summary' }
const state = { local: true, story: { needs: [request] } }

test('quiet view keeps one real request and a count, without the underlying details', () => {
  assert.equal(quietRequest({ local: true }), undefined)
  assert.equal(quietRequest({ ...state, local: false }), undefined)
  assert.deepEqual(quietRequest(state), { text: 'Finn needs approval', visit: 'f' })
  assert.deepEqual(quietRequest({ ...state, selectedId: 'f' }), { text: 'Finn needs approval' })
  assert.deepEqual(
    quietRequest({
      local: true,
      story: { needs: [{ ...request, kind: 'question', level: undefined }, request] },
    }),
    { text: 'Finn has a question · +1' },
  )
})

test('offline and cleared requests revoke the old route to the desk', () => {
  const button = { dataset: {}, textContent: '', hidden: true }
  updateQuietBar(button, quietRequest(state))
  assert.equal(button.dataset.visit, 'f')
  assert.equal(button.hidden, false)
  updateQuietBar(button, quietRequest({ ...state, disconnected: true }))
  assert.equal(button.textContent, 'Feed unavailable')
  assert.deepEqual(button.dataset, {})
  updateQuietBar(button, quietRequest(state))
  updateQuietBar(button, undefined)
  assert.deepEqual(button.dataset, {})
  assert.equal(button.hidden, true)
  assert.equal(button.textContent, '')
})

test('quiet shortcut leaves text entry and undo shortcuts alone', () => {
  const key = { key: 'z', target: {} }
  assert.ok(quietShortcut(key))
  for (const modifier of ['ctrlKey', 'altKey', 'shiftKey', 'metaKey', 'repeat'])
    assert.equal(quietShortcut({ ...key, [modifier]: true }), false)
  assert.equal(quietShortcut({ ...key, target: { isContentEditable: true } }), false)
  assert.equal(
    quietShortcut({ ...key, target: { matches: (selector) => selector.includes('textarea') } }),
    false,
  )
})
