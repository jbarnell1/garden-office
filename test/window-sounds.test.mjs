import assert from 'node:assert/strict'
import test from 'node:test'
import { soundProfile, windowSounds } from '../public/window-sounds.js'
import { climate } from '../public/climate.js'

function outside(region = 'cascadia', sky = 'clear') {
  return climate({ region, sky, minutes: 720, season: 'Winter' })
}
test('the simulated region, fog and precipitation shape the same window sound', () => {
  const woods = soundProfile(outside())
  const sunny = soundProfile(outside('sandiego'))
  const harbor = soundProfile(outside('atlantic'))
  const rain = soundProfile(outside('atlantic', 'rain'))
  const snow = soundProfile(outside('atlantic', 'snow'))
  assert.equal(woods.shore, 0)
  assert.ok(sunny.shore > 0 && harbor.shore > 0)
  assert.ok(sunny.swell < harbor.swell)
  assert.ok(rain.drops > 0 && rain.rain > 0)
  assert.equal(snow.drops + snow.rain, 0)
  assert.ok(snow.shore < harbor.shore && snow.cutoff < harbor.cutoff)
  assert.ok(soundProfile(outside('cascadia', 'mist')).cutoff < woods.cutoff)
})

function fixture() {
  const calls = []
  const init = () => {
    calls.push('create')
    return {
      close: async () => calls.push('close'),
      suspend: async () => calls.push('pause'),
      resume: async () => calls.push('play'),
    }
  }
  const mix = (_ctx, air, volume) => {
    calls.push([air.sky, volume])
    return { weather: ({ sky }) => calls.push(sky), level: (v) => calls.push(v) }
  }
  return { player: windowSounds(() => {}, init, mix), calls }
}

test('no audio before Listen or on a hidden tab returning after Mute', () => {
  const { player, calls } = fixture()
  player.weather(outside())
  player.visible(true)
  assert.deepEqual(calls, [])
  player.toggle(outside())
  player.visible(false)
  player.visible(true)
  player.weather(outside('cascadia', 'rain'))
  player.toggle(outside())
  player.visible(true)
  player.weather(outside())
  player.close()
  assert.deepEqual(calls, ['create', ['clear', 32], 'play', 'pause', 'play', 'rain', 0, 'close'])
  assert.equal(player.enabled, false)
})

test('rapid off and on keeps a single mix and the chosen volume until teardown', () => {
  const { player, calls } = fixture()
  player.toggle(outside())
  player.setVolume(150)
  player.setVolume(NaN)
  player.setVolume(15)
  player.toggle(outside())
  player.toggle(outside('atlantic', 'snow'))
  player.close()
  assert.deepEqual(calls, ['create', ['clear', 32], 'play', 100, 15, 0, 'snow', 15, 'play', 'close'])
})

test('a disabled device or blocked playback leaves the controls usable', async () => {
  const unsupported = windowSounds(
    () => {},
    () => {
      throw Error('No device')
    },
  )
  unsupported.toggle(outside())
  assert.equal(unsupported.enabled, false)
  assert.equal(unsupported.failed, true)
  let releases = 0
  const blocked = windowSounds(
    () => {},
    () => ({
      resume: async () => {
        throw Error('Denied')
      },
      close: async () => {
        releases++
      },
    }),
    () => ({}),
  )
  blocked.toggle(outside())
  await Promise.resolve()
  assert.equal(blocked.enabled, false)
  assert.equal(blocked.failed, true)
  assert.equal(releases, 1)
})
