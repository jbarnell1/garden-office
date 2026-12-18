import assert from 'node:assert/strict'
import test from 'node:test'
import { records, scoreBar, songBars } from '../public/score.js'
import { fader } from '../public/turntable.js'
import { locations } from '../public/climate.js'

test('each landscape has a distinct instrumental arrangement and a stable pulse', () => {
  assert.deepEqual(Object.keys(records), Object.keys(locations))
  assert.equal(new Set(Object.values(records).map((r) => r.title)).size, 6)
  for (const [region, record] of Object.entries(records)) {
    const voices = new Set()
    for (let i = 0; i < songBars; i++) {
      const { duration, notes } = scoreBar(region, i)
      assert.equal(duration, (60 / record.bpm) * record.beats)
      assert.ok(notes.length > 5 && notes.length <= 28)
      for (const { voice, start, pitch, hold, level } of notes) {
        voices.add(voice)
        assert.ok(start >= 0 && start < duration)
        assert.ok(Number.isInteger(pitch) && pitch >= 30 && pitch <= 80)
        assert.ok(hold > 0 && hold < duration * 1.3)
        assert.ok(level > 0 && level < 0.05)
      }
    }
    assert.ok(voices.has('bass') && voices.has('haze'))
    assert.equal(voices.has('nylon'), region !== 'atlantic' && region !== 'cascadia')
    assert.ok(voices.has('drum') && voices.has('shaker'))
    assert.equal(voices.has('brush'), region !== 'socal')
    const phrases = Array.from({ length: songBars / 16 }, (_, i) =>
      JSON.stringify(
        Array.from({ length: 16 }, (_, j) =>
          scoreBar(region, i * 16 + j).notes.map(({ voice, start, pitch }) => [voice, start, pitch]),
        ),
      ),
    )
    assert.equal(new Set(phrases).size, 12)
    assert.deepEqual(scoreBar(region, songBars), scoreBar(region, 0))
  }
})

test('the quiet end of a fader allows a fine adjustment and can reach silence', () => {
  assert.equal(fader(0), 0)
  assert.equal(fader(100), 1)
  assert.ok(fader(32) < 0.06)
  for (let i = 0; i < 100; i++) assert.ok(fader(i) < fader(i + 1))
})

test('the reverse of each sleeve has its own pulse, low register and twelve-verse loop', () => {
  for (const region of Object.keys(records)) {
    const first = scoreBar(region, 0, true)
    assert.notEqual(first.duration, scoreBar(region, 0).duration)
    const variations = new Set()
    for (let i = 0; i < songBars; i++) {
      const { duration, notes } = scoreBar(region, i, true)
      assert.equal(duration, first.duration)
      assert.ok(notes.some((n) => n.voice === 'shaker'))
      assert.ok(notes.some((n) => n.voice === 'drum'))
      for (const note of notes) {
        assert.ok(note.level > 0 && note.level < 0.05)
        assert.ok(note.start >= 0 && note.start < duration)
        assert.ok(note.hold > 0 && note.hold < duration * 1.3)
        assert.ok(Number.isInteger(note.pitch) && note.pitch >= 30 && note.pitch <= 66)
      }
      if (i % 16 === 0)
        variations.add(JSON.stringify(Array.from({ length: 16 }, (_, j) => scoreBar(region, i + j, true))))
    }
    assert.equal(variations.size, 12)
    assert.deepEqual(scoreBar(region, songBars, true), first)
  }
})
