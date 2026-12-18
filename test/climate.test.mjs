import test from 'node:test'
import assert from 'node:assert/strict'
import { climate, passingLight, skies, locations } from '../public/climate.js'
import { readFile } from 'node:fs/promises'
const sample = (region, minutes = 720, season = 'Winter', sky = 'auto', date = new Date(2026, 11, 15)) =>
  climate({ region, minutes, season, sky, date })

test('all three coastal panoramas are bundled locally', async () => {
  assert.deepEqual(Object.keys(locations), ['cascadia', 'socal', 'atlantic', 'kyoto', 'venice', 'cape'])
  assert.deepEqual(sample('alpine'), sample('cascadia'))
  for (const id of Object.keys(locations)) {
    const file = await readFile(new URL('../public/' + id + '.webp', import.meta.url))
    assert.equal(file.subarray(8, 12).toString(), 'WEBP')
  }
})
test('regional weather is repeatable and adjustable, including the marine layer', () => {
  let northwest = 0,
    pacific = 0
  for (let i = 1; i <= 365; i++) {
    const date = new Date(2026, 0, i)
    const get = (place, time = 720) => sample(place, time, 'Summer', 'auto', date)
    northwest += get('cascadia').clouds
    pacific += get('socal').clouds
    assert.deepEqual(get('atlantic'), get('atlantic'))
    assert.ok(get('socal', 480).fog > get('socal', 720).fog)
    assert.ok(!sample('socal', 480, 'Winter', 'auto', date).snow)
  }
  assert.ok(northwest > pacific * 1.5)
})
test('overrides supersede automatic weather at every location', () => {
  for (const id of Object.keys(locations)) {
    for (const override of Object.keys(skies)) {
      const a = sample(id, 480, 'Winter', override)
      assert.ok(a.direct > 0 && a.direct <= 1)
      assert.ok(!(a.rain && a.snow))
      if (override !== 'auto') {
        assert.equal(a.rain, override === 'rain')
        assert.equal(a.snow, override === 'snow')
      }
    }
    assert.equal(sample(id, 720, 'Summer', 'snow').ground, 'Winter')
    assert.equal(sample(id, 720, 'Spring', 'partly').condition, 'Partly cloudy')
  }
})
test('coastal winter keeps dormant gardens between showers while snow cover follows the region', () => {
  for (const sky of Object.keys(skies)) {
    const northwest = sample('cascadia', 720, 'Winter', sky)
    assert.equal(northwest.ground, northwest.snow ? 'Winter' : 'Dormant')
    assert.equal(sample('atlantic', 720, 'Winter', sky).ground, sky === 'rain' ? 'Dormant' : 'Winter')
    assert.equal(sample('socal', 720, 'Winter', sky).ground, sky === 'snow' ? 'Winter' : 'Summer')
  }
  for (const season of ['Spring', 'Summer', 'Autumn']) {
    assert.equal(sample('cascadia', 720, season, 'rain').ground, season)
    assert.equal(sample('atlantic', 720, season, 'partly').ground, season)
  }
  const year = new Set()
  for (let i = 1; i <= 365; i++) {
    const air = sample('cascadia', 480, 'Winter', 'auto', new Date(2026, 0, i))
    assert.equal(air.ground, air.snow ? 'Winter' : 'Dormant')
    year.add(air.ground)
  }
  assert.deepEqual(year, new Set(['Winter', 'Dormant']))
})
test('a passing cloud blocks and releases the sun, with a continuous penumbra and clear-sky bypass', () => {
  const clear = sample('socal', 720, 'Spring', 'clear')
  const air = sample('cascadia', 720, 'Winter', 'partly')
  assert.equal(passingLight(air, 0).shade, 0)
  assert.ok(passingLight(air, 7.2).shade > 0.75)
  assert.equal(passingLight(air, 14).shade, 0)
  for (let i = 1; i < 3600; i++) {
    const t = i / 60
    assert.ok(Math.abs(passingLight(air, t).shade - passingLight(air, t - 1 / 60).shade) < 0.02)
    assert.equal(passingLight(clear, t).shade, 0)
  }
})

test('dawn and dusk fade only the passing shadow, leaving the winter sky and weather intact at night', () => {
  for (const id of Object.keys(locations)) {
    for (const sky of ['partly', 'rain', 'snow']) {
      const peak = (minute) => passingLight(sample(id, minute, 'Winter', sky), 7.2)
      const midday = peak(720)
      assert.ok(midday.shade > 0.75)
      for (const [minute, daylight] of [
        [0, 0],
        [420, 0],
        [450, 0.5],
        [480, 1],
        [980, 1],
        [1000, 0.5],
        [1020, 0],
        [1120, 0],
      ]) {
        const pass = peak(minute)
        assert.equal(pass.amount, midday.amount * daylight)
        assert.equal(pass.shade, midday.shade * daylight)
        for (const key of ['clouds', 'snow', 'rain', 'ground']) assert.equal(pass[key], midday[key])
      }
    }
  }
})

test('long sessions vary the intervals and strength of sunbreaks without jumps or an accumulating timer', () => {
  const sky = sample('cascadia', 758, 'Spring', 'partly')
  const starts = []
  const peaks = []
  let previous = passingLight(sky, 0)
  for (let second = 1; second <= 8 * 3600; second++) {
    const pass = passingLight(sky, second)
    if (pass.shade && !previous.shade) {
      starts.push(second)
      peaks.push(pass.shade)
    } else if (pass.shade) peaks[peaks.length - 1] = Math.max(peaks.at(-1), pass.shade)
    // The offset wraps only while the crossing is invisible.
    if (pass.offset < previous.offset) {
      assert.equal(previous.amount, 0)
      assert.equal(pass.amount, 0)
    }
    previous = pass
  }
  const gaps = starts.slice(1).map((start, i) => start - starts[i])
  assert.ok(new Set(gaps).size > 10)
  assert.ok(Math.min(...gaps) > 60 && Math.max(...gaps) < 190)
  assert.ok(new Set(peaks.map((n) => n.toFixed(1))).size > 3)
  assert.ok(Math.max(...peaks.slice(1)) < peaks[0])
  assert.equal(passingLight(sky, 7.2).shade, peaks[0])
  assert.equal(passingLight(sky, 43.2).shade, 0)
})
