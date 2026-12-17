import test from 'node:test'
import assert from 'node:assert/strict'
import { recordLink, recordSession } from '../public/record-session.js'
import { windowSounds } from '../public/window-sounds.js'

test('a record link only selects a built-in sleeve', () => {
  assert.equal(recordLink('#listen'), 'auto')
  assert.equal(recordLink('#listen=socal'), 'socal')
  for (const hash of [
    '#listen=',
    'listen=socal',
    '#listen=constructor',
    '#listen=socal&play',
    '#listen=auto',
    '#listen=https://example.com',
    null,
  ])
    assert.equal(recordLink(hash), undefined)
})

function player(fault = false) {
  const events = []
  const sounds = windowSounds(
    () => {},
    () => {
      events.push('open')
      return { resume: async () => {}, suspend: async () => {}, close: async () => events.push('close') }
    },
    () => ({ weather() {}, level() {} }),
    () => {
      if (fault) throw Error('No music')
      return {
        play(id) {
          events.push(id)
        },
        visible() {},
        stop() {},
        level() {},
      }
    },
  )
  const deck = recordSession(sounds)
  return { sounds, deck, events }
}
const cedars = { region: 'cascadia' }
const coast = { region: 'socal' }
test('changing sleeves, scenery or the volume while off never requests playback', () => {
  const { deck, sounds, events } = player()
  assert.equal(deck.follows, true)
  assert.equal(deck.record(cedars), 'cascadia')
  deck.choose('constructor', cedars)
  deck.choose('off', cedars)
  assert.equal(deck.follows, true)
  deck.choose('atlantic', cedars)
  assert.equal(deck.record(coast), 'atlantic')
  sounds.setMusicVolume(17)
  deck.mute(coast)
  assert.deepEqual(events, [])
  deck.flip(coast)
  assert.deepEqual(events, ['open', 'atlantic'])
  deck.choose('cascadia', coast)
  assert.equal(deck.spinning(), true)
  deck.choose('auto', coast)
  assert.deepEqual(events, ['open', 'atlantic', 'cascadia', 'socal'])
  sounds.weather(cedars)
  assert.equal(events.at(-1), 'cascadia')
  deck.flip(cedars)
  assert.equal(sounds.enabled, false)
  assert.equal(deck.spinning(), false)
  sounds.close()
})
test('turntable power leaves a separately opened window audible', () => {
  const { sounds, deck, events } = player()
  deck.landscape(cedars)
  assert.equal(sounds.enabled, true)
  assert.equal(deck.spinning(), false)
  deck.flip(cedars)
  sounds.allowBackground(true)
  deck.flip(cedars)
  assert.equal(sounds.enabled, true)
  assert.equal(sounds.inBackground, false)
  assert.equal(sounds.station, 'off')
  assert.deepEqual(events, ['open', 'cascadia'])
  deck.mute(cedars)
  deck.mute(cedars)
  assert.equal(sounds.enabled, false)
  sounds.close()
})
test('muting and quickly reopening just the window never revives the record', () => {
  const { deck, sounds, events } = player()
  deck.flip(coast)
  sounds.setVolume(0)
  deck.mute(coast)
  deck.landscape(cedars)
  assert.equal(sounds.enabled, true)
  assert.equal(sounds.volume, 32)
  assert.equal(deck.spinning(), false)
  assert.deepEqual(events, ['open', 'socal'])
  sounds.close()
})
test('a failed record cannot leave unexpected ambient playback behind', () => {
  const { deck, sounds } = player(true)
  deck.flip(coast)
  assert.equal(sounds.musicFailed, true)
  assert.equal(sounds.enabled, false)
  assert.equal(deck.spinning(), false)
  deck.landscape(coast)
  deck.flip(coast)
  assert.equal(sounds.enabled, true)
  assert.equal(deck.spinning(), false)
  sounds.close()
})

test('turning over a sleeve is silent until power, and selecting a different sleeve starts on A', () => {
  const plays = []
  const room = { region: 'socal' }
  const deck = recordSession({
    enabled: true,
    station: 'off',
    select(id, _, reverse) {
      this.station = id
      plays.push([id, reverse])
    },
  })
  deck.sleeve('socal', room)
  assert.equal(deck.title(room), 'Apricot Shade')
  assert.deepEqual(plays, [])
  deck.flip(room)
  deck.sleeve('cascadia', room)
  assert.equal(deck.title(room), 'Cedar Shade')
  deck.sleeve('cascadia', room)
  assert.equal(deck.title(room), 'After the Rain')
  assert.deepEqual(plays, [
    ['socal', true],
    ['cascadia', false],
    ['cascadia', true],
  ])
})
