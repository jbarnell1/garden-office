import { scoreBar, songBars } from './score.js'

// A curved fader gives small adjustments at listening level. The
// instruments have more headroom than the window noise at equal gain.
export const fader = (value) => (value / 100) ** 2.5
const recordGain = (value) => 3.1 * fader(value)

// Synthesize the small set of source tones once per listening session.
// Playback, panning, envelopes and the short stereo echo run on Web Audio.
const voices = {
  bass: { key: 38, attack: 0.054, decay: 1.04, pan: 0 },
  nylon: { key: 57, attack: 0.026, decay: 1.94, pan: -0.13 },
  reed: { key: 60, attack: 0.072, decay: 0.94, pan: 0.14 },
  felt: { key: 60, attack: 0.046, decay: 1.13, pan: -0.12 },
  drum: { key: 60, attack: 0.003, decay: 10, pan: 0, hitLength: 0.58 },
  brush: { key: 60, attack: 0.008, decay: 12, pan: -0.1, hitLength: 0.47 },
  shaker: { key: 60, attack: 0.006, decay: 28, pan: 0.21, hitLength: 0.21 },
  rim: { key: 60, attack: 0.002, decay: 34, pan: -0.13, hitLength: 0.2 },
  haze: { key: 60, attack: 0.6, decay: 0.39, pan: 0.02 },
}

function sample(ctx, voice) {
  const { key, attack, decay, hitLength } = voices[voice]
  const rate = 24000
  const buffer = ctx.createBuffer(1, rate * (hitLength ?? { nylon: 2.4, haze: 5.5 }[voice] ?? 4), rate)
  const pcm = buffer.getChannelData(0)
  const angular = 2 * Math.PI * 440 * 2 ** ((key - 69) / 12)
  let seed = 31791,
    smoothed = 0,
    low = 0
  for (let i = 0; i < pcm.length; i++) {
    const time = i / rate,
      x = time * angular
    const env =
      (1 - Math.exp(-time / attack)) * Math.exp(-time * decay) * Math.min(1, (pcm.length - 1 - i) / 600)
    let body
    if (hitLength) {
      seed = Math.imul(48271, seed) >>> 0
      const noise = seed / 2147483648 - 1
      smoothed += 0.53 * (noise - smoothed)
      low += 0.19 * (smoothed - low)
      const tap = smoothed - low
      const t = 2 * Math.PI * time
      if (voice === 'drum') {
        // Felt beater. Let the head settle in pitch, keeping enough of
        // the upper modes for a pulse on small laptop speakers.
        const phase = 86 * t + 11 * (1 - Math.exp(-time * 40))
        body = Math.sin(phase) + 0.55 * Math.sin(phase * 2.07) + 0.24 * Math.sin(phase * 3.19)
        body += 1.15 * tap * Math.exp(-time * 90)
      } else if (voice === 'rim') {
        body = Math.sin(526 * t) + 0.55 * Math.sin(1093 * t) + 0.46 * Math.sin(1637 * t) + 0.7 * tap
      } else if (voice === 'brush') {
        body = 1.8 * tap + (0.63 * Math.sin(202 * t) + 0.44 * Math.sin(351 * t)) * Math.exp(-time * 13)
      } else body = 1.9 * tap - 0.4 * low
    } else if (voice === 'bass') {
      body = Math.sin(x) + 0.36 * Math.sin(2 * x) + 0.16 * Math.sin(3 * x) * Math.exp(-time * 2.4)
    } else if (voice === 'reed') {
      body =
        0.91 * Math.sin(x + 0.4 * Math.exp(-time * 2.4) * Math.sin(x * 2.001)) + 0.18 * Math.sin(x * 1.997)
    } else if (voice === 'nylon') {
      body =
        Math.sin(x) +
        0.34 * Math.sin(2.001 * x) +
        Math.exp(-time * 3.5) * (0.24 * Math.sin(x * 3) + 0.15 * Math.sin(4.002 * x) + 0.06 * Math.sin(x * 6))
    } else if (voice === 'felt') {
      body =
        0.64 * Math.sin(x) +
        0.35 * Math.sin(x * 1.003) +
        0.21 * Math.sin(2.002 * x) +
        0.078 * Math.sin(3.008 * x)
    } else {
      body = (Math.sin(x) + Math.sin(1.003 * x) + Math.sin(0.998 * x)) / 3
    }
    pcm[i] = body * env
  }
  return buffer
}

function room(ctx, main, destination) {
  const reverb = ctx.createConvolver()
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.7), ctx.sampleRate)
  let seed = 17
  for (let c = 0; c < 2; c++) {
    const out = impulse.getChannelData(c)
    for (let i = 0; i < out.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const t = i / ctx.sampleRate
      out[i] = (seed / 2147483648 - 1) * Math.exp(-t * 4.3) * Math.min(1, t * 14)
    }
  }
  reverb.buffer = impulse
  const high = ctx.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 220
  const level = ctx.createGain()
  level.gain.value = 0.22
  main.connect(high).connect(reverb).connect(level).connect(destination)
}

export function recordPlayer(ctx, destination) {
  const bank = new Map()
  const inputs = new Map()
  const main = ctx.createGain()
  main.gain.value = 0
  main.connect(destination)
  room(ctx, main, destination)
  // Share the fader and short room sound. Keep the beat out of the
  // longer melodic echo so each quiet stroke has a clear beginning.
  const melodic = ctx.createGain()
  melodic.connect(main)
  const echo = ctx.createDelay(1)
  echo.delayTime.value = 0.345
  const tail = ctx.createGain()
  tail.gain.value = 0.24
  const wall = ctx.createBiquadFilter()
  wall.type = 'lowpass'
  wall.frequency.value = 1420
  const pan = ctx.createStereoPanner()
  pan.pan.value = -0.27
  melodic.connect(echo).connect(wall).connect(tail).connect(pan).connect(main)
  tail.connect(echo)
  const active = new Set()
  let visible = true,
    playing,
    clock,
    bar = 0,
    at = 0
  const foreground = 2.9
  let ahead = foreground
  function schedule(region, index, when) {
    const measure = scoreBar(region, index)
    for (const note of measure.notes) {
      const { voice, level, pitch, hold } = note
      if (!bank.has(voice)) {
        bank.set(voice, sample(ctx, voice))
        const input = ctx.createStereoPanner()
        input.pan.value = voices[voice].pan
        input.connect(voices[voice].hitLength ? main : melodic)
        inputs.set(voice, input)
      }
      const sound = ctx.createBufferSource()
      const envelope = ctx.createGain()
      const start = when + note.start
      sound.buffer = bank.get(voice)
      sound.playbackRate.value = 2 ** ((pitch - voices[voice].key) / 12)
      envelope.gain.setValueAtTime(level, start)
      envelope.gain.setTargetAtTime(0, start + hold, 0.14)
      sound.connect(envelope).connect(inputs.get(voice))
      sound.start(start)
      sound.stop(start + hold + 0.69)
      active.add(sound)
      // A hidden window can delay ordinary timers by a minute. While
      // background playback is enabled, the notes themselves keep time.
      // Callbacks from a previous record must never start another bar.
      sound.onended = () => {
        if (active.delete(sound) && at < ctx.currentTime + ahead) queue()
      }
    }
    return measure.duration
  }
  // The timer also covers rests. A suspended context's clock stops with
  // the audio. Keep just one timer even when a note ends first.
  function queue() {
    if (!visible || !playing || ctx.state === 'closed') return
    clearTimeout(clock)
    if (at < ctx.currentTime) at = ctx.currentTime + 0.04
    while (at < ctx.currentTime + ahead) {
      at += schedule(playing, bar, at)
      bar = (bar + 1) % songBars
    }
    clock = setTimeout(queue, Math.max(120, (at - ctx.currentTime - ahead + 0.4) * 1000))
  }
  function stop() {
    clearTimeout(clock)
    main.gain.cancelScheduledValues(ctx.currentTime)
    main.gain.setTargetAtTime(0, ctx.currentTime, 0.08)
    for (const sound of active) sound.stop(ctx.currentTime + 0.5)
    active.clear()
    playing = undefined
  }
  function level(value) {
    main.gain.cancelScheduledValues(ctx.currentTime)
    main.gain.setTargetAtTime(recordGain(value), ctx.currentTime, 0.15)
  }
  function play(region, value) {
    if (playing === region) return
    const wait = playing ? 0.55 : 0.06
    if (playing) stop()
    playing = region
    bar = 0
    at = ctx.currentTime + wait
    main.gain.setTargetAtTime(recordGain(value), at, 0.32)
    queue()
  }
  return {
    play,
    stop,
    level,
    schedule,
    visible(show, background = false) {
      visible = show
      // Allow a few extra seconds for batched callbacks when another
      // window is active. This never grants permission to play.
      ahead = background ? 7 : foreground
      clearTimeout(clock)
      if (show && playing) queue()
    },
  }
}
