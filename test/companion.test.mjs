import assert from 'node:assert/strict'
import test from 'node:test'
import { attentionRoutes, createCompanion } from '../public/companion.js'
import { quietHours } from '../public/chimes.js'
import { displayControls } from '../public/display-controls.js'

const pending = { id: 'a'.repeat(24), personId: 'b'.repeat(24) }
const story = { needs: [{ ...pending, name: 'Private name', text: 'Private note', level: 0 }] }
const state = { story, local: true, project: { explicit: true }, options: {} }

function fixture(start = {}, refresh = async () => {}) {
  const log = []
  const current = { ...state, ...start }
  const companion = createCompanion({
    native: {
      attention: (routes, muted) => log.push(['attention', routes, muted]),
      setCompanion: async (flag) => log.push(['set', flag]),
    },
    snapshot: () => current,
    change: (flag) => log.push(['quiet', flag]),
    busy: () => current.busy,
    visit: (id) => log.push(['visit', id]),
    refresh,
  })
  return { companion, log, current }
}

test('only explicit local requests get a minimal native route', () => {
  assert.deepEqual(attentionRoutes(state), [pending])
  for (const change of [
    { local: false },
    { disconnected: true },
    { project: {} },
    { story: undefined },
    { project: { explicit: true, simulation: true } },
    { project: { explicit: true, hosted: true } },
  ])
    assert.equal(attentionRoutes({ ...state, ...change }), null)
  for (const change of [{ stale: true }, { id: 'private' }, { personId: 'file://path' }, { id: [] }])
    assert.deepEqual(attentionRoutes({ ...state, story: { needs: [{ ...pending, ...change }] } }), [])
})

test('every current poll reaches native, reset invalidates the current notice', () => {
  const { companion, log, current } = fixture()
  companion.publish()
  current.options = { quietStart: '12:00', quietEnd: '12:00' }
  companion.publish()
  current.story = { needs: [] }
  companion.publish()
  companion.reset()
  assert.deepEqual(log, [
    ['attention', [pending], false],
    ['attention', [pending], true],
    ['attention', [], true],
    ['attention', null, true],
  ])
})

test('native alerts and local chimes share the same overnight quiet hours', () => {
  const options = { quietStart: '18:00', quietEnd: '08:00' }
  for (const [hour, muted] of [
    [0, true],
    [7, true],
    [8, false],
    [17, false],
    [18, true],
  ])
    assert.equal(quietHours(options, new Date(2026, 2, 18, hour)), muted)
})

test('a new request, destination or project while refreshing cancels a visit', async () => {
  for (const replacement of [{ id: 'e'.repeat(24) }, { personId: 'c'.repeat(24) }, { stale: true }, null]) {
    const { companion, log, current } = fixture({}, async () => {
      current.story = { needs: replacement ? [{ ...pending, ...replacement }] : [] }
    })
    await companion.open(pending)
    assert.deepEqual(log, [])
  }
  const { companion, log } = fixture({}, async () => companion.reset())
  await companion.open(pending)
  assert.deepEqual(log, [['attention', null, true]])
})

test('a valid request follows the person across floors and never closes an editor', async () => {
  const { companion, log, current } = fixture({}, async () => {
    current.story = { needs: [{ ...pending, level: 4 }] }
  })
  await companion.open(pending)
  current.busy = true
  await companion.open(pending)
  companion.sync(true)
  assert.deepEqual(log, [
    ['visit', pending.personId],
    ['set', false],
  ])
})

test('restore quiet mode after native toggle but expand fully after deliberate exit', () => {
  const { companion, log } = fixture({ quiet: true })
  companion.sync(true)
  companion.sync(false)
  companion.sync(true)
  companion.leave()
  companion.sync(false)
  assert.deepEqual(log, [
    ['quiet', true],
    ['quiet', true],
    ['quiet', true],
    ['set', false],
  ])
})

test('only desktop offers the compact view control', () => {
  assert.doesNotMatch(displayControls({}, {}), /data-act="companion"/)
  assert.match(displayControls({}, { companion: true, mac: true }), /⌘⇧M/)
  assert.match(displayControls({}, { companion: true }), /Ctrl\+Shift\+M/)
})
