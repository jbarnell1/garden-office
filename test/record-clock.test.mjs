import test from 'node:test'
import assert from 'node:assert/strict'
import { records, scoreBar, songBars } from '../public/score.js'
import { recordPlayer } from '../public/turntable.js'

// The test runs synchronously. No timer can fire, but the audio clock
// advances, just as it does when a hidden tab is playing a record.
function playerClock() {
  const pending = []
  const starts = []
  const node = () => ({
    connect: (to) => to,
    pan: {},
    delayTime: {},
    frequency: {},
    gain: { cancelScheduledValues() {}, setValueAtTime() {}, setTargetAtTime() {} },
  })
  const clock = {
    currentTime: 0,
    sampleRate: 24000,
    createGain: node,
    createStereoPanner: node,
    createDelay: node,
    createConvolver: node,
    createBiquadFilter: node,
    createBuffer(_, length, rate) {
      const pcm = new Float32Array(length)
      return { getChannelData: () => pcm, duration: length / rate, sampleRate: rate }
    },
    createBufferSource() {
      return {
        ...node(),
        playbackRate: {},
        start(time) {
          starts.push(time)
          this.naturalEnd = time + this.buffer.duration / this.playbackRate.value
          pending.push(this)
        },
        stop(time) {
          this.end = Math.min(time, this.naturalEnd)
        },
      }
    },
  }
  const player = recordPlayer(clock, node())
  function finish() {
    pending.sort((a, b) => b.end - a.end)
    const source = pending.pop()
    assert.ok(source, 'The queue ran dry before another bar was scheduled')
    clock.currentTime = Math.max(clock.currentTime, source.end + 0.05)
    source.onended()
  }
  return { player, starts, pending, finish, clock }
}

test('each opening phrase has a gentle but audible drum part before the shared fader', () => {
  for (const region of Object.keys(records)) {
    const { player, pending, clock } = playerClock()
    let at = 0
    let energy = 0
    for (let i = 0; i < 16; i++) {
      const { notes } = scoreBar(region, i)
      at += player.schedule(region, i, at)
      for (const { voice, level } of notes) {
        const source = pending.shift()
        if (!['drum', 'brush', 'shaker'].includes(voice)) continue
        for (const x of source.buffer.getChannelData(0)) energy += (x * level) ** 2 / source.playbackRate.value
      }
    }
    // Per-stroke energy estimate. A change in the noise envelope can hide
    // a brush even if its notes and velocity have stayed in the score.
    const db = 10 * Math.log10(energy / (clock.sampleRate * at))
    assert.ok(db > -53 && db < -43, region + ' percussion level ' + db)
    player.stop()
  }
})

test('short percussion rustles without a repeating pitched ring', () => {
  for (const region of Object.keys(records)) {
    const { player, pending } = playerClock()
    player.schedule(region, 0, 0)
    const hits = new Set(pending.map((source) => source.buffer).filter((buffer) => buffer.duration < 0.35))
    assert.ok(hits.size)
    for (const hit of hits) {
      // A tuned tap repeats after its fundamental period. Check normalized
      // autocorrelation at periods corresponding to 250–2000 Hz.
      const pcm = hit.getChannelData(0)
      const energy = pcm.reduce((sum, x) => sum + x * x, 0)
      for (let lag = Math.ceil(hit.sampleRate / 2000); lag <= hit.sampleRate / 250; lag++) {
        let sum = 0
        for (let i = lag; i < pcm.length; i++) sum += pcm[i] * pcm[i - lag]
        assert.ok(sum / energy < 0.3, region + ' repeats after ' + lag + ' samples')
      }
    }
    player.stop()
  }
})

test('a busy background renderer can deliver several seconds of endings together without losing the beat', () => {
  for (const region of Object.keys(records)) {
    const { player, starts, pending, finish, clock } = playerClock()
    try {
      player.play(region, 55)
      player.visible(true, true)
      let time = starts[0]
      let index = 0
      for (let bar = 0; bar < 100; bar++) {
        const { duration, notes } = scoreBar(region, bar)
        while (starts.length < index + notes.length) {
          clock.currentTime += 4.5
          assert.ok(pending.length)
          while (pending.some((source) => source.end < clock.currentTime)) finish()
        }
        for (const note of notes) assert.ok(Math.abs(starts[index++] - time - note.start) < 1e-6)
        time += duration
        assert.ok(pending.length < 120)
      }
    } finally {
      player.stop()
    }
  }
})

test('note endings keep the score on beat across a full loop without timer callbacks', () => {
  for (const region of Object.keys(records)) {
    const { player, starts, pending, finish } = playerClock()
    try {
      player.play(region, 55)
      let beat = starts[0]
      let index = 0
      for (let bar = 0; bar <= songBars; bar++) {
        const { duration, notes } = scoreBar(region, bar)
        while (starts.length < index + notes.length) finish()
        for (const note of notes) assert.ok(Math.abs(starts[index++] - beat - note.start) < 1e-6)
        beat += duration
        assert.ok(pending.length < 110)
      }
    } finally {
      player.stop()
    }
  }
})

test('late endings cannot restart a suspended, muted or replaced record', () => {
  const { player, starts, pending, finish } = playerClock()
  try {
    player.play('socal', 45)
    player.visible(false)
    const paused = starts.length
    while (pending.length) finish()
    assert.equal(starts.length, paused)
    player.visible(true)
    assert.ok(starts.length > paused)
    const prior = pending.slice()
    player.play('atlantic', 55)
    const switched = starts.length
    for (const old of prior) old.onended()
    assert.equal(starts.length, switched)
    player.stop()
    while (pending.length) finish()
    assert.equal(starts.length, switched)
  } finally {
    player.stop()
  }
})
